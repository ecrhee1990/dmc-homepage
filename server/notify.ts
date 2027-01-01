// SMS and email senders. Each returns null when its settings are missing; the site then stays in
// preview behaviour for that channel and never reports a message as sent.
import { createHmac, randomBytes } from 'node:crypto';

/** Optional collector: the provider's message ids and error texts for one campaign. */
export type SmsInfo = { ids: string[]; errors: string[] };
type Sender = (to: string, text: string, info?: SmsInfo) => Promise<boolean>;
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
    return async (to, text, info) => {
      // over 90 bytes (Korean/Chinese count 2) goes as LMS
      const bytes = [...text].reduce((n, ch) => n + (ch.charCodeAt(0) > 127 ? 2 : 1), 0);
      const form = new URLSearchParams({
        key: ALIGO_API_KEY, user_id: ALIGO_USER_ID, sender: SMS_SENDER.replace(/\D/g, ''),
        receiver: to.replace(/\D/g, ''), msg: text, msg_type: bytes > 90 ? 'LMS' : 'SMS',
        ...(bytes > 90 ? { title: '다문화행복센터' } : {}),
        ...(ALIGO_TESTMODE === 'Y' ? { testmode_yn: 'Y' } : {}),
      });
      const res = await fetch('https://apis.aligo.in/send/', { method: 'POST', body: form }).catch(() => null);
      if (!res?.ok) { info?.errors.push(`알리고 연결 실패${res ? ` (HTTP ${res.status})` : ''}`); return false; }
      const j = (await res.json().catch(() => null)) as { result_code?: number | string; message?: string; msg_id?: string | number; error_cnt?: number | string } | null;
      if (!(Number(j?.result_code) > 0) || Number(j?.error_cnt) > 0) {
        console.warn('aligo send failed:', j?.result_code, j?.message);
        info?.errors.push(`알리고: ${j?.message ?? '알 수 없는 오류'}${j?.result_code != null ? ` (${j.result_code})` : ''}`);
        return false;
      }
      if (j?.msg_id != null) info?.ids.push(String(j.msg_id));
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

/** 알리고 account check for admin: test mode, remaining counts. null when 알리고 is not the provider. */
export async function aligoStatus(): Promise<{ provider: 'aligo'; testmode: boolean; sms?: number; lms?: number; error?: string } | null> {
  const { SMS_PROVIDER, ALIGO_API_KEY, ALIGO_USER_ID, ALIGO_TESTMODE } = process.env;
  if (SMS_PROVIDER !== 'aligo' || !ALIGO_API_KEY || !ALIGO_USER_ID) return null;
  const testmode = ALIGO_TESTMODE === 'Y';
  const res = await fetch('https://apis.aligo.in/remain/', { method: 'POST', body: new URLSearchParams({ key: ALIGO_API_KEY, user_id: ALIGO_USER_ID }) }).catch(() => null);
  if (!res?.ok) return { provider: 'aligo', testmode, error: '알리고에 연결하지 못했어요' };
  const j = (await res.json().catch(() => null)) as { result_code?: number | string; message?: string; SMS_CNT?: number | string; LMS_CNT?: number | string } | null;
  if (!(Number(j?.result_code) > 0)) return { provider: 'aligo', testmode, error: `알리고: ${j?.message ?? '알 수 없는 오류'}` };
  return { provider: 'aligo', testmode, sms: Number(j?.SMS_CNT ?? 0), lms: Number(j?.LMS_CNT ?? 0) };
}

/** Delivery state per receiver for 알리고 message ids, counted by state text (e.g. 발송완료, 실패 사유). */
export async function aligoDelivery(ids: string[]): Promise<{ states: Record<string, number>; error?: string }> {
  const { ALIGO_API_KEY, ALIGO_USER_ID } = process.env;
  const states: Record<string, number> = {};
  if (!ALIGO_API_KEY || !ALIGO_USER_ID) return { states, error: '알리고 설정이 없어요' };
  let error: string | undefined;
  for (const mid of ids.slice(0, 300)) {
    const res = await fetch('https://apis.aligo.in/sms_list/', { method: 'POST', body: new URLSearchParams({ key: ALIGO_API_KEY, user_id: ALIGO_USER_ID, mid, page: '1', page_size: '500' }) }).catch(() => null);
    const j = res?.ok ? ((await res.json().catch(() => null)) as { message?: string; list?: { sms_state?: string }[] } | null) : null;
    if (!j || !Array.isArray(j.list)) { error = j?.message ? `알리고: ${j.message}` : '알리고에 연결하지 못했어요'; continue; }
    for (const r of j.list) { const k = (r.sms_state || '알 수 없음').trim(); states[k] = (states[k] ?? 0) + 1; }
  }
  return { states, error };
}
