import { makeDb } from '../cloud/rest.js';
import { makeStorage } from '../cloud/storage.js';
import { createApp } from '../cloud/app.js';

let app;
export default async function handler(req, res) {
  if (!app) {
    app = createApp(makeDb({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_KEY }), {
      allowOrigin: process.env.CDP_ORIGIN || '*',
      allowSignup: process.env.CDP_ALLOW_SIGNUP === '1',
      publicClinic: process.env.CDP_PUBLIC_CLINIC || '',
      storage: makeStorage({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_KEY }),
    });
  }
  return app(req, res);
}
