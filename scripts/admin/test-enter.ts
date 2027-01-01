// One-time sign-in tickets: POST /api/admin-enter (functions/api/_lib/enter.ts).
import { useTicket } from '../../functions/api/_lib/enter';
import { onRequestPost } from '../../functions/api/admin-enter';
import { sessionId } from '../../functions/api/_lib/passwords';
import type { Env, PagesContext } from '../../functions/api/_lib/types';
import { finish, same } from '../test-kit';
import { openDb } from './d1-shim';

const pair = async (): Promise<CryptoKeyPair> => (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
const keys = await pair();
const pub = Buffer.from(await crypto.subtle.exportKey('spki', keys.publicKey)).toString('base64');
const make = async (over: object = {}, by = keys.privateKey): Promise<string> => {
  const body = Buffer.from(JSON.stringify({ aud: 'playzoni', exp: Date.now() + 60_000, jti: crypto.randomUUID(), ...over })).toString('base64url');
  return `${body}.${Buffer.from(await crypto.subtle.sign({ name: 'Ed25519' }, by, new TextEncoder().encode(body))).toString('base64url')}`;
};

const db = openDb();
const use = (ticket: unknown, key = pub): Promise<boolean> => useTicket(db, ticket, 'playzoni', key);
const once = await make();
same(await use(once), true, 'a new ticket works');
same(await use(once), false, 'the same ticket works only once');
same(await use(await make({ exp: Date.now() - 1 })), false, 'an old ticket');
same(await use(await make({ exp: Date.now() + 86_400_000 })), false, 'a ticket that lives too long');
same(await use(await make({ aud: 'teer' })), false, 'a ticket for another panel');
same(await use(await make({}, (await pair()).privateKey)), false, 'a ticket signed by someone else');
same(await use(await make(), ''), false, 'off without a key');
for (const bad of [undefined, null, '', '.', 'a', 'a.b.c', {}, 5, 'x'.repeat(2000)]) same(await use(bad), false, `not a ticket: ${String(bad).slice(0, 10)}`);

const env: Env = { DB: db, ADMIN_OWNER_EMAILS: 'Owner@Example.com', ENTER_PUBLIC_KEY: pub };
const post = (ticket: string): Promise<Response> =>
  onRequestPost({ request: new Request('https://playzoni.com/api/admin-enter', { method: 'POST', body: new URLSearchParams({ ticket }), headers: { origin: 'null' } }), env } as unknown as PagesContext);
const ok = await post(await make());
const cookie = decodeURIComponent(/pz_admin=([^;]+)/.exec(ok.headers.get('set-cookie') ?? '')?.[1] ?? '');
same([ok.status, await sessionId(db, cookie)], [200, 'owner@example.com'], 'the ticket signs the owner in');
const no = await post('a.b');
same([no.status, no.headers.get('set-cookie')], [401, null], 'a bad ticket gets no session');
finish('test-enter');
