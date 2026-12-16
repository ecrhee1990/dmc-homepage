import { useState } from 'react';
import { useApp } from '../App';

// Share a page: the phone's share sheet (KakaoTalk, WeChat, 문자…) when the browser has one,
// otherwise copy the link. Inside the WeChat / KakaoTalk in-app browser, point to their own menu.
export default function ShareButtons({ title, text }: { title: string; text?: string }) {
  const { t } = useApp();
  const [msg, setMsg] = useState('');
  const url = typeof location !== 'undefined' ? location.origin + location.pathname : '';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const inWechat = /MicroMessenger/i.test(ua);
  const inKakao = /KAKAOTALK/i.test(ua);
  const canShare = typeof navigator !== 'undefined' && !!navigator.share && !inWechat;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } finally { ta.remove(); }
    }
    setMsg(t('share.copied'));
  };
  const share = async () => {
    try {
      await navigator.share({ title, text, url });
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') copy();
    }
  };
  return (
    <div className="share">
      {canShare && <button type="button" className="btn ghost" onClick={share}>📤 {t('share.btn')}</button>}
      <button type="button" className="btn ghost" onClick={copy}>🔗 {t('share.copy')}</button>
      {inWechat && <p className="muted small">{t('share.wechatTip')}</p>}
      {inKakao && !canShare && <p className="muted small">{t('share.kakaoTip')}</p>}
      {msg && <p className="small share-msg" role="status">{msg}</p>}
    </div>
  );
}
