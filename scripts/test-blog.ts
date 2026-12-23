// Auto blog (owner, 24 Dec 2026): the template writes valid SEO text for every published game and fills the page frame.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fillShell, postBody, postDescription, postH1, postJsonLd, postTitle, similarTo, type BlogGame } from '../functions/api/_lib/blog';
import { expect, finish } from './test-kit';

const g = (slug: string, title: string, cats: string[], extra: Partial<BlogGame> = {}): BlogGame => ({
  slug,
  title,
  description: 'A short test description of the game.',
  mobile: true,
  aspect: 'landscape',
  developer: null,
  added: '2026-11-11',
  updated: '2026-11-11',
  cats: cats.map((c) => ({ slug: c, name: c.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) })),
  tags: ['casual', 'arcade'],
  controls: { desktop: '', mobile: '' },
  image: `/thumbs/${slug}/l.webp`,
  og: `/thumbs/${slug}/og.jpg`,
  ...extra,
});

const titles = ['X', 'Angry Pets: 3D Boom!', 'A Very Long Game Title That Goes On And On For Ever And Ever Again', 'Tic <Tac> & "Toe"'];
for (const t of titles) {
  const game = g('test-game', t, ['puzzle-games', 'car-games']);
  const d = postDescription(game);
  expect(d.length >= 120 && d.length <= 155, `description 120 to 155 chars for "${t}" (got ${d.length})`);
  expect(postTitle(t).length <= 60, `title at most 60 chars for "${t}"`);
  const body = postBody({ game, players: 4, published: '2026-12-24' }, ['India', 'Brazil'], []);
  expect(!/[\u2013\u2014]/.test(body + d + postH1(game)), `no long dashes for "${t}"`);
  expect(!body.includes('<Tac>'), `title is escaped for "${t}"`);
  expect(body.includes('4 different players') && body.includes('India and Brazil'), 'real player count and countries are used');
  const ld = postJsonLd({ game, players: 4, published: '2026-12-24' });
  expect((ld.match(/<script/g) ?? []).length === 3 && (ld.match(/<\/script>/g) ?? []).length === 3, 'JSON-LD: three well formed blocks');
}

const a = g('a', 'A', ['puzzle-games']);
const b = g('b', 'B', ['car-games']);
const c = g('c', 'C', ['puzzle-games', 'car-games']);
const sim = similarTo(c, [a, b, c]).map((x) => x.slug);
expect(sim[0] === 'a' && sim.includes('b') && !sim.includes('c'), 'similar games: same first category first, never itself');

// The frame fill works on the real built shell when a build exists.
try {
  const shell = readFileSync(join(import.meta.dirname, '..', 'dist', 'blog-shell.html'), 'utf8');
  const out = fillShell(shell, { title: 'T | Playzoni', description: 'D'.repeat(130), h1: 'Heading', path: '/blog/x', body: '<p>Body</p>', jsonLd: '<script type="application/ld+json">{}</script>' });
  expect(!out.includes('PZ_SHELL'), 'no shell tokens left');
  expect(!out.includes('noindex'), 'filled page is indexable');
  expect(out.includes('https://playzoni.com/blog/x') && !out.includes('playzoni.com/blog-shell'), 'canonical points at the post');
} catch {
  console.log('test-blog: no dist/blog-shell.html yet, frame check skipped');
}

finish('test-blog');
