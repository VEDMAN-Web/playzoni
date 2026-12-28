// GET /blog: the list of auto blog posts (functions/api/_lib/blog.ts), newest first.
import { edgeCache, eligible, esc, fillShell, html, loadGames, loadShell, minPlayers } from '../api/_lib/blog';
import type { PagesContext } from '../api/_lib/types';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const cache = edgeCache();
  const key = new Request(new URL('/blog', context.request.url).toString());
  const hit = cache ? await cache.match(key) : undefined;
  if (hit) return hit;

  const [games, shell] = await Promise.all([loadGames(context.env, context.request), loadShell(context.env, context.request)]);
  if (!shell) return new Response('Not found', { status: 404 });
  const posts = await eligible(context.env.DB, games, minPlayers(context.env)).catch(() => []);

  const list = posts.length
    ? `<ul class="post-list">${posts
        .map(
          (p) =>
            `<li class="post-card"><img src="${esc(p.game.image)}" alt="" width="96" height="96" loading="lazy" /><div><a href="/blog/${esc(p.game.slug)}">How to play ${esc(p.game.title)}</a><p class="post-meta">${esc(p.game.cats[0]?.name ?? 'Game')} guide</p></div></li>`,
        )
        .join('')}</ul>`
    : '<p>Our first game guides are on the way. Until then, <a href="/popular-games">play the most popular games</a>.</p>';

  const body = `<p>Guides, tips and controls for the games players love most on Playzoni. A new guide appears here as soon as a game becomes popular with players. For rules, strategy and help with whole kinds of games, see our <a href="/guides">game guides</a>.</p>${list}`;
  const jsonLd = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'Playzoni Blog',
    url: 'https://playzoni.com/blog',
    blogPost: posts.slice(0, 50).map((p) => ({
      '@type': 'BlogPosting',
      headline: `How to play ${p.game.title}`,
      url: `https://playzoni.com/blog/${p.game.slug}`,
      datePublished: p.published,
    })),
  }).replace(/</g, '\\u003c')}</script>`;

  const page = fillShell(shell, {
    title: 'Playzoni Blog: Game Guides and Tips',
    description:
      'Game guides from Playzoni: how to play the most popular free online games, with controls, tips and similar games. All games are free, with no download.',
    h1: 'Playzoni blog: game guides and tips',
    path: '/blog',
    body,
    jsonLd,
    noindex: posts.length === 0,
  });
  const response = html(page);
  if (cache) context.waitUntil(cache.put(key, response.clone()));
  return response;
};
