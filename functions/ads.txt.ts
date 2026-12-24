// GET /ads.txt: written from the publisher ID saved on the admin's Ads screen. 404 until one is saved.
import { adsTxt, readAds } from './api/_lib/ads';
import type { PagesContext } from './api/_lib/types';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const text = adsTxt(await readAds(context.env.DB));
  const headers = { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=60' };
  return text ? new Response(text, { headers }) : new Response('Not found\n', { status: 404, headers });
};
