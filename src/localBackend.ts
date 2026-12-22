// Preview backend for the static build: the same rules as the server, run on test data kept in
// this browser only. Nothing is sent anywhere, and the UI says so.
import { AppError, createDb, dispatch, resolveActor, type Env } from '../shared/core';
import { upgradeDb } from '../shared/seed';
import type { DB } from '../shared/types';
import { ApiError } from './api';

const KEY = 'dmc-preview-db-v9';
const TOKEN = 'dmc-preview-token';
const mem: Record<string, string> = {};
const store = {
  get(k: string) {
    try { return localStorage.getItem(k); } catch { return mem[k] ?? null; }
  },
  set(k: string, v: string) {
    try { localStorage.setItem(k, v); } catch { mem[k] = v; }
  },
};

const rand = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
async function pbkdf2(pw: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 60000, hash: 'SHA-256' }, key, 256);
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
}

const env: Env = {
  mode: 'preview',
  smsConfigured: false,
  emailConfigured: false,
  async hash(pw) {
    const salt = rand(8);
    return `pbkdf2$${salt}$${await pbkdf2(pw, salt)}`;
  },
  async verify(pw, stored) {
    const [, salt, h] = stored.split('$');
    return (await pbkdf2(pw, salt)) === h;
  },
  randomId: () => rand(12),
  randomCode: () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0'),
  saveUpload: async (dataUrl) => dataUrl,
  // Preview only (test data in this browser): not real encryption.
  sealId: (plain) => `preview:${plain}`,
  openId: (sealed) => sealed.replace(/^preview:/, ''),
  now: () => Date.now(),
};

let db: DB | null = null;
let chain: Promise<unknown> = Promise.resolve();

async function getDb() {
  if (db) return db;
  const raw = store.get(KEY);
  if (raw) {
    try { db = upgradeDb(JSON.parse(raw) as DB); return db; } catch { /* rebuild */ }
  }
  db = await createDb(env, { preview: true });
  store.set(KEY, JSON.stringify(db));
  return db;
}

export function resetPreview() {
  try { localStorage.removeItem(KEY); localStorage.removeItem(TOKEN); } catch { delete mem[KEY]; delete mem[TOKEN]; }
  db = null;
}

export const localCall = (method: string, args?: unknown): Promise<any> => {
  const run = chain.then(async () => {
    const d = await getDb();
    const token = store.get(TOKEN) ?? undefined;
    try {
      const { result, write } = await dispatch({ db: d, env, actor: resolveActor(d, env, token), token }, method, structuredClone(args ?? {}));
      if (write) store.set(KEY, JSON.stringify(d));
      const r = result as Record<string, unknown> | null;
      if (r && typeof r === 'object' && typeof r.token === 'string') {
        store.set(TOKEN, r.token);
        const { token: _t, ...rest } = r;
        return structuredClone(rest);
      }
      if (method === 'logout') store.set(TOKEN, '');
      return structuredClone(result);
    } catch (e) {
      if (e instanceof AppError) throw new ApiError(e.code);
      console.error(e);
      throw new ApiError('server_error');
    }
  });
  chain = run.catch(() => undefined);
  return run;
};
