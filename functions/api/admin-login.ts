// POST /api/admin-login { "id", "password" }: signs a team member in with their ID and password (passwords.ts) and
// sets the session cookie. Outside /api/admin so it works before sign-in. Rate limited per IP; same answer for a wrong
// ID and a wrong password.
import { roleFor } from './_lib/auth';
import { fail, json, readJson, sameOrigin } from './_lib/http';
import { checkPassword, normalizeId, recordFail, sessionCookie, startSession, tooManyFails } from './_lib/passwords';
import type { PagesContext } from './_lib/types';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const { request, env } = context;
  if (!sameOrigin(request)) return fail(403, 'Wrong origin.');
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (await tooManyFails(env.DB, ip)) return fail(429, 'Too many wrong tries. Wait 15 minutes and try again.');
  const body = (await readJson(request)) as { id?: unknown; password?: unknown } | null;
  const id = normalizeId(body?.id);
  const password = typeof body?.password === 'string' ? body.password : '';
  const ok = id && password && (await checkPassword(env.DB, id, password)) && (await roleFor(env, id));
  if (!ok) {
    await recordFail(env.DB, ip);
    return fail(401, 'Wrong ID or password.');
  }
  const token = await startSession(env.DB, id);
  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'set-cookie': sessionCookie(token), 'cache-control': 'no-store' },
  });
};

export const onRequestGet = (): Response => json({ error: 'Use POST.' }, 405);
