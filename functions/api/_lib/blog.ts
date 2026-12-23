// Auto blog (owner, 24 Dec 2026): a game gets its own blog post once enough DIFFERENT visitors have played it
// (BLOG_MIN_PLAYERS, default 3; the owner plans to raise it to 5). Posts are written from a template (owner's choice,
// "Option B") filled with the game's own facts and real play data, and go live on their own. Nothing is stored:
// each post is built on request from the events table and /blog-data.json, and cached at the edge for an hour.

import type { D1Database, Env } from './types';

export const DEFAULT_MIN_PLAYERS = 3;
const SITE = 'https://playzoni.com';

export interface BlogGame {
  slug: string;
  title: string;
  description: string;
  mobile: boolean;
  aspect: 'landscape' | 'portrait' | 'square';
  developer: string | null;
  added: string;
  updated: string;
  cats: { slug: string; name: string }[];
  tags: string[];
  controls: { desktop: string; mobile: string };
  image: string;
  og: string;
}

export interface Post {
  game: BlogGame;
  players: number;
  published: string; // YYYY-MM-DD, the day the game reached the threshold
}

export function minPlayers(env: Env): number {
  const n = Number((env as Env & { BLOG_MIN_PLAYERS?: string }).BLOG_MIN_PLAYERS);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_MIN_PLAYERS;
}

/** Games with at least `min` different players, with the day the threshold was reached. Newest posts first. */
export async function eligible(db: D1Database, games: BlogGame[], min: number): Promise<Post[]> {
  const rows = await db
    .prepare("SELECT slug, vid, MIN(ts) AS t FROM events WHERE name = 'play_start' AND slug IS NOT NULL GROUP BY slug, vid")
    .all<{ slug: string; vid: string; t: number }>();
  const firsts = new Map<string, number[]>();
  for (const r of rows.results) {
    const list = firsts.get(r.slug) ?? [];
    list.push(r.t);
    firsts.set(r.slug, list);
  }
  const bySlug = new Map(games.map((g) => [g.slug, g]));
  const posts: Post[] = [];
  for (const [slug, times] of firsts) {
    const game = bySlug.get(slug);
    if (!game || times.length < min) continue;
    times.sort((a, b) => a - b);
    posts.push({ game, players: times.length, published: new Date(times[min - 1]).toISOString().slice(0, 10) });
  }
  return posts.sort((a, b) => b.published.localeCompare(a.published) || b.players - a.players);
}

/** Countries the game's players came from (real data), most players first. */
export async function countriesFor(db: D1Database, slug: string): Promise<string[]> {
  const rows = await db
    .prepare(
      "SELECT country, COUNT(DISTINCT vid) AS n FROM events WHERE name = 'play_start' AND slug = ? AND country IS NOT NULL AND country != '' AND country != 'XX' AND country != 'T1' GROUP BY country ORDER BY n DESC LIMIT 6",
    )
    .bind(slug)
    .all<{ country: string; n: number }>();
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(['en'], { type: 'region' });
  } catch {
    names = null;
  }
  const THE = new Set(['US', 'GB', 'AE', 'NL', 'PH', 'CZ', 'DO', 'BS', 'GM', 'MV', 'CF']);
  return rows.results
    .map((r) => {
      const name = names?.of(r.country) ?? r.country;
      return THE.has(r.country) ? `the ${name}` : name;
    })
    .filter(Boolean);
}

// ---------- text helpers ----------

export const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Stable small hash, so each game always gets the same wording and neighbouring games get different wording. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const pick = <T>(list: T[], seed: number, salt: number): T => list[(seed + salt * 7919) % list.length];

const listText = (items: string[]): string =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

const longDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// ---------- tips by category ----------

const TIPS: Record<string, string[]> = {
  racing: [
    'Ease off before sharp corners. A clean line through a bend is faster than a crash at full speed.',
    'Learn one track at a time. Knowing where the turns are lets you hold top speed for longer.',
    'Use boosts on long straights, not just before a corner.',
    'If the game has upgrades, put coins into speed and handling first.',
  ],
  car: [
    'Drive smoothly. Small steering moves keep the car under control at high speed.',
    'Watch the mini map or the road ahead, not just your own car.',
    'Spend early coins on handling, then on top speed.',
    'Restart a level quickly if you crash early. It saves time over a slow recovery.',
  ],
  puzzle: [
    'Look at the whole board before your first move. Most puzzles reward a plan.',
    'Start with the moves that open up the most space.',
    'If you are stuck, undo or restart and try the opposite first move.',
    'Take a short break when a level feels impossible. A fresh look often shows the answer.',
  ],
  shooting: [
    'Aim slightly ahead of moving targets.',
    'Keep moving. Standing still makes you an easy target.',
    'Reload when the screen is clear, not in the middle of a fight.',
    'Upgrade damage early, then fire rate.',
  ],
  action: [
    'Learn the enemy patterns. Most attacks repeat, so you can time your moves.',
    'Collect power ups as soon as they appear. They often decide a hard fight.',
    'Do not rush. A careful run usually beats a fast one.',
    'Spend upgrades on the thing that kills you most often.',
  ],
  io: [
    'Stay near the edge of the map while you are small and grow before you fight.',
    'Avoid big players until you are larger than them.',
    'Watch the leaderboard to see who to avoid.',
    'Play short rounds to learn the map before you go for the top spot.',
  ],
  idle: [
    'Put early coins into whatever earns more coins. Growth adds up fast.',
    'Come back now and then. Idle games keep earning while you are away.',
    'Buy upgrades in small steps rather than saving for one big one.',
    'Use boosts when your income is highest to get the most out of them.',
  ],
  clicker: [
    'Spend clicks on upgrades that click for you first.',
    'Use multipliers when your income is at its peak.',
    'Check the upgrade list often. Cheap upgrades can be the best value.',
    'Take breaks. Progress keeps going in most clicker games.',
  ],
  sports: [
    'Practise the timing of your shot or kick in an easy match first.',
    'Watch where the ball will land, not where it is now.',
    'Play to your strengths. A safe pass is often better than a risky shot.',
    'Replay the first levels to learn the controls before the hard ones.',
  ],
  'two-player': [
    'Agree on the keys before you start, so nobody presses the wrong ones.',
    'Play best of three or best of five to keep it fair.',
    'Swap sides between rounds. Some sides are easier than others.',
    'Learn your opponent. Most players repeat the same moves.',
  ],
  default: [
    'Play the first levels slowly to learn how the game works.',
    'Read the tips on the game screen. They often explain the hardest part.',
    'Try again after a loss. Most games get easier once you know the pattern.',
    'Take short breaks. You will play better with fresh eyes.',
  ],
};

function tipsFor(game: BlogGame): string[] {
  const keys = game.cats.map((c) => c.slug.replace(/-games?$/, ''));
  for (const k of keys) {
    if (k.includes('2-player') || k.includes('two-player')) return TIPS['two-player'];
    if (TIPS[k]) return TIPS[k];
  }
  return TIPS.default;
}

// ---------- post content ----------

export function postTitle(title: string): string {
  const lead = /[:!?.]$|:/.test(title) ? `How to Play ${title} | Playzoni` : `${title}: How to Play and Tips | Playzoni`;
  const options = [lead, `${title} Guide and Tips | Playzoni`, `${title} | Playzoni Blog`, title];
  return options.find((t) => t.length <= 60) ?? title.slice(0, 60);
}

export function postH1(game: BlogGame): string {
  const seed = hash(game.slug);
  return pick(
    [
      `${game.title}: how to play, tips and similar games`,
      `How to play ${game.title}: controls, tips and more`,
      `${game.title} guide: play it free online`,
    ],
    seed,
    1,
  );
}

export function postDescription(game: BlogGame): string {
  const cat = (game.cats[0]?.name ?? 'browser game').toLowerCase();
  const where = game.mobile ? 'on phone or computer' : 'on your computer';
  const options = [
    `How to play ${game.title}, the free ${cat} game: controls, tips to do better and similar games. Play it on Playzoni ${where}, no download.`,
    `How to play ${game.title}: controls, tips and similar ${cat}. Free on Playzoni ${where}, with no download or sign-up.`,
    `${game.title} guide: how to play, tips and similar games. Play free on Playzoni ${where}, with no download.`,
    `${game.title} guide: how to play and tips. Play this free game on Playzoni ${where}, with no download and no sign-up needed.`,
  ];
  const fit = options.find((d) => d.length >= 120 && d.length <= 155);
  if (fit) return fit;
  // Very short or very long titles: one fixed sentence, with the title cut to fit 155 characters.
  const tail = ': how to play and tips. Play this free game on Playzoni in your browser on any device, with no download.';
  const extra = ' Find similar games to play next.';
  const name = game.title.slice(0, 155 - tail.length);
  const out = `${name}${tail}`;
  return out.length < 120 ? `${out}${extra}`.slice(0, 155) : out;
}

export function postBody(post: Post, countries: string[], similar: BlogGame[]): string {
  const { game } = post;
  const seed = hash(game.slug);
  const t = esc(game.title);
  const cat = game.cats[0];
  const catName = esc(cat?.name ?? 'browser games');
  const catOne = esc(`${(cat?.name ?? 'browser').replace(/\s*games?$/i, '').toLowerCase()} game`);
  const catLink = cat ? `<a href="/${esc(cat.slug)}">${catName}</a>` : catName;
  const kinds = listText(game.cats.map((c) => `<a href="/${esc(c.slug)}">${esc(c.name.toLowerCase())}</a>`));
  const tags = game.tags.length ? listText(game.tags.slice(0, 5).map(esc)) : '';
  const playUrl = `/game/${esc(game.slug)}`;

  const intro = pick(
    [
      `${t} is a free ${catOne} you can play right now on Playzoni, straight in your browser.`,
      `Looking for a quick game to play? ${t} is one of the ${catName.toLowerCase()} on Playzoni, and it starts in seconds.`,
      `${t} is a ${catOne} on Playzoni that more and more players are trying.`,
    ],
    seed,
    2,
  );
  const desc = game.description ? ` ${esc(game.description)}` : '';

  const howSteps = [
    `Open <a href="${playUrl}">${t}</a> on Playzoni and press Play.`,
    game.controls.desktop
      ? `On a computer: ${esc(game.controls.desktop)}`
      : 'On a computer, use the keys or mouse controls the game shows on its first screen.',
    game.mobile
      ? game.controls.mobile
        ? `On a phone or tablet: ${esc(game.controls.mobile)}`
        : 'On a phone or tablet, tap and swipe as the game shows on its first screen.'
      : 'This game is made for computers, so a keyboard and mouse work best.',
    'Follow the goal shown at the start of each level, and try again if you lose. Every round teaches you something.',
  ];

  const tips = tipsFor(game);
  const device =
    game.mobile && game.aspect === 'portrait'
      ? `${t} is made for phones held upright, so it fits your screen without turning it. It also plays well on a computer.`
      : game.mobile
        ? `${t} works on phones, tablets and computers. On a phone, turn it sideways for the biggest view.`
        : `${t} is best on a computer with a keyboard and mouse.`;

  const playersLine =
    countries.length > 0
      ? `So far, ${post.players} different players have played ${t} on Playzoni, from ${esc(listText(countries))}. Wherever you are, it is free and loads in your browser with no download.`
      : `So far, ${post.players} different players have played ${t} on Playzoni. Wherever you are, it is free and loads in your browser with no download.`;

  const similarList = similar.length
    ? `<ul class="similar">${similar.map((g) => `<li><a href="/game/${esc(g.slug)}">${esc(g.title)}</a></li>`).join('')}</ul>`
    : '';

  const faq = faqFor(game);

  return [
    `<p class="post-meta">Published ${longDate(post.published)} by the Playzoni team</p>`,
    `<img class="post-hero" src="${esc(game.image)}" alt="${t} game screen" width="512" height="288" loading="eager" />`,
    `<p>${intro}${desc}</p>`,
    `<p><a class="button" href="${playUrl}">Play ${t} free</a></p>`,
    `<h2>What kind of game is ${t}?</h2>`,
    `<p>${t} is in our ${kinds}${tags ? `, with ${tags} in the mix` : ''}.${game.developer ? ` It was made by ${esc(game.developer)}.` : ''} You can find more like it on the ${catLink} page.</p>`,
    `<h2>How to play ${t}</h2>`,
    `<ol>${howSteps.map((s) => `<li>${s}</li>`).join('')}</ol>`,
    `<h2>Tips to do better</h2>`,
    `<ul>${tips.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`,
    `<h2>Play on phone or computer</h2>`,
    `<p>${device}</p>`,
    `<h2>Who is playing ${t}?</h2>`,
    `<p>${playersLine}</p>`,
    similar.length ? `<h2>Games like ${t}</h2>${similarList}` : '',
    `<h2>Questions about ${t}</h2>`,
    faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join(''),
    `<p><a class="button" href="${playUrl}">Play ${t} now</a></p>`,
  ].join('\n');
}

export function faqFor(game: BlogGame): { q: string; a: string }[] {
  return [
    { q: `Is ${game.title} free?`, a: `Yes. ${game.title} is free to play on Playzoni, with no sign-up.` },
    { q: `Do I need to download ${game.title}?`, a: `No. It runs in your web browser, so you can start playing in seconds.` },
    {
      q: `Can I play ${game.title} on my phone?`,
      a: game.mobile
        ? `Yes. It works on phones and tablets as well as computers.`
        : `It is made for computers, so a keyboard and mouse work best.`,
    },
  ];
}

/** Similar games: same first category, then any shared category, most popular first (blog-data order). */
export function similarTo(game: BlogGame, all: BlogGame[], limit = 6): BlogGame[] {
  const first = game.cats[0]?.slug;
  const cats = new Set(game.cats.map((c) => c.slug));
  const others = all.filter((g) => g.slug !== game.slug);
  const a = others.filter((g) => g.cats.some((c) => c.slug === first));
  const b = others.filter((g) => !a.includes(g) && g.cats.some((c) => cats.has(c.slug)));
  return [...a, ...b].slice(0, limit);
}

export function postJsonLd(post: Post): string {
  const { game } = post;
  const url = `${SITE}/blog/${game.slug}`;
  const blogPosting = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: postH1(game),
    description: postDescription(game),
    image: [`${SITE}${game.og}`, `${SITE}${game.image}`],
    datePublished: post.published,
    dateModified: post.published,
    author: { '@type': 'Organization', name: 'Playzoni', url: SITE },
    publisher: { '@type': 'Organization', name: 'Playzoni', url: SITE, logo: { '@type': 'ImageObject', url: `${SITE}/icon-512.png` } },
    mainEntityOfPage: url,
    about: { '@type': 'VideoGame', name: game.title, url: `${SITE}/game/${game.slug}`, gamePlatform: 'Web browser' },
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE}/blog` },
      { '@type': 'ListItem', position: 3, name: game.title, item: url },
    ],
  };
  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqFor(game).map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
  return [blogPosting, crumbs, faq].map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('');
}

// ---------- page frame ----------

export interface Frame {
  title: string;
  description: string;
  h1: string;
  path: string; // "/blog" or "/blog/<slug>"
  body: string;
  jsonLd: string;
  ogImage?: string;
  ogType?: 'website' | 'article';
  noindex?: boolean;
}

/** Fills the built /blog-shell page (src/pages/blog-shell.astro) with a post or the blog list. */
export function fillShell(shell: string, f: Frame): string {
  const url = `${SITE}${f.path}`;
  let html = shell;
  // The shell's own WebPage JSON-LD is replaced by the page's JSON-LD.
  html = html.replace(/<script type="application\/ld\+json">[^<]*PZ_SHELL_H1[^<]*<\/script>/, f.jsonLd);
  // Robots: the shell is noindex; a real page is indexable unless told otherwise.
  html = html.replace(/<meta name="robots" content="noindex,follow"\s*\/?>/, f.noindex ? '<meta name="robots" content="noindex,follow" />' : '');
  html = html.split(`${SITE}/blog-shell`).join(url);
  html = html.split('PZ_SHELL_TITLE').join(esc(f.title));
  html = html.split('PZ_SHELL_DESC'.padEnd(130, '.')).join(esc(f.description));
  html = html.split('PZ_SHELL_H1').join(esc(f.h1));
  html = html.replace('PZ_SHELL_BODY', f.body);
  if (f.ogImage) html = html.split(`${SITE}/og/default.png`).join(`${SITE}${f.ogImage}`);
  if (f.ogType === 'article') html = html.replace('<meta property="og:type" content="website"', '<meta property="og:type" content="article"');
  return html;
}

// ---------- shared loading ----------

export async function loadGames(env: Env, request: Request): Promise<BlogGame[]> {
  if (!env.ASSETS) return [];
  const r = await env.ASSETS.fetch(new Request(new URL('/blog-data.json', request.url).toString()));
  return r.ok ? ((await r.json()) as BlogGame[]) : [];
}

export async function loadShell(env: Env, request: Request): Promise<string | null> {
  if (!env.ASSETS) return null;
  const r = await env.ASSETS.fetch(new Request(new URL('/blog-shell', request.url).toString()));
  return r.ok ? r.text() : null;
}

interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}
export const edgeCache = (): EdgeCache | undefined => (globalThis as { caches?: { default?: EdgeCache } }).caches?.default;

export const html = (body: string, status = 200): Response =>
  new Response(body, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600, s-maxage=3600' },
  });
