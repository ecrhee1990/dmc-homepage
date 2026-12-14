import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// On phones, wordy tables stack; label each cell with its column heading.
new MutationObserver(() => {
  for (const c of document.querySelectorAll<HTMLTableCellElement>('.stack td:not([data-l])')) {
    let i = 0;
    let p: Element | null = c;
    while ((p = p.previousElementSibling)) i += (p as HTMLTableCellElement).colSpan;
    c.dataset.l = c.closest('table')?.rows[0]?.cells[i]?.textContent ?? '';
  }
}).observe(document.body, { childList: true, subtree: true });

// App mode: lets phones install the homepage (home-screen icon) and shows a page when offline.
if (!__ARTIFACT__ && import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
}

// New version check: when the app comes back to the screen (or every 10 minutes), reload if a new build is live.
// Installed phone apps otherwise keep showing the old screens until they are fully closed.
if (!__ARTIFACT__ && import.meta.env.PROD) {
  const mine = (document.querySelector('script[type="module"][src*="/assets/index-"]') as HTMLScriptElement | null)?.getAttribute('src')?.replace(/^\//, '') ?? '';
  let last = 0;
  const check = async () => {
    if (!mine || Date.now() - last < 60_000) return;
    last = Date.now();
    try {
      const r = await fetch('/api/build', { cache: 'no-store' }).then((x) => x.json());
      // Do not interrupt typing: only reload when no form field has focus.
      const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (r.build && r.build !== mine && !typing) location.reload();
    } catch { /* offline: try later */ }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  window.addEventListener('focus', check);
  setInterval(check, 10 * 60_000);
}
