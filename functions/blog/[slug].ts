// GET /blog/<game slug>: a game's auto blog post (functions/api/_lib/blog.ts). 404 until enough different players
// have played the game.
import {
  countriesFor,
  edgeCache,
  eligible,
  fillShell,
  html,
  loadGames,
  loadShell,
  minPlayers,
  postBody,
  postDescription,
  postH1,
  postJsonLd,
  postTitle,
  similarTo,
} from '../api/_lib/blog';
import type { PagesContext } from '../api/_lib/types';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const slug = String(context.params.slug ?? '');
  if (!/^[a-z0-9-]+$/.test(slug)) return context.next();
  const cache = edgeCache();
  const key = new Request(new URL(`/blog/${slug}`, context.request.url).toString());
  const hit = cache ? await cache.match(key) : undefined;
  if (hit) return hit;

  const [games, shell] = await Promise.all([loadGames(context.env, context.request), loadShell(context.env, context.request)]);
  const game = games.find((g) => g.slug === slug);
  if (!game || !shell) return context.next();
  let post;
  try {
    post = (await eligible(context.env.DB, [game], minPlayers(context.env)))[0];
  } catch {
    post = undefined;
  }
  if (!post) return context.next(); // not popular enough yet: the normal 404 page

  const countries = await countriesFor(context.env.DB, slug).catch((): string[] => []);
  const page = fillShell(shell, {
    title: postTitle(game.title),
    description: postDescription(game),
    h1: postH1(game),
    path: `/blog/${slug}`,
    body: postBody(post, countries, similarTo(game, games)),
    jsonLd: postJsonLd(post),
    ogImage: game.og,
    ogType: 'article',
    // Template text: visitors can read it, search engines are pointed to the game page and /guides instead (28 Dec 2026, AdSense).
    noindex: true,
  });
  const response = html(page);
  if (cache) context.waitUntil(cache.put(key, response.clone()));
  return response;
};
