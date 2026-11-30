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

**Sample JSON Schema:**
```json
{
  "type": "object",
  "properties": {
    "category": { "type": "string", "enum": ["open-data", "budget", "elections", "policy", "digital-services", "tools", "opinion", "community", "videos", "events"] },
    "status": { "type": "string", "enum": ["published", "draft"] },
    "limit": { "type": "number" }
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
  "is_long_read": 0,
  "event_date": "",
  "event_location": "",
  "event_url": ""
}
```

### 4.3 `create_article`
Creates a new article and automatically generates a unique URL slug (with `-2`, `-3` suffix on collisions).

- **Required:** `title`, `deck`, `content` (Markdown; `##` for subheadings, `**bold**`, `[link](url)`, `> quote`, `- list`, bare URLs auto-linked, single `\n` preserved)
- **Optional:** `slug` (custom clean URL slug, e.g. `"2027-budget-cuts"`; auto-generated from `title` if omitted), `category` (default `"open-data"`), `kicker` (default derived from `category`), `authorName` (default API key profile name or `"Civic Tech Newsroom"`), `authorBio`, `photoUrl`, `status` (`"published"` | `"draft"`), `isFeatured` (boolean), `isLongRead` (boolean), `eventDate`, `eventLocation`, `eventUrl`
- **Status behavior:**
  - **API default:** `"published"`
  - **AI recommendation:** Always explicitly set `"status": "draft"` unless the user explicitly asks to publish live.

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
Updates an existing article by `slug` using **full field replacement**.

- **Required:** `slug`, `title`, `deck`, `content`
- **Optional:** `category`, `kicker`, `photoUrl`, `status`, `isFeatured`, `isLongRead`, `updateAuthor` (boolean, default `false`), `authorName`, `authorBio`, `eventDate`, `eventLocation`, `eventUrl`
- **Exact omitted-field behavior:**
  - **Retained unless `updateAuthor: true`:** `author_name`, `author_email`, `author_bio`
  - **Reset to defaults if omitted:** `category` (`"open-data"`), `kicker` (derived from category), `photoUrl` (`"/images/congress-session.jpg"`), `status` (`"published"`), `isFeatured` (`false`), `isLongRead` (`false`)
  - **Cleared to `""` if omitted:** `eventDate`, `eventLocation`, `eventUrl`
  - **Best practice:** Always call `get_article` first and pass back the existing values for any fields you want to keep.

### 4.5 `delete_article`
**Permanently deletes** an article from D1 (`admin` role required). Cannot be undone.

- **Required:** `slug` (string)
- **Example response:** `{ "ok": true, "deleted": "understanding-open-data" }`

### 4.6 `upload_image`
Uploads an image to `civictech-ph/assets` and returns a public jsDelivr CDN URL.

- **Required (one of):**
  - `base64` (string — raw base64 bytes; MCP strips a `data:...;base64,` prefix if present, REST expects raw base64 without prefix)
  - `imageUrl` (string — external `http(s)://` image URL; **downloaded server-side and rehosted** on our CDN)
- **Optional:** `mimeType` (`"image/webp"` | `"image/jpeg"` | `"image/png"`, default `"image/webp"` or detected from `imageUrl`), `filename` (string)
- **Direct reuse:** Pass the returned `url` directly as `photoUrl` in `create_article` or `update_article`.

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

All protected endpoints accept `Authorization: Bearer ctph_...` and `Content-Type: application/json`.

| Method & Path | Auth | Request Body / Query | Success Response |
| --- | --- | --- | --- |
| `GET /api/articles` | Public | Optional `?category=<slug>` | `{ "ok": true, "articles": [...] }` |
| `GET /api/articles?all=1` | `editor` / `admin` | Lists published + drafts (max 100) | `{ "ok": true, "articles": [...] }` |
| `GET /api/articles?slug=<slug>` | Public | Single article lookup | `{ "ok": true, "article": { ... } \| null }` |
| `POST /api/articles` | `editor` / `admin` | `{ title, deck, content, category?, kicker?, authorName?, authorBio?, photoUrl?, status?, isFeatured?, isLongRead?, eventDate?, eventLocation?, eventUrl? }` | `201`: `{ "ok": true, "slug": "...", "status": "..." }` |
| `PATCH /api/articles` | `editor` / `admin` | `{ slug, title, deck, content, category?, kicker?, photoUrl?, status?, isFeatured?, isLongRead?, updateAuthor?, authorName?, authorBio?, eventDate?, eventLocation?, eventUrl? }` | `200`: `{ "ok": true, "slug": "...", "status": "..." }` |
| `DELETE /api/articles?slug=<slug>` | `admin` only | Query param `slug` | `200`: `{ "ok": true, "deleted": "..." }` |
| `POST /api/upload-image` | `editor` / `admin` | `{ base64, mimeType, filename }` (raw base64 without `data:` prefix) | `200`: `{ "ok": true, "url": "https://cdn.jsdelivr.net/...", "path": "images/..." }` |

---

## 6. Image Uploads

- **Formats:** `image/webp`, `image/jpeg`, `image/png` (WebP recommended).
- **Max size:** 5 MB binary (~6,800,000 base64 characters).
- **Storage:** Committed to `civictech-ph/assets` (`images/<slug>-<timestamp>.<ext>`) and served via `https://cdn.jsdelivr.net/gh/civictech-ph/assets@main/images/...`.

---

## 7. Errors & Troubleshooting

- **MCP JSON-RPC Errors:**
  - `-32001` (`401`): Missing or invalid/revoked `ctph_...` Bearer token.
  - `-32003` (`403`): Account role is not `admin` or `editor`.
  - `-32601`: Unknown MCP method or tool name.
  - Tool-level validation/permission errors return `{ content: [{ type: "text", text: "{\"error\": \"...\"}" }], isError: true }`.
- **REST Errors:** Return `{ "ok": false, "error": "..." }` with HTTP `400`, `401`, `403`, `500`, or `503`.

---

## 8. Security, Expiration & Rate Limits

- **Key expiration:** API keys **do not auto-expire**; they remain valid until manually revoked.
- **Immediate revocation:** Revoking a key in `/profile` sets `revoked_at` in D1 and blocks access immediately.
- **Key limits:** Maximum **10 active keys** per user.
- **Rate limits:** No custom app-level rate limit; requests are subject to Cloudflare Pages Free Tier and GitHub API limits (for image uploads).
