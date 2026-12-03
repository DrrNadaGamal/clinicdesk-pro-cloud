// Dictation helpers around the browser's own speech recognition (Web Speech API).
// Chrome and Edge have it; Firefox does not and Safari only partly. Nothing here is offline:
// in Chrome the audio goes to Google's speech service, which the UI says on screen.

export const speechSupported = () => typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

export const speechLang = (lang) => (lang === 'ar' ? 'ar-EG' : 'en-US');

// Append what was dictated to what is already written, without doubling spaces or punctuation.
export function appendText(base, spoken) {
  const a = String(base || '').trim();
  const b = String(spoken || '').trim();
  if (!b) return a;
  if (!a) return b;
  const joiner = /[.,;:!?،؛:]$/.test(a) ? ' ' : ', ';
  return `${a}${joiner}${b}`;
}

// One recogniser per start, so a stopped session can never write into a stale field.
export function createRecognizer(lang) {
  const Ctor = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!Ctor) return null;
  const r = new Ctor();
  r.lang = speechLang(lang);
  r.continuous = true;
  r.interimResults = true;
  return r;
}

export function resultsToText(event) {
  let finalText = ''; let interim = '';
  for (let i = event.resultIndex || 0; i < event.results.length; i += 1) {
    const res = event.results[i];
    const txt = res[0] ? res[0].transcript : '';
    if (res.isFinal) finalText += txt; else interim += txt;
  }
  return { finalText: finalText.trim(), interim: interim.trim() };
}
