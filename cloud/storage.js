// Supabase Storage client for patient files (photos, X-rays, lab PDFs).
// The service key stays on the server: the browser never sees a storage credential.
const BUCKET = 'cdp-files';
export const MAX_FILE = 4_000_000; // the serverless function caps a request body at 4.5 MB

export function makeStorage({ url, key }) {
  const base = String(url).replace(/\/+$/, '') + '/storage/v1/object/' + BUCKET;
  const H = { apikey: key, authorization: 'Bearer ' + key };
  return {
    async put(path, bytes, mime) {
      const res = await fetch(base + '/' + path, {
        method: 'POST',
        headers: { ...H, 'content-type': mime || 'application/octet-stream', 'x-upsert': 'true' },
        body: bytes,
      });
      if (!res.ok) { const e = new Error('storage_' + res.status + ': ' + (await res.text()).slice(0, 200)); e.status = res.status; throw e; }
      return true;
    },
    async get(path) {
      const res = await fetch(base + '/' + path, { headers: H });
      if (res.status === 400 || res.status === 404) return null;
      if (!res.ok) throw new Error('storage_' + res.status);
      return { bytes: Buffer.from(await res.arrayBuffer()), mime: res.headers.get('content-type') || 'application/octet-stream' };
    },
    async remove(path) {
      const res = await fetch(base + '/' + path, { method: 'DELETE', headers: H });
      return res.ok;
    },
  };
}
