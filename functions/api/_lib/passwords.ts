// Admin sign-in with ID and password (owner, 24 Dec 2026: "add id pass and login, many people at a time, from anywhere").
// Passwords are stored only as PBKDF2-SHA-256 hashes with a random salt. A sign-in creates a random session token; the
// browser keeps it in an HttpOnly cookie and the database keeps only its SHA-256 hash, so many people (and many devices
// per person) can be signed in at the same time and any session can be ended. Failed sign-ins are rate limited per IP.
// The three tables are created on first use, so no manual database step is needed.

import type { D1Database } from './types';

export const SESSION_COOKIE = 'pz_admin';
export const SESSION_DAYS = 30;
const ITERATIONS = 100_000;
const MAX_FAILS = 10; // per IP in FAIL_WINDOW_MS
const FAIL_WINDOW_MS = 15 * 60 * 1000;

let ready: Promise<void> | null = null;
export function ensureTables(db: D1Database): Promise<void> {
  ready ??= db
    .batch([
      db.prepare('CREATE TABLE IF NOT EXISTS admin_passwords (id TEXT PRIMARY KEY, hash TEXT NOT NULL, salt TEXT NOT NULL, iters INTEGER NOT NULL, updated_at INTEGER NOT NULL)'),
      db.prepare('CREATE TABLE IF NOT EXISTS admin_sessions (token TEXT PRIMARY KEY, id TEXT NOT NULL, expires INTEGER NOT NULL, created INTEGER NOT NULL)'),
      db.prepare('CREATE TABLE IF NOT EXISTS admin_login_fails (ip TEXT NOT NULL, ts INTEGER NOT NULL)'),
    ])
    .then(() => undefined)
    .catch((e) => {
      ready = null;
      throw e;
    });
  return ready;
}

const b64 = (bytes: ArrayBuffer | Uint8Array): string => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const randomB64 = (n: number): string => b64(crypto.getRandomValues(new Uint8Array(n)));

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iters: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iters }, key, 256);
  return b64(bits);
}

async function sha256(text: string): Promise<string> {
  return b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

/** Constant-time string compare. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const normalizeId = (id: unknown): string => (typeof id === 'string' ? id.trim().toLowerCase() : '');
/** Login IDs: 3 to 64 letters, digits, dot, dash, underscore or @ (an email works too). */
export const isLoginId = (id: string): boolean => /^[a-z0-9._@-]{3,64}$/.test(id);
export const passwordProblem = (p: unknown): string | null =>
  typeof p !== 'string' || p.length < 8 ? 'password: at least 8 characters' : p.length > 200 ? 'password: at most 200 characters' : null;

export async function setPassword(db: D1Database, id: string, password: string): Promise<void> {
  await ensureTables(db);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, ITERATIONS);
  await db
    .prepare(
      'INSERT INTO admin_passwords (id, hash, salt, iters, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET hash = excluded.hash, salt = excluded.salt, iters = excluded.iters, updated_at = excluded.updated_at',
    )
    .bind(id, hash, b64(salt), ITERATIONS, Date.now())
    .run();
}

export async function hasPassword(db: D1Database, id: string): Promise<boolean> {
  await ensureTables(db);
  return !!(await db.prepare('SELECT 1 AS x FROM admin_passwords WHERE id = ?').bind(id).first());
}

export async function deleteLogin(db: D1Database, id: string): Promise<void> {
  await ensureTables(db);
  await db.batch([db.prepare('DELETE FROM admin_passwords WHERE id = ?').bind(id), db.prepare('DELETE FROM admin_sessions WHERE id = ?').bind(id)]);
}

export async function checkPassword(db: D1Database, id: string, password: string): Promise<boolean> {
  await ensureTables(db);
  const row = await db.prepare('SELECT hash, salt, iters FROM admin_passwords WHERE id = ?').bind(id).first<{ hash: string; salt: string; iters: number }>();
  if (!row) {
    await pbkdf2(password, new Uint8Array(16), ITERATIONS); // same time whether or not the ID exists
    return false;
  }
  return same(await pbkdf2(password, unb64(row.salt), row.iters), row.hash);
}

export async function tooManyFails(db: D1Database, ip: string): Promise<boolean> {
  await ensureTables(db);
  const since = Date.now() - FAIL_WINDOW_MS;
  const row = await db.prepare('SELECT COUNT(*) AS n FROM admin_login_fails WHERE ip = ? AND ts > ?').bind(ip, since).first<{ n: number }>();
  return (row?.n ?? 0) >= MAX_FAILS;
}

export async function recordFail(db: D1Database, ip: string): Promise<void> {
  const now = Date.now();
  await db.batch([
    db.prepare('INSERT INTO admin_login_fails (ip, ts) VALUES (?, ?)').bind(ip, now),
    db.prepare('DELETE FROM admin_login_fails WHERE ts < ?').bind(now - FAIL_WINDOW_MS),
  ]);
}

/** Starts a session and returns the cookie value. */
export async function startSession(db: D1Database, id: string): Promise<string> {
  await ensureTables(db);
  const token = randomB64(32);
  const now = Date.now();
  await db.batch([
    db.prepare('INSERT INTO admin_sessions (token, id, expires, created) VALUES (?, ?, ?, ?)').bind(await sha256(token), id, now + SESSION_DAYS * 86_400_000, now),
    db.prepare('DELETE FROM admin_sessions WHERE expires < ?').bind(now),
  ]);
  return token;
}

export async function sessionId(db: D1Database, token: string): Promise<string | null> {
  if (!token || token.length > 100) return null;
  await ensureTables(db);
  const row = await db.prepare('SELECT id, expires FROM admin_sessions WHERE token = ?').bind(await sha256(token)).first<{ id: string; expires: number }>();
  return row && row.expires > Date.now() ? row.id : null;
}

export async function endSession(db: D1Database, token: string): Promise<void> {
  if (!token) return;
  await ensureTables(db);
  await db.prepare('DELETE FROM admin_sessions WHERE token = ?').bind(await sha256(token)).run();
}

export function readCookie(request: Request, name = SESSION_COOKIE): string {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return '';
}

export const sessionCookie = (token: string): string =>
  `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
export const clearCookie = (): string => `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
