// Business rules for the whole site. The server runs these with the signed-in member taken from an
// HTTP-only session cookie, so permissions are enforced server-side. The browser preview runs the
// same code against test data in localStorage.
import { CITIES, REGIONS, REGION_WRITE_IN, regionMatches, regionText } from './regions';
import type {
  SmsCampaign, BankTx, Person,
  Broadcast, PushSub,
  MemberTag,
  ProgramStatus,
  Region,
  Accounting, AcctBank, AcctFile, AcctPurchase,
  AppStatus, Application, Certificate, Child, DB, L10n, Member, Photo, Post, PostType, Program, PublicMember,
  Role, Settings, SiteInfo, VerifyState, VolunteerLog,
} from './types';
import { seed } from './seed';
import { ID_KEEP_DAYS, idProblem, nameProblem, rideChoices } from './ids';
export { ID_KEEP_DAYS, idProblem };
import { blogFeedUrl, isBlogId, parseNaverRss, type BlogItem } from './blog';
import { blogPostViewUrl, parseBlogPostHtml, parseBlogUrl } from './blogPost';

export interface Env {
  mode: 'preview' | 'live';
  smsConfigured: boolean;
  emailConfigured: boolean;
  hash(pw: string): Promise<string>;
  verify(pw: string, hash: string): Promise<boolean>;
  randomId(): string;
  randomCode(): string;
  sendSms?(phone: string, text: string, info?: { ids: string[]; errors: string[] }): Promise<boolean>;
  smsStatus?(): Promise<{ provider: string; testmode: boolean; sms?: number; lms?: number; error?: string } | null>;
  smsDelivery?(ids: string[]): Promise<{ states: Record<string, number>; error?: string }>;
  sendEmail?(to: string, subject: string, text: string): Promise<boolean>;
  /** Store an uploaded image (data URL) and return the URL to show. */
  saveUpload(dataUrl: string): Promise<string>;
  /** Store a private file (receipts) that only 최고관리자 can open; returns a reference. */
  savePrivate?(dataUrl: string): Promise<string>;
  /** Fetch a public text resource (server only; the preview has none). */
  fetchText?(url: string): Promise<string>;
  /** Fetch a public image (server only) and return it as a data URL. */
  fetchImage?(url: string): Promise<string>;
  now(): number;
  /** Encrypt / decrypt an ID number (주민·외국인등록번호). Server keeps the key outside the data file. */
  sealId?(plain: string): string;
  openId?(sealed: string): string;
  /** Send a push message to these subscriptions (server only). Gone subscriptions are removed by the server. */
  sendPush?(subs: PushSub[], payload: { title: string; body: string; url: string; tag?: string; sticky?: boolean }): Promise<{ ok: number; failed: string[] }>;
}

export class AppError extends Error {
  constructor(public code: string, public status = 400) {
    super(code);
  }
}

export interface Ctx {
  db: DB;
  env: Env;
  actor: Member | null;
  token?: string;
}

type Level = 'public' | 'member' | 'staff' | 'super';
interface Handler {
  level: Level;
  write?: boolean;
  fn: (c: Ctx, a: any) => unknown | Promise<unknown>;
}

const SESSION_MS = 1000 * 60 * 60 * 24 * 14;
const CODE_MS = 1000 * 60 * 5;
const iso = (env: Env) => new Date(env.now()).toISOString();

// ---------- validation helpers ----------
export const normPhone = (p: string) => String(p ?? '').replace(/\D/g, '');
export const isKoreanMobile = (p: string) => /^01[016789]\d{7,8}$/.test(normPhone(p));
/** Sign-up phone (Noah 2026-12-31: people without a Korean number must be able to join): empty, a Korean mobile,
 *  or a foreign number such as +86 138… (stored as digits). Texts only ever go to Korean mobiles. */
export const isMemberPhone = (p: string) => { const d = normPhone(p); return !d || isKoreanMobile(d) || /^[1-9]\d{7,14}$/.test(d); };
const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const isUsername = (u: string) => /^[a-z0-9_]{4,20}$/.test(u);
const isPassword = (p: string) => typeof p === 'string' && p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);
const isHangulName = (n: string) => /^[가-힣\s]{1,20}$/.test(n.trim());
// Optional Chinese name next to the Korean one (Noah 2026-12-10).
const isChineseName = (n: string) => /^[\u3400-\u4dbf\u4e00-\u9fff·•\s]{1,20}$/.test(n.trim());
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '');
const str = (v: unknown, max = 2000) => String(v ?? '').slice(0, max).trim();
/** Add blog posts not seen before. Posts already here are left as staff edited them. */
export function mergeBlogItems(db: DB, items: BlogItem[], env: Env) {
  const have = new Set(db.posts.map((p) => p.externalId).filter(Boolean));
  const ignored = new Set(db.settings.blogIgnored ?? []);
  let added = 0;
  for (const it of items) {
    if (have.has(it.id) || ignored.has(it.id)) continue;
    db.posts.push({
      id: env.randomId(), type: 'blog', title: { ko: it.title, zh: '' }, body: { ko: it.summary, zh: '' },
      photoIds: [], published: true, createdAt: it.date, updatedAt: iso(env), externalUrl: it.link, externalId: it.id,
    });
    added += 1;
  }
  db.settings.blogSyncedAt = iso(env);
  return { added, seen: items.length };
}

export const COUNSEL_TOPICS = ['visa', 'legal', 'mind', 'realty', 'life', 'other'];
export const CONTACT_METHODS = ['phone', 'wechat', 'kakao', 'email'];

const l10n = (v: any, max = 20000): L10n => ({ ko: str(v?.ko, max), zh: str(v?.zh, max) });

export function strip(m: Member): PublicMember {
  const { passwordHash: _ph, ...rest } = m;
  return rest;
}

function need<T>(v: T | undefined | null, code = 'not_found', status = 404): T {
  if (v === undefined || v === null) throw new AppError(code, status);
  return v;
}

function participantName(db: DB, a: Application) {
  if (a.participant.kind === 'child') {
    const childId = a.participant.childId;
    return db.children.find((c) => c.id === childId)?.name ?? '';
  }
  return db.members.find((m) => m.id === a.memberId)?.name ?? '';
}
const participantKey = (a: Application) =>
  a.participant.kind === 'child' ? `c:${a.participant.childId}` : `m:${a.memberId}`;

function verifiedState(env: Env, channel: 'sms' | 'email'): VerifyState {
  return (channel === 'sms' ? env.smsConfigured : env.emailConfigured) ? 'real' : 'preview';
}

// ---------- verification codes ----------
async function sendCode(c: Ctx, purpose: string, target: string, channel: 'sms' | 'email') {
  const { db, env } = c;
  const key = `${purpose}:${target}`;
  const existing = db.codes.find((x) => x.key === key);
  if (existing && existing.expires - CODE_MS + 30_000 > env.now()) throw new AppError('code_too_soon', 429);
  const configured = channel === 'sms' ? env.smsConfigured : env.emailConfigured;
  if (!configured && env.mode !== 'preview') throw new AppError(channel === 'sms' ? 'sms_not_configured' : 'email_not_configured', 503);
  const code = env.randomCode();
  db.codes = db.codes.filter((x) => x.key !== key);
  db.codes.push({ key, code, expires: env.now() + CODE_MS, tries: 0 });
  if (configured) {
    const text = `[다문화행복센터/多文化幸福中心] 인증번호 验证码: ${code}`;
    const ok = channel === 'sms' ? await env.sendSms!(target, text) : await env.sendEmail!(target, '인증번호 / 验证码', text);
    if (!ok) throw new AppError('send_failed', 502);
    return { sent: true as const };
  }
  // Preview: nothing was sent. The code is shown on screen and the result is marked as a preview check.
  return { sent: false as const, previewCode: code };
}

function checkCode(c: Ctx, purpose: string, target: string, code: string) {
  const key = `${purpose}:${target}`;
  const rec = c.db.codes.find((x) => x.key === key);
  if (!rec || rec.expires < c.env.now()) throw new AppError('code_expired');
  rec.tries += 1;
  if (rec.tries > 5) {
    c.db.codes = c.db.codes.filter((x) => x !== rec);
    throw new AppError('code_expired');
  }
  if (rec.code !== String(code ?? '').trim()) throw new AppError('code_wrong');
  c.db.codes = c.db.codes.filter((x) => x !== rec);
}

function newSession(c: Ctx, memberId: string) {
  const token = c.env.randomId() + c.env.randomId();
  c.db.authSessions.push({ id: token, memberId, expires: c.env.now() + SESSION_MS });
  return token;
}

export function resolveActor(db: DB, env: Env, token?: string | null): Member | null {
  if (!token) return null;
  const s = db.authSessions.find((x) => x.id === token && x.expires > env.now());
  return s ? db.members.find((m) => m.id === s.memberId) ?? null : null;
}

function notify(c: Ctx, memberId: string, message: L10n) {
  const member = c.db.members.find((m) => m.id === memberId);
  const notice = {
    id: c.env.randomId(), memberId, message, createdAt: iso(c.env), read: false,
    sms: (c.env.smsConfigured ? 'sent' : 'not_configured') as 'sent' | 'not_configured' | 'failed',
  };
  c.db.notices.push(notice);
  if (member) pushTo(c, (s) => s.memberId === member.id, { title: '다문화행복센터 · 多文化幸福中心', body: message[member.preferredLang] || message.ko, url: `/${member.preferredLang}/mypage` });
  if (c.env.smsConfigured && member && isKoreanMobile(member.phone)) {
    c.env.sendSms!(member.phone, `[다문화행복센터] ${message[member.preferredLang] || message.ko}`)
      .then((ok) => { if (!ok) notice.sms = 'failed'; })
      .catch(() => { notice.sms = 'failed'; });
  }
}

/** A member's 알림: their own notices plus announcements made since they joined. */
function myNotices(db: DB, m: Member) {
  const own = db.notices.filter((n) => n.memberId === m.id);
  const since = m.createdAt.slice(0, 10);
  const seen = m.broadcastsSeenAt ?? '';
  const casts = (db.broadcasts ?? []).filter((b) => b.at.slice(0, 10) >= since).map((b) => ({
    id: b.id, memberId: m.id, message: b.title, createdAt: b.at, read: b.at <= seen, sms: 'none' as const, url: b.url,
  }));
  return [...own, ...casts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const POST_LABEL: Record<string, L10n> = { notice: { ko: '공지', zh: '通知' }, review: { ko: '활동 후기', zh: '活动回顾' }, life: { ko: '한국생활정보', zh: '韩国生活指南' }, blog: { ko: '센터 소식', zh: '中心新闻' } };
function announcePost(c: Ctx, p: Post) {
  const l = POST_LABEL[p.type] ?? POST_LABEL.notice;
  return broadcast(c, { ko: `[${l.ko}] ${p.title.ko || p.title.zh}`, zh: `【${l.zh}】${p.title.zh || p.title.ko}` }, `/${p.type === 'life' ? 'life' : 'news'}/${p.id}`);
}

function pushTo(c: Ctx, pick: (s: PushSub) => boolean, payload: { title: string; body: string; url: string; tag?: string; sticky?: boolean }) {
  const subs = (c.db.pushSubs ?? []).filter(pick);
  if (subs.length && c.env.sendPush) c.env.sendPush(subs, payload).catch(() => undefined);
}

const isStaff = (m?: Member | null) => !!m && (m.role === 'staff' || m.role === 'super');

/** New sign-up or application: a notice for every staff member, and a push to staff devices that turned it on. */
const STAFF_TITLE: Record<string, string> = { signup: '👋 새 회원이 가입했어요', apply: '📝 새 프로그램 신청이 들어왔어요', paid: '💰 입금이 확인됐어요' };
function alertStaff(c: Ctx, message: L10n, url: string, tag: string) {
  const staff = c.db.members.filter(isStaff);
  for (const s of staff) c.db.notices.push({ id: c.env.randomId(), memberId: s.id, message, createdAt: iso(c.env), read: false, sms: 'none', url });
  const ids = new Set(staff.map((s) => s.id));
  const title = STAFF_TITLE[tag] ?? '🔔 다문화행복센터 관리자';
  const body = message.ko.replace(/^(새 회원 가입|새 신청(\(대기\))?|입금 자동 확인): /, (_m, k: string) => (k.startsWith('새 신청(대기)') ? '대기자 · ' : ''));
  // Each alert gets its own tag so several sign-ups stack on the phone instead of replacing each other.
  pushTo(c, (s) => s.staff && !!s.memberId && ids.has(s.memberId), { title, body, url: `/ko${url}`, tag: `${tag}-${c.env.randomId()}`, sticky: true });
}

/** A new notice or program for everyone: listed in each member's 알림 and pushed to devices that turned news on. */
function broadcast(c: Ctx, title: L10n, url: string) {
  const b: Broadcast = { id: c.env.randomId(), at: iso(c.env), title, url, by: c.actor?.name };
  (c.db.broadcasts ??= []).push(b);
  if (c.db.broadcasts.length > 200) c.db.broadcasts.splice(0, c.db.broadcasts.length - 200);
  for (const lang of ['ko', 'zh'] as const) {
    pushTo(c, (s) => s.news && s.lang === lang, { title: lang === 'zh' ? '多文化幸福中心' : '다문화행복센터', body: title[lang] || title.ko, url: `/${lang}${url}`, tag: b.id });
  }
  return b;
}

/** Mark a sign-up paid and tell the member (My Page notice + push; SMS when set up). */
function markPaid(c: Ctx, app: Application, by: 'bank' | 'staff', tid?: string) {
  app.paidAt = iso(c.env); app.paidBy = by; app.depositTid = tid; app.updatedAt = app.paidAt;
  const p = c.db.programs.find((x) => x.id === app.programId);
  const v = appView(c.db, app);
  notify(c, app.memberId, {
    ko: `‘${p?.title.ko}’ 참가비 ${v.amount.toLocaleString('ko-KR')}원 입금이 확인됐어요. 감사합니다!`,
    zh: `“${p?.title.zh || p?.title.ko}”的参加费 ${v.amount.toLocaleString('ko-KR')} 韩元已确认收款，谢谢！`,
  });
}

const normName = (s: string) => s.replace(/[\s()（）·.,\-_]/g, '').toUpperCase();
/** Depositor names are often cut short by the bank, so a prefix match either way counts (at least 2 letters). */
function nameMatches(depositor: string, names: (string | undefined)[]) {
  // the bank may give several memo fields, joined with " / "
  return depositor.split(' / ').map(normName).filter((d) => d.length >= 2).some((d) =>
    names.some((n) => { const x = normName(n ?? ''); return x.length >= 2 && (d === x || d.startsWith(x) || x.startsWith(d)); }));
}

function takeDeposits(c: Ctx, list: any[]) {
  const { db } = c;
  const known = new Set((db.bankTx ??= []).map((t) => t.tid));
  let added = 0, matched = 0;
  for (const raw of list) {
    const tid = str(raw?.tid, 80);
    const amount = Math.round(Number(raw?.amount));
    if (!tid || known.has(tid) || !(amount > 0)) continue;
    const tx: BankTx = { tid, date: isDate(raw.date) ? raw.date : iso(c.env).slice(0, 10), time: /^\d\d:\d\d$/.test(raw.time) ? raw.time : undefined, amount, name: str(raw.name, 120), status: 'unmatched', at: iso(c.env) };
    known.add(tid); db.bankTx.push(tx); added++;
    const cands = db.applications.filter((x) => {
      if (!x.party || x.paidAt || !['pending', 'approved', 'waitlist'].includes(x.status)) return false;
      if (x.createdAt.slice(0, 10) > tx.date) return false;
      if (appView(db, x).amount !== amount) return false;
      const m = db.members.find((mm) => mm.id === x.memberId);
      return nameMatches(tx.name, [m?.name, m?.nameZh]);
    });
    if (cands.length === 1) {
      tx.status = 'matched'; tx.appId = cands[0].id; matched++;
      markPaid(c, cands[0], 'bank', tid);
      const m = db.members.find((mm) => mm.id === cands[0].memberId);
      const p = db.programs.find((x) => x.id === cands[0].programId);
      alertStaff(c, { ko: `입금 자동 확인: ${p?.title.ko} · ${m?.name} ${amount.toLocaleString('ko-KR')}원 (입금자 ${tx.name})`, zh: '' }, `/admin?program=${cands[0].programId}`, 'paid');
    }
  }
  if (db.bankTx.length > 3000) db.bankTx.splice(0, db.bankTx.length - 3000);
  return { added, matched };
}

const STATUS_TEXT: Record<AppStatus, L10n> = {
  pending: { ko: '승인 대기', zh: '待审核' },
  approved: { ko: '승인', zh: '已通过' },
  waitlist: { ko: '대기자', zh: '候补' },
  rejected: { ko: '반려', zh: '未通过' },
  cancelled: { ko: '신청 취소', zh: '已取消' },
  completed: { ko: '수료', zh: '已结业' },
};

/** Applications that hold a place (not cancelled, rejected or on the waiting list). */
function liveCount(db: DB, programId: string) {
  // places taken: a family sign-up counts each person (adults + children)
  return db.applications
    .filter((x) => x.programId === programId && ['pending', 'approved', 'completed'].includes(x.status))
    .reduce((n, x) => n + (x.party ? x.party.adults + x.party.kids : 1), 0);
}

// ---------- participant details and ID numbers ----------
function cleanPeople(c: Ctx, raw: unknown, count: number): Person[] {
  if (!Array.isArray(raw) || raw.length !== count) throw new AppError('people_required');
  if (!c.env.sealId) throw new AppError('id_store_unavailable', 503);
  const today = koreaDate(c.env.now());
  return raw.map((x: any, i: number) => {
    const name = str(x?.name, 60);
    const birth = isDate(x?.birth) && new Date(`${x.birth}T00:00:00Z`).toISOString().startsWith(x.birth) && x.birth <= today && x.birth >= '1900-01-01' ? x.birth : '';
    const sex = x?.sex === 'M' || x?.sex === 'F' ? x.sex : '';
    const nat = x?.nat === 'kr' || x?.nat === 'foreign' ? x.nat : '';
    if (!name || !birth || !sex || !nat) throw new AppError(`people_row_${i + 1}`);
    const badName = nameProblem(name);
    if (badName) throw new AppError(`${badName}_${i + 1}`);
    if (nat === 'foreign' && x?.idNone) return { name, birth, sex, nat, idNone: true };
    const digits = String(x?.id ?? '').replace(/\D/g, '');
    const bad = idProblem(digits, birth, sex, nat);
    if (bad) throw new AppError(`${bad}_${i + 1}`);
    return { name, birth, sex, nat, idEnc: c.env.sealId!(digits), idMask: `${digits.slice(0, 6)}-${digits[6]}******` };
  });
}

function wipeIds(app: Application, at: string): number {
  let n = 0;
  for (const p of app.people ?? []) if (p.idEnc) { delete p.idEnc; n++; }
  if (n) app.idsDeletedAt = at;
  return n;
}


/** Wipes ID numbers of programs that ended ID_KEEP_DAYS days ago. Called by the server every hour. */
export function purgeOldIds(db: DB, now: number): number {
  const today = koreaDate(now);
  let total = 0;
  for (const p of db.programs) {
    if (!p.runEnd) continue;
    const limit = new Date(Date.parse(p.runEnd) + ID_KEEP_DAYS * 86400_000).toISOString().slice(0, 10);
    if (today <= limit) continue;
    let n = 0;
    for (const a of db.applications) if (a.programId === p.id) n += wipeIds(a, new Date(now).toISOString());
    if (n) { (db.idLog ??= []).push({ at: new Date(now).toISOString(), by: 'auto', programId: p.id, action: 'auto-delete', count: n }); total += n; }
  }
  return total;
}

/** Application states that count as having taken part in a program. */
const JOINED: AppStatus[] = ['approved', 'completed'];

function appView(db: DB, a: Application) {
  const p = db.programs.find((x) => x.id === a.programId);
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // Korea date
  const sessions = db.sessions.filter((s) => s.programId === a.programId && s.date <= today && (!s.trackId || a.trackIds.includes(s.trackId)));
  const present = db.attendance.filter((x) => x.applicationId === a.id && x.present).length;
  const child = a.participant.kind === 'child' ? db.children.find((ch) => a.participant.kind === 'child' && ch.id === a.participant.childId) : undefined;
  // Photo consent in force: the member's later choice on My Page wins over the one given when applying.
  const m = db.members.find((x) => x.id === a.memberId);
  const photoOk = m && m.consents.photoAt > a.createdAt ? m.consents.photo : a.consents.photo;
  const { people, ...rest } = a;
  return {
    ...rest,
    people: people?.map(({ idEnc, ...x }) => ({ ...x, hasId: !!idEnc })),
    programTitle: p?.title ?? { ko: '', zh: '' },
    trackNames: (p?.tracks ?? []).filter((t) => a.trackIds.includes(t.id)).map((t) => t.name),
    participantName: participantName(db, a),
    child,
    attended: present,
    sessionsHeld: sessions.length,
    certificateId: db.certificates.find((x) => x.applicationId === a.id)?.id,
    accessInfo: ['pending', 'approved'].includes(a.status) ? p?.accessInfo : undefined,
    amount: a.party && p?.feePerPerson ? (a.party.adults + a.party.kids) * p.feePerPerson : 0,
    payInfo: a.party && ['pending', 'approved'].includes(a.status) ? p?.payInfo : undefined,
    wechatQr: ['pending', 'approved'].includes(a.status) ? p?.wechatQr : undefined,
    photoOk,
  };
}

function siteSettings(s: Settings) {
  const { sealImage: _seal, blogIgnored: _ig, accountingUrl: _au, accountingSheetUrl: _as, appliedImports: _ai, ...rest } = s;
  return rest;
}

function cleanRegion(v: any): Region {
  const code = str(v?.code, 20);
  if (!REGIONS.some((r) => r.code === code)) throw new AppError('region_required');
  if (REGION_WRITE_IN.includes(code)) {
    const detail = str(v?.detail, 60);
    if (!detail) throw new AppError('region_detail_required');
    return { code, detail };
  }
  const cities = CITIES[code];
  if (!cities) return { code };
  const city = str(v?.city, 20);
  if (!cities.some((c) => c[0] === city)) throw new AppError('region_city_required');
  return { code, city };
}

/** Who a group text goes to. news: members who agreed to texts (optionally by tag / region);
 *  program: everyone with a pending or approved application to that program (a notice about it). */
function smsTargets(db: DB, a: any): { list: Member[]; all?: Member[]; target: string; kind: 'news' | 'program' } {
  if (a?.kind === 'program') {
    const p = need(db.programs.find((x) => x.id === a.programId));
    const statuses = a.includePending === false ? ['approved'] : ['pending', 'approved'];
    const ids = new Set(db.applications.filter((x) => x.programId === p.id && statuses.includes(x.status)).map((x) => x.memberId));
    const all = db.members.filter((m) => ids.has(m.id) && isKoreanMobile(m.phone));
    // Staff may tick only some applicants.
    const picked = Array.isArray(a.memberIds) ? new Set((a.memberIds as unknown[]).map((x) => str(x, 60))) : null;
    const list = picked ? all.filter((m) => picked.has(m.id)) : all;
    return { list, all, target: `${p.title.ko} 신청자 (${statuses.length === 2 ? '접수·승인' : '승인'})${picked ? ` 중 ${list.length}명 선택` : ''}`, kind: 'program' };
  }
  const tag = str(a?.tag, 30);
  const region = str(a?.region, 20);
  const list = db.members.filter((m) => m.consents.sms && isKoreanMobile(m.phone) && (!tag || m.tags.includes(tag as MemberTag)) && regionMatches(m.region, region));
  const bits = ['문자 수신 동의 회원', tag && `분류 ${tag}`, region && `지역 ${region === 'kr' ? '한국 전체' : REGIONS.find((r) => r.code === region)?.name.ko ?? region}`].filter(Boolean);
  return { list, target: bits.join(' · '), kind: 'news' };
}

const koreaDate = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);

/** Status as visitors see it today: 모집 중 turns into 모집 예정 / 모집 마감 by the recruiting dates, and any
 *  open program into 운영 종료 after its last day. */
export function effectiveStatus(p: Program, today: string): ProgramStatus {
  if (p.status === 'hidden') return p.status;
  if (p.runEnd && today > p.runEnd && ['recruiting', 'ongoing', 'closed', 'intro'].includes(p.status)) return 'ended';
  if (p.status === 'recruiting') {
    if (p.recruitStart && today < p.recruitStart) return 'soon';
    if (p.recruitEnd && today > p.recruitEnd) return 'closed';
  }
  return p.status;
}

/** Past program: its last day or its application deadline is over (shown under 지난 프로그램). */
export function isPastProgram(p: Program, today: string) {
  return !!((p.runEnd && today > p.runEnd) || (p.recruitEnd && today > p.recruitEnd));
}

/** Newest registered first; programs from before this was recorded follow in their set order. */
export function sortPrograms<T extends Program>(list: T[]): T[] {
  return list.slice().sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || a.order - b.order);
}

function cleanProgram(a: any, existing?: Program): Program {
  const status = ['hidden', 'intro', 'recruiting', 'ongoing', 'closed'].includes(a.status) ? a.status : 'intro';
  const category = ['korean', 'family', 'senior', 'exchange', 'benefit'].includes(a.category) ? a.category : 'korean';
  const id = existing?.id ?? (str(a.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, '') || `p-${Date.now().toString(36)}`);
  return {
    id,
    category,
    status,
    order: Number(a.order) || 99,
    mode: a.mode === 'online' ? 'online' : 'onsite',
    runAlways: a.runAlways ? true : undefined,
    recruitAlways: a.recruitAlways ? true : undefined,
    runStart: isDate(a.runStart) ? a.runStart : undefined,
    runEnd: isDate(a.runEnd) ? a.runEnd : undefined,
    recruitStart: isDate(a.recruitStart) ? a.recruitStart : undefined,
    recruitEnd: isDate(a.recruitEnd) ? a.recruitEnd : undefined,
    title: l10n(a.title, 200),
    summary: l10n(a.summary, 500),
    description: l10n(a.description),
    target: l10n(a.target, 300),
    schedule: l10n(a.schedule, 500),
    place: l10n(a.place, 300),
    cost: l10n(a.cost, 300),
    howToApply: l10n(a.howToApply),
    applyLabel: a.applyLabel?.ko || a.applyLabel?.zh ? l10n(a.applyLabel, 60) : undefined,
    accessInfo: a.accessInfo?.ko || a.accessInfo?.zh ? l10n(a.accessInfo, 2000) : undefined,
    wechatQr: a.wechatQrRemove ? undefined : existing?.wechatQr,
    wechatQrAt: a.wechatQrRemove ? undefined : existing?.wechatQrAt,
    wechatQrHash: existing?.wechatQrHash,
    poster: a.posterRemove ? undefined : existing?.poster,
    posterZh: a.posterRemove ? undefined : existing?.posterZh,
    cardPhotoId: str(a.cardPhotoId, 40) || undefined,
    posterHash: existing?.posterHash, // kept so a repo poster file is not applied again over staff changes
    tracks: Array.isArray(a.tracks)
      ? a.tracks.slice(0, 10).map((t: any, i: number) => ({
          id: str(t.id, 40).replace(/[^a-z0-9-]/gi, '') || `t${i + 1}`,
          name: l10n(t.name, 100),
          schedule: l10n(t.schedule, 300),
          startDate: isDate(t.startDate) ? t.startDate : undefined,
        }))
      : [],
    guardianRequired: !!a.guardianRequired,
    groupApply: a.groupApply ? true : undefined,
    peopleInfo: a.groupApply && a.peopleInfo ? true : undefined,
    payPublic: a.payPublic ? true : undefined,
    applyNote: a.applyNote?.ko?.trim() ? l10n(a.applyNote, 2000) : undefined,
    rideOptions: a.rideOptions?.ko?.trim() ? l10n(a.rideOptions, 1000) : undefined,
    peopleRecipients: a.groupApply && a.peopleInfo && (a.peopleRecipients?.ko || a.peopleRecipients?.zh) ? l10n(a.peopleRecipients, 300) : undefined,
    feePerPerson: Number(a.feePerPerson) > 0 ? Math.min(10_000_000, Math.round(Number(a.feePerPerson))) : undefined,
    payInfo: a.payInfo?.ko || a.payInfo?.zh ? l10n(a.payInfo, 1000) : undefined,
    capacity: Number(a.capacity) > 0 ? Math.min(100_000, Math.round(Number(a.capacity))) : undefined,
    minAge: a.minAge ? Number(a.minAge) : undefined,
    maxAge: a.maxAge ? Number(a.maxAge) : undefined,
  };
}

// ---------- handlers ----------
// ---------- accounting helpers ----------
function acctOf(db: DB): Accounting {
  if (!db.acct) db.acct = { purchases: [], bank: [], voided: [], audit: [], notes: [] };
  return db.acct;
}
const money = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));
const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;
function audit(c: Ctx, detail: string) {
  const A = acctOf(c.db);
  A.audit.unshift({ id: c.env.randomId(), at: iso(c.env), actor: c.actor?.name ?? '', detail });
  if (A.audit.length > 2000) A.audit.length = 2000;
}
async function storeFile(c: Ctx, dataUrl: string, name: string): Promise<AcctFile> {
  const m = /^data:(image\/(?:jpeg|png|webp|gif)|application\/pdf);base64,/.exec(dataUrl);
  if (!m) throw new AppError('bad_file');
  const size = Math.floor(((dataUrl.length - m[0].length) * 3) / 4);
  if (size > 10 * 1024 * 1024) throw new AppError('file_too_large', 413);
  const url = c.env.savePrivate ? await c.env.savePrivate(dataUrl) : dataUrl;
  return { id: c.env.randomId(), name: str(name, 200), url, size, type: m[1] };
}
/** Keep the files already on the record that the editor still lists, and store new ones (sent as dataUrl). */
async function keepFiles(c: Ctx, list: unknown, existing: AcctFile[] = []) {
  const out: AcctFile[] = [];
  for (const f of Array.isArray(list) ? list : []) {
    const old = existing.find((x) => x.id === f?.id);
    if (old) out.push(old);
    else if (typeof f?.dataUrl === 'string') out.push(await storeFile(c, f.dataUrl, f.name));
  }
  return out;
}

export const handlers: Record<string, Handler> = {
  // ----- public -----
  getSite: {
    level: 'public',
    fn: ({ db, env }): SiteInfo => ({
      mode: env.mode,
      smsConfigured: env.smsConfigured,
      emailConfigured: env.emailConfigured,
      settings: siteSettings(db.settings),
      // accessInfo (Zoom number, password) never goes out with public data.
      programs: sortPrograms(db.programs.filter((p) => p.status !== 'hidden')).map(({ accessInfo: _ai, wechatQr: _qr, wechatQrAt: _qa, wechatQrHash: _qh, posterHash: _ph, payInfo: _pi, ...rest }) => ({ ...rest, payInfo: rest.payPublic ? _pi : undefined, status: effectiveStatus(rest as Program, koreaDate(env.now())), past: isPastProgram(rest as Program, koreaDate(env.now())), seatsLeft: rest.capacity ? Math.max(0, rest.capacity - liveCount(db, rest.id)) : undefined })),
      posts: db.posts.filter((p) => p.published).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      photos: db.photos.filter((p) => p.public).sort((a, b) => a.order - b.order),
    }),
  },
  me: {
    level: 'public',
    fn: ({ actor }) => (actor ? strip(actor) : null),
  },
  register: {
    level: 'public',
    write: true,
    fn: async (c, a) => {
      const { db, env } = c;
      const username = str(a.username, 40).toLowerCase();
      const phone = normPhone(a.phone);
      const email = str(a.email, 200).toLowerCase();
      if (!isUsername(username)) throw new AppError('bad_username');
      if (!isPassword(a.password)) throw new AppError('bad_password');
      if (!isHangulName(str(a.name))) throw new AppError('bad_name');
      const nameZh = str(a.nameZh, 20);
      if (nameZh && !isChineseName(nameZh)) throw new AppError('bad_name_zh');
      if (!isMemberPhone(phone)) throw new AppError('bad_phone');
      // The center needs one way to reach the member: a phone number or a WeChat ID.
      if (!phone && !str(a.wechatId, 60).trim()) throw new AppError('contact_required');
      if (email && !isEmail(email)) throw new AppError('bad_email');
      if (!a.consentPrivacy) throw new AppError('consent_required');
      if (!a.over14) throw new AppError('over14_required');
      const region = cleanRegion(a.region);
      if (db.members.some((m) => m.username === username)) throw new AppError('username_taken', 409);
      let phoneVerified: VerifyState = 'none';
      if (a.phoneCode) {
        checkCode(c, 'phone', phone, a.phoneCode);
        phoneVerified = verifiedState(env, 'sms');
      }
      const t = iso(env);
      const m: Member = {
        id: env.randomId(),
        username,
        passwordHash: await env.hash(a.password),
        name: str(a.name, 20),
        nameZh: nameZh || undefined,
        phone,
        phoneVerified,
        email: email || undefined,
        emailVerified: 'none',
        wechatId: str(a.wechatId, 60) || undefined,
        koreanLevel: ['none', 'beginner', 'intermediate', 'advanced'].includes(a.koreanLevel) ? a.koreanLevel : undefined,
        preferredLang: a.lang === 'zh' ? 'zh' : 'ko',
        region,
        role: 'member',
        tags: [],
        consents: { privacyAt: t, photo: !!a.consentPhoto, photoAt: t, sms: !!a.consentSms, smsAt: t },
        createdAt: t,
      };
      db.members.push(m);
      alertStaff(c, { ko: `새 회원 가입: ${m.name}${m.region ? ` (${regionText(m.region, 'ko')})` : ''}`, zh: '' }, `/admin/members`, 'signup');
      return { token: newSession(c, m.id), member: strip(m) };
    },
  },
  login: {
    level: 'public',
    write: true,
    fn: async (c, a) => {
      const m = c.db.members.find((x) => x.username === str(a.username, 40).toLowerCase());
      if (!m || !(await c.env.verify(String(a.password ?? ''), m.passwordHash))) throw new AppError('login_failed', 401);
      return { token: newSession(c, m.id), member: strip(m) };
    },
  },
  logout: {
    level: 'public',
    write: true,
    fn: (c) => {
      c.db.authSessions = c.db.authSessions.filter((s) => s.id !== c.token);
      return { ok: true };
    },
  },
  checkUsername: {
    level: 'public',
    fn: ({ db }, a) => ({ available: !db.members.some((m) => m.username === str(a.username, 40).toLowerCase()) }),
  },
  sendPhoneCode: {
    level: 'public',
    write: true,
    fn: (c, a) => {
      const phone = normPhone(a.phone);
      if (!isKoreanMobile(phone)) throw new AppError('bad_phone');
      return sendCode(c, 'phone', phone, 'sms');
    },
  },
  sendRecoveryCode: {
    level: 'public',
    write: true,
    fn: (c, a) => {
      const phone = normPhone(a.phone);
      if (!isKoreanMobile(phone)) throw new AppError('bad_phone');
      if (!c.env.smsConfigured && c.env.mode !== 'preview') throw new AppError('recovery_unavailable', 503);
      return sendCode(c, 'recover', phone, 'sms');
    },
  },
  findUsername: {
    level: 'public',
    write: true,
    fn: (c, a) => {
      const phone = normPhone(a.phone);
      checkCode(c, 'recover', phone, a.code);
      // Issue a short-lived reset code so the same check can be used to reset a password.
      const ticket = c.env.randomId();
      c.db.codes.push({ key: `reset:${phone}`, code: ticket, expires: c.env.now() + CODE_MS, tries: 0 });
      return {
        usernames: c.db.members.filter((m) => m.phone === phone).map((m) => m.username),
        ticket,
      };
    },
  },
  resetPassword: {
    level: 'public',
    write: true,
    fn: async (c, a) => {
      const phone = normPhone(a.phone);
      checkCode(c, 'reset', phone, a.ticket);
      const m = c.db.members.find((x) => x.username === str(a.username, 40).toLowerCase() && x.phone === phone);
      if (!m) throw new AppError('not_found', 404);
      if (!isPassword(a.newPassword)) throw new AppError('bad_password');
      m.passwordHash = await c.env.hash(a.newPassword);
      c.db.authSessions = c.db.authSessions.filter((s) => s.memberId !== m.id);
      return { ok: true };
    },
  },
  submitInquiry: {
    level: 'public',
    write: true,
    fn: (c, a) => {
      if (!a.consentPrivacy) throw new AppError('consent_required');
      const name = str(a.name, 60);
      const contact = str(a.contact, 120);
      const message = str(a.message, 3000);
      if (!name || !contact || !message) throw new AppError('required_missing');
      c.db.inquiries.push({
        id: c.env.randomId(), name, contact, organization: str(a.organization, 120) || undefined,
        message, createdAt: iso(c.env), handled: false, memberId: c.actor?.id, kind: 'inquiry',
      });
      return { ok: true };
    },
  },
  submitCounsel: {
    level: 'public',
    write: true,
    fn: (c, a) => {
      if (!a.consentPrivacy) throw new AppError('consent_required');
      const name = str(a.name, 60);
      const contact = str(a.contact, 120);
      const message = str(a.message, 3000);
      const topic = COUNSEL_TOPICS.includes(a.topic) ? a.topic : '';
      const method = CONTACT_METHODS.includes(a.contactMethod) ? a.contactMethod : '';
      if (!name || !contact || !message || !topic || !method) throw new AppError('required_missing');
      c.db.inquiries.push({
        id: c.env.randomId(), name, contact, message, createdAt: iso(c.env), handled: false,
        memberId: c.actor?.id, kind: 'counsel', topic, contactMethod: method,
        lang: a.lang === 'zh' ? 'zh' : 'ko', preferredTime: str(a.preferredTime, 120) || undefined,
      });
      return { ok: true };
    },
  },

  // ----- members -----
  updateProfile: {
    level: 'member',
    write: true,
    fn: async (c, a) => {
      const m = c.actor!;
      if (a.region !== undefined) m.region = cleanRegion(a.region);
      if (a.name !== undefined) {
        if (!isHangulName(str(a.name))) throw new AppError('bad_name');
        m.name = str(a.name, 20);
      }
      if (a.nameZh !== undefined) {
        const nameZh = str(a.nameZh, 20);
        if (nameZh && !isChineseName(nameZh)) throw new AppError('bad_name_zh');
        m.nameZh = nameZh || undefined;
      }
      if (a.email !== undefined) {
        const email = str(a.email, 200).toLowerCase();
        if (email && !isEmail(email)) throw new AppError('bad_email');
        if (email !== (m.email ?? '')) m.emailVerified = 'none';
        m.email = email || undefined;
      }
      if (a.wechatId !== undefined) m.wechatId = str(a.wechatId, 60) || undefined;
      if (a.koreanLevel !== undefined) m.koreanLevel = a.koreanLevel || undefined;
      if (a.lang === 'ko' || a.lang === 'zh') m.preferredLang = a.lang;
      if (a.consentPhoto !== undefined && !!a.consentPhoto !== m.consents.photo) {
        m.consents.photo = !!a.consentPhoto;
        m.consents.photoAt = iso(c.env);
      }
      if (a.consentSms !== undefined && !!a.consentSms !== !!m.consents.sms) {
        m.consents.sms = !!a.consentSms;
        m.consents.smsAt = iso(c.env);
      }
      if (a.newPassword) {
        if (!(await c.env.verify(String(a.currentPassword ?? ''), m.passwordHash))) throw new AppError('login_failed', 401);
        if (!isPassword(a.newPassword)) throw new AppError('bad_password');
        m.passwordHash = await c.env.hash(a.newPassword);
      }
      return strip(m);
    },
  },
  sendMyPhoneCode: {
    level: 'member',
    write: true,
    fn: (c) => sendCode(c, 'phone', c.actor!.phone, 'sms'),
  },
  verifyMyPhone: {
    level: 'member',
    write: true,
    fn: (c, a) => {
      checkCode(c, 'phone', c.actor!.phone, a.code);
      c.actor!.phoneVerified = verifiedState(c.env, 'sms');
      return strip(c.actor!);
    },
  },
  sendEmailCode: {
    level: 'member',
    write: true,
    fn: (c) => {
      const email = c.actor!.email;
      if (!email) throw new AppError('bad_email');
      return sendCode(c, 'email', email, 'email');
    },
  },
  verifyEmail: {
    level: 'member',
    write: true,
    fn: (c, a) => {
      checkCode(c, 'email', c.actor!.email ?? '', a.code);
      c.actor!.emailVerified = verifiedState(c.env, 'email');
      return strip(c.actor!);
    },
  },
  myChildren: {
    level: 'member',
    fn: ({ db, actor }) => db.children.filter((ch) => ch.guardianId === actor!.id),
  },
  apply: {
    level: 'member',
    write: true,
    fn: (c, a) => {
      const { db, env, actor } = c;
      const p = need(db.programs.find((x) => x.id === a.programId && x.status !== 'hidden'));
      if (effectiveStatus(p, koreaDate(c.env.now())) !== 'recruiting') throw new AppError('not_recruiting');
      if (!a.consentPrivacy) throw new AppError('consent_required');
      const region = cleanRegion(a.region);
      const trackIds: string[] = Array.isArray(a.trackIds) ? a.trackIds.map(String) : [];
      if (p.tracks.length) {
        if (!trackIds.length || trackIds.some((t) => !p.tracks.some((x) => x.id === t))) throw new AppError('track_required');
      }
      let participant: Application['participant'] = { kind: 'self' };
      // Group sign-up (e.g. family party): one application per family with the number of people.
      let party: Application['party'];
      let people: Person[] | undefined;
      if (p.groupApply) {
        const adults = Math.floor(Number(a.party?.adults));
        const kids = Math.floor(Number(a.party?.kids ?? 0));
        if (!(adults >= 1 && adults <= 20) || !(kids >= 0 && kids <= 20)) throw new AppError('party_required');
        party = { adults, kids, kidsNote: str(a.party?.kidsNote, 200) };
        if (p.peopleInfo) {
          if (!a.consentPeople || !a.consentIds) throw new AppError('consent_required');
          people = cleanPeople(c, a.people, adults + kids);
        } else if (kids > 0 && !party.kidsNote) throw new AppError('party_kids_required');
      } else if (a.participant?.kind === 'child' || a.participant?.kind === 'newChild' || p.guardianRequired) {
        if (!a.consentGuardian) throw new AppError('guardian_consent_required');
        let child: Child | undefined;
        if (a.participant?.kind === 'child') {
          child = db.children.find((ch) => ch.id === a.participant.childId && ch.guardianId === actor!.id);
          if (!child) throw new AppError('child_required');
        } else if (a.participant?.kind === 'newChild') {
          const name = str(a.participant.name, 30);
          const birthYear = Number(a.participant.birthYear);
          if (!name) throw new AppError('child_required');
          if (!(birthYear > 1990 && birthYear <= new Date(env.now()).getFullYear())) throw new AppError('bad_birth_year');
          child = { id: env.randomId(), guardianId: actor!.id, name, birthYear, relation: str(a.participant.relation, 20) };
          db.children.push(child);
        } else throw new AppError('child_required');
        const age = new Date(env.now()).getFullYear() - child.birthYear;
        if ((p.minAge && age < p.minAge) || (p.maxAge && age > p.maxAge)) throw new AppError('age_out_of_range');
        participant = { kind: 'child', childId: child.id };
      }
      // Transport choice (e.g. bus pick-up point or own car), required when the program lists choices.
      let ride: L10n | undefined;
      const rides = rideChoices(p);
      if (rides.length) {
        const i = Number(a.ride);
        if (!Number.isInteger(i) || !rides[i]) throw new AppError('ride_required');
        ride = rides[i];
      }
      const dup = db.applications.find(
        (x) => x.programId === p.id && x.memberId === actor!.id &&
          ['pending', 'approved', 'waitlist'].includes(x.status) &&
          participantKey(x) === participantKey({ ...x, participant, memberId: actor!.id }),
      );
      if (dup) throw new AppError('already_applied', 409);
      const t = iso(env);
      const app: Application = {
        id: env.randomId(), programId: p.id, memberId: actor!.id, participant, trackIds,
        memo: str(a.memo, 1000), status: p.capacity && liveCount(db, p.id) + (party ? party.adults + party.kids : 1) > p.capacity ? 'waitlist' : 'pending', party,
        consents: { privacyAt: t, photo: !!a.consentPhoto, guardianAt: participant.kind === 'child' ? t : undefined, ...(people ? { peopleAt: t, idsAt: t } : {}) },
        region, people, ride,
        createdAt: t, updatedAt: t,
      };
      actor!.region = region;
      db.applications.push(app);
      alertStaff(c, { ko: `새 신청${app.status === 'waitlist' ? '(대기)' : ''}: ${p.title.ko} · ${participantName(db, app)}${party ? ` · 어른 ${party.adults}·아이 ${party.kids}` : ''}${trackIds.length ? ` (${trackIds.map((id: string) => p.tracks.find((t) => t.id === id)?.name.ko ?? '').filter(Boolean).join(', ')})` : ''}`, zh: '' }, `/admin?program=${p.id}`, 'apply');
      if (p.category === 'korean' && !actor!.tags.includes('korean_student')) actor!.tags.push('korean_student');
      if (participant.kind === 'child' && !actor!.tags.includes('parent')) actor!.tags.push('parent');
      return appView(db, app);
    },
  },
  cancelApplication: {
    level: 'member',
    write: true,
    fn: ({ db, env, actor }, a) => {
      const app = need(db.applications.find((x) => x.id === a.id && x.memberId === actor!.id));
      if (!['pending', 'waitlist', 'approved'].includes(app.status)) throw new AppError('cannot_cancel');
      app.status = 'cancelled';
      app.updatedAt = iso(env);
      wipeIds(app, app.updatedAt);
      return appView(db, app);
    },
  },
  myPage: {
    level: 'member',
    fn: ({ db, actor }) => {
      const apps = db.applications.filter((x) => x.memberId === actor!.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const history = db.attendance
        .filter((x) => x.present && apps.some((a) => a.id === x.applicationId))
        .map((x) => {
          const s = db.sessions.find((ss) => ss.id === x.sessionId);
          const app = apps.find((a) => a.id === x.applicationId)!;
          const p = db.programs.find((pp) => pp.id === app.programId);
          return { date: s?.date ?? '', programTitle: p?.title, participantName: participantName(db, app) };
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      return {
        member: strip(actor!),
        applications: apps.map((a) => appView(db, a)),
        history,
        certificates: db.certificates.filter((x) => x.memberId === actor!.id),
        notices: myNotices(db, actor!).slice(0, 40),
        children: db.children.filter((ch) => ch.guardianId === actor!.id),
      };
    },
  },
  // Header bell: how many unread notices (own notices plus center-wide announcements).
  myAlerts: {
    level: 'member',
    fn: ({ db, actor }) => {
      const unread = myNotices(db, actor!).filter((n) => !n.read);
      const top = unread[0];
      return { unread: unread.length, latest: top ? { id: top.id, message: top.message, url: top.url, createdAt: top.createdAt } : null };
    },
  },
  pushKey: {
    level: 'public',
    fn: ({ db }) => ({ key: db.vapid?.publicKey ?? null }),
  },
  // Turn push on for this browser/app. news: new notices and programs; staff: new sign-ups and applications (staff only).
  pushSubscribe: {
    level: 'public',
    write: true,
    fn: ({ db, env, actor }, a) => {
      const endpoint = str(a.endpoint, 1000);
      const keys = { p256dh: str(a.keys?.p256dh, 200), auth: str(a.keys?.auth, 200) };
      if (!/^https:\/\//.test(endpoint) || !keys.p256dh || !keys.auth) throw new AppError('bad_request');
      const subs = (db.pushSubs ??= []);
      let s = subs.find((x) => x.endpoint === endpoint);
      if (!s) {
        if (subs.length >= 5000) throw new AppError('bad_request');
        s = { id: env.randomId(), endpoint, keys, lang: 'ko', news: false, staff: false, createdAt: iso(env) };
        subs.push(s);
      }
      s.keys = keys;
      s.lang = a.lang === 'zh' ? 'zh' : 'ko';
      if (actor) s.memberId = actor.id;
      if (a.device) s.device = str(a.device, 60);
      if (typeof a.news === 'boolean') s.news = a.news;
      if (typeof a.staff === 'boolean') { s.staff = a.staff && isStaff(actor); s.staffOff = !a.staff; }
      // A staff member who turns on any alerts on a device also gets new sign-up / application alerts there,
      // unless they switched those off in admin 알림 설정.
      else if (isStaff(actor) && s.news && !s.staffOff) s.staff = true;
      return { news: s.news, staff: s.staff };
    },
  },
  // The browser replaced this device's push address (pushsubscriptionchange in sw.js): keep its settings.
  pushRenew: {
    level: 'public',
    write: true,
    fn: ({ db }, a) => {
      const endpoint = str(a.endpoint, 1000);
      const keys = { p256dh: str(a.keys?.p256dh, 200), auth: str(a.keys?.auth, 200) };
      if (!/^https:\/\//.test(endpoint) || !keys.p256dh || !keys.auth) throw new AppError('bad_request');
      const s = (db.pushSubs ?? []).find((x) => x.endpoint === a.oldEndpoint);
      if (!s || (db.pushSubs ?? []).some((x) => x.endpoint === endpoint)) return { ok: false };
      Object.assign(s, { endpoint, keys, lastFail: undefined });
      return { ok: true };
    },
  },
  pushStatus: {
    level: 'public',
    fn: ({ db }, a) => {
      const s = (db.pushSubs ?? []).find((x) => x.endpoint === a.endpoint);
      return s ? { news: s.news, staff: s.staff } : null;
    },
  },
  // Staff: how many devices get alerts, and a test message to this admin's own devices.
  pushDiag: {
    level: 'staff',
    fn: ({ db, actor, env }) => {
      const subs = db.pushSubs ?? [];
      const staffIds = new Set(db.members.filter(isStaff).map((m) => m.id));
      return {
        ready: !!db.vapid && !!env.sendPush,
        mine: subs.filter((s) => s.staff && s.memberId === actor!.id).length,
        staff: subs.filter((s) => s.staff && s.memberId && staffIds.has(s.memberId)).length,
        news: subs.filter((s) => s.news).length,
        devices: subs.filter((s) => s.staff && s.memberId === actor!.id)
          .map((s) => ({ device: s.device ?? '', createdAt: s.createdAt, lastOkAt: s.lastOkAt, lastFail: s.lastFail })),
      };
    },
  },
  pushTest: {
    level: 'staff',
    fn: async ({ db, actor, env }) => {
      const subs = (db.pushSubs ?? []).filter((s) => s.staff && s.memberId === actor!.id);
      if (!subs.length) return { devices: 0, ok: 0, failed: [] };
      if (!env.sendPush) throw new AppError('push_unavailable');
      const r = await env.sendPush(subs, { title: '다문화행복센터 관리자', body: '테스트 알림이에요. 이 알림이 보이면 관리자 알림이 잘 켜진 거예요.', url: '/ko/admin', tag: `test-${env.randomId()}`, sticky: true });
      return { devices: subs.length, ...r };
    },
  },
  pushUnsubscribe: {
    level: 'public',
    write: true,
    fn: ({ db }, a) => {
      db.pushSubs = (db.pushSubs ?? []).filter((x) => x.endpoint !== a.endpoint);
      return { ok: true };
    },
  },
  // Staff: send a notice about a post or program by hand (also offered when saving).
  announce: {
    level: 'staff',
    write: true,
    fn: (c, a) => {
      const url = str(a.url, 200);
      if (!/^\/(news|life|programs)\/[a-z0-9-]+$/.test(url)) throw new AppError('bad_request');
      const title = l10n(a.title, 200);
      if (!title.ko && !title.zh) throw new AppError('required_missing');
      const b = broadcast(c, title, url);
      return { id: b.id, devices: (c.db.pushSubs ?? []).filter((s) => s.news).length };
    },
  },
  markNoticesRead: {
    level: 'member',
    write: true,
    fn: ({ db, actor, env }) => {
      db.notices.forEach((n) => { if (n.memberId === actor!.id) n.read = true; });
      actor!.broadcastsSeenAt = iso(env);
      return { ok: true };
    },
  },
  getCertificate: {
    level: 'member',
    fn: ({ db, actor }, a) => {
      const cert = need(db.certificates.find((x) => x.id === a.id));
      if (cert.memberId !== actor!.id && actor!.role === 'member') throw new AppError('forbidden', 403);
      return {
        certificate: cert,
        directorName: db.settings.directorName,
        directorTitle: db.settings.directorTitle,
        sealImage: db.settings.sealImage,
      };
    },
  },

  // ----- staff -----
  adminSummary: {
    level: 'staff',
    fn: ({ db }) => ({
      pending: db.applications.filter((a) => a.status === 'pending').length,
      members: db.members.length,
      inquiries: db.inquiries.filter((i) => !i.handled).length,
      recruiting: db.programs.filter((p) => p.status === 'recruiting').length,
    }),
  },
  adminPrograms: {
    level: 'staff',
    fn: ({ db }) => sortPrograms(db.programs).map((p) => {
      // 신청자 수: 상태별, 그리고 반별 (접수·승인·대기 중인 신청만)
      const apps = db.applications.filter((x) => x.programId === p.id);
      const n = (s: string) => apps.filter((x) => x.status === s).length;
      const live = apps.filter((x) => ['pending', 'approved', 'waitlist'].includes(x.status));
      const tracks = Object.fromEntries(p.tracks.map((t) => [t.id, live.filter((x) => x.trackIds.includes(t.id)).length]));
      return { ...p, counts: { pending: n('pending'), approved: n('approved'), waitlist: n('waitlist'), completed: n('completed'), live: live.length, tracks } };
    }),
  },
  saveProgram: {
    level: 'staff',
    write: true,
    fn: async (c, a) => {
      const { db, env } = c;
      const existing = a.existingId ? db.programs.find((p) => p.id === a.existingId) : undefined;
      if (!existing && db.programs.some((p) => p.id === a.id)) throw new AppError('id_taken', 409);
      // Someone else saved this program after this editor was opened: do not silently overwrite their changes.
      if (existing?.updatedAt && a.baseUpdatedAt !== existing.updatedAt) throw new AppError('edited_elsewhere', 409);
      const p = cleanProgram(a, existing);
      if (!p.title.ko) throw new AppError('required_missing');
      p.createdAt = existing?.createdAt ?? (existing ? undefined : iso(env));
      p.updatedAt = iso(env);
      if (typeof a.posterDataUrl === 'string' && a.posterDataUrl.startsWith('data:image/')) {
        if (a.posterDataUrl.length > 15_000_000) throw new AppError('file_too_large', 413);
        p.poster = await env.saveUpload(a.posterDataUrl);
      }
      if (typeof a.wechatQrDataUrl === 'string' && a.wechatQrDataUrl.startsWith('data:image/')) {
        p.wechatQr = await env.saveUpload(a.wechatQrDataUrl);
        p.wechatQrAt = iso(env);
      }
      if (existing) Object.assign(existing, p);
      else db.programs.push(p);
      if (a.announce && p.status !== 'hidden') broadcast(c, { ko: `[프로그램] ${p.title.ko}`, zh: `【项目】${p.title.zh || p.title.ko}` }, `/programs/${p.id}`);
      return p;
    },
  },
  // WeChat group QR for one program: only for signed-in members (apply page).
  programJoin: {
    level: 'member',
    fn: ({ db }, a) => {
      const p = db.programs.find((x) => x.id === a?.id && x.status !== 'hidden');
      return { wechatQr: p?.wechatQr ?? null };
    },
  },
  // Staff: mark a group sign-up as paid (transfer checked) or not.
  setPaid: {
    level: 'staff',
    write: true,
    fn: (c, a) => {
      const app = need(c.db.applications.find((x) => x.id === a.id));
      if (a.paid) { if (!app.paidAt) markPaid(c, app, 'staff'); }
      else {
        app.paidAt = undefined; app.paidBy = undefined;
        const tx = app.depositTid && (c.db.bankTx ?? []).find((t) => t.tid === app.depositTid);
        if (tx) { tx.status = 'unmatched'; tx.appId = undefined; }
        app.depositTid = undefined;
        app.updatedAt = iso(c.env);
      }
      return { paidAt: app.paidAt ?? null };
    },
  },
  // Server job: deposits read from the center account. New ones are matched to unpaid sign-ups by amount and depositor name.
  bankDeposits: {
    level: 'super',
    write: true,
    fn: (c, a) => {
      const list = Array.isArray(a?.deposits) ? a.deposits : [];
      const r = takeDeposits(c, list);
      c.db.bankSync = { at: iso(c.env), ok: true, read: list.length, matched: r.matched };
      return r;
    },
  },
  bankSyncFailed: {
    level: 'super',
    write: true,
    fn: (c, a) => {
      c.db.bankSync = { at: iso(c.env), ok: false, error: str(a?.error, 300), read: 0, matched: c.db.bankSync?.matched ?? 0 };
      return {};
    },
  },
  // Staff: deposits that could not be matched automatically, to link by hand or set aside.
  bankStatus: {
    level: 'staff',
    fn: ({ db, env }) => {
      const since = new Date(env.now() - 30 * 86_400_000).toISOString().slice(0, 10);
      return {
        sync: db.bankSync ?? null,
        unmatched: (db.bankTx ?? []).filter((t) => t.status === 'unmatched' && t.date >= since).sort((x, y) => (y.date + (y.time ?? '')).localeCompare(x.date + (x.time ?? ''))),
      };
    },
  },
  bankLink: {
    level: 'staff',
    write: true,
    fn: (c, a) => {
      const tx = need((c.db.bankTx ?? []).find((t) => t.tid === a.tid));
      if (a.ignore) { tx.status = 'ignored'; return tx; }
      const app = need(c.db.applications.find((x) => x.id === a.appId));
      if (app.paidAt) throw new AppError('already_paid', 409);
      tx.status = 'matched'; tx.appId = app.id;
      markPaid(c, app, 'staff', tx.tid);
      return tx;
    },
  },
  setProgramStatus: {
    level: 'staff',
    write: true,
    fn: ({ db, env }, a) => {
      const p = need(db.programs.find((x) => x.id === a.id));
      if (!['hidden', 'intro', 'recruiting', 'ongoing', 'closed'].includes(a.status)) throw new AppError('bad_request');
      p.status = a.status;
      p.updatedAt = iso(env);
      return p;
    },
  },
  adminApplications: {
    level: 'staff',
    fn: ({ db }, a) => {
      const q = str(a?.q).toLowerCase();
      return db.applications
        .filter((x) => (!a?.programId || x.programId === a.programId) && (!a?.status || x.status === a.status) && (!a?.trackId || x.trackIds.includes(String(a.trackId))))
        .map((x) => {
          const m = db.members.find((mm) => mm.id === x.memberId);
          return { ...appView(db, x), region: x.region ?? m?.region, member: m ? { id: m.id, name: m.name, nameZh: m.nameZh, username: m.username, phone: m.phone, email: m.email, wechatId: m.wechatId, koreanLevel: m.koreanLevel } : null };
        })
        .filter((x) => regionMatches(x.region, str(a?.region, 20)))
        .filter((x) => !q || [x.member?.name, x.member?.username, x.member?.phone, x.participantName].some((v) => v?.toLowerCase().includes(q)))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
  },
  /** 최고관리자 only: full ID numbers of a program's participants, for the travel insurance list. Every view is logged. */
  programPeopleIds: {
    level: 'super',
    write: true,
    fn: ({ db, env, actor }, a) => {
      const p = need(db.programs.find((x) => x.id === a.programId));
      const apps = db.applications.filter((x) => x.programId === p.id && x.people?.length && ['pending', 'approved', 'completed'].includes(x.status));
      if (apps.some((x) => x.people!.some((y) => y.idEnc)) && !env.openId) throw new AppError('id_store_unavailable', 503);
      const rows = apps.flatMap((x) => {
        const m = db.members.find((mm) => mm.id === x.memberId);
        return x.people!.map((y) => {
          const d = y.idEnc ? env.openId!(y.idEnc) : '';
          return { applicationId: x.id, family: m?.name ?? '', phone: m?.phone ?? '', status: x.status, paid: !!x.paidAt, name: y.name, birth: y.birth, sex: y.sex, nat: y.nat, id: d ? `${d.slice(0, 6)}-${d.slice(6)}` : '', idNone: !!y.idNone, deleted: !y.idEnc && !y.idNone };
        });
      });
      (db.idLog ??= []).push({ at: iso(env), by: actor!.username, programId: p.id, action: 'view', count: rows.filter((r) => r.id).length });
      return { rows, keepDays: ID_KEEP_DAYS, runEnd: p.runEnd ?? null, log: (db.idLog ?? []).filter((l) => l.programId === p.id).slice(-20) };
    },
  },
  /** 최고관리자 only: wipe every ID number of a program (after the insurance is done). */
  deleteProgramIds: {
    level: 'super',
    write: true,
    fn: ({ db, env, actor }, a) => {
      const p = need(db.programs.find((x) => x.id === a.programId));
      const at = iso(env);
      let n = 0;
      for (const x of db.applications) if (x.programId === p.id) n += wipeIds(x, at);
      (db.idLog ??= []).push({ at, by: actor!.username, programId: p.id, action: 'delete', count: n });
      return { deleted: n };
    },
  },
  setApplicationStatus: {
    level: 'staff',
    write: true,
    fn: (c, a) => {
      const { db, env } = c;
      const app = need(db.applications.find((x) => x.id === a.id));
      if (!['pending', 'approved', 'waitlist', 'rejected'].includes(a.status)) throw new AppError('bad_request');
      app.status = a.status;
      app.statusNote = str(a.note, 500) || undefined;
      app.updatedAt = iso(env);
      if (app.status === 'rejected') wipeIds(app, app.updatedAt);
      const p = db.programs.find((x) => x.id === app.programId);
      const s = STATUS_TEXT[app.status];
      notify(c, app.memberId, {
        ko: `‘${p?.title.ko}’ 신청 상태가 [${s.ko}](으)로 바뀌었어요.${app.statusNote ? ` 안내: ${app.statusNote}` : ''}`,
        zh: `“${p?.title.zh}”的报名状态已变更为【${s.zh}】。${app.statusNote ? ` 说明：${app.statusNote}` : ''}`,
      });
      return appView(db, app);
    },
  },
  programRoster: {
    level: 'staff',
    fn: ({ db }, a) => {
      const p = need(db.programs.find((x) => x.id === a.programId));
      const sessions = db.sessions.filter((s) => s.programId === p.id).sort((x, y) => x.date.localeCompare(y.date));
      const apps = db.applications
        .filter((x) => x.programId === p.id && ['approved', 'completed'].includes(x.status))
        .map((x) => appView(db, x));
      const attendance = db.attendance.filter((x) => sessions.some((s) => s.id === x.sessionId));
      const certificates = db.certificates.filter((x) => apps.some((ap) => ap.id === x.applicationId));
      return { program: p, sessions, applications: apps, attendance, certificates };
    },
  },
  addSession: {
    level: 'staff',
    write: true,
    fn: ({ db, env }, a) => {
      const p = need(db.programs.find((x) => x.id === a.programId));
      if (!isDate(a.date)) throw new AppError('bad_date');
      if (a.trackId && !p.tracks.some((t) => t.id === a.trackId)) throw new AppError('track_required');
      const s = { id: env.randomId(), programId: p.id, trackId: a.trackId || undefined, date: a.date, title: str(a.title, 100) || undefined };
      db.sessions.push(s);
      return s;
    },
  },
  deleteSession: {
    level: 'staff',
    write: true,
    fn: ({ db }, a) => {
      db.sessions = db.sessions.filter((s) => s.id !== a.id);
      db.attendance = db.attendance.filter((x) => x.sessionId !== a.id);
      return { ok: true };
    },
  },
  setAttendance: {
    level: 'staff',
    write: true,
    fn: ({ db }, a) => {
      need(db.sessions.find((s) => s.id === a.sessionId));
      need(db.applications.find((x) => x.id === a.applicationId));
      const rec = db.attendance.find((x) => x.sessionId === a.sessionId && x.applicationId === a.applicationId);
      if (rec) rec.present = !!a.present;
      else db.attendance.push({ sessionId: a.sessionId, applicationId: a.applicationId, present: !!a.present });
      return { ok: true };
    },
  },
  issueCertificate: {
    level: 'staff',
    write: true,
    fn: (c, a) => {
      const { db, env } = c;
      const app = need(db.applications.find((x) => x.id === a.applicationId));
      if (!['approved', 'completed'].includes(app.status)) throw new AppError('not_approved');
      let cert = db.certificates.find((x) => x.applicationId === app.id);
      if (!cert) {
        const p = need(db.programs.find((x) => x.id === app.programId));
        const year = new Date(env.now()).getFullYear();
        // Next number after the highest of the year (a cancelled certificate leaves no duplicate).
        const n = Math.max(0, ...db.certificates.filter((x) => x.number.startsWith(`${year}-`)).map((x) => Number(x.number.slice(5)) || 0)) + 1;
        cert = {
          id: env.randomId(), number: `${year}-${String(n).padStart(4, '0')}`, applicationId: app.id, memberId: app.memberId,
          participantName: participantName(db, app), programTitle: p.title, period: str(a.period, 100), issuedAt: iso(env).slice(0, 10),
        } satisfies Certificate;
        db.certificates.push(cert);
        notify(c, app.memberId, {
          ko: `‘${p.title.ko}’ 수료증이 발급되었어요. 마이페이지에서 확인하세요.`,
          zh: `“${p.title.zh}”结业证书已发放，请在我的页面查看。`,
        });
      }
      app.status = 'completed';
      app.updatedAt = iso(env);
      return cert;
    },
  },
  updateCertificate: {
    level: 'staff',
    write: true,
    fn: ({ db }, a) => {
      const cert = need(db.certificates.find((x) => x.id === a.id));
      if (a.participantName !== undefined) {
        const n = str(a.participantName, 40);
        if (!n) throw new AppError('name_required');
        cert.participantName = n;
      }
      if (a.period !== undefined) cert.period = str(a.period, 100);
      if (a.issuedAt !== undefined) {
        if (!isDate(a.issuedAt)) throw new AppError('bad_date');
        cert.issuedAt = a.issuedAt;
      }
      return cert;
    },
  },
  // Undo a completion done by mistake: the certificate is removed and the participant is back to 승인.
  cancelCertificate: {
    level: 'staff',
    write: true,
    fn: (c, a) => {
      const { db, env } = c;
      const cert = need(db.certificates.find((x) => x.id === a.id));
      db.certificates = db.certificates.filter((x) => x.id !== cert.id);
      const app = db.applications.find((x) => x.id === cert.applicationId);
      if (app && app.status === 'completed') {
        app.status = 'approved';
        app.updatedAt = iso(env);
      }
      notify(c, cert.memberId, {
        ko: `‘${cert.programTitle.ko}’ 수료증은 잘못 발급되어 취소되었어요.`,
        zh: `“${cert.programTitle.zh}”结业证书因误发已取消。`,
      });
      return { ok: true };
    },
  },
  // ---- 단체 문자 (최고관리자) ----
  smsRecipients: {
    level: 'super',
    fn: (c, a) => {
      const { list, all, target } = smsTargets(c.db, a);
      return {
        count: list.length, target, configured: c.env.smsConfigured, names: list.slice(0, 8).map((m) => m.name),
        // Program applicants, for picking people one by one.
        people: all?.map((m) => ({ id: m.id, name: m.nameZh ? `${m.name} (${m.nameZh})` : m.name, phone: m.phone.replace(/^(\d{3})\d+(\d{4})$/, '$1-****-$2') })),
      };
    },
  },
  smsSend: {
    level: 'super',
    write: true,
    fn: async (c, a) => {
      const { db, env, actor } = c;
      if (!env.smsConfigured || !env.sendSms) throw new AppError('sms_unavailable', 503);
      const body = str(a.text, 1500).trim();
      if (!body) throw new AppError('required_missing');
      const { list, target, kind } = smsTargets(db, a);
      if (!list.length) throw new AppError('no_recipients');
      // 광고성 문자: (광고) 표시와 무료 수신거부 방법이 필요하고, 밤 9시~아침 8시에는 보낼 수 없어요.
      const hour = new Date(env.now() + 9 * 3600_000).getUTCHours();
      if (kind === 'news' && (hour >= 21 || hour < 8)) throw new AppError('sms_night');
      const text = kind === 'news'
        ? `(광고)[다문화행복센터]\n${body}\n수신거부: 마이페이지에서 문자 수신 해제`
        : `[다문화행복센터]\n${body}`;
      let sent = 0, failed = 0;
      const info = { ids: [] as string[], errors: [] as string[] };
      const queue = [...new Map(list.map((m) => [m.phone, m])).values()];
      const worker = async () => { for (let m = queue.shift(); m; m = queue.shift()) (await env.sendSms!(m.phone, text, info).catch(() => false)) ? sent++ : failed++; };
      await Promise.all(Array.from({ length: 4 }, worker));
      const st = env.smsStatus ? await env.smsStatus().catch(() => null) : null;
      const log: SmsCampaign = {
        id: env.randomId(), at: iso(env), by: actor!.name, kind, target, text, total: sent + failed, sent, failed,
        ...(info.ids.length ? { providerIds: info.ids } : {}),
        ...(info.errors.length ? { errors: [...new Set(info.errors)].slice(0, 5) } : {}),
        ...(st?.testmode ? { testmode: true } : {}),
      };
      (db.smsLog ??= []).unshift(log);
      db.smsLog = db.smsLog.slice(0, 200);
      return log;
    },
  },
  smsHistory: {
    level: 'super',
    fn: ({ db }) => db.smsLog ?? [],
  },
  // 알리고 account check: test mode and remaining message counts (so a "성공" that never arrives can be explained).
  smsStatus: {
    level: 'super',
    fn: async ({ env }) => (env.smsStatus ? await env.smsStatus().catch(() => null) : null),
  },
  // Real delivery result of one campaign, asked from 알리고 by its message ids.
  smsDelivery: {
    level: 'super',
    fn: async ({ db, env }, a) => {
      const log = (db.smsLog ?? []).find((l) => l.id === str(a.id, 80));
      if (!log) throw new AppError('not_found', 404);
      if (!log.providerIds?.length || !env.smsDelivery) return { states: {}, error: '이 문자는 전달 결과를 확인할 수 없어요 (예전 기록이거나 알리고가 아니에요)' };
      return env.smsDelivery(log.providerIds);
    },
  },
  adminCertificates: {
    level: 'staff',
    fn: ({ db }) => db.certificates.slice().sort((a, b) => b.number.localeCompare(a.number)),
  },
  adminMembers: {
    level: 'staff',
    fn: ({ db }, a) => {
      const q = str(a?.q).toLowerCase();
      const qDigits = normPhone(q);
      return db.members
        .filter((m) => !a?.tag || m.tags.includes(a.tag))
        .filter((m) => !a?.role || m.role === a.role)
        .filter((m) => regionMatches(m.region, str(a?.region, 20)))
        .filter((m) => !q || m.name.toLowerCase().includes(q) || (m.nameZh ?? '').includes(q) || m.username.includes(q) || (qDigits.length >= 3 && m.phone.includes(qDigits)) || (m.wechatId ?? '').toLowerCase().includes(q) || (m.email ?? '').includes(q))
        .map((m) => {
          const apps = db.applications.filter((x) => x.memberId === m.id);
          // Programs this member took part in (승인·수료), newest first, one entry per program.
          const joined = [...new Set(apps.filter((x) => JOINED.includes(x.status)).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((x) => x.programId))]
            .map((pid) => ({ id: pid, title: db.programs.find((p) => p.id === pid)?.title.ko ?? '' }));
          return { ...strip(m), applications: apps.length, joined, appliedTo: [...new Set(apps.filter((x) => !['cancelled', 'rejected'].includes(x.status)).map((x) => x.programId))] };
        })
        .filter((m) => !a?.programId || m.appliedTo.includes(str(a.programId, 60)))
        .map(({ appliedTo: _ap, ...m }) => m)
        .sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    },
  },
  adminMember: {
    level: 'staff',
    fn: ({ db }, a) => {
      const m = need(db.members.find((x) => x.id === a.id));
      return {
        member: strip(m),
        children: db.children.filter((ch) => ch.guardianId === m.id),
        applications: db.applications.filter((x) => x.memberId === m.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((x) => {
          const p = db.programs.find((pp) => pp.id === x.programId);
          return { ...appView(db, x), category: p?.category, runStart: p?.runStart, runEnd: p?.runEnd };
        }),
        volunteers: db.volunteers.filter((v) => v.memberId === m.id),
      };
    },
  },
  // 최고관리자가 회원 정보를 직접 고쳐요 (아이디·비밀번호·동의 기록은 제외).
  adminUpdateMember: {
    level: 'super',
    write: true,
    fn: ({ db }, a) => {
      const m = need(db.members.find((x) => x.id === a.id));
      const name = str(a.name, 20).trim();
      if (!isHangulName(name)) throw new AppError('bad_name');
      const nameZh = str(a.nameZh, 20).trim();
      if (nameZh && !isChineseName(nameZh)) throw new AppError('bad_name_zh');
      const phone = normPhone(a.phone);
      if (!isMemberPhone(phone)) throw new AppError('bad_phone');
      const email = str(a.email, 120).trim();
      if (email && !isEmail(email)) throw new AppError('bad_email');
      if (phone !== m.phone) { m.phone = phone; m.phoneVerified = 'none'; }
      if (email !== (m.email ?? '')) { m.email = email || undefined; m.emailVerified = 'none'; }
      m.name = name;
      m.nameZh = nameZh || undefined;
      m.wechatId = str(a.wechatId, 60).trim() || undefined;
      m.koreanLevel = ['none', 'beginner', 'intermediate', 'advanced'].includes(a.koreanLevel) ? a.koreanLevel : undefined;
      if (a.lang === 'ko' || a.lang === 'zh') m.preferredLang = a.lang;
      m.region = a.region?.code ? cleanRegion(a.region) : undefined;
      return strip(m);
    },
  },
  setMemberTags: {
    level: 'staff',
    write: true,
    fn: ({ db }, a) => {
      const m = need(db.members.find((x) => x.id === a.id));
      m.tags = Array.from(new Set((Array.isArray(a.tags) ? a.tags : []).map((t: unknown) => str(t, 30)).filter(Boolean)));
      if (a.adminMemo !== undefined) m.adminMemo = str(a.adminMemo, 1000) || undefined;
      return strip(m);
    },
  },
  addVolunteerLog: {
    level: 'staff',
    write: true,
    fn: ({ db, env }, a) => {
      const member = a.memberId ? db.members.find((m) => m.id === a.memberId) : undefined;
      const name = member?.name ?? str(a.name, 40);
      const hours = Number(a.hours);
      if (!name || !isDate(a.date) || !str(a.content) || !(hours > 0 && hours <= 24)) throw new AppError('required_missing');
      const log: VolunteerLog = { id: env.randomId(), memberId: member?.id, name, date: a.date, content: str(a.content, 500), hours: Math.round(hours * 10) / 10, createdAt: iso(env) };
      db.volunteers.push(log);
      if (member && !member.tags.includes('volunteer')) member.tags.push('volunteer');
      return log;
    },
  },
  deleteVolunteerLog: {
    level: 'staff',
    write: true,
    fn: ({ db }, a) => {
      db.volunteers = db.volunteers.filter((v) => v.id !== a.id);
      return { ok: true };
    },
  },
  volunteerLogs: {
    level: 'staff',
    fn: ({ db }, a) => {
      const q = str(a?.q).toLowerCase();
      const logs = db.volunteers
        .filter((v) => (!a?.from || v.date >= a.from) && (!a?.to || v.date <= a.to) && (!q || v.name.toLowerCase().includes(q)))
        .sort((x, y) => y.date.localeCompare(x.date));
      const byPerson = new Map<string, { name: string; days: number; hours: number }>();
      for (const v of logs) {
        const k = v.memberId ?? `n:${v.name}`;
        const row = byPerson.get(k) ?? { name: v.name, days: 0, hours: 0 };
        row.days += 1;
        row.hours = Math.round((row.hours + v.hours) * 10) / 10;
        byPerson.set(k, row);
      }
      return { logs, totals: [...byPerson.values()], totalHours: Math.round(logs.reduce((s, v) => s + v.hours, 0) * 10) / 10 };
    },
  },
  report: {
    level: 'staff',
    fn: ({ db }, a) => {
      const from = isDate(a?.from) ? a.from : '0000-01-01';
      const to = isDate(a?.to) ? a.to : '9999-12-31';
      const ids: string[] = Array.isArray(a?.programIds) && a.programIds.length ? a.programIds : db.programs.map((p) => p.id);
      const allKeys = new Set<string>();
      let allVisits = 0;
      const rows = ids
        .map((id) => db.programs.find((p) => p.id === id))
        .filter((p): p is Program => !!p)
        .map((p) => {
          const sessions = db.sessions.filter((s) => s.programId === p.id && s.date >= from && s.date <= to).sort((x, y) => x.date.localeCompare(y.date));
          const keys = new Set<string>();
          let visits = 0;
          const perSession = sessions.map((s) => {
            const present = db.attendance.filter((x) => x.sessionId === s.id && x.present);
            for (const x of present) {
              const app = db.applications.find((ap) => ap.id === x.applicationId);
              if (app) {
                keys.add(participantKey(app));
                allKeys.add(participantKey(app));
              }
            }
            visits += present.length;
            return { date: s.date, track: p.tracks.find((t) => t.id === s.trackId)?.name.ko ?? '', title: s.title ?? '', present: present.length };
          });
          allVisits += visits;
          const photos = db.photos.filter((ph) => ph.programId === p.id && ph.src && ph.date && ph.date >= from && ph.date <= to);
          return { programId: p.id, title: p.title, sessions: sessions.length, participants: keys.size, visits, perSession, photos };
        });
      return { from: a?.from ?? '', to: a?.to ?? '', rows, totals: { sessions: rows.reduce((s, r) => s + r.sessions, 0), participants: allKeys.size, visits: allVisits } };
    },
  },
  adminPosts: {
    level: 'staff',
    fn: ({ db }) => db.posts.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  },
  savePost: {
    level: 'staff',
    write: true,
    fn: (c, a) => {
      const { db, env } = c;
      const existingType = a.id ? db.posts.find((p) => p.id === a.id)?.type : undefined;
      const type = existingType === 'blog' ? 'blog' : ['notice', 'review', 'life'].includes(a.type) ? a.type : 'notice';
      const data = { type, title: l10n(a.title, 200), body: l10n(a.body), photoIds: Array.isArray(a.photoIds) ? a.photoIds.map(String) : [], published: !!a.published };
      if (!data.title.ko && !data.title.zh) throw new AppError('required_missing');
      const existing = a.id ? db.posts.find((p) => p.id === a.id) : undefined;
      let post: Post;
      if (existing) {
        Object.assign(existing, data, { updatedAt: iso(env) });
        post = existing;
      } else {
        post = { id: env.randomId(), ...data, createdAt: iso(env), updatedAt: iso(env) } as Post;
        db.posts.push(post);
      }
      if (a.announce && post.published) announcePost(c, post);
      return post;
    },
  },
  deletePost: {
    level: 'staff',
    write: true,
    fn: ({ db }, a) => {
      const gone = db.posts.find((p) => p.id === a.id);
      if (gone?.externalId) db.settings.blogIgnored = [...(db.settings.blogIgnored ?? []), gone.externalId];
      db.posts = db.posts.filter((p) => p.id !== a.id);
      return { ok: true };
    },
  },
  syncBlog: {
    level: 'staff',
    write: true,
    fn: async (c) => {
      const { db, env } = c;
      if (!env.fetchText) throw new AppError('blog_preview');
      const id = db.settings.blogId ?? '';
      if (!isBlogId(id)) throw new AppError('blog_not_set');
      let xml: string;
      try { xml = await env.fetchText(blogFeedUrl(id)); } catch { throw new AppError('blog_fetch_failed', 502); }
      const before = new Set(db.posts.map((p) => p.id));
      const r = mergeBlogItems(db, parseNaverRss(xml, id), env);
      // A new blog post from the last 3 days is announced to members (older ones found late are not).
      const recent = new Date(env.now() - 3 * 86_400_000).toISOString();
      for (const p of db.posts.filter((x) => !before.has(x.id) && x.type === 'blog' && x.published && x.createdAt >= recent).slice(0, 3)) announcePost(c, p);
      // Then copy whole posts (text and pictures, as on Naver) for blog links not copied yet: a few per run.
      let copied = 0;
      if (env.fetchImage) {
        const todo = db.posts.filter((p) => p.type === 'blog' && p.externalId && p.externalUrl && !p.copiedAt).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 5);
        for (const p of todo) {
          try { await handlers.importBlogPost.fn(c, { url: p.externalUrl, type: 'blog' }); copied += 1; }
          catch (e) { p.copiedAt = iso(env); console.warn('blog copy failed', p.externalId, e instanceof AppError ? e.code : e); }
        }
      }
      return { ...r, copied };
    },
  },
  // Copy one post of the center's own Naver blog (text + pictures) into a homepage post (Noah 2026-12-10).
  importBlogPost: {
    level: 'staff',
    write: true,
    fn: async ({ db, env }, a) => {
      if (!env.fetchText || !env.fetchImage) throw new AppError('blog_preview');
      const ref = parseBlogUrl(str(a?.url, 500));
      if (!ref) throw new AppError('blog_bad_url');
      if (ref.blogId.toLowerCase() !== (db.settings.blogId ?? '').toLowerCase()) throw new AppError('blog_not_own');
      const type: PostType = (['life', 'notice', 'review', 'blog'] as const).includes(a?.type) ? a.type : 'life';
      let html: string;
      try { html = await env.fetchText(blogPostViewUrl(ref.blogId, ref.logNo)); } catch { throw new AppError('blog_fetch_failed', 502); }
      const parsed = parseBlogPostHtml(html);
      if (!parsed.title && !parsed.text) throw new AppError('blog_parse_failed', 502);
      const t = iso(env);
      const photoIds: string[] = [];
      const idOf: (string | undefined)[] = [];
      let failed = 0;
      for (const [i, url] of parsed.images.entries()) {
        try {
          const src = await env.saveUpload(await env.fetchImage(url));
          const id = env.randomId();
          // 'blog' marks pictures copied from a blog post; they show only inside that post.
          db.photos.push({ id, src, caption: { ko: '', zh: '' }, categories: ['blog'], featured: false, public: true, order: 90 + i });
          photoIds.push(id);
          idOf[i] = id;
        } catch { failed += 1; }
      }
      const text = parsed.text.replace(/\[\[img:(\d+)\]\]\n?/g, (_, n) => (idOf[Number(n)] ? `[[photo:${idOf[Number(n)]}]]\n` : ''));
      const link = `https://blog.naver.com/${ref.blogId}/${ref.logNo}`;
      const existing = db.posts.find((p) => p.externalId === ref.logNo);
      if (existing) {
        // Copying again replaces the pictures an earlier copy made.
        const old = new Set(existing.photoIds);
        db.photos = db.photos.filter((ph) => !(old.has(ph.id) && (ph.categories.includes('blog') || (!ph.categories.length && ph.caption.ko === existing.title.ko))));
      }
      const data = { type, title: { ko: parsed.title, zh: existing?.title.zh ?? '' }, body: { ko: text, zh: '' }, photoIds, published: existing?.published ?? true, updatedAt: t, externalUrl: link, externalId: ref.logNo, copiedAt: t };
      let id: string;
      if (existing) { Object.assign(existing, data); id = existing.id; }
      else { id = env.randomId(); db.posts.push({ id, createdAt: t, ...data }); }
      return { id, title: parsed.title, chars: parsed.text.length, images: photoIds.length, failed };
    },
  },
  adminPhotos: {
    level: 'staff',
    fn: ({ db }) => db.photos.slice().sort((a, b) => a.order - b.order),
  },
  savePhoto: {
    level: 'staff',
    write: true,
    fn: async ({ db, env }, a) => {
      const existing = a.id ? db.photos.find((p) => p.id === a.id) : undefined;
      let src = existing?.src;
      if (typeof a.dataUrl === 'string' && a.dataUrl.startsWith('data:image/')) {
        if (a.dataUrl.length > 15_000_000) throw new AppError('file_too_large', 413);
        src = await env.saveUpload(a.dataUrl);
      }
      const data: Omit<Photo, 'id'> = {
        src,
        slot: a.slot ? Number(a.slot) : undefined,
        caption: l10n(a.caption, 300),
        eventName: a.eventName?.ko || a.eventName?.zh ? l10n(a.eventName, 200) : undefined,
        year: str(a.year, 10) || undefined,
        credit: a.credit?.ko || a.credit?.zh ? l10n(a.credit, 300) : undefined,
        categories: Array.isArray(a.categories) ? a.categories.map((x: unknown) => str(x, 20)) : [],
        programId: str(a.programId, 40) || undefined,
        date: isDate(a.date) ? a.date : undefined,
        featured: !!a.featured,
        public: !!a.public,
        order: Number(a.order) || 50,
      };
      if (data.featured) db.photos.forEach((p) => { p.featured = false; });
      if (existing) {
        Object.assign(existing, data);
        return existing;
      }
      const ph: Photo = { id: env.randomId(), ...data };
      db.photos.push(ph);
      return ph;
    },
  },
  deletePhoto: {
    level: 'staff',
    write: true,
    fn: ({ db }, a) => {
      db.photos = db.photos.filter((p) => p.id !== a.id);
      return { ok: true };
    },
  },
  adminInquiries: {
    level: 'staff',
    fn: ({ db }) => db.inquiries.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  },
  setInquiryHandled: {
    level: 'staff',
    write: true,
    fn: ({ db }, a) => {
      const q = need(db.inquiries.find((x) => x.id === a.id));
      if (a.handled !== undefined) q.handled = !!a.handled;
      if (a.staffNote !== undefined) q.staffNote = str(a.staffNote, 2000) || undefined;
      return q;
    },
  },


  // ----- accounting (최고관리자 only) -----
  acctGet: {
    level: 'super',
    fn: ({ db }) => acctOf(db),
  },
  acctSavePurchase: {
    level: 'super',
    write: true,
    fn: async (c, a) => {
      const A = acctOf(c.db);
      const existing = a.id ? A.purchases.find((x) => x.id === a.id) : undefined;
      if (!isDate(a.date)) throw new AppError('bad_date');
      const amount = money(a.amount);
      if (!str(a.description) || amount <= 0) throw new AppError('required_missing');
      const files = await keepFiles(c, a.attachments, existing?.attachments);
      const data = {
        date: a.date, period: /^\d{4}-\d{2}$/.test(a.period) ? a.period : a.date.slice(0, 7),
        description: str(a.description, 300), project: str(a.project, 80), category: str(a.category, 80),
        payer: str(a.payer, 60), method: str(a.method, 40), amount,
        claimState: (['unclaimed', 'claimed', 'unknown'].includes(a.claimState) ? a.claimState : 'unclaimed') as AcctPurchase['claimState'],
        claimedDate: isDate(a.claimedDate) ? a.claimedDate : undefined,
        receipt: str(a.receipt, 500), note: str(a.note, 1000), attachments: files, updatedAt: iso(c.env),
      };
      if (existing) {
        Object.assign(existing, data);
        audit(c, `개인 선결제 수정: ${existing.description} ${won(existing.amount)}`);
        return existing;
      }
      const p: AcctPurchase = { id: c.env.randomId(), payments: [], ...data };
      A.purchases.push(p);
      audit(c, `개인 선결제 추가: ${p.description} ${won(p.amount)}`);
      return p;
    },
  },
  acctAddPayment: {
    level: 'super',
    write: true,
    fn: (c, a) => {
      const A = acctOf(c.db);
      const p = need(A.purchases.find((x) => x.id === a.purchaseId));
      if (!isDate(a.date)) throw new AppError('bad_date');
      const amount = money(a.amount);
      const fee = money(a.fee);
      if (amount <= 0) throw new AppError('required_missing');
      p.payments.push({ id: c.env.randomId(), date: a.date, amount, fee });
      if (p.claimState !== 'claimed') { p.claimState = 'claimed'; p.claimedDate = p.claimedDate ?? a.date; }
      p.updatedAt = iso(c.env);
      if (a.addBank) {
        A.bank.push({
          id: c.env.randomId(), date: a.date, type: '출금', amount: amount + fee, description: `개인 선결제 상환: ${p.description}`,
          category: '개인선결제 정산', project: p.project, method: '센터 계좌', note: fee ? `수수료 ${won(fee)} 포함` : '', review: '', receipt: '',
          purchaseId: p.id, updatedAt: iso(c.env),
        });
      }
      audit(c, `상환 기록: ${p.description} ${won(amount)}${fee ? ` (수수료 ${won(fee)})` : ''}`);
      return p;
    },
  },
  acctDeletePayment: {
    level: 'super',
    write: true,
    fn: (c, a) => {
      const p = need(acctOf(c.db).purchases.find((x) => x.id === a.purchaseId));
      const pay = need(p.payments.find((x) => x.id === a.paymentId));
      p.payments = p.payments.filter((x) => x !== pay);
      audit(c, `상환 기록 삭제: ${p.description} ${won(pay.amount)}`);
      return p;
    },
  },
  acctSaveBank: {
    level: 'super',
    write: true,
    fn: (c, a) => {
      const A = acctOf(c.db);
      const existing = a.id ? A.bank.find((x) => x.id === a.id) : undefined;
      if (!isDate(a.date)) throw new AppError('bad_date');
      const amount = money(a.amount);
      if (!str(a.description) || amount <= 0) throw new AppError('required_missing');
      const data = {
        date: a.date, time: str(a.time, 8) || undefined, type: (a.type === '입금' ? '입금' : '출금') as AcctBank['type'], amount,
        description: str(a.description, 300), category: str(a.category, 80), project: str(a.project, 80), method: str(a.method, 40) || '센터 계좌',
        note: str(a.note, 1000), review: str(a.review, 1000), receipt: str(a.receipt, 500),
        purchaseId: A.purchases.some((x) => x.id === a.purchaseId) ? a.purchaseId : undefined, updatedAt: iso(c.env),
      };
      if (existing) {
        Object.assign(existing, data);
        audit(c, `입출금 수정: ${existing.date} ${existing.type} ${won(existing.amount)} ${existing.description}`);
        return existing;
      }
      const b: AcctBank = { id: c.env.randomId(), ...data };
      A.bank.push(b);
      audit(c, `입출금 추가: ${b.date} ${b.type} ${won(b.amount)} ${b.description}`);
      return b;
    },
  },
  acctDelete: {
    level: 'super',
    write: true,
    fn: (c, a) => {
      const A = acctOf(c.db);
      const list = a.kind === 'purchase' ? A.purchases : A.bank;
      const item = need((list as (AcctBank | AcctPurchase)[]).find((x) => x.id === a.id));
      if (a.kind === 'purchase') A.purchases = A.purchases.filter((x) => x !== item);
      else A.bank = A.bank.filter((x) => x !== item);
      A.voided.push({ ...item, updatedAt: iso(c.env) });
      audit(c, `${a.kind === 'purchase' ? '개인 선결제' : '입출금'} 삭제(보관): ${item.description} ${won(item.amount)}`);
      return { ok: true };
    },
  },
  /** Add bank lines read from a statement. A line is skipped when the books already hold as many lines with the same
   *  date, type and amount, so lines typed in by hand are not doubled. */
  acctAddBankLines: {
    level: 'super',
    write: true,
    fn: (c, a) => {
      const A = acctOf(c.db);
      const k = (x: { date: string; type: string; amount: number }) => `${x.date}|${x.type}|${x.amount}`;
      const have = new Map<string, number>();
      for (const x of A.bank) have.set(k(x), (have.get(k(x)) ?? 0) + 1);
      const seen = new Map<string, number>();
      let added = 0, skipped = 0;
      for (const l of Array.isArray(a.lines) ? a.lines : []) {
        if (!isDate(l.date) || !(money(l.amount) > 0)) continue;
        const line = { date: l.date, type: (l.type === '입금' ? '입금' : '출금') as AcctBank['type'], amount: money(l.amount) };
        const n = (seen.get(k(line)) ?? 0) + 1; seen.set(k(line), n);
        if (n <= (have.get(k(line)) ?? 0)) { skipped++; continue; }
        A.bank.push({
          id: c.env.randomId(), ...line, time: str(l.time, 8) || undefined,
          description: str(l.description, 300), category: str(l.category, 80), project: str(l.project, 80), method: '센터 계좌',
          note: str(l.note, 1000), review: str(l.review, 1000), receipt: '', bankDescription: str(l.bankDescription, 200) || undefined,
          bankBalance: Number.isFinite(Number(l.bankBalance)) ? Number(l.bankBalance) : undefined, updatedAt: iso(c.env),
        });
        added++;
      }
      // Corrections to lines already in the books, found by date + time + type + amount.
      let updated = 0;
      for (const u of Array.isArray(a.updates) ? a.updates : []) {
        const m = u.match ?? {};
        const line = A.bank.find((x) => x.date === m.date && x.type === m.type && x.amount === money(m.amount) && (!m.time || x.time === m.time));
        if (!line) continue;
        const s = u.set ?? {};
        for (const f of ['description', 'category', 'project', 'note', 'review', 'receipt'] as const) if (typeof s[f] === 'string') line[f] = str(s[f], 1000);
        if (s.amount !== undefined && money(s.amount) > 0) line.amount = money(s.amount);
        line.updatedAt = iso(c.env);
        updated++;
      }
      audit(c, `통장 내역 추가: ${added}건 (이미 있던 ${skipped}건 건너뜀)${updated ? `, 고침 ${updated}건` : ''}`);
      return { added, skipped, updated };
    },
  },
  acctSaveOpening: {
    level: 'super',
    write: true,
    fn: (c, a) => {
      const A = acctOf(c.db);
      A.opening = isDate(a.date) ? { date: a.date, amount: Math.round(Number(a.amount) || 0), note: str(a.note, 500) } : undefined;
      audit(c, `통장 기초잔액 설정: ${A.opening ? `${A.opening.date} ${won(A.opening.amount)}` : '없음'}`);
      return A;
    },
  },
  acctSaveNotes: {
    level: 'super',
    write: true,
    fn: (c, a) => {
      const A = acctOf(c.db);
      A.notes = (Array.isArray(a.notes) ? a.notes : []).map((x: unknown) => str(x, 1000)).filter(Boolean).slice(0, 100);
      return A;
    },
  },
  /** Bring in everything from the old accounting site's /api/finance export, with its receipt files. */
  acctImport: {
    level: 'super',
    write: true,
    fn: async (c, a) => {
      const st = a?.data?.state ?? a?.data;
      if (!st || !Array.isArray(st.purchases) || !Array.isArray(st.bank)) throw new AppError('bad_import');
      const A = acctOf(c.db);
      if ((A.purchases.length || A.bank.length) && !a.replace) throw new AppError('acct_not_empty', 409);
      const files: Record<string, string> = a.files && typeof a.files === 'object' ? a.files : {};
      const t = iso(c.env);
      const purchases: AcctPurchase[] = [];
      let missingFiles = 0;
      for (const p of st.purchases) {
        if (p.deleted || p.mergedInto) continue; // removed or merged into another record on the old site
        const payments = (Array.isArray(p.payments) ? p.payments : []).map((x: any) => ({
          id: str(x.id, 60) || c.env.randomId(), date: isDate(x.date) ? x.date : str(p.lastReimbursedDate, 10), amount: money(x.amount), fee: money(x.fee),
        }));
        const paid = payments.reduce((n: number, x: { amount: number }) => n + x.amount, 0);
        if (money(p.reimbursed) > paid) payments.push({ id: c.env.randomId(), date: str(p.lastReimbursedDate, 10) || str(p.date, 10), amount: money(p.reimbursed) - paid, fee: 0 });
        const attachments: AcctFile[] = [];
        for (const f of Array.isArray(p.attachments) ? p.attachments : []) {
          const key = String(f.key ?? '').split('/').pop() ?? '';
          const dataUrl = files[key];
          if (!dataUrl) { missingFiles += 1; continue; }
          attachments.push(await storeFile(c, dataUrl, str(f.name, 200) || key));
        }
        purchases.push({
          id: str(p.id, 60) || c.env.randomId(), date: str(p.date, 10), period: str(p.period, 7) || str(p.date, 7), description: str(p.description, 300),
          project: str(p.project, 80), category: str(p.category, 80), payer: str(p.payer, 60), method: str(p.method, 40), amount: money(p.amount),
          claimState: ['unclaimed', 'claimed', 'unknown'].includes(p.claimState) ? p.claimState : 'unknown',
          claimedDate: isDate(p.claimedDate) ? p.claimedDate : undefined, payments, receipt: str(p.receipt, 500), note: str(p.note, 1000),
          attachments, sourceRow: str(p.sourceRow, 120) || undefined, updatedAt: t,
        });
      }
      const bankOf = (b: any): AcctBank => ({
        id: str(b.id, 60) || c.env.randomId(), date: str(b.date, 10), time: str(b.bankTime, 8) || undefined, type: b.type === '입금' ? '입금' : '출금',
        amount: money(b.amount), description: str(b.description, 300), category: str(b.category, 80), project: str(b.project, 80),
        method: str(b.method, 40), note: str(b.note, 1000), review: str(b.review, 1000), receipt: str(b.receipt, 500),
        purchaseId: str(b.purchaseId, 60) || undefined, bankDescription: str(b.bankDescription, 300) || undefined,
        bankBalance: typeof b.bankBalance === 'number' ? b.bankBalance : undefined, sourceRow: str(b.sourceRow, 120) || undefined, updatedAt: t,
      });
      const rec = st.source?.bankReconciliation;
      const next: Accounting = {
        purchases,
        bank: st.bank.map(bankOf),
        voided: (Array.isArray(st.voidedBank) ? st.voidedBank : []).map(bankOf),
        audit: (Array.isArray(st.audit) ? st.audit : []).map((x: any) => ({ id: str(x.id, 60) || c.env.randomId(), at: str(x.at, 40), actor: str(x.actor, 80), detail: str(x.detail, 1000) })),
        opening: rec && isDate(rec.fromDate) && typeof rec.opening === 'number'
          ? { date: rec.fromDate, amount: rec.opening, note: `이전 회계 사이트의 통장 대조값 (${str(rec.sourceName, 120)}, ${str(rec.fromDate, 10)}~${str(rec.toDate, 10)}). 실제 통장과 확인해 주세요.` }
          : undefined,
        notes: (Array.isArray(st.source?.warnings) ? st.source.warnings : []).map((x: unknown) => str(x, 1000)),
        importedAt: t,
      };
      c.db.acct = next;
      audit(c, `이전 회계 사이트에서 가져오기: 개인 선결제 ${purchases.length}건, 입출금 ${next.bank.length}건${missingFiles ? `, 빠진 영수증 파일 ${missingFiles}개` : ''}`);
      return { purchases: purchases.length, bank: next.bank.length, missingFiles };
    },
  },

  // ----- super admin -----
  adminSettings: {
    level: 'super',
    fn: ({ db }) => db.settings,
  },
  updateSettings: {
    level: 'super',
    write: true,
    fn: async ({ db, env }, a) => {
      const s = db.settings;
      s.address = l10n(a.address, 300);
      s.hours = l10n(a.hours, 500);
      s.phone = str(a.phone, 40);
      s.email = str(a.email, 120);
      s.mapUrl = /^https:\/\//.test(str(a.mapUrl)) ? str(a.mapUrl, 500) : '';
      s.sns = (Array.isArray(a.sns) ? a.sns : [])
        .map((x: any) => ({ label: str(x.label, 40), url: str(x.url, 300) }))
        .filter((x: { label: string; url: string }) => x.label && /^https:\/\//.test(x.url));
      s.greeting = l10n(a.greeting);
      s.story = l10n(a.story);
      if (a.accountingUrl !== undefined) s.accountingUrl = /^https:\/\//.test(str(a.accountingUrl)) ? str(a.accountingUrl, 500) : '';
      if (a.accountingSheetUrl !== undefined) s.accountingSheetUrl = /^https:\/\//.test(str(a.accountingSheetUrl)) ? str(a.accountingSheetUrl, 500) : '';
      if (a.blogId !== undefined) {
        const b = str(a.blogId, 40);
        if (b && !isBlogId(b)) throw new AppError('blog_not_set');
        s.blogId = b;
      }
      // Search console codes: the whole <meta ...> tag or just its content value can be pasted.
      // Several codes may be kept (one per site address, e.g. old and new domain), separated by spaces.
      const code = (v: unknown) => {
        const t = str(v, 1000);
        const tags = [...t.matchAll(/content=["']([^"']+)["']/g)].map((m) => m[1]);
        const parts = [...t.replace(/<meta[^>]*>/gi, ' ').split(/[\s,]+/), ...tags];
        return [...new Set(parts.map((x) => x.replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 100)).filter(Boolean))].slice(0, 5).join(' ');
      };
      if (a.googleVerify !== undefined) s.googleVerify = code(a.googleVerify) || undefined;
      if (a.naverVerify !== undefined) s.naverVerify = code(a.naverVerify) || undefined;
      s.directorName = str(a.directorName, 40);
      if (a.regNo !== undefined) s.regNo = str(a.regNo, 40);
      if (a.donateInfo !== undefined) s.donateInfo = l10n(a.donateInfo, 1000);
      s.directorTitle = l10n(a.directorTitle, 40);
      if (a.removeSeal) s.sealImage = undefined;
      if (typeof a.sealDataUrl === 'string' && a.sealDataUrl.startsWith('data:image/')) s.sealImage = await env.saveUpload(a.sealDataUrl);
      return s;
    },
  },
  setRole: {
    level: 'super',
    write: true,
    fn: ({ db, actor }, a) => {
      const m = need(db.members.find((x) => x.id === a.id));
      const role: Role = ['member', 'staff', 'super'].includes(a.role) ? a.role : 'member';
      if (m.id === actor!.id && role !== 'super') throw new AppError('cannot_demote_self');
      m.role = role;
      db.authSessions = db.authSessions.filter((s) => s.memberId !== m.id || m.id === actor!.id);
      return strip(m);
    },
  },
  adminResetPassword: {
    level: 'super',
    write: true,
    fn: async ({ db, env }, a) => {
      const m = need(db.members.find((x) => x.id === a.id));
      const temp = `tmp${env.randomCode()}`;
      m.passwordHash = await env.hash(temp);
      db.authSessions = db.authSessions.filter((s) => s.memberId !== m.id);
      return { tempPassword: temp };
    },
  },
};

const LEVEL_RANK: Record<Level, number> = { public: 0, member: 1, staff: 2, super: 3 };
const ROLE_RANK: Record<Role, number> = { member: 1, staff: 2, super: 3 };

/** Run one call. Throws AppError. The caller persists db when the result says write. */
export async function dispatch(c: Ctx, method: string, args: unknown) {
  const h = Object.prototype.hasOwnProperty.call(handlers, method) ? handlers[method] : undefined;
  if (!h) throw new AppError('not_found', 404);
  const need = LEVEL_RANK[h.level];
  if (need >= 1 && !c.actor) throw new AppError('login_required', 401);
  if (need >= 2 && ROLE_RANK[c.actor!.role] < need) throw new AppError('forbidden', 403);
  const now = c.env.now();
  c.db.codes = c.db.codes.filter((x) => x.expires > now);
  c.db.authSessions = c.db.authSessions.filter((s) => s.expires > now);
  const result = await h.fn(c, (args ?? {}) as any);
  return { result, write: !!h.write };
}

/** Build a fresh database. Preview mode also gets test accounts and sample records. */
export async function createDb(env: Env, opts: { preview: boolean; admin?: { username: string; password: string } }) {
  const db = seed({ preview: opts.preview });
  const t = iso(env);
  const mk = async (username: string, password: string, name: string, role: Role, extra: Partial<Member> = {}): Promise<Member> => ({
    id: env.randomId(), username, passwordHash: await env.hash(password), name, phone: '01000000000', phoneVerified: 'none',
    emailVerified: 'none', preferredLang: 'ko', role, tags: [], consents: { privacyAt: t, photo: false, photoAt: t }, createdAt: t, ...extra,
  });
  if (opts.admin) db.members.push(await mk(opts.admin.username, opts.admin.password, '관리자', 'super'));
  if (opts.preview) {
    db.members.push(await mk('admin', 'admin1234', '최고관리자', 'super'));
    db.members.push(await mk('staff', 'staff1234', '담당자', 'staff'));
    const sample = await mk('sample', 'sample1234', '예시회원', 'member', { phone: '01000001234', koreanLevel: 'beginner', preferredLang: 'zh', wechatId: 'sample_wechat', tags: ['korean_student', 'volunteer'] });
    db.members.push(sample);
    db.applications.push({
      id: env.randomId(), programId: 'online-korean', memberId: sample.id, participant: { kind: 'self' }, trackIds: ['beginner'],
      memo: '', status: 'pending', consents: { privacyAt: t, photo: false }, createdAt: t, updatedAt: t,
    });
    db.volunteers.push({ id: env.randomId(), memberId: sample.id, name: sample.name, date: '2026-12-05', content: '[예시] 작은도서관 정리', hours: 2, createdAt: t });
  }
  return db;
}
