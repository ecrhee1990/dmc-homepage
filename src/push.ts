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

const deviceLabel = () => {
  const ua = navigator.userAgent;
  const os = /android/i.test(ua) ? (/samsung/i.test(ua) ? '갤럭시' : '안드로이드') : isIos() ? '아이폰' : /mac/i.test(ua) ? '맥' : /windows/i.test(ua) ? '윈도우 PC' : '기기';
  const app = standalone() ? '앱' : /samsungbrowser/i.test(ua) ? '삼성 인터넷' : /edg\//i.test(ua) ? '엣지' : /chrome/i.test(ua) ? '크롬' : /safari/i.test(ua) ? '사파리' : '브라우저';
  return `${os} · ${app}`;
};
const WANT = 'dmc-push-want';
const wanted = (): Partial<PushPrefs> => { try { return JSON.parse(localStorage.getItem(WANT) || '{}'); } catch { return {}; } };

/** Called when the site opens: if this device had alerts on, make sure the server still has its current push address.
 *  Phones sometimes renew that address (or the server dropped an expired one), and then alerts silently stop. */
export async function syncPush(lang: 'ko' | 'zh', isStaff: boolean) {
  const w = wanted();
  if ((!w.news && !w.staff) || pushSupport() || Notification.permission !== 'granted') return;
  // Never send staff: false here, so the server's default (staff devices get staff alerts) still applies.
  await setPush({ news: !!w.news, ...(w.staff && isStaff ? { staff: true } : {}) }, lang).catch(() => undefined);
}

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
  const r = await call<PushPrefs>('pushSubscribe', { endpoint: j.endpoint, keys: j.keys, lang, device: deviceLabel(), ...prefs });
  try { localStorage.setItem(WANT, JSON.stringify({ news: r.news, staff: r.staff })); } catch { /* private mode */ }
  if (!r.news && !r.staff) { await call('pushUnsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
  return r;
}
