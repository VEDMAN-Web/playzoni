// GET /sitemap-blog.xml: the auto blog's pages for search engines (listed in robots.txt).
import { edgeCache, eligible, loadGames, minPlayers } from './api/_lib/blog';
import type { PagesContext } from './api/_lib/types';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const cache = edgeCache();
  const key = new Request(new URL('/sitemap-blog.xml', context.request.url).toString());
  const hit = cache ? await cache.match(key) : undefined;
  if (hit) return hit;
  const games = await loadGames(context.env, context.request);
  const posts = await eligible(context.env.DB, games, minPlayers(context.env)).catch(() => []);
  const urls = posts.map((p) => `<url><loc>https://playzoni.com/blog/${p.game.slug}</loc><lastmod>${p.published}</lastmod></url>`);
  if (posts.length) urls.unshift(`<url><loc>https://playzoni.com/blog</loc><lastmod>${posts[0].published}</lastmod></url>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>\n`;
  const response = new Response(xml, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600, s-maxage=3600' },
  });
  if (cache) context.waitUntil(cache.put(key, response.clone()));
  return response;
};
