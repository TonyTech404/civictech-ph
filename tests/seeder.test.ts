import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchRecentStoriesWindow, type StorySummary } from '../functions/_lib/newsDesk/biasd';
import { evaluateStoryForSeeder, filterStoriesForSeeder } from '../functions/_lib/seederFilter';
import { parseFeedXml } from '../functions/_lib/seederRss';
import { getPlatformProxy } from 'wrangler';
import { handleBookmarksDelete, handleBookmarksGet, handleBookmarksPost } from '../functions/api/bookmarks';
import { handleSeederGet } from '../functions/api/seeder';
import type { Env } from '../worker/index';

const NOW = Date.parse('2026-12-13T08:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

function story(overrides: Partial<StorySummary>): StorySummary {
  return {
    storyId: overrides.storyId ?? 's-1',
    headline: overrides.headline ?? '',
    category: overrides.category ?? '',
    outlets: overrides.outlets ?? ['inquirer'],
    outletCount: overrides.outletCount ?? 1,
    lastSeenAt: overrides.lastSeenAt ?? hoursAgo(2),
    entities: overrides.entities ?? [],
  };
}

test('seeder filter accepts all 10 CivicTech PH categories when anchored to civic tech & governance', () => {
  const positiveCases: Array<{ expected: string; item: StorySummary }> = [
    {
      expected: 'open-data',
      item: story({ storyId: 'od', headline: 'DBM launches machine-readable Open Data portal for local budgets', category: 'technology' }),
    },
    {
      expected: 'budget',
      item: story({ storyId: 'bg', headline: 'Watchdogs urge Congress to open bicameral General Appropriations Act deliberations', category: 'politics' }),
    },
    {
      expected: 'elections',
      item: story({ storyId: 'el', headline: 'Comelec and PPCRV test transparency server for automated election returns', category: 'nation' }),
    },
    {
      expected: 'policy',
      item: story({ storyId: 'po', headline: 'Senate committee advances Freedom of Information bill and E-Governance Act', category: 'politics' }),
    },
    {
      expected: 'digital-services',
      item: story({ storyId: 'ds', headline: 'DICT rolls out eGovPH app update for PhilSys digital ID verification', category: 'technology' }),
    },
    {
      expected: 'tools',
      item: story({ storyId: 'tl', headline: 'Volunteers release open-source PhilGEPS budget tracker on GitHub', category: 'technology' }),
    },
    {
      expected: 'opinion',
      item: story({ storyId: 'op', headline: 'Opinion: Why eGovPH and Open Data portals still fail mobile-first citizens', category: 'opinion' }),
    },
    {
      expected: 'community',
      item: story({ storyId: 'cm', headline: 'BetterGov and PH-OGP civil society groups launch barangay transparency drive', category: 'nation' }),
    },
    {
      expected: 'videos',
      item: story({ storyId: 'vd', headline: 'Recorded public forum: Explaining COA audit findings and PhilGEPS procurement', category: 'nation' }),
    },
    {
      expected: 'events',
      item: story({ storyId: 'ev', headline: 'Open Data Day hackathon invites civic tech volunteers to build LGU budget tools', category: 'technology' }),
    },
  ];

  for (const { expected, item } of positiveCases) {
    const res = evaluateStoryForSeeder(item);
    assert.equal(res.accepted, true, `Expected "${item.headline}" to be accepted`);
    assert.equal(res.match.category, expected, `Expected "${item.headline}" -> ${expected}, got ${res.match.category}`);
  }
});

test('seeder filter strictly rejects off-beat noise, crime, sports, showbiz, weather, and unanchored generics', () => {
  const rejectedCases: StorySummary[] = [
    story({ storyId: 'n1', headline: 'UAAP: FEU-Diliman sweeps UST in volleyball Finals', category: 'sports' }),
    story({ storyId: 'n2', headline: 'Suspect arrested in Quezon City buy-bust operation', category: '' }),
    story({ storyId: 'n3', headline: 'PAGASA warns of LPA and thunderstorm advisory over Visayas', category: 'region' }),
    story({ storyId: 'n4', headline: 'Showbiz couple headlines new teleserye concert', category: 'entertainment' }),
    story({ storyId: 'n5', headline: 'Opinion: Why Gilas needs a new point guard for FIBA', category: 'opinion' }),
    story({ storyId: 'n6', headline: 'Tech event launches new iPhone and MacBook Pro in Manila', category: 'technology' }),
    story({ storyId: 'n7', headline: 'Pulse Asia survey shows shifting senatorial bet trust ratings', category: 'politics' }),
    story({ storyId: 'n8', headline: 'Peso hits record low as PSEi drops amid Wall Street selloff', category: 'business' }),
    story({ storyId: 'n9', headline: 'Trump and Biden trade barbs in foreign policy speech', category: 'world' }),
    story({ storyId: 'n10', headline: 'Local community holds weekend food festival and raffle', category: 'region' }),
  ];

  for (const item of rejectedCases) {
    const res = evaluateStoryForSeeder(item);
    assert.equal(res.accepted, false, `Expected "${item.headline}" to be rejected`);
  }

  // Exception: disaster-tech / open-data tool story SHOULD be accepted
  const noah = evaluateStoryForSeeder(
    story({ storyId: 'ok-noah', headline: 'Project NOAH open data portal adds real-time typhoon flood maps', category: 'technology' })
  );
  assert.equal(noah.accepted, true);

  // Real Tagalog/English 2027 budget & Unified 911 stories
  for (const [headline, expectedCat] of [
    ['Budget talks to resume Sunday; lawmakers brace for contentious allocations', 'budget'],
    ['P20.86B badyet sa El Nino igigiit ng Kamara; pagbabago sa budget ‘di insertions', 'budget'],
    ['Pagbabago ng Kamara sa 2027 budget, mandato ng Konstitusyon at hindi ‘insertions’ — Rep. Rodriguez', 'budget'],
    ['Samsung, NGA 911 sign deal to integrate rugged hardware into Unified 911', 'digital-services'],
  ] as const) {
    const res = evaluateStoryForSeeder(story({ storyId: `real-${expectedCat}`, headline, category: 'politics' }));
    assert.equal(res.accepted, true, `Expected "${headline}" to be accepted`);
    assert.equal(res.match.category, expectedCat);
  }
});

test('fetchRecentStoriesWindow paginates up to 48 hours and deduplicates stories', async () => {
  const page0 = Array.from({ length: 100 }, (_, i) => ({
    story_id: `p0-${i}`,
    headline: `DICT eGovPH service update ${i}`,
    category_code: 'technology',
    outlet: ['inquirer'],
    outlet_count: 1,
    last_seen_at: hoursAgo(i * 0.3), // 0h .. 29.7h
  }));
  const page1 = [
    {
      story_id: 'p0-99', // duplicate across page boundary
      headline: 'DICT eGovPH service update 99',
      category_code: 'technology',
      outlet: ['inquirer'],
      outlet_count: 1,
      last_seen_at: hoursAgo(29.7),
    },
    {
      story_id: 'p1-40h',
      headline: 'COA flags unprogrammed funds in DPWH audit report',
      category_code: 'politics',
      outlet: ['gma-news'],
      outlet_count: 1,
      last_seen_at: hoursAgo(40),
    },
    {
      story_id: 'p1-55h-too-old',
      headline: 'Old FOI bill story',
      category_code: 'politics',
      outlet: ['rappler'],
      outlet_count: 1,
      last_seen_at: hoursAgo(55),
    },
  ];

  const seenOffsets: string[] = [];
  const mockFetch = async (input: string) => {
    const url = new URL(input);
    const offset = url.searchParams.get('offset') || '0';
    seenOffsets.push(offset);
    return Response.json({ row: offset === '0' ? page0 : page1 });
  };

  const stories = await fetchRecentStoriesWindow(mockFetch, 48, NOW, 5);
  assert.deepEqual(seenOffsets, ['0', '100']);
  assert.equal(stories.length, 101);
  assert.equal(stories.some((s) => s.storyId === 'p1-40h'), true);
  assert.equal(stories.some((s) => s.storyId === 'p1-55h-too-old'), false);

  const filtered = filterStoriesForSeeder(stories, 'budget');
  assert.equal(filtered.topics.some((t) => t.storyId === 'p1-40h'), true);
});

test('GET /api/seeder enforces staff roles (writer, reviewer, editor, admin) and filters 48h stories', async () => {
  const env = {};

  // Unauthenticated -> 401
  const unauth = await handleSeederGet(
    new Request('https://civictech.ph/api/seeder'),
    env,
    async () => new Response('{}'),
    NOW,
    async () => null
  );
  assert.equal(unauth.status, 401);

  // Reader -> 403
  const readerRes = await handleSeederGet(
    new Request('https://civictech.ph/api/seeder'),
    env,
    async () => new Response('{}'),
    NOW,
    async () => ({ userId: 'u-reader', email: 'reader@example.ph', name: 'Reader', role: '' })
  );
  assert.equal(readerRes.status, 403);

  const mockFetch = async (input: string) => {
    const url = new URL(input);
    if (url.pathname.endsWith('/outlet')) {
      return Response.json({ row: [{ outlet_code: 'inquirer', name: 'Inquirer' }] });
    }
    return Response.json({
      row: [
        {
          story_id: 'good-1',
          headline: 'PhilGEPS launches open data procurement API for LGUs',
          category_code: 'technology',
          outlet: ['inquirer'],
          outlet_count: 1,
          last_seen_at: hoursAgo(4),
        },
        {
          story_id: 'bad-1',
          headline: 'Gilas Pilipinas wins thriller in Manila',
          category_code: 'sports',
          outlet: ['inquirer'],
          outlet_count: 1,
          last_seen_at: hoursAgo(2),
        },
      ],
    });
  };

  for (const role of ['writer', 'reviewer', 'editor', 'admin']) {
    const res = await handleSeederGet(
      new Request('https://civictech.ph/api/seeder'),
      env,
      mockFetch,
      NOW,
      async () => ({ userId: `u-${role}`, email: `${role}@example.ph`, name: role, role })
    );
    assert.equal(res.status, 200, `Expected ${role} to get 200`);
    const body = (await res.json()) as {
      ok: boolean;
      windowHours: number;
      scannedCount: number;
      rejectedCount: number;
      topics: Array<{ storyId: string; category: string }>;
    };
    assert.equal(body.ok, true);
    assert.equal(body.windowHours, 48);
    assert.equal(body.scannedCount, 2);
    assert.equal(body.rejectedCount, 1);
    assert.equal(body.topics.length, 1);
    assert.equal(body.topics[0].storyId, 'good-1');
  }
});

test('GET/POST/DELETE /api/bookmarks enforces staff roles and persists bookmarks in D1', async () => {
  const platform = await getPlatformProxy<Env>();
  try {
    const writerUser = async () => ({ userId: 'u-writer', email: 'writer@example.ph', name: 'Writer One', role: 'writer' });
    const readerUser = async () => ({ userId: 'u-reader', email: 'reader@example.ph', name: 'Reader', role: '' });

    const unauth = await handleBookmarksGet(new Request('https://civictech.ph/api/bookmarks'), platform.env, async () => null);
    assert.equal(unauth.status, 401);

    const forbidden = await handleBookmarksGet(new Request('https://civictech.ph/api/bookmarks'), platform.env, readerUser);
    assert.equal(forbidden.status, 403);

    const postRes = await handleBookmarksPost(
      new Request('https://civictech.ph/api/bookmarks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storyId: 'bm-story-1',
          headline: 'Budget watchdogs allowed in as bicam meet starts',
          category: 'budget',
          outlets: ['inquirer', 'gma-news'],
          outletCount: 2,
          lastSeenAt: hoursAgo(3),
          reasons: ['budget: GAA / bicam / national budget'],
        }),
      }),
      platform.env,
      writerUser
    );
    assert.equal(postRes.status, 200);

    const listRes = await handleBookmarksGet(new Request('https://civictech.ph/api/bookmarks'), platform.env, writerUser);
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      ok: boolean;
      bookmarks: Array<{ storyId: string; headline: string; category: string; bookmarkedByName: string }>;
    };
    assert.equal(listBody.ok, true);
    const saved = listBody.bookmarks.find((b) => b.storyId === 'bm-story-1');
    assert.ok(saved);
    assert.equal(saved.category, 'budget');
    assert.equal(saved.bookmarkedByName, 'Writer One');

    const delRes = await handleBookmarksDelete(
      new Request('https://civictech.ph/api/bookmarks?storyId=bm-story-1', { method: 'DELETE' }),
      platform.env,
      writerUser
    );
    assert.equal(delRes.status, 200);

    const afterDelRes = await handleBookmarksGet(new Request('https://civictech.ph/api/bookmarks'), platform.env, writerUser);
    const afterDelBody = (await afterDelRes.json()) as { bookmarks: Array<{ storyId: string }> };
    assert.equal(afterDelBody.bookmarks.some((b) => b.storyId === 'bm-story-1'), false);
  } finally {
    await platform.dispose();
  }
});

test('seederRss parses Google News PH & YouTube feeds with strict PH relevance and 48h cutoff', () => {
  const cutoffMs = NOW - 48 * 3_600_000;
  const gnewsXml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title>DICT expands eGovPH app for PhilSys digital ID verification - Philippine Daily Inquirer</title>
      <link>https://news.google.com/rss/articles/1</link>
      <pubDate>${new Date(NOW - 4 * 3_600_000).toUTCString()}</pubDate>
      <source url="https://inquirer.net">Philippine Daily Inquirer</source>
    </item>
    <item>
      <title>Open data portal launched in Finland for municipal transit - Tech Europe</title>
      <link>https://news.google.com/rss/articles/2</link>
      <pubDate>${new Date(NOW - 3 * 3_600_000).toUTCString()}</pubDate>
      <source url="https://techeurope.example">Tech Europe</source>
    </item>
    <item>
      <title>Old PhilGEPS procurement update - BusinessWorld</title>
      <link>https://news.google.com/rss/articles/3</link>
      <pubDate>${new Date(NOW - 72 * 3_600_000).toUTCString()}</pubDate>
    </item>
  </channel></rss>`;

  const gnewsItems = parseFeedXml(
    gnewsXml,
    { id: 'gnews-ds', label: 'GNews', url: 'https://news.google.com/rss', kind: 'google-news' },
    cutoffMs
  );
  assert.equal(gnewsItems.length, 1);
  assert.equal(gnewsItems[0].headline, 'DICT expands eGovPH app for PhilSys digital ID verification');
  assert.equal(gnewsItems[0].outlets[0], 'Philippine Daily Inquirer');
  const gnewsEval = evaluateStoryForSeeder(gnewsItems[0]);
  assert.equal(gnewsEval.accepted, true);
  if (gnewsEval.accepted) {
    assert.equal(gnewsEval.match.category, 'digital-services');
    assert.equal(gnewsEval.match.articles?.length, 1);
  }

  const ytXml = `<?xml version="1.0" encoding="UTF-8"?>
  <feed xmlns:media="http://search.yahoo.com/mrss/">
    <entry>
      <title>Budget watchdog flags ₱51.2-B Senate infrastructure additions in 2027 budget</title>
      <link rel="alternate" href="https://www.youtube.com/watch?v=3sqvF8XsnR8"/>
      <published>${new Date(NOW - 2 * 3_600_000).toISOString()}</published>
      <media:description>Public finance specialist Zy-za Nadine Suzara flags bicameral budget issues.</media:description>
    </entry>
    <entry>
      <title>UAAP basketball finals highlights and MVP interview</title>
      <link rel="alternate" href="https://www.youtube.com/watch?v=uaap123"/>
      <published>${new Date(NOW - 2 * 3_600_000).toISOString()}</published>
    </entry>
  </feed>`;

  const ytItems = parseFeedXml(
    ytXml,
    { id: 'yt-onenewsph', label: 'One News PH', url: 'https://youtube.com/feeds/videos.xml', kind: 'atom-youtube', defaultOutlet: 'One News PH' },
    cutoffMs
  );
  assert.equal(ytItems.length, 2);
  const ytFiltered = filterStoriesForSeeder(ytItems, 'all');
  assert.equal(ytFiltered.topics.length, 1);
  assert.equal(ytFiltered.topics[0].category, 'videos');
  assert.equal(ytFiltered.rejectedCount, 1);

  // Strictly reject foreign civic-tech / open-data / budget stories
  const foreignSamples = [
    story({ storyId: 'f1', headline: 'UK Freedom of Information ruling forces council disclosure', category: 'politics' }),
    story({ storyId: 'f2', headline: 'Japan national budget approved for 2027 defense spending', category: 'politics' }),
    story({ storyId: 'f3', headline: 'Open source civic tech app launched in London for transit', category: 'technology' }),
    story({ storyId: 'f4', headline: 'Open contracting portal launched in Nairobi for public spending', category: 'technology' }),
  ];
  for (const fs of foreignSamples) {
    assert.equal(evaluateStoryForSeeder(fs).accepted, false, `Expected foreign story "${fs.headline}" to be rejected`);
  }
});
