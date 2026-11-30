# Civic Tech PH — Private API & MCP Documentation

Internal reference for `admin` and `editor` team members connecting AI clients (Claude Desktop, Cursor, ChatGPT, Antigravity) or scripts to `civictech.ph`.

---

## 1. Getting Started

1. Sign in to `/profile` with an `admin` or `editor` account.
2. Open **API Keys & MCP → Manage API keys**.
3. Enter a label (e.g., `Claude Desktop`, `Cursor`, `Antigravity`) and click **Generate API key**.
4. Copy the `ctph_...` key immediately (it is shown only once).

Paste the remote MCP configuration into your AI client:

```json
{
  "mcpServers": {
    "civictech-ph": {
      "url": "https://civictech.ph/api/mcp",
      "headers": {
        "Authorization": "Bearer ctph_your_api_key_here"
      }
    }
  }
}
```

*(For staging, use `https://civictech-ph.pages.dev/api/mcp`.)*

---

## 2. Authentication

- **Key format:** `ctph_` followed by 48 hex characters. Only the SHA-256 hash is stored in Cloudflare D1.
- **Header:** `Authorization: Bearer ctph_your_api_key_here`
- **Role inheritance:** Each API key inherits the Clerk role (`editor` or `admin`) of the user who generated it:
  - `editor`: `list_articles`, `get_article`, `create_article` (draft or published), `update_article`, `upload_image`.
  - `admin`: All `editor` permissions plus `delete_article`.

---

## 3. MCP Integration (`/api/mcp`)

This server implements the **Model Context Protocol (MCP)** over Streamable HTTP (JSON-RPC 2.0):

- `initialize` → returns `protocolVersion: "2024-11-05"`, `capabilities: { tools: {} }`, `serverInfo: { name: "civictech-ph-mcp", version: "1.0.0" }`
- `notifications/initialized` → returns `202`
- `ping` → returns `{}`
- `tools/list` → returns full JSON Schemas for all 6 tools for automatic AI discovery
- `tools/call` → executes the requested tool against Cloudflare D1 / GitHub CDN

---

## 4. MCP Tool Reference

Valid category slugs across all tools:  
`open-data`, `budget`, `elections`, `policy`, `digital-services`, `tools`, `opinion`, `community`, `videos`, `events`

### 4.1 `list_articles`
Lists published and draft articles from D1 (max 100, ordered by featured then newest; no cursor pagination).

- **Required:** none
- **Optional:** `category` (category slug), `status` (`"published"` | `"draft"`), `limit` (number, default `20`, max `100`)

**Example request:**
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "list_articles",
    "arguments": { "status": "draft", "limit": 5 }
  }
}
```

**Example response:**
```json
{
  "count": 1,
  "articles": [
    {
      "slug": "understanding-open-data",
      "title": "Understanding Open Data",
      "category": "open-data",
      "status": "draft",
      "author": "Melmar Jones Velasco",
      "created_at": "2026-11-30 11:09:37",
      "url": "https://civictech.ph/article/understanding-open-data"
    }
  ]
}
```

### 4.2 `get_article`
Fetches a single article by slug (retrieves both `published` and `draft` articles).

- **Required:** `slug` (string)

**Example response:**
```json
{
  "slug": "understanding-open-data",
  "category": "open-data",
  "kicker_en": "Open Data",
  "title_en": "Understanding Open Data",
  "deck_en": "Short summary.",
  "body_en": "## Subheading\n\nFull Markdown body.",
  "author_name": "Melmar Jones Velasco",
  "photo_url": "https://cdn.jsdelivr.net/gh/civictech-ph/assets@main/images/...",
  "status": "draft",
  "is_featured": 0,
  "is_long_read": 0
}
```

### 4.3 `create_article`
Creates a new article (`published` or `draft`) and automatically generates a unique URL slug (with `-2`, `-3` suffix on collisions).

- **Required:**
  - `title` (string)
  - `deck` (string — 1–2 sentence summary)
  - `content` (string — Markdown; `##` for subheadings, `**bold**`, `[link](url)`, `> quote`, `- list`, bare URLs auto-linked, single `\n` preserved)
- **Optional:**
  - `category` (string, default `"open-data"`)
  - `kicker` (string, default derived from `category`)
  - `authorName` (string, default API key profile name or `"Civic Tech Newsroom"`)
  - `authorBio` (string)
  - `photoUrl` (string — CDN image URL or YouTube URL for `videos`)
  - `status` (`"published"` | `"draft"`, default `"published"` — AI agents should use `"draft"` unless the user asks to publish live)
  - `isFeatured` (boolean — pins as Lead story)
  - `isLongRead` (boolean — pins as Long Read)
  - `eventDate`, `eventLocation`, `eventUrl` (strings, for `events` category)

**Example arguments:**
```json
{
  "title": "Understanding Open Data",
  "deck": "Why machine-readable public records matter for local accountability.",
  "content": "## Why it matters\n\nOpen data lets citizens verify public spending.",
  "category": "open-data",
  "status": "draft"
}
```

**Example response:**
```json
{
  "ok": true,
  "slug": "understanding-open-data",
  "status": "draft",
  "url": "https://civictech.ph/article/understanding-open-data"
}
```

### 4.4 `update_article`
Updates an existing article by `slug`. **Important:** `update_article` replaces the full article fields (`title`, `deck`, `content`, `category`, `kicker`, `photoUrl`, `status`, `isFeatured`, `isLongRead`, and event fields). Always call `get_article` first if you want to preserve unchanged fields.

- **Required:** `slug`, `title`, `deck`, `content`
- **Optional:** `category`, `kicker`, `photoUrl`, `status` (`"published"` | `"draft"`), `isFeatured`, `isLongRead`, `updateAuthor` (boolean, default `false` — preserves original author unless `true`), `authorName`, `authorBio`, `eventDate`, `eventLocation`, `eventUrl`

### 4.5 `delete_article`
**Permanently deletes** an article from D1 (`admin` role required). Cannot be undone.

- **Required:** `slug` (string)
- **Example response:** `{ "ok": true, "deleted": "understanding-open-data" }`

### 4.6 `upload_image`
Uploads an image to `civictech-ph/assets` and returns a public jsDelivr CDN URL for `photoUrl`.

- **Required (one of):**
  - `base64` (string — raw base64 bytes without `data:` prefix)
  - `imageUrl` (string — public `http(s)://` image URL fetched server-side)
- **Optional:** `mimeType` (`"image/webp"` | `"image/jpeg"` | `"image/png"`, default `"image/webp"` or detected from `imageUrl`), `filename` (string, e.g. `"budget-cover"`)
- **Limits:** Max 5 MB binary (~6,800,000 base64 characters).

**Example response:**
```json
{
  "ok": true,
  "url": "https://cdn.jsdelivr.net/gh/civictech-ph/assets@main/images/budget-cover-m8k1x2.webp",
  "path": "images/budget-cover-m8k1x2.webp"
}
```

---

## 5. REST API Reference

All protected endpoints accept `Authorization: Bearer ctph_...`:

- `GET /api/articles` — Public published articles (`?category=...` optional)
- `GET /api/articles?all=1` — All published + draft articles *(auth required)*
- `GET /api/articles?slug=<slug>` — Single article by slug
- `POST /api/articles` — Create article (same body fields as `create_article`)
- `PATCH /api/articles` — Update article (same body fields as `update_article`)
- `DELETE /api/articles?slug=<slug>` — Delete article *(`admin` required)*
- `POST /api/upload-image` — Upload `{ base64, mimeType, filename }`

---

## 6. Image Uploads

- **Formats:** `image/webp`, `image/jpeg`, `image/png` (WebP recommended).
- **Max size:** 5 MB binary.
- **Storage:** Committed to `civictech-ph/assets` (`images/<slug>-<timestamp>.<ext>`) and served via `https://cdn.jsdelivr.net/gh/civictech-ph/assets@main/images/...`.

---

## 7. Errors & Troubleshooting

- **MCP JSON-RPC Errors:**
  - `-32001` (`401`): Missing or invalid/revoked `ctph_...` Bearer token.
  - `-32003` (`403`): Account role is not `admin` or `editor`.
  - `-32601`: Unknown MCP method or tool name.
  - Tool-level validation errors return `{ content: [{ type: "text", text: "{\"error\": \"...\"}" }], isError: true }`.
- **REST Errors:** Return `{ "ok": false, "error": "..." }` with HTTP `400`, `401`, `403`, `500`, or `503`.

---

## 8. Security & Permissions

- **Immediate revocation:** Revoking a key in `/profile` sets `revoked_at` in D1 and blocks access immediately.
- **Key limits:** Maximum **10 active keys** per user; keys do not auto-expire until revoked.
- **Rate limits:** Subject to Cloudflare Pages Free Tier and GitHub API limits (for image uploads).
- **Editorial safety:** AI agents should default to `status: "draft"` unless explicitly instructed to publish live.
