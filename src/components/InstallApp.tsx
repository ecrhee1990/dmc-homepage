import { useEffect, useState } from 'react';
import { useApp } from '../App';

// "Install as app" card: Android/PC Chrome get a one-tap install; iPhone/iPad Safari get the two steps
// (Share, then Add to Home Screen). Hidden inside the installed app and once closed.
interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

const KEY = 'dmc-install-closed';
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    listeners.forEach((f) => f());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    listeners.forEach((f) => f());
  });
}

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const closedRecently = () => {
  try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < 30 * 86400_000; } catch { return false; }
};

export default function InstallApp() {
  const { t } = useApp();
  const [, bump] = useState(0);
  const [closed, setClosed] = useState(closedRecently);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  if (closed || standalone()) return null;
  const ios = isIos() && !deferred;
  if (!deferred && !ios) return null;
  const close = () => {
    try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ }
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
  return (
    <aside className="install no-print" aria-label={t('app.title')}>
      <img src="/icons/icon-192.png" alt="" width={48} height={48} />
      <div className="install-text">
        <b>{t('app.title')}</b>
        {ios ? (
          <span>
            {t('app.ios1')}{' '}
            <svg className="ios-share" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={t('app.share')}><path d="M12 3v12" /><path d="M8 7l4-4 4 4" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" /></svg>{' '}
            {t('app.ios2')}
          </span>
        ) : (
          <span>{t('app.desc')}</span>
        )}
      </div>
      {!ios && <button className="btn" onClick={install}>{t('app.install')}</button>}
      <button className="install-x" onClick={close} aria-label={t('nav.close')}>×</button>
    </aside>
  );
}
