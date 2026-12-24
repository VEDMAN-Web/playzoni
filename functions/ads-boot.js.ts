// GET /ads-boot.js: loaded by game pages before the first paint. It tells the page whether ads run for this visitor's
// country. Kept 60 seconds per country at the edge, so the admin's switch works within a few minutes.
import { bootScript, readAds } from './api/_lib/ads';
import { edgeCache } from './api/_lib/blog';
import type { PagesContext } from './api/_lib/types';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const country = context.request.headers.get('cf-ipcountry') ?? 'XX';
  const cache = edgeCache();
  const key = new Request(new URL(`/ads-boot.js?c=${encodeURIComponent(country)}`, context.request.url).toString());
  const hit = cache ? await cache.match(key) : undefined;
  let script = hit ? await hit.text() : '';
  if (!hit) {
    // No database: the page simply has no ads.
    script = await readAds(context.env.DB).then((a) => bootScript(a, country)).catch(() => '/* no ads */');
    if (cache) context.waitUntil(cache.put(key, new Response(script, { headers: { 'cache-control': 'public, s-maxage=60' } })));
  }
  return new Response(script, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'private, max-age=120' } });
};
