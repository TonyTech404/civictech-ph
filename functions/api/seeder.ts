import type { D1Database } from '../_lib/apiKeys';
import { verifyApiOrClerkRequest } from '../_lib/clerkAuth';
import {
  fetchOutletNames,
  fetchRecentStoriesWindow,
  fetchStory,
  type FetchLike,
} from '../_lib/newsDesk/biasd';
import {
  CIVICTECH_CATEGORIES,
  filterStoriesForSeeder,
  type CivicTechCategory,
} from '../_lib/seederFilter';
import { fetchFreeRssStoriesWindow, normalizeHeadlineKey } from '../_lib/seederRss';

export interface SeederEnv {
  DB?: D1Database;
  CLERK_ISSUER?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
}

const ALLOWED_ROLES = new Set(['writer', 'reviewer', 'editor', 'admin']);
const WINDOW_HOURS = 48;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function parseCategory(raw: string | null): CivicTechCategory | 'all' | null {
  const value = (raw || 'all').trim().toLowerCase();
  if (value === 'all') return 'all';
  return (CIVICTECH_CATEGORIES as readonly string[]).includes(value)
    ? (value as CivicTechCategory)
    : null;
}

export async function handleSeederGet(
  request: Request,
  env: SeederEnv,
  fetchImpl: FetchLike = (input, init) => fetch(input, init),
  now = Date.now(),
  verifyUser: typeof verifyApiOrClerkRequest = verifyApiOrClerkRequest
): Promise<Response> {
  const user = await verifyUser(request, env);
  if (!user) {
    return json({ ok: false, error: 'Authentication required.' }, 401);
  }
  if (!ALLOWED_ROLES.has(user.role)) {
    return json(
      { ok: false, error: 'Only writer, reviewer, editor, or admin accounts can access the topic seeder.' },
      403
    );
  }

  const url = new URL(request.url);
  const storyId = (url.searchParams.get('storyId') || '').trim();

  if (storyId) {
    try {
      const [detail, outletNames] = await Promise.all([
        fetchStory(fetchImpl, storyId),
        fetchOutletNames(fetchImpl),
      ]);
      return json({
        ok: true,
        story: detail,
        outletNames,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load story details from biasd.news.';
      return json({ ok: false, error: message }, 502);
    }
  }

  const category = parseCategory(url.searchParams.get('category'));
  if (!category) {
    return json({ ok: false, error: 'Invalid category filter.' }, 400);
  }

  try {
    const [biasdStoriesRes, outletNamesRes, rssStoriesRes] = await Promise.allSettled([
      fetchRecentStoriesWindow(fetchImpl, WINDOW_HOURS, now),
      fetchOutletNames(fetchImpl),
      fetchFreeRssStoriesWindow(fetchImpl, WINDOW_HOURS, now),
    ]);

    if (biasdStoriesRes.status === 'rejected' && rssStoriesRes.status === 'rejected') {
      throw biasdStoriesRes.reason instanceof Error
        ? biasdStoriesRes.reason
        : new Error('Failed to fetch seeder feeds.');
    }

    const biasdStories = biasdStoriesRes.status === 'fulfilled' ? biasdStoriesRes.value : [];
    const outletNames = outletNamesRes.status === 'fulfilled' ? outletNamesRes.value : {};
    const rssStories = rssStoriesRes.status === 'fulfilled' ? rssStoriesRes.value : [];

    const seenHeadlines = new Set(biasdStories.map((s) => normalizeHeadlineKey(s.headline)));
    const uniqueRssStories = rssStories.filter((s) => {
      const key = normalizeHeadlineKey(s.headline);
      if (!key || seenHeadlines.has(key)) return false;
      seenHeadlines.add(key);
      return true;
    });

    const combinedStories = [...biasdStories, ...uniqueRssStories];
    const filtered = filterStoriesForSeeder(combinedStories, category);
    return json({
      ok: true,
      windowHours: WINDOW_HOURS,
      scannedCount: filtered.scannedCount,
      rejectedCount: filtered.rejectedCount,
      topics: filtered.topics,
      outletNames,
      fetchedAt: new Date(now).toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch recent stories from biasd.news.';
    return json({ ok: false, error: message }, 502);
  }
}

export async function onRequestGet({ request, env }: { request: Request; env: SeederEnv }) {
  return handleSeederGet(request, env);
}
