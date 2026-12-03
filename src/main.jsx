import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import { LangProvider } from './i18n.jsx';
import { boot } from './store.js';
import { seed } from './seed.js';
import './styles.css';

boot(seed).then(() => {
  createRoot(document.getElementById('root')).render(<LangProvider><HashRouter><App /></HashRouter></LangProvider>);
}).catch((e) => { document.getElementById('root').textContent = 'Could not open local database: ' + e.message; });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
