// POST /api/admin-enter (form field "ticket"): signs in as the owner with a one-time ticket (enter.ts) and opens the
// admin. It comes from another website on purpose, so the ticket, not the origin, is what is checked.
import { ownerEmails } from './_lib/auth';
import { PUBLIC_KEY, useTicket } from './_lib/enter';
import { json } from './_lib/http';
import { sessionCookie, startSession } from './_lib/passwords';
import type { PagesContext } from './_lib/types';

const page = (status: number, head: string, text: string, headers: Record<string, string> = {}): Response =>
  new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex">${head}<title>Playzoni admin</title><body style="font:16px/1.5 system-ui;padding:24px">${text}`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...headers } },
  );

export const onRequestPost = async ({ request, env }: PagesContext): Promise<Response> => {
  const ticket = (await request.formData().catch(() => null))?.get('ticket');
  const ok = await useTicket(env.DB, ticket, 'playzoni', env.ENTER_PUBLIC_KEY || PUBLIC_KEY);
  const id = ok && (ownerEmails(env)[0] ?? (await env.DB.prepare("SELECT email FROM team WHERE role = 'owner' LIMIT 1").first<{ email: string }>())?.email);
  if (!id) return page(401, '', 'This link has expired. Close this tab and click the button again, or <a href="/admin/login">sign in with your password</a>.');
  return page(200, '<meta http-equiv="refresh" content="0;url=/admin">', 'Opening…', { 'set-cookie': sessionCookie(await startSession(env.DB, id)) });
};

export const onRequestGet = (): Response => json({ error: 'Use POST.' }, 405);
