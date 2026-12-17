// SMS and email senders. Each returns null when its settings are missing; the site then stays in
// preview behaviour for that channel and never reports a message as sent.
import { createHmac, randomBytes } from 'node:crypto';

type Sender = (to: string, text: string) => Promise<boolean>;
type MailSender = (to: string, subject: string, text: string) => Promise<boolean>;

export function smsSender(): Sender | null {
  const { SMS_PROVIDER, SOLAPI_API_KEY, SOLAPI_API_SECRET, SMS_SENDER, SMS_WEBHOOK_URL, SMS_WEBHOOK_TOKEN } = process.env;
  if (SMS_PROVIDER === 'solapi' && SOLAPI_API_KEY && SOLAPI_API_SECRET && SMS_SENDER) {
    return async (to, text) => {
      const date = new Date().toISOString();
      const salt = randomBytes(16).toString('hex');
      const signature = createHmac('sha256', SOLAPI_API_SECRET).update(date + salt).digest('hex');
      const res = await fetch('https://api.solapi.com/messages/v4/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `HMAC-SHA256 apiKey=${SOLAPI_API_KEY}, date=${date}, salt=${salt}, signature=${signature}`,
        },
        body: JSON.stringify({ message: { to, from: SMS_SENDER, text } }),
      }).catch(() => null);
      return !!res?.ok;
    };
  }
  // 알리고 (apis.aligo.in): ALIGO_API_KEY, ALIGO_USER_ID, SMS_SENDER (registered 발신번호). The server's
  // outgoing IP must be registered in 알리고 (Render: Connect › Outbound). ALIGO_TESTMODE=Y sends nothing (test).
  const { ALIGO_API_KEY, ALIGO_USER_ID, ALIGO_TESTMODE } = process.env;
  if (SMS_PROVIDER === 'aligo' && ALIGO_API_KEY && ALIGO_USER_ID && SMS_SENDER) {
    return async (to, text) => {
      // over 90 bytes (Korean/Chinese count 2) goes as LMS
      const bytes = [...text].reduce((n, ch) => n + (ch.charCodeAt(0) > 127 ? 2 : 1), 0);
      const form = new URLSearchParams({
        key: ALIGO_API_KEY, user_id: ALIGO_USER_ID, sender: SMS_SENDER.replace(/\D/g, ''),
        receiver: to.replace(/\D/g, ''), msg: text, msg_type: bytes > 90 ? 'LMS' : 'SMS',
        ...(bytes > 90 ? { title: '다문화행복센터' } : {}),
        ...(ALIGO_TESTMODE === 'Y' ? { testmode_yn: 'Y' } : {}),
      });
      const res = await fetch('https://apis.aligo.in/send/', { method: 'POST', body: form }).catch(() => null);
      if (!res?.ok) return false;
      const j = (await res.json().catch(() => null)) as { result_code?: number | string; message?: string } | null;
      if (!(Number(j?.result_code) > 0)) { console.warn('aligo send failed:', j?.result_code, j?.message); return false; }
      return true;
    };
  }
  if (SMS_PROVIDER === 'webhook' && SMS_WEBHOOK_URL) {
    return async (to, text) => {
      const res = await fetch(SMS_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(SMS_WEBHOOK_TOKEN ? { Authorization: `Bearer ${SMS_WEBHOOK_TOKEN}` } : {}) },
        body: JSON.stringify({ to, text }),
      }).catch(() => null);
      return !!res?.ok;
    };
  }
  return null;
}

export function emailSender(): MailSender | null {
  const { EMAIL_PROVIDER, RESEND_API_KEY, EMAIL_FROM } = process.env;
  if (EMAIL_PROVIDER === 'resend' && RESEND_API_KEY && EMAIL_FROM) {
    return async (to, subject, text) => {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${RESEND_API_KEY}` },
        body: JSON.stringify({ from: EMAIL_FROM, to, subject, text }),
      }).catch(() => null);
      return !!res?.ok;
    };
  }
  return null;
}
