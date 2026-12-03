import { useEffect } from 'react';
import { useT } from './i18n.jsx';
import qrcode from 'qrcode-generator';

// Real QR code (qrcode-generator, MIT), drawn as SVG. It encodes plain text; nothing leaves the device.
export function QR({ text, size = 150, label }) {
  const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let p = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c + 4} ${r + 4}h1v1h-1z`;
  return <svg className="qr" role="img" aria-label={label || text} width={size} height={size} viewBox={`0 0 ${n + 8} ${n + 8}`} shapeRendering="crispEdges"><rect width={n + 8} height={n + 8} fill="#fff" /><path d={p} fill="#0b1f3a" /></svg>;
}

export function Icon({ name, size = 18 }) {
  const P = {
    home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
    users: 'M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21v-1a6 6 0 0116 0v1',
    cal: 'M4 7h16v13H4zM4 11h16M8 3v4M16 3v4',
    wallet: 'M3 7h18v13H3zM3 7l3-4h12l3 4M16 14h2',
    bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 20a2 2 0 004 0',
    mic: 'M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3M8 21h8',
    shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    log: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5',
    tv: 'M3 5h18v12H3zM8 21h8M12 17v4',
    gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19 12a7 7 0 00-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 00-2-1.2L14 3h-4l-.6 2.7a7 7 0 00-2 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 000 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 002 1.2L10 21h4l.6-2.7a7 7 0 002-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z',
    plus: 'M12 5v14M5 12h14',
    x: 'M6 6l12 12M18 6L6 18',
    print: 'M7 9V3h10v6M6 18H4v-8h16v8h-2M7 14h10v7H7z',
    upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
    tooth: 'M7 3c-3 0-4 3-3 6 1 3 1 6 2 10 .4 2 2 2 2.5 0L9.5 15c.4-1.3 4.6-1.3 5 0l1 4c.5 2 2.1 2 2.5 0 1-4 1-7 2-10 1-3 0-6-3-6-2 0-3 1-5 1s-3-1-5-1z',
    wifi: 'M2 9a15 15 0 0120 0M5 13a10 10 0 0114 0M8.5 16.5a5 5 0 017 0M12 20h.01',
    send: 'M4 12l16-8-6 17-3-7z',
    check: 'M5 12l5 5 9-10',
    chart: 'M4 20V4M4 20h16M8 16v-4M13 16V8M18 16v-6',
    out: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
    link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
    img: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M9 9h.01',
    clock: 'M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z',
    globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  };
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name] || P.home} /></svg>;
}

export function Modal({ title, onClose, children, wide, foot }) {
  useEffect(() => { const f = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <div className="m-head"><h3>{title}</h3><button className="x" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        <div className="m-body">{children}</div>
        {foot && <div className="m-foot">{foot}</div>}
      </div>
    </div>
  );
}

const STATUS_COLOR = { scheduled: 'info', checked_in: 'warn', in_progress: 'primary', completed: 'ok', cancelled: 'muted', no_show: 'danger', pending: 'accent', declined: 'muted', paid: 'ok', partial: 'warn', unpaid: 'danger', overdue: 'danger', due: 'warn', ordered: 'warn', collected: 'info', resulted: 'ok', high: 'danger', low: 'warn', normal: 'ok', lowstock: 'danger', expiring: 'warn', expired: 'danger', instock: 'ok' };
export function Badge({ status, label }) {
  const { t } = useT();
  const L = { scheduled: 'Scheduled', checked_in: 'Waiting', in_progress: 'With doctor', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show', pending: 'Needs confirmation', declined: 'Declined', paid: 'Paid', partial: 'Partly paid', unpaid: 'Unpaid', overdue: 'Overdue', due: 'Due' };
  return <span className={`badge ${STATUS_COLOR[status] || 'muted'}`}>{label || t(L[status] || status)}</span>;
}
export const Avatar = ({ name }) => <span className="avatar">{(name || '?').replace(/^(Dr\.|د\.)\s*/, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>;
export const Empty = ({ children }) => <div className="empty">{children}</div>;
export const Field = ({ label, children, span }) => <label className={`field ${span ? 'span' : ''}`}><span>{label}</span>{children}</label>;

export function Bars({ data, series, height = 190, fmt = (v) => v }) {
  const W = 640, H = height, P = { l: 52, r: 10, t: 12, b: 24 };
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => d[s.key] || 0)));
  const bw = (W - P.l - P.r) / data.length; const gw = bw * 0.78; const sw = gw / series.length;
  const y = (v) => P.t + (1 - v / max) * (H - P.t - P.b);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" className="chart" direction="ltr">
      {[0, 0.5, 1].map((f) => <g key={f}><line x1={P.l} x2={W - P.r} y1={y(max * f)} y2={y(max * f)} stroke="#e6edf1" /><text x={P.l - 6} y={y(max * f) + 4} fontSize="10" fill="#8aa0ad" textAnchor="end">{fmt(Math.round(max * f))}</text></g>)}
      {data.map((d, i) => (
        <g key={i}>
          {series.map((s, j) => <rect key={s.key} x={P.l + i * bw + (bw - gw) / 2 + j * sw} y={y(d[s.key] || 0)} width={sw - 2} height={Math.max(1, y(0) - y(d[s.key] || 0))} rx="3" fill={s.color} />)}
          <text x={P.l + i * bw + bw / 2} y={H - 7} fontSize="10" fill="#8aa0ad" textAnchor="middle">{d.label}</text>
        </g>
      ))}
    </svg>
  );
}
export function Line({ points, height = 150, unit = '', color = '#0e7c7b' }) {
  if (points.length < 2) return <Empty>-</Empty>;
  const W = 520, H = height, P = { l: 62, r: 12, t: 14, b: 22 };
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys) * 1.1, y0 = Math.min(...ys) * 0.9;
  const X = (v) => P.l + ((v - x0) / (x1 - x0 || 1)) * (W - P.l - P.r), Y = (v) => P.t + (1 - (v - y0) / (y1 - y0 || 1)) * (H - P.t - P.b);
  const small = y1 - y0 < 5; // sub-unit scales (e.g. ABI 0.6-1.0) need decimals, not rounding
  const fmtY = (v) => (small ? Math.round(v * 100) / 100 : Math.round(v));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="chart" direction="ltr">
      {[y0, (y0 + y1) / 2, y1].map((v, i) => <g key={i}><line x1={P.l} x2={W - P.r} y1={Y(v)} y2={Y(v)} stroke="#e6edf1" /><text x={P.l - 6} y={Y(v) + 4} fontSize="10" fill="#8aa0ad" textAnchor="end">{fmtY(v)}{unit}</text></g>)}
      <polyline fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" points={points.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')} />
      {points.map((p, i) => <g key={i}><circle cx={X(p.x)} cy={Y(p.y)} r="3.6" fill="#fff" stroke={color} strokeWidth="2" />{(points.length < 6 || i % 2 === 0) && <text x={X(p.x)} y={H - 6} fontSize="9" fill="#8aa0ad" textAnchor="middle">{p.label}</text>}</g>)}
    </svg>
  );
}
