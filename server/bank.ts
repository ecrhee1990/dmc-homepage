// Reads deposits into the center bank account through Popbill 계좌조회 (EasyFinBank).
// Set in Render: POPBILL_LINK_ID, POPBILL_SECRET_KEY, POPBILL_CORP_NUM (center's 사업자/고유번호, digits),
// BANK_ACCOUNT_NUMBER (digits), optional BANK_CODE (default 0011 = 농협), POPBILL_TEST=1 for Popbill's test server.
// BANK_FAKE_FILE (local tests only): read deposits from a JSON file instead.
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';

export interface Deposit { tid: string; date: string; time?: string; amount: number; name: string }

const E = process.env;
export const bankConfigured = () =>
  !!E.BANK_FAKE_FILE || !!(E.POPBILL_LINK_ID && E.POPBILL_SECRET_KEY && E.POPBILL_CORP_NUM && E.BANK_ACCOUNT_NUMBER);

const digits = (s = '') => s.replace(/\D/g, '');
const ymd = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10).replace(/-/g, '');

let svc: any = null;
function service() {
  if (svc) return svc;
  const require = createRequire(import.meta.url);
  const popbill = require('popbill');
  popbill.config({
    LinkID: E.POPBILL_LINK_ID, SecretKey: E.POPBILL_SECRET_KEY,
    IsTest: E.POPBILL_TEST === '1', IPRestrictOnOff: false, UseStaticIP: false, UseLocalTimeYN: true,
    defaultErrorHandler: () => undefined,
  });
  svc = popbill.EasyFinBankService();
  return svc;
}
const call = <T>(fn: string, ...args: unknown[]) => new Promise<T>((res, rej) =>
  service()[fn](...args, (r: T) => res(r), (e: { code?: number; message?: string }) => rej(new Error(`${e?.code ?? ''} ${e?.message ?? 'popbill error'}`.trim()))));

/** Deposits of the last `days` days (Korea time). */
export async function fetchDeposits(days = 7): Promise<Deposit[]> {
  if (E.BANK_FAKE_FILE) return existsSync(E.BANK_FAKE_FILE) ? JSON.parse(readFileSync(E.BANK_FAKE_FILE, 'utf8')) : [];
  const corp = digits(E.POPBILL_CORP_NUM), bank = E.BANK_CODE || '0011', acct = digits(E.BANK_ACCOUNT_NUMBER);
  const now = new Date();
  const jobId = await call<string>('requestJob', corp, bank, acct, ymd(new Date(now.getTime() - days * 86_400_000)), ymd(now));
  // The bank is asked in the background: wait for the job (state 3 = done).
  for (let i = 0; ; i++) {
    const st = await call<{ jobState: number | string; errorCode: number | string; errorReason?: string }>('getJobState', corp, jobId);
    if (Number(st.jobState) === 3) {
      if (Number(st.errorCode) !== 1) throw new Error(`bank job failed: ${st.errorCode} ${st.errorReason ?? ''}`);
      break;
    }
    if (i > 40) throw new Error('bank job timeout');
    await new Promise((r) => setTimeout(r, 3000));
  }
  const out: Deposit[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await call<{ list?: any[]; pageCount?: number }>('search', corp, jobId, ['I'], '', page, 500, 'D');
    for (const t of r.list ?? []) {
      const amount = Number(String(t.accIn ?? '0').replace(/,/g, ''));
      if (!(amount > 0)) continue;
      const dt = String(t.trdt ?? '');
      const d = String(t.trdate ?? dt.slice(0, 8));
      out.push({
        tid: String(t.tid),
        date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`,
        time: dt.length >= 12 ? `${dt.slice(8, 10)}:${dt.slice(10, 12)}` : undefined,
        amount,
        name: [t.remark1, t.remark2, t.remark3, t.remark4].map((x) => String(x ?? '').trim()).filter(Boolean).join(' / '),
      });
    }
    if (!r.pageCount || page >= r.pageCount) break;
  }
  return out;
}
