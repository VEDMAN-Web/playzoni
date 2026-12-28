import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { getPublishedGames } from '../lib/games';
import { publishedCategoriesFrom, countGamesIn } from '../lib/published';
import { SITE_URL } from '../lib/seo';

// A plain list of the site for AI assistants. Built from the same data as the pages, so names and numbers always match.
export const GET: APIRoute = async () => {
  const games = [...(await getPublishedGames())].sort((a, b) => a.data.title.localeCompare(b.data.title));
  const guides = (await getCollection('guides')).sort((a, b) => a.data.h1.localeCompare(b.data.h1));
  const lines = [
    '# Playzoni',
    '',
    `> Playzoni (${SITE_URL}) is a free online games website run by SparkBeta Tech in Surat, India. It has ${games.length} browser games for phone, tablet and computer. There is no download and no sign-up.`,
    '',
    '## Main pages',
    `- [Home](${SITE_URL}/): popular and featured games`,
    `- [All games A to Z](${SITE_URL}/all-games): every game in one list`,
    `- [New games](${SITE_URL}/new-games): the latest games added`,
    `- [Popular games](${SITE_URL}/popular-games): what people play most`,
    `- [Blog](${SITE_URL}/blog): guides and tips for single games`,
    `- [About](${SITE_URL}/about): who runs the site`,
    '',
    '## Categories',
    ...publishedCategoriesFrom(games).map((c) => `- [${c.name}](${SITE_URL}/${c.slug}): ${countGamesIn(games, c.slug)} games. ${c.description}`),
    '',
    '## Guides',
    ...guides.map((g) => `- [${g.data.h1}](${SITE_URL}/guides/${g.id}): ${g.data.description}`),
    '',
    '## Games',
    ...games.map((g) => `- [${g.data.title}](${SITE_URL}/game/${g.data.slug}): ${g.data.description}`),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
