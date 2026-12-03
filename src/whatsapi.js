// WhatsApp Business Cloud API, from the app's side. The token lives on the clinic server, never in this browser.
import { api, readCloud } from './sync.js';

const cfg = () => readCloud();
export const waReady = () => !!(cfg() && cfg().token);
const call = (path, opt = {}) => {
  const c = cfg();
  if (!c || !c.token) throw new Error('not_connected');
  return api(c.url, path, { ...opt, token: c.token });
};

export const waGetConfig = () => call('/api/wa/config');
export const waSaveConfig = (body) => call('/api/wa/config', { method: 'POST', body });
export const waDisconnect = () => call('/api/wa/config', { method: 'DELETE' });
export const waSend = (body) => call('/api/wa/send', { method: 'POST', body });
export const waMessages = () => call('/api/wa/messages');

// The three templates the server knows how to fill. Meta approves them once per clinic number.
export const WA_TEMPLATES = {
  appointment_confirmation: { label: 'Appointment confirmation', params: ['patient', 'doctor', 'date', 'time'] },
  appointment_reminder: { label: 'Appointment reminder', params: ['patient', 'doctor', 'date', 'time'] },
  invoice_due: { label: 'Invoice due', params: ['patient', 'amount', 'clinic'] },
};

export const toIntl = (raw) => {
  const d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) return d.slice(2);
  if (d.startsWith('0')) return '20' + d.slice(1);
  return d;
};

// The statuses the server can return, and what each one honestly means.
export const WA_STATUS = {
  test_mode: { tone: 'warn', text: 'Recorded only: the server is not in live mode, so nothing was sent to WhatsApp.' },
  sent: { tone: 'ok', text: 'Accepted by WhatsApp.' },
  delivered: { tone: 'ok', text: 'Delivered to the phone.' },
  read: { tone: 'ok', text: 'Read by the patient.' },
  failed: { tone: 'bad', text: 'WhatsApp refused it.' },
  received: { tone: 'ok', text: 'Message from the patient.' },
};
