// Run the cloud API locally against a Supabase project: SUPABASE_URL, SUPABASE_SERVICE_KEY in the environment.
import { createServer } from 'node:http';
import { makeDb } from './rest.js';
import { createApp } from './app.js';
import { makeStorage } from './storage.js';
const app = createApp(makeDb({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_KEY }), { allowSignup: process.env.CDP_ALLOW_SIGNUP === '1', publicClinic: process.env.CDP_PUBLIC_CLINIC || '', storage: makeStorage({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_KEY }) });
createServer(app).listen(Number(process.env.PORT || 8791), () => console.log('cloud api on', process.env.PORT || 8791));
