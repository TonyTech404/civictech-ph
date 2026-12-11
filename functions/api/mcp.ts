import { fetchRemoteImage } from '../_lib/remoteImages';
import type { D1Database } from '../_lib/apiKeys';
import { verifyApiOrClerkRequest } from '../_lib/clerkAuth';
import {
  onRequestDelete as deleteArticle,
  onRequestGet as getArticles,
  onRequestPatch as patchArticle,
  onRequestPost as postArticle,
} from './articles';
import { onRequestPost as uploadImage } from './upload-image';

interface Env {
  DB?: D1Database;
  CLERK_ISSUER?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
  UPLOADS?: R2Bucket;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept, Mcp-Session-Id',
};

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  ...CORS_HEADERS,
};

function jsonRpcResult(id: unknown, result: unknown, status = 200) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: id ?? null, result }), {
    status,
    headers: JSON_HEADERS,
  });
}

function jsonRpcError(id: unknown, code: number, message: string, status = 200) {
  return new Response(
    JSON.stringify({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }),
    { status, headers: JSON_HEADERS }
  );
}

function toolText(data: unknown, isError = false) {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

const CATEGORIES = [
  'open-data',
  'budget',
  'elections',
  'policy',
  'digital-services',
  'tools',
  'opinion',
  'community',
  'videos',
  'events',
];

const TOOLS = [
  {
    name: 'list_articles',
    description:
      'List articles from civictech.ph (published and drafts). Optionally filter by category or status.',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', enum: CATEGORIES, description: 'Optional category slug' },
        status: {
          type: 'string',
          enum: ['published', 'ready_to_publish', 'pending_review', 'draft'],
          description: 'Optional status filter',
        },
        limit: { type: 'number', description: 'Max number of articles to return (default 20, max 100)' },
      },
    },
  },
  {
    name: 'get_article',
    description: 'Fetch a single civictech.ph article by its slug, including full body content.',
    inputSchema: {
      type: 'object',
      required: ['slug'],
      properties: {
        slug: { type: 'string', description: 'Article URL slug' },
      },
    },
  },
  {
    name: 'create_article',
    description:
      'Create a new article (published or draft) on civictech.ph. Supports Markdown in content.',
    inputSchema: {
      type: 'object',
      required: ['title', 'deck', 'content'],
      properties: {
        slug: {
          type: 'string',
          description:
            'Optional clean custom URL slug (e.g. "2027-budget-cuts"); auto-generated from title if omitted',
        },
        title: { type: 'string', description: 'Headline of the article' },
        deck: { type: 'string', description: 'Short 1-2 sentence summary / deck' },
        content: { type: 'string', description: 'Full article body in Markdown (use ## for subheadings)' },
        category: { type: 'string', enum: CATEGORIES, description: 'Category slug (default: open-data)' },
        kicker: { type: 'string', description: 'Short uppercase kicker label (e.g. "Open Data · Report")' },
        authorName: { type: 'string', description: 'Author byline (defaults to your API key profile name)' },
        authorBio: { type: 'string', description: 'Optional author bio' },
        photoUrl: { type: 'string', description: 'Cover image URL or YouTube URL (for videos)' },
        status: {
          type: 'string',
          enum: ['published', 'pending_review', 'draft'],
          description: 'Writers can use "draft" or "pending_review"; only editors/admins can set "published" (default: pending_review for writers, published for editors/admins)',
        },
        isFeatured: { type: 'boolean', description: 'Pin as Lead story on homepage' },
        isLongRead: { type: 'boolean', description: 'Pin as Long Read on homepage' },
        eventDate: { type: 'string', description: 'Event date/time (when category is events)' },
        eventLocation: { type: 'string', description: 'Event venue/location (when category is events)' },
        eventUrl: { type: 'string', description: 'Event RSVP/registration URL (when category is events)' },
      },
    },
  },
  {
    name: 'update_article',
    description: 'Update an existing article on civictech.ph by slug.',
    inputSchema: {
      type: 'object',
      required: ['slug', 'title', 'deck', 'content'],
      properties: {
        slug: { type: 'string', description: 'Existing article slug to update' },
        title: { type: 'string', description: 'Updated headline' },
        deck: { type: 'string', description: 'Updated summary / deck' },
        content: { type: 'string', description: 'Updated Markdown body' },
        category: { type: 'string', enum: CATEGORIES },
        kicker: { type: 'string' },
        photoUrl: { type: 'string' },
        status: {
          type: 'string',
          enum: ['published', 'pending_review', 'draft'],
          description: 'Writers can use "draft" or "pending_review"; only editors/admins can publish',
        },
        isFeatured: { type: 'boolean' },
        isLongRead: { type: 'boolean' },
        updateAuthor: { type: 'boolean', description: 'Set true to update author attribution (default: false)' },
        authorName: { type: 'string', description: 'New author name (used when updateAuthor is true)' },
        authorBio: { type: 'string' },
        eventDate: { type: 'string' },
        eventLocation: { type: 'string' },
        eventUrl: { type: 'string' },
      },
    },
  },
  {
    name: 'delete_article',
    description: 'Permanently delete an article by slug (admin role required).',
    inputSchema: {
      type: 'object',
      required: ['slug'],
      properties: {
        slug: { type: 'string', description: 'Slug of the article to delete' },
      },
    },
  },
  {
    name: 'upload_image',
    description:
      'Upload an image (via base64 or an existing imageUrl) to Cloudflare R2 and return its public /media URL for use in create_article/update_article.',
    inputSchema: {
      type: 'object',
      properties: {
        base64: { type: 'string', description: 'Base64-encoded image bytes (without data: prefix)' },
        imageUrl: { type: 'string', description: 'HTTPS image URL from images.unsplash.com, cdn.jsdelivr.net, raw.githubusercontent.com, upload.wikimedia.org, or civictech.ph. Other images must use base64 upload.' },
        mimeType: {
          type: 'string',
          enum: ['image/webp', 'image/jpeg', 'image/png'],
          description: 'Image MIME type (default: image/webp or detected from imageUrl)',
        },
        filename: { type: 'string', description: 'Descriptive filename or article slug (e.g. "budget-cover")' },
      },
    },
  },
];

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet() {
  return new Response(
    JSON.stringify({
      ok: true,
      name: 'civictech-ph-mcp',
      version: '1.0.0',
      transport: 'streamable-http',
      auth: 'Authorization: Bearer <ctph_api_key>',
      tools: TOOLS.map((t) => t.name),
    }),
    { status: 200, headers: JSON_HEADERS }
  );
}

export async function onRequestPost({ request, env }: PagesContext) {
  let rpc: {
    jsonrpc?: string;
    id?: unknown;
    method?: string;
    params?: Record<string, unknown>;
  };

  try {
    rpc = (await request.json()) as typeof rpc;
  } catch {
    return jsonRpcError(null, -32700, 'Parse error: Invalid JSON.', 400);
  }

  if (!rpc || typeof rpc !== 'object' || Array.isArray(rpc) || typeof rpc.method !== 'string' ||
    (rpc.params !== undefined && (!rpc.params || typeof rpc.params !== 'object' || Array.isArray(rpc.params)))) {
    return jsonRpcError(null, -32600, 'Invalid request.', 400);
  }
  const { id, method, params } = rpc;

  if (method === 'initialize') {
    return jsonRpcResult(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'civictech-ph-mcp', version: '1.0.0' },
    });
  }

  if (method === 'notifications/initialized') {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  if (method === 'ping') {
    return jsonRpcResult(id, {});
  }

  const user = await verifyApiOrClerkRequest(request, env);
  if (!user) {
    return jsonRpcError(
      id,
      -32001,
      'Unauthorized. Provide a valid CivicTech Journal API key via Authorization: Bearer ctph_...',
      401
    );
  }
  if (user.role !== 'admin' && user.role !== 'editor' && user.role !== 'writer') {
    return jsonRpcError(id, -32003, 'Forbidden. Admin, editor, or writer role required.', 403);
  }

  if (method === 'tools/list') {
    return jsonRpcResult(id, { tools: TOOLS });
  }

  if (method === 'tools/call') {
    const toolName = String(params?.name || '');
    const args = (params?.arguments || {}) as Record<string, unknown>;
    const authHeader = request.headers.get('Authorization') || '';
    const baseUrl = new URL(request.url).origin;

    try {
      if (toolName === 'list_articles') {
        const res = await getArticles({
          request: new Request(`${baseUrl}/api/articles?all=1`, {
            headers: { Authorization: authHeader },
          }),
          env: env as never,
        });
        const data = (await res.json()) as {
          ok?: boolean;
          articles?: Array<Record<string, unknown>>;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          return jsonRpcResult(id, toolText({ error: data.error || 'Failed to list articles.' }, true));
        }
        let items = data.articles ?? [];
        if (typeof args.category === 'string' && args.category) {
          items = items.filter((a) => a.category === args.category);
        }
        if (typeof args.status === 'string' && args.status) {
          items = items.filter((a) => a.status === args.status);
        }
        const limit = Math.min(100, Math.max(1, Number(args.limit) || 20));
        return jsonRpcResult(
          id,
          toolText({
            count: items.slice(0, limit).length,
            articles: items.slice(0, limit).map((a) => ({
              slug: a.slug,
              title: a.title_en,
              category: a.category,
              status: a.status,
              author: a.author_name,
              created_at: a.created_at,
              url: `${baseUrl}/article/${a.slug}`,
            })),
          })
        );
      }

      if (toolName === 'get_article') {
        const slug = String(args.slug || '').trim();
        if (!slug) {
          return jsonRpcResult(id, toolText({ error: 'slug is required.' }, true));
        }
        const res = await getArticles({
          request: new Request(`${baseUrl}/api/articles?slug=${encodeURIComponent(slug)}`, {
            headers: { Authorization: authHeader },
          }),
          env: env as never,
        });
        const data = (await res.json()) as { ok?: boolean; article?: unknown; error?: string };
        if (!res.ok || !data.ok || !data.article) {
          return jsonRpcResult(id, toolText({ error: data.error || 'Article not found.' }, true));
        }
        return jsonRpcResult(id, toolText(data.article));
      }

      if (toolName === 'create_article') {
        const res = await postArticle({
          request: new Request(`${baseUrl}/api/articles`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: authHeader,
            },
            body: JSON.stringify(args),
          }),
          env: env as never,
        });
        const data = (await res.json()) as { ok?: boolean; slug?: string; status?: string; error?: string };
        if (!res.ok || !data.ok) {
          return jsonRpcResult(id, toolText({ error: data.error || 'Failed to create article.' }, true));
        }
        return jsonRpcResult(
          id,
          toolText({
            ok: true,
            slug: data.slug,
            status: data.status,
            url: `${baseUrl}/article/${data.slug}`,
          })
        );
      }

      if (toolName === 'update_article') {
        const res = await patchArticle({
          request: new Request(`${baseUrl}/api/articles`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: authHeader,
            },
            body: JSON.stringify(args),
          }),
          env: env as never,
        });
        const data = (await res.json()) as { ok?: boolean; slug?: string; status?: string; error?: string };
        if (!res.ok || !data.ok) {
          return jsonRpcResult(id, toolText({ error: data.error || 'Failed to update article.' }, true));
        }
        return jsonRpcResult(
          id,
          toolText({
            ok: true,
            slug: data.slug,
            status: data.status,
            url: `${baseUrl}/article/${data.slug}`,
          })
        );
      }

      if (toolName === 'delete_article') {
        const slug = String(args.slug || '').trim();
        if (!slug) {
          return jsonRpcResult(id, toolText({ error: 'slug is required.' }, true));
        }
        const res = await deleteArticle({
          request: new Request(`${baseUrl}/api/articles?slug=${encodeURIComponent(slug)}`, {
            method: 'DELETE',
            headers: { Authorization: authHeader },
          }),
          env: env as never,
        });
        const data = (await res.json()) as { ok?: boolean; deleted?: string; error?: string };
        if (!res.ok || !data.ok) {
          return jsonRpcResult(id, toolText({ error: data.error || 'Failed to delete article.' }, true));
        }
        return jsonRpcResult(id, toolText(data));
      }

      if (toolName === 'upload_image') {
        let base64 = typeof args.base64 === 'string' ? args.base64.replace(/^data:[^;]+;base64,/, '').trim() : '';
        let mimeType = typeof args.mimeType === 'string' ? args.mimeType.trim().toLowerCase() : '';
        const filename = typeof args.filename === 'string' ? args.filename.trim() : 'article-cover';

        if (!base64 && typeof args.imageUrl === 'string' && args.imageUrl.trim()) {
          const image = await fetchRemoteImage(args.imageUrl.trim());
          if (!mimeType) mimeType = image.mimeType;
          const buf = image.bytes;
          let binary = '';
          const CHUNK = 0x8000;
          for (let i = 0; i < buf.length; i += CHUNK) {
            binary += String.fromCharCode(...buf.subarray(i, i + CHUNK));
          }
          base64 = btoa(binary);
        }

        if (!base64) {
          return jsonRpcResult(
            id,
            toolText({ error: 'Provide either base64 or imageUrl.' }, true)
          );
        }

        const res = await uploadImage({
          request: new Request(`${baseUrl}/api/upload-image`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: authHeader,
            },
            body: JSON.stringify({
              base64,
              mimeType: mimeType || 'image/webp',
              filename,
            }),
          }),
          env: env as never,
        });
        const data = (await res.json()) as { ok?: boolean; url?: string; path?: string; error?: string };
        if (!res.ok || !data.ok) {
          return jsonRpcResult(id, toolText({ error: data.error || 'Failed to upload image.' }, true));
        }
        return jsonRpcResult(id, toolText({ ok: true, url: data.url, path: data.path }));
      }

      return jsonRpcError(id, -32601, `Unknown tool: ${toolName}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Tool execution failed.';
      return jsonRpcResult(id, toolText({ error: message }, true));
    }
  }

  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}
