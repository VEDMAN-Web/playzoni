// npm run indexnow: tells Bing, Yandex and the other IndexNow search engines about every page in the live sitemaps.
// Run it after a deploy that adds or changes pages. The key is public by design (it is served at /<key>.txt).
const HOST = 'playzoni.com';
const KEY = 'fe846cea641b69275d18a00037da7a00';

const locs = async (url: string): Promise<string[]> => {
  const xml = await (await fetch(url)).text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
};

const maps = await locs(`https://${HOST}/sitemap-index.xml`);
const urlList = [...new Set((await Promise.all([...maps, `https://${HOST}/sitemap-blog.xml`].map(locs))).flat())];
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
});
console.log(`indexnow: ${urlList.length} pages sent, answer ${res.status}`);
if (!res.ok) process.exit(1);
export {};
