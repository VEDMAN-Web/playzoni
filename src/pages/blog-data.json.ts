import type { APIRoute } from 'astro';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getPublishedGames } from '../lib/games';
import { categories } from '../lib/categories';

// Auto blog (owner, 24 Dec 2026): the facts the blog functions (functions/blog/*) write each game's post from.
// Built with the site, so a post always matches the live game page. Read by the functions through ASSETS only.
const PLACEHOLDER_CONTROLS = 'Shown on the first screen of the game.';

export const GET: APIRoute = async () => {
  const games = [...(await getPublishedGames())].sort((a, b) => b.data.popularity - a.data.popularity);
  const data = games.map((g) => {
    const d = g.data;
    const og = `/thumbs/${d.slug}/og.jpg`;
    return {
      slug: d.slug,
      title: d.title,
      description: d.description,
      mobile: d.mobile,
      aspect: d.aspect,
      developer: d.developer ?? null,
      added: d.addedDate.toISOString().slice(0, 10),
      updated: d.updatedDate.toISOString().slice(0, 10),
      cats: d.categories.map((s) => ({ slug: s, name: categories.find((c) => c.slug === s)?.name ?? s })),
      tags: d.tags.map((t) => t.replace(/-games?$/, '').replace(/-/g, ' ')).slice(0, 8),
      controls: {
        desktop: d.controls.desktop === PLACEHOLDER_CONTROLS ? '' : d.controls.desktop,
        mobile: d.controls.mobile === PLACEHOLDER_CONTROLS ? '' : d.controls.mobile,
      },
      image: `/thumbs/${d.slug}/l.webp`,
      og: existsSync(join(process.cwd(), 'public', og)) ? og : `/thumbs/${d.slug}/l.webp`,
    };
  });
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
