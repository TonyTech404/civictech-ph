import type { FetchLike, StoryArticle, StorySummary } from './newsDesk/biasd';

export interface RssSeedStory extends StorySummary {
  articles: StoryArticle[];
}

interface FeedDefinition {
  id: string;
  label: string;
  url: string;
  kind: 'rss' | 'atom-youtube' | 'google-news';
  defaultOutlet?: string;
}

export const FREE_SEEDER_FEEDS: ReadonlyArray<FeedDefinition> = [
  {
    id: 'pcij',
    label: 'PCIJ',
    url: 'https://pcij.org/feed/',
    kind: 'rss',
    defaultOutlet: 'PCIJ',
  },
  {
    id: 'yt-onenewsph',
    label: 'One News PH (YouTube)',
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCzEAC4xGrhpShopTYgBhGJA',
    kind: 'atom-youtube',
    defaultOutlet: 'One News PH',
  },
  {
    id: 'yt-rappler',
    label: 'Rappler (YouTube)',
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCdnZdQxYXnbN4uWJg96oGxw',
    kind: 'atom-youtube',
    defaultOutlet: 'Rappler',
  },
  {
    id: 'gnews-opendata',
    label: 'Google News PH — Open Data',
    url: 'https://news.google.com/rss/search?q=%22Open+Data+Philippines%22+OR+%22data.gov.ph%22+OR+%22PhilGEPS%22+when:2d&hl=en-PH&gl=PH&ceid=PH:en',
    kind: 'google-news',
  },
  {
    id: 'gnews-digital-services',
    label: 'Google News PH — Digital Services',
    url: 'https://news.google.com/rss/search?q=%22eGovPH%22+OR+%22PhilSys%22+OR+(%22DICT%22+digital+Philippines)+when:2d&hl=en-PH&gl=PH&ceid=PH:en',
    kind: 'google-news',
  },
  {
    id: 'gnews-policy',
    label: 'Google News PH — Policy',
    url: 'https://news.google.com/rss/search?q=%22Freedom+of+Information%22+Philippines+OR+%22E-Governance+Act%22+OR+%22Konektadong+Pinoy%22+when:2d&hl=en-PH&gl=PH&ceid=PH:en',
    kind: 'google-news',
  },
  {
    id: 'gnews-civictech',
    label: 'Google News PH — Civic Tech & Watchdogs',
    url: 'https://news.google.com/rss/search?q=%22civic+tech%22+Philippines+OR+%22BetterGov%22+OR+%22People%27s+Budget+Coalition%22+when:2d&hl=en-PH&gl=PH&ceid=PH:en',
    kind: 'google-news',
  },
];

const STRICT_PH_GEO_RE =
  /\b(philippines|philippine|pinoy|manila|quezon city|makati|pasay|picc|senate|congress|kamara|malacanang|malacañang|dict|dbm|coa|comelec|dilg|dpwh|doh|deped|dswd|philhealth|philgeps|philsys|egovph|egov|arta|psa|bettergov|pcij|rappler|inquirer|philstar|gma|abs-cbn|manila bulletin|manila times|businessworld|one news)\b|\.ph\b/i;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : '';
}

function extractAtomLink(block: string): string {
  const alt = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (alt?.[1]) return decodeXmlEntities(alt[1]);
  const anyHref = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (anyHref?.[1]) return decodeXmlEntities(anyHref[1]);
  return extractTag(block, 'link');
}

function hashId(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function normalizeHeadlineKey(headline: string): string {
  return headline
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseFeedXml(
  xml: string,
  feed: FeedDefinition,
  cutoffMs: number
): RssSeedStory[] {
  const isAtom = /<feed[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);
  const blocks = xml.match(isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  const stories: RssSeedStory[] = [];

  for (const block of blocks) {
    let rawTitle = extractTag(block, 'title');
    const url = isAtom ? extractAtomLink(block) : extractTag(block, 'link');
    const dateRaw = isAtom
      ? extractTag(block, 'published') || extractTag(block, 'updated')
      : extractTag(block, 'pubDate') || extractTag(block, 'dc:date');

    if (!rawTitle || !url || !dateRaw) continue;
    const ts = Date.parse(dateRaw);
    if (!Number.isFinite(ts) || ts < cutoffMs) continue;

    let outlet = feed.defaultOutlet || 'News Outlet';
    if (feed.kind === 'google-news') {
      const sourceTag = extractTag(block, 'source');
      const dashIdx = rawTitle.lastIndexOf(' - ');
      if (dashIdx > 12) {
        const suffix = rawTitle.slice(dashIdx + 3).trim();
        rawTitle = rawTitle.slice(0, dashIdx).trim();
        outlet = sourceTag || suffix || outlet;
      } else if (sourceTag) {
        outlet = sourceTag;
      }
    }

    const excerpt = (
      extractTag(block, 'media:description') ||
      extractTag(block, 'description') ||
      extractTag(block, 'summary') ||
      ''
    ).slice(0, 420);

    // Extra geographic/domain sanity check for Google News PH results
    if (feed.kind === 'google-news' && !STRICT_PH_GEO_RE.test(`${rawTitle} ${outlet} ${excerpt}`)) {
      continue;
    }

    const isoDate = new Date(ts).toISOString();
    const storyId = `rss:${feed.id}:${hashId(url)}`;
    const entities = feed.kind === 'atom-youtube' ? ['video', outlet] : [outlet];

    stories.push({
      storyId,
      headline: rawTitle,
      category: feed.kind === 'atom-youtube' ? 'videos' : 'rss',
      outlets: [outlet],
      outletCount: 1,
      lastSeenAt: isoDate,
      entities,
      articles: [
        {
          title: rawTitle,
          url,
          outlet,
          publishedAt: isoDate,
          excerpt,
        },
      ],
    });
  }

  return stories;
}

export async function fetchFreeRssStoriesWindow(
  fetchImpl: FetchLike,
  hours = 48,
  now = Date.now(),
  feeds: ReadonlyArray<FeedDefinition> = FREE_SEEDER_FEEDS
): Promise<RssSeedStory[]> {
  const cutoffMs = now - hours * 3_600_000;

  const results = await Promise.allSettled(
    feeds.map(async (feed) => {
      const res = await fetchImpl(feed.url, {
        headers: {
          'User-Agent': 'civictech-ph-seeder/1.0 (+https://civictech.ph)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
        },
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) return [];
      const xml = await res.text();
      return parseFeedXml(xml, feed, cutoffMs);
    })
  );

  const seenKeys = new Set<string>();
  const collected: RssSeedStory[] = [];

  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const item of r.value) {
      const key = normalizeHeadlineKey(item.headline);
      if (!key || seenKeys.has(key)) continue;
      seenKeys.add(key);
      collected.push(item);
    }
  }

  return collected.sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt));
}
