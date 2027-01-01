// One-time sign-in tickets (owner, 1 Jan 2027: open this panel with one click, without a password).
// A ticket is "payload.signature" (base64url): {"aud": panel, "exp": milliseconds, "jti": id}. It is signed (Ed25519)
// with a private key that is not here, lives one minute and works once (the admin_tickets table remembers used ones).
import type { D1Database } from './types';

/** Checks tickets; it cannot make them, so it is not a secret. Empty: tickets are off. */
export const PUBLIC_KEY = 'MCowBQYDK2VwAyEAJfZUazrh/C7KYejZS7E/XUF/j99zp37AUBtiRg3bjIw=';
const MAX_LIFE_MS = 120_000;

const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function useTicket(db: D1Database, ticket: unknown, audience: string, publicKey: string): Promise<boolean> {
  if (!publicKey || typeof ticket !== 'string' || ticket.length > 1000) return false;
  try {
    const [body = '', signature = ''] = ticket.split('.');
    const key = await crypto.subtle.importKey('spki', unb64(publicKey), { name: 'Ed25519' }, false, ['verify']);
    if (!(await crypto.subtle.verify({ name: 'Ed25519' }, key, unb64(signature), new TextEncoder().encode(body)))) return false;
    const { aud, exp, jti } = JSON.parse(new TextDecoder().decode(unb64(body))) as { aud?: unknown; exp?: unknown; jti?: unknown };
    const now = Date.now();
    if (aud !== audience || typeof exp !== 'number' || exp <= now || exp > now + MAX_LIFE_MS || typeof jti !== 'string') return false;
    await db.prepare('CREATE TABLE IF NOT EXISTS admin_tickets (jti TEXT PRIMARY KEY, exp INTEGER NOT NULL)').run();
    await db.prepare('DELETE FROM admin_tickets WHERE exp < ?').bind(now).run();
    return (await db.prepare('INSERT OR IGNORE INTO admin_tickets (jti, exp) VALUES (?, ?)').bind(jti, exp).run()).meta?.changes === 1;
  } catch {
    return false;
  }
}
