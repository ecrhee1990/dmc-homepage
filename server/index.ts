// API server: keeps member data and admin rights on the server.
// Without DATA_FILE it runs in preview mode with test data (see README).
import express from 'express';
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { AppError, createDb, dispatch, purgeOldIds, resolveActor, type Env } from '../shared/core';
import { upgradeDb } from '../shared/seed';
import type { DB } from '../shared/types';
import { smsSender, emailSender, aligoStatus, aligoDelivery } from './notify';
import { renderPage, robotsTxt, sitemapXml } from './seo';
import webpush from 'web-push';
import { bankConfigured, fetchDeposits } from './bank';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const ROOT = path.resolve(import.meta.dirname, '..');
const LIVE = !!process.env.DATA_FILE;
const DATA_FILE = process.env.DATA_FILE || path.join(ROOT, 'data', 'preview-db.json');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(path.dirname(DATA_FILE), 'uploads');
// Receipts and other accounting files: never served publicly, only through /api/private for 최고관리자.
const PRIVATE_DIR = process.env.PRIVATE_DIR || path.join(path.dirname(DATA_FILE), 'private');
const PORT = Number(process.env.PORT || 8787);
const COOKIE = 'dmc_sid';
const SECURE_COOKIE = process.env.COOKIE_SECURE === 'true';

mkdirSync(path.dirname(DATA_FILE), { recursive: true });
mkdirSync(UPLOAD_DIR, { recursive: true });

// Key for ID numbers (주민·외국인등록번호): env ID_KEY (32 bytes, base64 or hex), else a key file made once in
// PRIVATE_DIR. Either way it is never in the data file, so a copy of db.json alone cannot reveal the numbers.
function idKey(): Buffer {
  const e = process.env.ID_KEY?.trim();
  if (e) {
    const k = /^[0-9a-f]{64}$/i.test(e) ? Buffer.from(e, 'hex') : Buffer.from(e, 'base64');
    if (k.length !== 32) throw new Error('ID_KEY must be 32 bytes (64 hex or 44 base64 characters)');
    return k;
  }
  const f = path.join(PRIVATE_DIR, 'id-key');
  if (!existsSync(f)) {
    mkdirSync(PRIVATE_DIR, { recursive: true });
    writeFileSync(f, randomBytes(32).toString('base64'), { mode: 0o600 });
  }
  return Buffer.from(readFileSync(f, 'utf8').trim(), 'base64');
}
let ID_KEY: Buffer | null = null;
const getIdKey = () => (ID_KEY ??= idKey());

const sms = smsSender();
const mail = emailSender();

const env: Env = {
  // Push messages to phones and browsers (Web Push). Keys are made once and kept in the data file.
  async sendPush(subs, payload) {
    if (!db.vapid) return { ok: 0, failed: ['no keys'] };
    const opts = { vapidDetails: { subject: `${(process.env.SITE_URL || 'https://happymc.kr').replace(/\/$/, '')}/ko/contact`, publicKey: db.vapid.publicKey, privateKey: db.vapid.privateKey }, TTL: 24 * 3600,
      // 'high' asks Google/Apple to wake the phone now; with the default 'normal' an idle Android phone can hold it for a long time.
      urgency: 'high' as const };
    const body = JSON.stringify(payload);
    const failed: string[] = [];
    let ok = 0;
    await Promise.all(subs.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, opts).then(() => { ok += 1; const x = db.pushSubs?.find((y) => y.id === s.id); if (x) { x.lastOkAt = new Date().toISOString(); x.lastFail = undefined; } }).catch((e: { statusCode?: number; body?: string; message?: string }) => {
      const host = (() => { try { return new URL(s.endpoint).hostname; } catch { return '?'; } })();
      const x = db.pushSubs?.find((y) => y.id === s.id);
      if (x) x.lastFail = `${new Date().toISOString()} ${e?.statusCode ?? ''} ${String(e?.body ?? e?.message ?? '').slice(0, 80)}`.trim();
      failed.push(`${host} ${e?.statusCode ?? ''} ${String(e?.body ?? e?.message ?? '').slice(0, 120)}`.trim());
      // 404/410: the browser or app no longer has this subscription.
      if (e?.statusCode === 404 || e?.statusCode === 410) { db.pushSubs = (db.pushSubs ?? []).filter((x) => x.id !== s.id); save(); }
      console.warn('push failed', host, e?.statusCode ?? e);
    })));
    save();
    return { ok, failed };
  },
  mode: LIVE ? 'live' : 'preview',
  smsConfigured: !!sms,
  emailConfigured: !!mail,
  async hash(pw) {
    const salt = randomBytes(16);
    const key = await scrypt(pw, salt, 64);
    return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
  },
  async verify(pw, stored) {
    const [kind, saltHex, keyHex] = stored.split('$');
    if (kind !== 'scrypt') return false;
    const key = await scrypt(pw, Buffer.from(saltHex, 'hex'), 64);
    const want = Buffer.from(keyHex, 'hex');
    return want.length === key.length && timingSafeEqual(key, want);
  },
  randomId: () => randomBytes(12).toString('hex'),
  // AES-256-GCM: "v1:" + base64(iv 12 | tag 16 | ciphertext)
  sealId(plain) {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', getIdKey(), iv);
    const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return `v1:${Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64')}`;
  },
  openId(sealed) {
    const b = Buffer.from(sealed.replace(/^v1:/, ''), 'base64');
    const d = createDecipheriv('aes-256-gcm', getIdKey(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  },
  randomCode: () => String(randomInt(0, 1_000_000)).padStart(6, '0'),
  sendSms: sms ?? undefined,
  smsStatus: aligoStatus,
  smsDelivery: aligoDelivery,
  sendEmail: mail ?? undefined,
  async saveUpload(dataUrl) {
    const m = /^data:image\/(jpeg|png|webp|gif);base64,(.+)$/.exec(dataUrl);
    if (!m) throw new AppError('bad_image');
    const name = `${randomBytes(10).toString('hex')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
    writeFileSync(path.join(UPLOAD_DIR, name), Buffer.from(m[2], 'base64'));
    return `/uploads/${name}`;
  },
  async savePrivate(dataUrl) {
    const m = /^data:(image\/(jpeg|png|webp|gif)|application\/pdf);base64,(.+)$/.exec(dataUrl);
    if (!m) throw new AppError('bad_file');
    mkdirSync(PRIVATE_DIR, { recursive: true });
    const ext = m[1] === 'application/pdf' ? 'pdf' : m[2] === 'jpeg' ? 'jpg' : m[2];
    const name = `${randomBytes(12).toString('hex')}.${ext}`;
    writeFileSync(path.join(PRIVATE_DIR, name), Buffer.from(m[3], 'base64'));
    return `private:${name}`;
  },
  now: () => Date.now(),
  async fetchText(url) {
    // Only the Naver blog RSS feed and single blog post pages are fetched, with a timeout and a size cap.
    if (!url.startsWith('https://rss.blog.naver.com/') && !url.startsWith('https://m.blog.naver.com/PostView.naver?')) throw new Error('host not allowed');
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: { 'User-Agent': url.includes('PostView') ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' : 'center-homepage/1.0' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const text = await r.text();
    if (text.length > 3_000_000) throw new Error('feed too large');
    return text;
  },
  async fetchImage(url) {
    // Pictures of the center's own blog posts (Naver image hosts only), max 10 MB.
    const u = new URL(url);
    if (u.protocol !== 'https:' || !/(^|\.)pstatic\.net$/.test(u.hostname)) throw new Error('host not allowed');
    const r = await fetch(u, { signal: AbortSignal.timeout(20_000), headers: { Referer: 'https://blog.naver.com/', 'User-Agent': 'Mozilla/5.0 (center-homepage)' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const type = (r.headers.get('content-type') ?? '').split(';')[0].trim();
    if (!/^image\/(jpeg|png|webp|gif)$/.test(type)) throw new Error(`not an image: ${type}`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 10_000_000) throw new Error('image too large');
    return `data:${type};base64,${buf.toString('base64')}`;
  },
};

let db: DB;
async function load() {
  if (existsSync(DATA_FILE)) {
    db = upgradeDb(JSON.parse(readFileSync(DATA_FILE, 'utf8')));
    return;
  }
  if (LIVE && !(process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD)) {
    throw new Error('First start in live mode needs ADMIN_USERNAME and ADMIN_PASSWORD to create the first super admin.');
  }
  db = await createDb(env, {
    preview: !LIVE,
    admin: LIVE ? { username: process.env.ADMIN_USERNAME!, password: process.env.ADMIN_PASSWORD! } : undefined,
  });
  save();
}
function save() {
  const tmp = `${DATA_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(db));
  renameSync(tmp, DATA_FILE);
}

// Simple per-IP throttle for sign-in and code requests.
const hits = new Map<string, { n: number; reset: number }>();
function throttled(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    hits.set(key, { n: 1, reset: now + windowMs });
    return false;
  }
  h.n += 1;
  return h.n > limit;
}
const SENSITIVE = new Set(['login', 'register', 'sendPhoneCode', 'sendRecoveryCode', 'findUsername', 'resetPassword', 'sendMyPhoneCode', 'sendEmailCode', 'submitInquiry']);

function readCookie(header: string | undefined, name: string) {
  for (const part of (header ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

const app = express();
// Behind a hosting proxy (Render, nginx): use the visitor's real IP for sign-in throttling.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
app.disable('x-powered-by');
// When SITE_URL is set (own domain), send visitors on any other address (old onrender.com, www.) there.
// API calls, health checks and Google's verification file stay reachable on the old address.
const siteHost = (() => { try { return process.env.SITE_URL ? new URL(process.env.SITE_URL).host : ''; } catch { return ''; } })();
if (siteHost) {
  app.use((req, res, next) => {
    const host = req.get('host') || '';
    if (host === siteHost || !['GET', 'HEAD'].includes(req.method)) return next();
    if (req.path.startsWith('/api/') || /^\/google[0-9a-f]+\.html$/.test(req.path)) return next();
    if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) return next();
    res.redirect(301, process.env.SITE_URL!.replace(/\/$/, '') + req.originalUrl);
  });
}
app.use(express.json({ limit: '20mb' }));
app.use((_, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.get('/api/health', (_req, res) => res.json({ ok: true, mode: env.mode }));

let queue: Promise<unknown> = Promise.resolve();
app.post('/api/rpc/:method', (req, res) => {
  // CSRF guard: browsers cannot send this header cross-site without a CORS preflight, which we never allow.
  if (req.get('X-Requested-With') !== 'dmc') return res.status(403).json({ error: 'forbidden' });
  const method = String(req.params.method);
  const ip = req.ip ?? 'unknown';
  if (SENSITIVE.has(method) && throttled(`${ip}:${method}`, 20, 10 * 60_000)) return res.status(429).json({ error: 'too_many' });
  const token = readCookie(req.headers.cookie, COOKIE);
  // Calls run one at a time so the JSON file is never written concurrently.
  queue = queue.then(async () => {
    try {
      const ctx = { db, env, actor: resolveActor(db, env, token), token: token ?? undefined };
      const { result, write } = await dispatch(ctx, method, req.body);
      if (write) save();
      const r = result as { token?: string } | null;
      if (r && typeof r === 'object' && 'token' in r && r.token) {
        res.setHeader('Set-Cookie', `${COOKIE}=${r.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 14}${SECURE_COOKIE ? '; Secure' : ''}`);
        const { token: _t, ...rest } = r as Record<string, unknown>;
        return res.json({ result: rest });
      }
      if (method === 'logout') res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
      res.json({ result });
    } catch (e) {
      if (e instanceof AppError) return res.status(e.status).json({ error: e.code });
      console.error(e);
      res.status(500).json({ error: 'server_error' });
    }
  });
});

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
app.get('/api/private/:name', (req, res) => {
  const actor = resolveActor(db, env, readCookie(req.headers.cookie, COOKIE));
  if (!actor || actor.role !== 'super') return res.status(403).send('forbidden');
  const name = String(req.params.name);
  if (!/^[a-f0-9]{24}\.(pdf|jpg|png|webp|gif)$/.test(name)) return res.status(404).send('not found');
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(path.join(PRIVATE_DIR, name), (err) => { if (err && !res.headersSent) res.status(404).send('not found'); });
});
const dist = path.join(ROOT, 'dist');
// Public address for links in sitemap and search tags (SITE_URL, else the address the visitor used).
const originOf = (req: express.Request) => (process.env.SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
app.get('/robots.txt', (req, res) => res.type('text/plain').send(robotsTxt(originOf(req))));
app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(sitemapXml(db, originOf(req))));
if (existsSync(dist)) {
  const indexHtml = readFileSync(path.join(dist, 'index.html'), 'utf8');
  // Which build is live: open pages and installed apps compare it with their own and reload when it changed.
  const build = /assets\/index-[^"']+\.js/.exec(indexHtml)?.[0] ?? '';
  app.get('/api/build', (_req, res) => { res.setHeader('Cache-Control', 'no-store'); res.json({ build }); });
  app.get('/', (_req, res) => res.redirect(301, '/ko'));
  // 생활정보 was merged into 센터 소식 (Noah 2026-12-22): old addresses move there.
  app.get(/^\/(ko|zh)\/life\/?$/, (req, res) => res.redirect(301, `/${req.params[0]}/news?type=life`));
  app.get(/^\/(ko|zh)\/life\/([a-z0-9-]+)\/?$/, (req, res) => res.redirect(301, `/${req.params[0]}/news/${req.params[1]}`));
  // Hashed bundles never change; pages must always be checked so a new deploy shows at once.
  app.use(express.static(dist, { index: false, setHeaders: (res, file) => {
    if (/[\\/]assets[\\/]/.test(file)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    // App mode files: always checked, so phones pick up a new version right after a deploy.
    else if (/(sw\.js|\.webmanifest)$/.test(file)) res.setHeader('Cache-Control', 'no-cache');
  } }));
  app.get(/^\/(?!api\/|uploads\/).*/, (req, res) => {
    const s = db.settings;
    const { html, status } = renderPage(indexHtml, db, req.path, originOf(req), { google: s.googleVerify, naver: s.naverVerify });
    res.setHeader('Cache-Control', 'no-cache');
    res.status(status).type('html').send(html);
  });
}

await load();
if (!db!.vapid) { const k = webpush.generateVAPIDKeys(); db!.vapid = { publicKey: k.publicKey, privateKey: k.privateKey }; save(); }

// Fetch new Naver blog posts into 센터 소식 at start and every BLOG_SYNC_MINUTES (default 30; 0 turns it off).
const BLOG_MIN = Number(process.env.BLOG_SYNC_MINUTES ?? 30);
function blogSync() {
  queue = queue.then(async () => {
    try {
      const { result, write } = await dispatch({ db, env, actor: SYSTEM_ACTOR(), token: undefined }, 'syncBlog', {});
      if (write) save();
      const r = result as { added: number; copied?: number };
      if (r.added || r.copied) console.log(`blog: ${r.added} new post(s), ${r.copied ?? 0} copied in full`);
    } catch (e) {
      console.warn('blog sync skipped:', e instanceof AppError ? e.code : e);
    }
  });
}
const SYSTEM_ACTOR = () => db.members.find((m) => m.role === 'super') ?? null;

// One-time accounting import: if import/acct.json is in the deployed code and the books are empty,
// load it (with receipts from import/receipts/) as the first super admin. Remove the folder afterwards.
async function importAccountingOnce() {
  const dir = path.join(ROOT, 'import');
  const file = path.join(dir, 'acct.json');
  if (!existsSync(file)) return;
  const A = db.acct;
  if (A && (A.purchases.length || A.bank.length)) { console.log('acct import skipped: books not empty'); return; }
  const files: Record<string, string> = {};
  const rdir = path.join(dir, 'receipts');
  if (existsSync(rdir)) {
    for (const name of readdirSync(rdir)) {
      const buf = readFileSync(path.join(rdir, name));
      const sig = buf.subarray(0, 4).toString('latin1');
      const type = sig.startsWith('%PDF') ? 'application/pdf' : buf[0] === 0x89 ? 'image/png' : buf[0] === 0xff ? 'image/jpeg' : '';
      if (type) files[name.replace(/\.[a-z]+$/i, '')] = `data:${type};base64,${buf.toString('base64')}`;
    }
  }
  const { result, write } = await dispatch({ db, env, actor: SYSTEM_ACTOR(), token: undefined }, 'acctImport', { data: JSON.parse(readFileSync(file, 'utf8')), files });
  if (write) save();
  console.log('acct import done:', JSON.stringify(result));
}
// Fix for the first live import (2026-12-09): two old-site records that had been merged into
// '탕비실 정리함 티박스 · 종이컵 휴지통 & 17곡쑥차' (repaid 2026-11-20) were imported as unpaid. Void them.
const MERGED_ON_OLD_SITE = ['6faf577b-c169-4246-b6b4-c96833d3e297', '829fd879-4424-43e8-bf5d-22b1510e4537'];
function voidMergedOnce() {
  const A = db.acct;
  if (!A) return;
  const drop = A.purchases.filter((p) => MERGED_ON_OLD_SITE.includes(p.id) && !p.payments.length);
  if (!drop.length) return;
  A.purchases = A.purchases.filter((p) => !drop.includes(p));
  const at = new Date().toISOString();
  for (const p of drop) {
    A.voided.push({ ...p, updatedAt: at });
    A.audit.unshift({ id: randomBytes(12).toString('hex'), at, actor: '시스템', detail: `기존 사이트에서 합쳐진 중복 항목 정리: ${p.description} ${p.amount.toLocaleString('ko-KR')}원` });
  }
  save();
  console.log(`acct: voided ${drop.length} merged duplicate(s)`);
}
await (queue = queue.then(() => importAccountingOnce().catch((e) => console.warn('acct import failed:', e instanceof AppError ? e.code : e))));
voidMergedOnce();

// One-time copies of blog posts listed in import/blog-posts.json ([{ "url": "...", "type": "life" }]).
// A post that was already copied (same blog number, not a plain blog link) is skipped.
async function importBlogPostsOnce() {
  const file = path.join(ROOT, 'import', 'blog-posts.json');
  if (!existsSync(file)) return;
  const list = JSON.parse(readFileSync(file, 'utf8')) as { url: string; type?: string }[];
  for (const it of list) {
    const logNo = it.url.match(/(\d{6,})/)?.[1];
    if (logNo && db.posts.some((p) => p.externalId === logNo && p.type !== 'blog' && p.body.ko.includes('[[photo:'))) continue;
    try {
      const { result, write } = await dispatch({ db, env, actor: SYSTEM_ACTOR(), token: undefined }, 'importBlogPost', it);
      if (write) save();
      console.log('blog post copied:', JSON.stringify(result));
    } catch (e) {
      console.warn('blog post copy failed:', it.url, e instanceof AppError ? e.code : e);
    }
  }
}
queue = queue.then(() => importBlogPostsOnce());

// WeChat group QR images shipped as import/program-qr/<programId>.png|jpg: applied once per new file.
async function applyProgramQrs() {
  const dir = path.join(ROOT, 'import', 'program-qr');
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const m = /^([a-z0-9-]+)\.(png|jpe?g)$/i.exec(name);
    const p = m && db.programs.find((x) => x.id === m[1]);
    if (!p) continue;
    const buf = readFileSync(path.join(dir, name));
    const hash = createHash('sha256').update(buf).digest('hex').slice(0, 16);
    if (p.wechatQrHash === hash) continue;
    p.wechatQr = await env.saveUpload(`data:image/${m![2].toLowerCase() === 'png' ? 'png' : 'jpeg'};base64,${buf.toString('base64')}`);
    p.wechatQrAt = new Date().toISOString();
    p.wechatQrHash = hash;
    save();
    console.log('wechat qr applied:', p.id);
  }
}
queue = queue.then(() => applyProgramQrs().catch((e) => console.warn('wechat qr failed:', e)));

// Program posters shipped as import/program-poster/<programId>.png|jpg: applied once per new file.
async function applyProgramPosters() {
  const dir = path.join(ROOT, 'import', 'program-poster');
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const m = /^([a-z0-9-]+)\.(png|jpe?g)$/i.exec(name);
    const p = m && db.programs.find((x) => x.id === m[1]);
    if (!p) continue;
    const buf = readFileSync(path.join(dir, name));
    const hash = createHash('sha256').update(buf).digest('hex').slice(0, 16);
    if (p.posterHash === hash) continue;
    p.poster = await env.saveUpload(`data:image/${m![2].toLowerCase() === 'png' ? 'png' : 'jpeg'};base64,${buf.toString('base64')}`);
    p.posterHash = hash;
    save();
    console.log('program poster applied:', p.id);
  }
}
queue = queue.then(() => applyProgramPosters().catch((e) => console.warn('program poster failed:', e)));

// One-time photo publishing from import/publish-photos.json ({ "key": "...", "ids": [...] }).
// Done once per key, so a photo staff hide again later stays hidden.
function publishPhotosOnce() {
  const file = path.join(ROOT, 'import', 'publish-photos.json');
  if (!existsSync(file)) return;
  const { key, ids } = JSON.parse(readFileSync(file, 'utf8')) as { key: string; ids: string[] };
  const done = (db.settings.appliedImports ??= []);
  if (!key || done.includes(key)) return;
  const changed = db.photos.filter((p) => ids.includes(p.id) && !p.public);
  for (const p of changed) p.public = true;
  done.push(key);
  save();
  console.log('photos published:', changed.map((p) => p.id).join(',') || 'none');
}
queue = queue.then(() => publishPhotosOnce());

// One-time program text updates from import/program-updates.json:
// [{ "key": "...", "titleIncludes": "...", "set": { ...program fields } }]. Applied once per key, only when a program matches.
function updateProgramsOnce() {
  const file = path.join(ROOT, 'import', 'program-updates.json');
  if (!existsSync(file)) return;
  const list = JSON.parse(readFileSync(file, 'utf8')) as { key: string; titleIncludes: string; set: Record<string, unknown> }[];
  const done = (db.settings.appliedImports ??= []);
  for (const u of list) {
    if (!u.key || done.includes(u.key)) continue;
    const p = db.programs.filter((x) => x.title.ko.includes(u.titleIncludes)).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0];
    if (!p) { console.log('program update waiting (no match):', u.key); continue; }
    Object.assign(p, u.set, { updatedAt: new Date().toISOString() });
    done.push(u.key);
    save();
    console.log('program updated:', u.key, p.id);
  }
}
queue = queue.then(() => updateProgramsOnce());

// One-time bank lines from import/acct-bank-add.json: [{ key, lines: [...] }] (see acctAddBankLines).
queue = queue.then(async () => {
  const file = path.join(ROOT, 'import', 'acct-bank-add.json');
  if (!existsSync(file) || !SYSTEM_ACTOR()) return;
  const done = (db.settings.appliedImports ??= []);
  for (const u of JSON.parse(readFileSync(file, 'utf8')) as { key: string; lines?: unknown[]; updates?: unknown[] }[]) {
    if (!u.key || done.includes(u.key)) continue;
    try {
      const { result } = await dispatch({ db, env, actor: SYSTEM_ACTOR(), token: undefined }, 'acctAddBankLines', { lines: u.lines ?? [], updates: u.updates ?? [] });
      done.push(u.key); save();
      console.log('bank lines added:', u.key, JSON.stringify(result));
    } catch (e) { console.warn('bank lines failed:', u.key, e instanceof AppError ? e.code : e); }
  }
});

// One-time new content from import/new-content.json: [{ key, photos?: [{ id, file, caption }], programs?: [...], posts?: [...],
// announce?: [{ url, title }] }]. Photos come from import/content-photos/<file>. Each key is applied once; ids that already
// exist are left alone (so staff edits win).
async function createContentOnce() {
  const file = path.join(ROOT, 'import', 'new-content.json');
  if (!existsSync(file)) return;
  const list = JSON.parse(readFileSync(file, 'utf8')) as any[];
  const done = (db.settings.appliedImports ??= []);
  for (const u of list) {
    if (!u.key || done.includes(u.key)) continue;
    const now = new Date().toISOString();
    for (const ph of u.photos ?? []) {
      if (db.photos.some((x) => x.id === ph.id)) continue;
      const buf = readFileSync(path.join(ROOT, 'import', 'content-photos', ph.file));
      const src = await env.saveUpload(`data:image/${/\.png$/i.test(ph.file) ? 'png' : 'jpeg'};base64,${buf.toString('base64')}`);
      db.photos.push({ id: ph.id, src, caption: ph.caption ?? { ko: '', zh: '' }, categories: ['blog'], featured: false, public: true, order: 900 + db.photos.length });
    }
    for (const p of u.programs ?? []) {
      if (db.programs.some((x) => x.id === p.id)) continue;
      const { posterFile, posterZhFile, ...rest } = p;
      const prog = { tracks: [], order: 0, createdAt: now, updatedAt: now, ...rest };
      const load = (f: string) => env.saveUpload(`data:image/${/\.png$/i.test(f) ? 'png' : 'jpeg'};base64,${readFileSync(path.join(ROOT, 'import', 'content-photos', f)).toString('base64')}`);
      if (posterFile) prog.poster = await load(posterFile);
      if (posterZhFile) prog.posterZh = await load(posterZhFile);
      db.programs.push(prog);
    }
    for (const p of u.posts ?? []) {
      if (db.posts.some((x) => x.id === p.id)) continue;
      db.posts.push({ photoIds: [], published: true, createdAt: now, updatedAt: now, ...p });
    }
    for (const x of u.programUpdates ?? []) {
      const p = db.programs.find((y) => y.id === x.id);
      if (!p) continue;
      Object.assign(p, x.set, { updatedAt: now });
      const load = (f: string) => env.saveUpload(`data:image/${/\.png$/i.test(f) ? 'png' : 'jpeg'};base64,${readFileSync(path.join(ROOT, 'import', 'content-photos', f)).toString('base64')}`);
      if (x.posterFile) p.poster = await load(x.posterFile);
      if (x.posterZhFile) p.posterZh = await load(x.posterZhFile);
    }
    for (const x of u.postUpdates ?? []) { const p = db.posts.find((y) => y.id === x.id); if (p) Object.assign(p, x.set); }
    done.push(u.key);
    for (const a of u.announce ?? []) {
      if (SYSTEM_ACTOR()) await dispatch({ db, env, actor: SYSTEM_ACTOR(), token: undefined }, 'announce', a).catch((e) => console.warn('announce failed:', e));
    }
    save();
    console.log('content created:', u.key);
  }
}
queue = queue.then(() => createContentOnce().catch((e) => console.warn('content create failed:', e)));
if (BLOG_MIN > 0) {
  setTimeout(blogSync, 5_000);
  setInterval(blogSync, BLOG_MIN * 60_000).unref();
}

// Center bank account: read new deposits every BANK_SYNC_MINUTES (default 10) and match them to unpaid sign-ups.
// Only while some family sign-up is waiting for payment, so the bank is not asked for nothing.
const BANK_MIN = Number(process.env.BANK_SYNC_MINUTES ?? 10);
let bankBusy = false;
async function bankSync() {
  if (bankBusy || !SYSTEM_ACTOR()) return;
  const waiting = db.applications.some((a) => a.party && !a.paidAt && ['pending', 'approved', 'waitlist'].includes(a.status));
  if (!waiting && !process.env.BANK_FAKE_FILE) return;
  bankBusy = true;
  try {
    const deposits = await fetchDeposits(7);
    await (queue = queue.then(async () => {
      const { result } = await dispatch({ db, env, actor: SYSTEM_ACTOR(), token: undefined }, 'bankDeposits', { deposits });
      save();
      const r = result as { added: number; matched: number };
      if (r.added) console.log(`bank: ${r.added} new deposit(s), ${r.matched} matched`);
    }));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.warn('bank sync failed:', msg);
    await (queue = queue.then(async () => { await dispatch({ db, env, actor: SYSTEM_ACTOR(), token: undefined }, 'bankSyncFailed', { error: msg }); save(); }));
  } finally {
    bankBusy = false;
  }
}
if (bankConfigured() && BANK_MIN > 0) {
  console.log(`bank: checking deposits every ${BANK_MIN} min`);
  setTimeout(bankSync, 8_000);
  setInterval(bankSync, BANK_MIN * 60_000).unref();
}

// ID numbers (주민·외국인등록번호) are wiped automatically some days after a program ends.
function idPurge() {
  try {
    const n = purgeOldIds(db, Date.now());
    if (n) { save(); console.log(`ids: wiped ${n} ID number(s) of ended programs`); }
  } catch (e) { console.error('id purge failed', e); }
}
setTimeout(idPurge, 5_000);
setInterval(idPurge, 3600_000).unref();

app.listen(PORT, () => {
  console.log(`다문화행복센터 server on http://localhost:${PORT} · mode=${env.mode} · sms=${env.smsConfigured} · email=${env.emailConfigured}`);
  if (!LIVE) console.log('Preview mode: test data in', DATA_FILE, '· accounts admin/admin1234, staff/staff1234, sample/sample1234');
});
