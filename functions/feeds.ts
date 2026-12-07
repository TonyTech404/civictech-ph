import {
  CATEGORY_LABELS,
  PARENT_NAME,
  SITE_NAME,
  SITE_TAGLINE,
  authorSlug,
  isoDate,
  resolveArticleImage,
  siteOrigin,
  xmlEscape,
} from './_lib/site';

interface Env {
  DB?: D1Database;
  SITE_URL?: string;
}

interface Context {
  request: Request;
  env: Env;
}

interface FeedRow {
  slug: string;
  category: string;
  title_en: string;
  deck_en: string;
  author_name: string;
  photo_url: string;
  created_at: string;
  updated_at: string | null;
}

/** Feeds change when stories publish; a short shared cache keeps crawlers off D1. */
const CACHE = 'public, max-age=900, s-maxage=900';

async function publishedArticles(env: Env, limit: number): Promise<FeedRow[]> {
  if (!env.DB) return [];
  const { results } = await env.DB.prepare(
    `SELECT slug, category, title_en, deck_en, author_name, photo_url, created_at, updated_at
     FROM articles
     WHERE status = 'published'
     ORDER BY created_at DESC
     LIMIT ?`
  )
    .bind(limit)
    .all<FeedRow>();
  return results ?? [];
}

const xml = (body: string, type: string) =>
  new Response(body, { headers: { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': CACHE } });

const unavailable = () =>
  new Response('Feed temporarily unavailable.', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '300', 'Cache-Control': 'no-store' },
  });

/** RFC 822 date for RSS `pubDate`. */
const rfc822 = (iso: string | undefined) => (iso ? new Date(iso).toUTCString() : undefined);

/**
 * `GET /feed.xml` — RSS 2.0 feed of the 50 latest published stories, for feed
 * readers, aggregators, and AI/answer-engine crawlers.
 */
export async function rssFeed({ env }: Context): Promise<Response> {
  let rows: FeedRow[];
  try {
    rows = await publishedArticles(env, 50);
  } catch {
    return unavailable();
  }
  const origin = siteOrigin(env);
  const lastBuild = rfc822(isoDate(rows[0]?.updated_at) || isoDate(rows[0]?.created_at)) || new Date().toUTCString();

  const items = rows
    .map((row) => {
      const url = `${origin}/article/${encodeURIComponent(row.slug)}`;
      const section = CATEGORY_LABELS[row.category];
      const image = resolveArticleImage(row.photo_url, origin);
      const pubDate = rfc822(isoDate(row.created_at));
      return [
        '    <item>',
        `      <title>${xmlEscape(row.title_en)}</title>`,
        `      <link>${xmlEscape(url)}</link>`,
        `      <guid isPermaLink="true">${xmlEscape(url)}</guid>`,
        pubDate && `      <pubDate>${pubDate}</pubDate>`,
        row.author_name && `      <dc:creator>${xmlEscape(row.author_name)}</dc:creator>`,
        section && `      <category>${xmlEscape(section)}</category>`,
        `      <description>${xmlEscape(row.deck_en)}</description>`,
        `      <media:content url="${xmlEscape(image)}" medium="image" />`,
        '    </item>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>${SITE_NAME}</title>
    <link>${origin}/</link>
    <atom:link href="${origin}/feed.xml" rel="self" type="application/rss+xml" />
    <description>${xmlEscape(`${SITE_TAGLINE}. An independent newsroom by ${PARENT_NAME}.`)}</description>
    <language>en-ph</language>
    <copyright>${xmlEscape(`© ${new Date().getUTCFullYear()} ${SITE_NAME} by ${PARENT_NAME}. Content licensed CC BY 4.0 unless noted.`)}</copyright>
    <lastBuildDate>${lastBuild}</lastBuildDate>
    <ttl>15</ttl>
    <image>
      <url>${origin}/icon-192.png</url>
      <title>${SITE_NAME}</title>
      <link>${origin}/</link>
      <width>144</width>
      <height>144</height>
    </image>
${items}
  </channel>
</rss>
`;
  return xml(body, 'application/rss+xml');
}

/**
 * `GET /sitemap-articles.xml` — every published story plus each author's
 * archive, with `lastmod` and cover images. Listed in `/sitemap.xml`, the
 * sitemap index written at build time by `scripts/prerender-seo.mjs`.
 */
export async function articlesSitemap({ env }: Context): Promise<Response> {
  let rows: FeedRow[];
  try {
    rows = await publishedArticles(env, 5000);
  } catch {
    return unavailable();
  }
  const origin = siteOrigin(env);
  const authors = new Map<string, string>();
  const entries: string[] = [];

  for (const row of rows) {
    const lastmod = isoDate(row.updated_at) || isoDate(row.created_at);
    const image = resolveArticleImage(row.photo_url, origin);
    entries.push(
      [
        '  <url>',
        `    <loc>${xmlEscape(`${origin}/article/${encodeURIComponent(row.slug)}`)}</loc>`,
        lastmod && `    <lastmod>${lastmod}</lastmod>`,
        `    <image:image><image:loc>${xmlEscape(image)}</image:loc></image:image>`,
        '  </url>',
      ]
        .filter(Boolean)
        .join('\n')
    );
    const author = authorSlug(row.author_name || '');
    if (author && lastmod && (!authors.has(author) || authors.get(author)! < lastmod)) authors.set(author, lastmod);
  }

  for (const [slug, lastmod] of authors) {
    entries.push(`  <url>\n    <loc>${xmlEscape(`${origin}/author/${slug}`)}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`);
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries.join('\n')}
</urlset>
`;
  return xml(body, 'application/xml');
}
