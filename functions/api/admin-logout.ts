// POST /api/admin-logout: ends this browser's admin session (other devices stay signed in).
import { fail, sameOrigin } from './_lib/http';
import { clearCookie, endSession, readCookie } from './_lib/passwords';
import type { PagesContext } from './_lib/types';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  if (!sameOrigin(context.request)) return fail(403, 'Wrong origin.');
  await endSession(context.env.DB, readCookie(context.request));
  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'set-cookie': clearCookie(), 'cache-control': 'no-store' },
  });
};
