import { useEffect, useRef, useState } from 'react';
import { useApp } from '../App';

// "Install as app" card. Chrome/Edge (Android, PC) give a one-tap install button; every other phone
// browser gets the steps for that browser. Hidden inside the installed app and for 30 days once closed;
// the footer link brings it back.
interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

const KEY = 'dmc-install-closed';
let deferred: InstallEvent | null = null;
let forced = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

/** Footer link: show the card again (even after it was closed) and scroll to it. */
export function showInstallCard() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  forced = true;
  notify();
  setTimeout(() => document.querySelector('.install')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
}

type Kind = 'prompt' | 'ios' | 'inapp' | 'samsung' | 'android' | 'desktop';
const ua = () => navigator.userAgent;
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
function kind(): Kind {
  if (deferred) return 'prompt';
  const u = ua();
  if (/KAKAOTALK|NAVER\(inapp|MicroMessenger|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|everytimeApp|BAND\//i.test(u)) return 'inapp';
  if (/iphone|ipad|ipod/i.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/SamsungBrowser/i.test(u)) return 'samsung';
  if (/android/i.test(u)) return 'android';
  return 'desktop';
}
const closedRecently = () => {
  try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < 30 * 86400_000; } catch { return false; }
};

const Share = ({ label }: { label: string }) => (
  <svg className="ios-share" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={label}><path d="M12 3v12" /><path d="M8 7l4-4 4 4" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" /></svg>
);

export default function InstallApp({ top = false }: { top?: boolean }) {
  const { t } = useApp();
  const [, bump] = useState(0);
  const [closed, setClosed] = useState(closedRecently);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const f = () => { if (forced) setClosed(false); bump((n) => n + 1); };
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  if (closed || isStandalone()) return null;
  const k = kind();
  // On a PC without an install button there is nothing to do here; the footer link still explains it.
  if (k === 'desktop' && !forced) return null;
  const close = () => {
    try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ }
    forced = false;
    setClosed(true);
  };
  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    if (outcome === 'accepted') setClosed(true);
    else bump((n) => n + 1);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.href); setCopied(true); } catch { /* ignore */ }
  };
  return (
    <aside ref={ref} className={`install no-print${top ? ' top-card' : ''}`} aria-label={t('app.title')}>
      <img src="/icons/icon-192.png" alt="" width={48} height={48} />
      <div className="install-text">
        <b>{t('app.title')}</b>
        {k === 'prompt' && <span>{t('app.desc')}</span>}
        {k === 'ios' && <span>{t('app.ios1')} <Share label={t('app.share')} /> {t('app.ios2')}</span>}
        {k === 'samsung' && <span>{t('app.samsung')}</span>}
        {k === 'android' && <span>{t('app.android')}</span>}
        {k === 'desktop' && <span>{t('app.desktop')}</span>}
        {k === 'inapp' && (
          <span>
            {t('app.inapp')}{' '}
            <button className="linklike" onClick={copy}>{copied ? t('app.copied') : t('app.copy')}</button>
          </span>
        )}
      </div>
      {k === 'prompt' && <button className="btn" onClick={install}>{t('app.install')}</button>}
      <button className="install-x" onClick={close} aria-label={t('nav.close')}>×</button>
    </aside>
  );
}
