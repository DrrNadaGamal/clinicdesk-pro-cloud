// WhatsApp Business Cloud API: the clinic's own number, with the token kept on this server, never in the browser.
// Nothing here pretends a message was sent: unless the clinic connected its own account AND CDP_WA_LIVE=1,
// a message is stored as "test mode" and the app says so.

export const TEMPLATES = {
  appointment_confirmation: {
    label: 'Appointment confirmation',
    params: ['patient', 'doctor', 'date', 'time'],
    en: (p) => `Hello ${p.patient}, your appointment with ${p.doctor} is confirmed for ${p.date} at ${p.time}.`,
    ar: (p) => `أهلاً ${p.patient}، تم تأكيد ميعادك مع ${p.doctor} يوم ${p.date} الساعة ${p.time}.`,
  },
  appointment_reminder: {
    label: 'Appointment reminder',
    params: ['patient', 'doctor', 'date', 'time'],
    en: (p) => `Reminder: ${p.patient}, your appointment with ${p.doctor} is on ${p.date} at ${p.time}.`,
    ar: (p) => `تذكير: ${p.patient}، ميعادك مع ${p.doctor} يوم ${p.date} الساعة ${p.time}.`,
  },
  invoice_due: {
    label: 'Invoice due',
    params: ['patient', 'amount', 'clinic'],
    en: (p) => `Hello ${p.patient}, ${p.amount} is due for your visit at ${p.clinic}.`,
    ar: (p) => `أهلاً ${p.patient}، مطلوب ${p.amount} عن زيارتك في ${p.clinic}.`,
  },
};

export const templateBody = (name, lang, params) => {
  const tpl = TEMPLATES[name];
  if (!tpl) return '';
  return (lang === 'ar' ? tpl.ar : tpl.en)(params || {});
};

// Meta wants the number in international form without a plus: an Egyptian 01x becomes 201x.
export const normalizePhone = (raw) => {
  const d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) return d.slice(2);
  if (d.startsWith('0')) return '20' + d.slice(1);
  return d;
};

export const waConfigured = (db, clinicId) => {
  const row = db.prepare('SELECT phone_number_id, waba_id, verify_token, token FROM wa_config WHERE clinic_id = ?').get(clinicId);
  return row || null;
};

export function saveWaConfig(db, clinicId, { phoneNumberId, wabaId, token, verifyToken }) {
  db.prepare(`INSERT INTO wa_config (clinic_id, phone_number_id, waba_id, verify_token, token, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (clinic_id) DO UPDATE SET phone_number_id = excluded.phone_number_id, waba_id = excluded.waba_id,
      verify_token = excluded.verify_token, token = excluded.token, updated_at = excluded.updated_at`)
    .run(clinicId, phoneNumberId, wabaId, verifyToken, token, Date.now());
}

export function dropWaConfig(db, clinicId) {
  db.prepare('DELETE FROM wa_config WHERE clinic_id = ?').run(clinicId);
}

export function addMessage(db, clinicId, m) {
  db.prepare(`INSERT INTO wa_messages (id, clinic_id, to_phone, template, lang, body, status, wa_id, error, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(m.id, clinicId, m.to, m.template, m.lang, m.body, m.status, m.waId || null, m.error || null, m.at || Date.now(), m.at || Date.now());
  return m.id;
}

export function setStatus(db, { waId, status, error }) {
  const row = db.prepare('SELECT id FROM wa_messages WHERE wa_id = ?').get(waId);
  if (!row) return false;
  db.prepare('UPDATE wa_messages SET status = ?, error = COALESCE(?, error), updated_at = ? WHERE id = ?').run(status, error || null, Date.now(), row.id);
  return true;
}

export const clinicByPhoneNumberId = (db, phoneNumberId) =>
  (db.prepare('SELECT clinic_id FROM wa_config WHERE phone_number_id = ?').get(phoneNumberId) || {}).clinic_id || null;

// The real call to Meta. Only used when the clinic connected an account and the server runs with CDP_WA_LIVE=1.
export async function callGraph(cfg, { to, template, lang, params }) {
  const code = lang === 'ar' ? 'ar' : 'en_US';
  const body = {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: { name: template, language: { code }, components: [{ type: 'body', parameters: TEMPLATES[template].params.map((k) => ({ type: 'text', text: String((params || {})[k] ?? '') })) }] },
  };
  const res = await fetch(`https://graph.facebook.com/v21.0/${cfg.phone_number_id}/messages`, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + cfg.token, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error && data.error.message) || 'graph_error');
  return (data.messages && data.messages[0] && data.messages[0].id) || '';
}
