interface ClerkEmailAddress {
  id: string;
  email_address: string;
}

interface ClerkUserListItem {
  id: string;
  first_name: string | null;
  last_name: string | null;
  image_url: string;
  has_image?: boolean;
  email_addresses?: ClerkEmailAddress[];
}

export interface AuthorAvatarMap {
  byEmail: Map<string, string>;
  byName: Map<string, string>;
}

const EMPTY_MAP: AuthorAvatarMap = {
  byEmail: new Map(),
  byName: new Map(),
};

const CACHE_TTL_MS = 30_000;
let cachedKey = '';
let cachedAt = 0;
let cachedMap: AuthorAvatarMap = EMPTY_MAP;

export function buildAuthorAvatarMap(users: ClerkUserListItem[]): AuthorAvatarMap {
  const byEmail = new Map<string, string>();
  const byName = new Map<string, string>();

  for (const u of users) {
    if (u.has_image === false) continue;
    const url = typeof u.image_url === 'string' ? u.image_url.trim() : '';
    if (!url.startsWith('https://')) continue;

    if (u.id) {
      byEmail.set(u.id.trim().toLowerCase(), url);
    }
    for (const addr of u.email_addresses ?? []) {
      const email = (addr.email_address || '').trim().toLowerCase();
      if (email) byEmail.set(email, url);
    }
    const fullName = [u.first_name, u.last_name]
      .filter(Boolean)
      .join(' ')
      .trim()
      .toLowerCase();
    if (fullName && !byName.has(fullName)) {
      byName.set(fullName, url);
    }
  }

  return { byEmail, byName };
}

export function lookupAuthorAvatar(
  map: AuthorAvatarMap,
  authorEmail?: unknown,
  authorName?: unknown
): string {
  const emailKey = typeof authorEmail === 'string' ? authorEmail.trim().toLowerCase() : '';
  if (emailKey && map.byEmail.has(emailKey)) {
    return map.byEmail.get(emailKey) || '';
  }
  const nameKey = typeof authorName === 'string' ? authorName.trim().toLowerCase() : '';
  if (nameKey && map.byName.has(nameKey)) {
    return map.byName.get(nameKey) || '';
  }
  return '';
}

export async function resolveAuthorAvatarMap(env: {
  CLERK_SECRET_KEY?: string;
}): Promise<AuthorAvatarMap> {
  const secret = (env.CLERK_SECRET_KEY || '').trim();
  if (!secret) return EMPTY_MAP;

  const now = Date.now();
  if (cachedKey === secret && now - cachedAt < CACHE_TTL_MS) {
    return cachedMap;
  }

  try {
    const res = await fetch('https://api.clerk.com/v1/users?limit=100&order_by=-updated_at', {
      headers: {
        Authorization: `Bearer ${secret}`,
      },
      signal: AbortSignal.timeout(3_000),
    });
    if (!res.ok) return cachedKey === secret ? cachedMap : EMPTY_MAP;

    const users = (await res.json()) as ClerkUserListItem[];
    if (!Array.isArray(users)) return EMPTY_MAP;

    cachedMap = buildAuthorAvatarMap(users);
    cachedKey = secret;
    cachedAt = now;
    return cachedMap;
  } catch {
    return cachedKey === secret ? cachedMap : EMPTY_MAP;
  }
}
