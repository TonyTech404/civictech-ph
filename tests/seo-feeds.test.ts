import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import worker, { type Env } from '../worker/index';
import { authorSlug, isoDate, jsonLd, resolveArticleImage } from '../functions/_lib/site';

test('RSS feed and article sitemap list published stories from D1', async () => {
  const platform = await getPlatformProxy<Env>({ persist: false });
  const allow = { limit: async () => ({ success: true }) };
  const env = {
    ...platform.env,
    API_RATE_LIMITER: allow,
    FORM_RATE_LIMITER: allow,
    USER_RATE_LIMITER: allow,
    SITE_URL: 'https://civictech.ph',
  } as Env;
  try {
    const schema = await readFile(new URL('../db/migrations/0001_initial.sql', import.meta.url), 'utf8');
    await env.DB.batch(schema.split(';').map((sql) => sql.trim()).filter(Boolean).map((sql) => env.DB.prepare(sql)));
    const insert = (slug: string, title: string, status: string, createdAt: string, author = 'Maria Clara') =>
      env.DB.prepare(
        `INSERT INTO articles (slug, category, kicker_en, title_en, deck_en, body_en, author_name, photo_url, status, created_at, updated_at)
         VALUES (?, 'budget', 'Explainer', ?, 'Where the money went & why', 'Body text', ?, '/media/images/cover.webp', ?, ?, ?)`
      )
        .bind(slug, title, author, status, createdAt, createdAt)
        .run();
    await insert('older-story', 'Older story', 'published', '2026-12-01 08:00:00', 'Juan dela Cruz');
    await insert('budget-cuts', 'Budget cuts <explained> & mapped', 'published', '2026-12-05 09:30:00');
    await insert('secret-draft', 'Unpublished draft', 'draft', '2026-12-06 10:00:00');

    const get = (path: string, method = 'GET') => worker.fetch(new Request(`https://civictech.test${path}`, { method }), env);

    const feed = await get('/feed.xml');
    assert.equal(feed.status, 200);
    assert.match(feed.headers.get('Content-Type') || '', /^application\/rss\+xml/);
    assert.match(feed.headers.get('Cache-Control') || '', /max-age=900/);
    const rss = await feed.text();
    assert.match(rss, /<title>CivicTech Journal<\/title>/);
    assert.match(rss, /<atom:link href="https:\/\/civictech\.ph\/feed\.xml" rel="self"/);
    assert.match(rss, /<title>Budget cuts &lt;explained&gt; &amp; mapped<\/title>/);
    assert.match(rss, /<guid isPermaLink="true">https:\/\/civictech\.ph\/article\/budget-cuts<\/guid>/);
    assert.match(rss, /<pubDate>Sat, 05 Dec 2026 09:30:00 GMT<\/pubDate>/);
    assert.match(rss, /<category>Budget<\/category>/);
    assert.match(rss, /<media:content url="https:\/\/civictech\.ph\/media\/images\/cover\.webp" medium="image" \/>/);
    assert.ok(rss.indexOf('budget-cuts') < rss.indexOf('older-story'), 'newest story comes first');
    assert.equal(rss.includes('secret-draft'), false, 'drafts stay out of the feed');

    const sitemap = await get('/sitemap-articles.xml');
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.headers.get('Content-Type') || '', /^application\/xml/);
    const xml = await sitemap.text();
    assert.match(xml, /<loc>https:\/\/civictech\.ph\/article\/budget-cuts<\/loc>\n {4}<lastmod>2026-12-05T09:30:00Z<\/lastmod>/);
    assert.match(xml, /<loc>https:\/\/civictech\.ph\/author\/maria-clara<\/loc>/);
    assert.match(xml, /<loc>https:\/\/civictech\.ph\/author\/juan-dela-cruz<\/loc>/);
    assert.equal(xml.includes('secret-draft'), false, 'drafts stay out of the sitemap');

    const head = await get('/feed.xml', 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    assert.equal((await get('/feed.xml', 'POST')).status, 405);
  } finally {
    await platform.dispose();
  }
});

test('SEO helpers produce canonical, script-safe values', () => {
  assert.equal(authorSlug('  Ma. Clara Ibarra-Santos '), 'ma-clara-ibarra-santos');
  assert.equal(isoDate('2026-12-05 09:30:00'), '2026-12-05T09:30:00Z');
  assert.equal(isoDate('not a date'), undefined);
  assert.equal(resolveArticleImage('/media/images/a.webp', 'https://civictech.ph'), 'https://civictech.ph/media/images/a.webp');
  assert.equal(
    resolveArticleImage('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://civictech.ph'),
    'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
  );
  const ld = jsonLd({ headline: '</script><script>alert(1)</script> & more' });
  assert.equal(ld.includes('</script>'), false);
  assert.equal(JSON.parse(ld).headline, '</script><script>alert(1)</script> & more');
});
