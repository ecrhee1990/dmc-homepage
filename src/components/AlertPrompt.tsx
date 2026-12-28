import { useEffect, useState } from 'react';
import { useApp } from '../App';
import { pushSupport, setPush } from '../push';
import emblemUrl from '../assets/logo-emblem.webp';

// "Allow notifications?" card, like a phone app asks on first open. Phones only show their own permission
// window after a tap, so this card asks first and the 허용 button opens the phone's window.
// Shown to signed-in people whose phone has not been asked yet; "나중에" hides it for 7 days.
const KEY = 'dmc-alert-ask-later';

export default function AlertPrompt() {
  const { me, lang, t } = useApp();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!me || pushSupport() || Notification.permission !== 'default') return;
    let later = 0;
    try { later = Number(localStorage.getItem(KEY) || 0); } catch { /* ignore */ }
    if (Date.now() - later < 7 * 864e5) return;
    const h = setTimeout(() => setShow(true), 1500);
    return () => clearTimeout(h);
  }, [me]);
  if (!show || !me) return null;
  const staff = me.role !== 'member';
  const allow = async () => {
    setBusy(true); setMsg('');
    try {
      await setPush({ news: true }, lang);
      setShow(false);
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setMsg(t(code === 'denied' ? 'push.denied' : 'push.failed'));
    }
    setBusy(false);
  };
  const later = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ } setShow(false); };
  return (
    <div className="alert-ask-back" role="dialog" aria-modal="true" aria-labelledby="alert-ask-h">
      <div className="alert-ask">
        <img src={emblemUrl} alt="" width={64} height={60} />
        <h2 id="alert-ask-h">{t('push.askTitle')}</h2>
        <p>{staff ? '새 회원 가입, 프로그램 신청, 입금 확인이 생기면 이 휴대폰으로 바로 알려 드려요. 센터 공지와 새 프로그램 소식도 함께 와요.' : t('push.askBody')}</p>
        {msg && <p className="small" style={{ color: '#c0392b' }}>{msg}</p>}
        <button type="button" className="btn" disabled={busy} onClick={allow}>{t('push.askAllow')}</button>
        <button type="button" className="btn ghost" onClick={later}>{t('push.askLater')}</button>
      </div>
    </div>
  );
}
