// Tiny PostgREST client for the Supabase project. Uses the service role key, which never leaves the server.
export function makeDb({ url, key }) {
  const base = String(url).replace(/\/+$/, '') + '/rest/v1';
  const H = { apikey: key, authorization: 'Bearer ' + key, 'content-type': 'application/json' };
  const call = async (path, { method = 'GET', body, prefer } = {}) => {
    const res = await fetch(base + path, { method, headers: { ...H, ...(prefer ? { prefer } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    if (!res.ok) { const e = new Error('db_' + res.status + ': ' + text.slice(0, 300)); e.status = res.status; throw e; }
    return text ? JSON.parse(text) : null;
  };
  const q = (o) => Object.entries(o).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
  return {
    select: (table, params) => call('/' + table + '?' + q(params)),
    insert: (table, row) => call('/' + table, { method: 'POST', body: row, prefer: 'return=minimal' }),
    upsert: (table, row) => call('/' + table, { method: 'POST', body: row, prefer: 'return=minimal,resolution=merge-duplicates' }),
    remove: (table, params) => call('/' + table + '?' + q(params), { method: 'DELETE', prefer: 'return=minimal' }),
    rpc: (fn, args) => call('/rpc/' + fn, { method: 'POST', body: args }),
  };
}
