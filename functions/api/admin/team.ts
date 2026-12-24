// GET/POST /api/admin/team (Owner only, docs/ADMIN.md §5.16). POST: { "action": "add", "email", "role", "password"? } |
// { "action": "role", "email", "role" } | { "action": "password", "email", "password" } | { "action": "remove", "email" }.
// "email" is the login ID (owner, 24 Dec 2026: ID and password sign-in, passwords.ts); an email address works as an ID. Owners from ADMIN_OWNER_EMAILS (set in
// Cloudflare) are shown but cannot be changed here. The last Owner can never be removed or demoted. Audited.
// People also need to be on the Cloudflare Access list to sign in (docs/ADMIN-SETUP.md).
import { auditStatement } from '../_lib/audit';
import { guard, ownerEmails, ROLES, type Role } from '../_lib/auth';
import { fail, json, readJson } from '../_lib/http';
import type { PagesContext } from '../_lib/types';
import { isObj, oneOf } from '../_lib/validate';
import { deleteLogin, hasPassword, isLoginId, passwordProblem, setPassword } from '../_lib/passwords';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const user = await guard(context, 'owner');
  if (user instanceof Response) return user;
  const rows = (await context.env.DB.prepare('SELECT email, role, added_by, added_at FROM team ORDER BY role, email').all()).results as Record<string, unknown>[];
  const withPw = await Promise.all(rows.map(async (r) => ({ ...r, hasPassword: await hasPassword(context.env.DB, String(r.email)) })));
  const fixedOwners = ownerEmails(context.env);
  const fixedPw = Object.fromEntries(await Promise.all(fixedOwners.map(async (e) => [e, await hasPassword(context.env.DB, e)])));
  return json({ rows: withPw, fixedOwners, fixedHasPassword: fixedPw, you: user.email });
};

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const user = await guard(context, 'owner');
  if (user instanceof Response) return user;
  const body = await readJson(context.request);
  if (!isObj(body)) return fail(400, 'Send a JSON object.');
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!isLoginId(email)) return json({ error: 'Please fix this first.', problems: ['ID: 3 to 64 letters, numbers, dots, dashes or @'] }, 422);
  const env = context.env;
  const db = env.DB;
  if (body.action === 'password') {
    const problem = passwordProblem(body.password);
    if (problem) return json({ error: 'Please fix this first.', problems: [problem] }, 422);
    const onTeam = ownerEmails(env).includes(email) || !!(await db.prepare('SELECT 1 AS x FROM team WHERE email = ?').bind(email).first());
    if (!onTeam) return fail(404, 'This ID is not on the team.');
    await setPassword(db, email, String(body.password));
    await auditStatement(db, user.email, 'team.password', email, null, { email }).run();
    return json({ ok: true, message: 'Password saved. They can sign in at playzoni.com/admin/login.' });
  }
  if (ownerEmails(env).includes(email)) return fail(409, 'This owner is set in Cloudflare (ADMIN_OWNER_EMAILS) and cannot be changed here.');
  const before = await db.prepare('SELECT email, role FROM team WHERE email = ?').bind(email).first<{ email: string; role: Role }>();
  const owners = async (): Promise<number> =>
    ownerEmails(env).length + ((await db.prepare("SELECT COUNT(*) AS n FROM team WHERE role = 'owner'").first<{ n: number }>())?.n ?? 0);

  if (body.action === 'add' || body.action === 'role') {
    const role = oneOf(body.role, ROLES);
    if (!role) return json({ error: 'Please fix this first.', problems: ['role: owner, editor or analyst'] }, 422);
    if (body.action === 'add' && before) return fail(409, 'This ID is already on the team.');
    const pwProblem = body.action === 'add' ? passwordProblem(body.password) : null;
    if (pwProblem) return json({ error: 'Please fix this first.', problems: [pwProblem] }, 422);
    if (body.action === 'role' && !before) return fail(404, 'This ID is not on the team.');
    if (before?.role === 'owner' && role !== 'owner' && (await owners()) <= 1) return fail(409, 'There must always be at least one Owner.');
    await db.batch([
      db
        .prepare('INSERT INTO team (email, role, added_by, added_at) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET role = excluded.role')
        .bind(email, role, user.email, Date.now()),
      auditStatement(db, user.email, body.action === 'add' ? 'team.add' : 'team.role', email, before, { email, role }),
    ]);
    if (body.action === 'add' && typeof body.password === 'string' && body.password) await setPassword(db, email, body.password);
    return json({ ok: true, message: body.action === 'add' ? 'Added. They can sign in at playzoni.com/admin/login.' : 'Role changed.' });
  }
  if (body.action === 'remove') {
    if (!before) return fail(404, 'This ID is not on the team.');
    if (before.role === 'owner' && (await owners()) <= 1) return fail(409, 'There must always be at least one Owner.');
    await db.batch([db.prepare('DELETE FROM team WHERE email = ?').bind(email), auditStatement(db, user.email, 'team.remove', email, before, null)]);
    await deleteLogin(db, email);
    return json({ ok: true, message: 'Removed. Their password and sign-ins are deleted.' });
  }
  return fail(400, 'Unknown action.');
};
