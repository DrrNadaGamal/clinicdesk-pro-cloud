import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Emits precache.json (list of built files) so the service worker can cache the whole app for offline use.
const precache = () => ({
  name: 'precache-manifest',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).map((f) => '/' + f);
    this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(['/', ...files]) });
  },
});

export default defineConfig({ plugins: [react(), precache()], build: { outDir: 'dist' } });
