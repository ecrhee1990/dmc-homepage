// Push notifications for this browser or installed app (Web Push).
import { call } from './api';

export type PushState = 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';
export interface PushPrefs { news: boolean; staff: boolean }

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function pushSupport(): PushState | null {
  if (isIos() && !standalone()) return 'ios-install'; // iPhone: only the app added to the home screen can get notifications
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return null;
}

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration();
  return existing ?? navigator.serviceWorker.register('/sw.js');
}

export async function currentPrefs(): Promise<PushPrefs | null> {
  if (pushSupport()) return null;
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return null;
  return call<PushPrefs | null>('pushStatus', { endpoint: sub.endpoint });
}

const b64ToBytes = (s: string) => {
  const raw = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
};

/** Ask permission (first time), subscribe, and save which notices this device wants. */
export async function setPush(prefs: Partial<PushPrefs>, lang: 'ko' | 'zh'): Promise<PushPrefs> {
  const blocked = pushSupport();
  if (blocked) throw new Error(blocked);
  // Ask first, while the tap is still "fresh": iPhone ignores a permission request made after other waits.
  if (Notification.permission === 'default' && (await Notification.requestPermission()) !== 'granted') throw new Error('denied');
  const reg = await registration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    if (Notification.permission !== 'granted') throw new Error('denied');
    const { key } = await call<{ key: string | null }>('pushKey');
    if (!key) throw new Error('unsupported');
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
  }
  const j = sub.toJSON();
  const r = await call<PushPrefs>('pushSubscribe', { endpoint: j.endpoint, keys: j.keys, lang, ...prefs });
  if (!r.news && !r.staff) { await call('pushUnsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
  return r;
}
