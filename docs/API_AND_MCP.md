# Civic Tech PH — Private API & MCP Documentation

Internal guide for `admin` and `editor` team members connecting AI clients or scripts to `civictech.ph`.

---

## 1. Authentication

1. Sign in to `/profile` with an `admin` or `editor` account.
2. Open **API Keys & MCP → Manage API keys**.
3. Enter a label (e.g., `Claude Desktop`, `Cursor`, `Antigravity`) and click **Generate API key**.
4. Copy the `ctph_...` key immediately (it is shown only once; only its SHA-256 hash is stored in D1).

Pass the key on every request:

```http
Authorization: Bearer ctph_your_api_key_here
```

- Keys inherit the creator's role (`admin` or `editor`).
- Up to **10 active keys** per user; revoke any key anytime from `/profile`.

---

## 2. Remote MCP Server (`/api/mcp`)

Transport: **Streamable HTTP (JSON-RPC 2.0)**  
Endpoint: `https://civictech.ph/api/mcp` (or `https://civictech-ph.pages.dev/api/mcp` on staging)

### AI Client Config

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

### Available MCP Tools

| Tool | Role | Description | Key Arguments |
| --- | --- | --- | --- |
| `list_articles` | `editor`, `admin` | List published & draft articles | `category?`, `status?` (`published` \| `draft`), `limit?` (max 100) |
| `get_article` | `editor`, `admin` | Fetch full article by slug | `slug` (required) |
| `create_article` | `editor`, `admin` | Create a draft or published article | `title`, `deck`, `content` (required), `category?`, `kicker?`, `authorName?`, `authorBio?`, `photoUrl?`, `status?` (`published` \| `draft`), `isFeatured?`, `isLongRead?`, `eventDate?`, `eventLocation?`, `eventUrl?` |
| `update_article` | `editor`, `admin` | Update an existing article | `slug`, `title`, `deck`, `content` (required), `updateAuthor?` (default `false`), `authorName?`, `status?`, etc. |
| `delete_article` | `admin` only | Permanently delete an article | `slug` (required) |
| `upload_image` | `editor`, `admin` | Upload image to CDN (`civictech-ph/assets`) | `base64` or `imageUrl`, `mimeType?` (`image/webp` \| `image/jpeg` \| `image/png`), `filename?` |

### Valid Category Slugs

`open-data`, `budget`, `elections`, `policy`, `digital-services`, `tools`, `opinion`, `community`, `videos`, `events`

---

## 3. REST API Endpoints

### List / Fetch Articles
- `GET /api/articles` — Public published articles (`?category=...` optional)
- `GET /api/articles?all=1` — All published + draft articles *(requires `Authorization: Bearer ctph_...`)*
- `GET /api/articles?slug=<slug>` — Single article by slug

### Create Article
`POST /api/articles` *(requires `Authorization: Bearer ctph_...`)*

```bash
curl -X POST https://civictech-ph.pages.dev/api/articles \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ctph_your_api_key_here" \
  -d '{
    "title": "Sample Draft Story",
    "deck": "One-sentence summary.",
    "content": "## Subheading\n\nArticle body in Markdown.",
    "category": "open-data",
    "status": "draft"
  }'
```

### Update Article
`PATCH /api/articles` *(requires `Authorization: Bearer ctph_...`)*

- Pass `slug`, `title`, `deck`, `content`, plus any optional fields (`status`, `category`, `photoUrl`, `isFeatured`, `isLongRead`, etc.).
- Original `author_name` is preserved by default unless `"updateAuthor": true` is sent.

### Delete Article
`DELETE /api/articles?slug=<slug>` *(requires `admin` API key)*

### Upload Image
`POST /api/upload-image` *(requires `Authorization: Bearer ctph_...`)*

```json
{
  "base64": "<base64-encoded-image-without-data-prefix>",
  "mimeType": "image/webp",
  "filename": "article-cover"
}
```
Returns `{ "ok": true, "url": "https://cdn.jsdelivr.net/gh/civictech-ph/assets@main/images/...", "path": "images/..." }`.
