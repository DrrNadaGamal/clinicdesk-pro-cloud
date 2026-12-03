import { useEffect, useRef, useState } from 'react';
import { useData, save, putBlob, getBlob, downloadBlob, uploadBlob, FILE_MAX, softDelete, can, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Empty } from '../ui.jsx';
import { today, uid } from '../util.js';

// Shrink big phone/scanner photos before storing so the browser database stays small.
async function shrink(file, max = 1800) {
  if (!file.type.startsWith('image/')) return { blob: file, thumb: null };
  const bmp = await createImageBitmap(file); const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  const t = document.createElement('canvas'); t.width = 240; t.height = Math.round((240 * c.height) / c.width); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
  return { blob, thumb: t.toDataURL('image/jpeg', 0.7) };
}

function Viewer({ att, onClose }) {
  const { t } = useT(); const [url, setUrl] = useState(null); const [fetching, setFetching] = useState(!!att.cloud);
  const [f, setF] = useState({ b: 100, c: 100, inv: false, z: 1 });
  useEffect(() => {
    let u, gone = false;
    (async () => {
      let b = await getBlob(att.id);
      if (!b && att.cloud) { setFetching(true); b = await downloadBlob(att.id).catch(() => null); }
      if (gone) return;
      setFetching(false);
      if (b) { u = URL.createObjectURL(b); setUrl(u); }
    })();
    return () => { gone = true; u && URL.revokeObjectURL(u); };
  }, [att.id, att.cloud]);
  const isPdf = att.mime === 'application/pdf';
  return (
    <Modal title={att.title} onClose={onClose} wide>
      {!url ? <Empty>{fetching ? t('Fetching the file from the clinic server…') : t('This file is not on this device.')}</Empty> : isPdf ? <a className="btn primary" href={url} target="_blank" rel="noreferrer">{t('Open PDF')}</a> : (
        <>
          <div className="viewer-tools">
            <label>{t('Brightness')}<input type="range" min="40" max="220" value={f.b} onChange={(e) => setF({ ...f, b: +e.target.value })} /></label>
            <label>{t('Contrast')}<input type="range" min="40" max="260" value={f.c} onChange={(e) => setF({ ...f, c: +e.target.value })} /></label>
            <label>{t('Zoom')}<input type="range" min="1" max="3" step="0.1" value={f.z} onChange={(e) => setF({ ...f, z: +e.target.value })} /></label>
            <button className={`btn sm ${f.inv ? 'primary' : ''}`} onClick={() => setF({ ...f, inv: !f.inv })}>{t('Invert')}</button>
            <button className="btn sm" onClick={() => setF({ b: 100, c: 100, inv: false, z: 1 })}>{t('Reset')}</button>
          </div>
          <div className="viewer"><img src={url} alt={att.title} style={{ filter: `brightness(${f.b}%) contrast(${f.c}%) invert(${f.inv ? 1 : 0})`, transform: `scale(${f.z})` }} /></div>
        </>
      )}
    </Modal>
  );
}

export default function FilesTab({ patient }) {
  const d = useData(); const { t, date } = useT(); const ref = useRef();
  const list = d.attachments.filter((a) => a.patientId === patient.id && !a.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const [view, setView] = useState(null); const [busy, setBusy] = useState(false); const [kind, setKind] = useState('xray'); const [title, setTitle] = useState(''); const [err, setErr] = useState('');
  const edit = can('clinical.edit');
  const onFile = async (e) => {
    const files = [...e.target.files]; if (!files.length) return; setBusy(true); setErr('');
    try {
      for (const file of files) {
        if (file.size > 25 * 1024 * 1024) { setErr(t('File is larger than 25 MB.')); continue; }
        const { blob, thumb } = await shrink(file); const id = uid('f');
        await putBlob(id, blob);
        // Small enough for the clinic server: every device gets it. Bigger files stay on this device.
        let cloud = false;
        if (blob.size <= FILE_MAX) { try { cloud = await uploadBlob(id, blob); } catch { cloud = false; } }
        await save('attachments', { id, patientId: patient.id, kind, title: title || file.name.replace(/\.[^.]+$/, ''), date: today(), mime: blob.type || file.type, thumb, size: blob.size, cloud, by: d.session.name });
        log('file uploaded', 'attachment', `${patient.name}: ${title || file.name}`);
      }
      setTitle('');
    } catch (x) { setErr(t('Could not read this file.')); }
    setBusy(false); e.target.value = '';
  };
  const KIND = { xray: 'X-ray', photo: 'Photo', report: 'Lab / report' };
  return (
    <div>
      {edit && (
        <div className="upload card">
          <div className="row-gap">
            <label className="field"><span>{t('Type')}</span><select value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select></label>
            <label className="field grow"><span>{t('Title (optional)')}</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('e.g. Panoramic X-ray')} /></label>
            <button className="btn primary" disabled={busy} onClick={() => ref.current.click()}><Icon name="upload" size={16} /> {busy ? t('Saving…') : t('Add photo or X-ray')}</button>
            <input ref={ref} type="file" accept="image/*,application/pdf" multiple hidden onChange={onFile} />
          </div>
          <p className="tiny muted">{t('Images are resized, then saved on the clinic server so every device can open them. Files over 4 MB stay on the device they were added from.')}</p>
          {err && <p className="err">{err}</p>}
        </div>
      )}
      {list.length === 0 ? <Empty>{t('No files yet.')}</Empty> : (
        <div className="thumbs">
          {list.map((a) => (
            <figure key={a.id} className="thumb" onClick={() => setView(a)}>
              {a.thumb ? <img src={a.thumb} alt={a.title} /> : <div className="pdf">PDF</div>}
              <figcaption><b>{a.title}</b><small>{t(KIND[a.kind] || a.kind)} · {date(a.date)}{a.cloud ? ' · ' + t('on the server') : ' · ' + t('this device')}</small></figcaption>
              {edit && <button className="del" title={t('Move to recycle bin')} onClick={(e) => { e.stopPropagation(); softDelete('attachments', a, `${patient.name}: ${a.title}`); }}><Icon name="trash" size={14} /></button>}
            </figure>
          ))}
        </div>
      )}
      {view && <Viewer att={view} onClose={() => setView(null)} />}
    </div>
  );
}
