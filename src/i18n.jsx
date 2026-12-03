import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { AR } from './ar.js';
import { money as m, fmtDate as fd, fmtDay as fy, fmtTs as ft } from './util.js';

const Ctx = createContext(null);
export function LangProvider({ children }) {
  const [lang, setLangS] = useState(() => localStorage.getItem('cdp-lang') || ((navigator.language || '').startsWith('ar') ? 'ar' : 'en'));
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; localStorage.setItem('cdp-lang', lang); }, [lang]);
  const t = useCallback((k, vars) => {
    let s = lang === 'ar' ? (AR[k] ?? k) : k;
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.replaceAll(`{${a}}`, b);
    return s;
  }, [lang]);
  const v = { lang, t, dir: lang === 'ar' ? 'rtl' : 'ltr', setLang: setLangS, money: (x) => m(x, lang), date: (x) => fd(x, lang), day: (x) => fy(x, lang), ts: (x) => ft(x, lang),
    pick: (o, key) => (lang === 'ar' && o[key + 'Ar'] ? o[key + 'Ar'] : o[key]) };
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export const useT = () => useContext(Ctx);
