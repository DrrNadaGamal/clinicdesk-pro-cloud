import { useEffect, useRef, useState } from 'react';
import { useT } from './i18n.jsx';
import { Icon } from './ui.jsx';
import { speechSupported, createRecognizer, resultsToText } from './dictation.js';

// A mic button that types what the doctor says into the field it belongs to.
// It only ever writes a draft: the doctor reads and edits before saving.
export default function Dictate({ onText, label }) {
  const { t, lang } = useT();
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const [heard, setHeard] = useState('');
  const rec = useRef(null);
  const supported = speechSupported();

  useEffect(() => () => { try { rec.current && rec.current.stop(); } catch { /* already stopped */ } }, []);

  if (!supported) return null;

  const stop = () => { try { rec.current && rec.current.stop(); } catch { /* ignore */ } setOn(false); setHeard(''); };

  const start = () => {
    setErr('');
    const r = createRecognizer(lang);
    if (!r) return;
    r.onresult = (e) => {
      const { finalText, interim } = resultsToText(e);
      setHeard(interim);
      if (finalText) onText(finalText);
    };
    r.onerror = (e) => {
      setOn(false);
      setErr(e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? t('The browser blocked the microphone. Allow it for this site and try again.')
        : e.error === 'no-speech' ? t('Nothing was heard. Try again, closer to the microphone.')
          : t('Dictation stopped: {reason}', { reason: e.error || 'error' }));
    };
    r.onend = () => { setOn(false); setHeard(''); };
    rec.current = r;
    try { r.start(); setOn(true); } catch { setErr(t('The microphone could not start.')); }
  };

  return (
    <div className="dictate">
      <button type="button" className={`btn sm ${on ? 'primary' : ''}`} onClick={on ? stop : start} title={t('Dictate with your voice')}>
        <Icon name="mic" size={14} /> {on ? t('Stop dictation') : (label || t('Dictate'))}
      </button>
      {on && <span className="tiny muted">{heard ? `… ${heard}` : t('Listening…')}</span>}
      {err && <span className="tiny err">{err}</span>}
    </div>
  );
}
