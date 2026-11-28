# civictech.ph — Session Handoff

**Last updated:** 2026-11-29
**Repository:** `https://github.com/melmarj0nes23/civictech-ph` (branch `main`, latest pushed commit `57ce31b`)
**Staging URL:** `https://civictech-ph.pages.dev/`
**Local project path:** `/Users/brucedlc/.gemini/antigravity/scratch/civictech-ph`

---

## 1. Tech Stack & Architecture
- **Frontend:** Vite + React 19 + TypeScript (`npm run build` runs `sync:directory` → `tsc -b && vite build` → `scripts/prerender-seo.mjs` for 35 SEO routes + `sitemap.xml`).
  - **Local Dev Proxy (`vite.config.ts`):** Proxies `/api/*` to `https://civictech-ph.pages.dev` during `npm run dev` so `localhost:5173` loads live D1 articles, videos, events, and banners.
- **Styling & Typography:** `src/index.css` + inline styles; **Newsreader** (serif headings/body) + **Inter** (UI); `#0B3D91` BetterGov.ph primary accent; sharp `0px` corners; `1380px` desktop container width; bilingual **English | Filipino** (`en` | `fil`).
  - *Constraints:* Keep desktop layout untouched unless asked; no global `box-sizing: border-box` in `src/index.css`; tablet rules under `@media (min-width: 769px) and (max-width: 1160px)` (with portrait tablet `769px–1024px` switching automatically to the hamburger menu); mobile rules under `@media (max-width: 768px)` (`overflow-x: clip` on `html, body` so sticky header works).
- **Hosting:** Cloudflare Pages Free Tier (`dist/` build output, `functions/` automatically compiled as Pages Functions).
- **Auth:** **Clerk** (`@clerk/react` v6.19.7 + `@clerk/react/legacy` custom flow hooks).
- **Database:** **Cloudflare D1** (`civictech-db`), bound to Pages as `DB` via the Cloudflare Dashboard (do **not** commit a `wrangler.toml` with placeholder D1 IDs or it overrides Dashboard bindings).
- **Image CDN:** GitHub repo `civictech-ph/assets` (`main` branch, `images/` folder) served via `https://cdn.jsdelivr.net/gh/civictech-ph/assets@main/images/...`.
- **Email / Newsletter:** **Resend** HTTP API (`RESEND_API_KEY` stored in Cloudflare Pages secrets).

---

## 2. What Is Built & Live (`57ce31b`)
### Header & Navigation (`SiteHeader.tsx`, `MobileMenu.tsx`, `src/data/articles.ts`)
- **Top Nav (Desktop & Mobile Drawer):** `Home` (`/`) | `Articles` (`/category`) | `Videos` | `Events` | `Opinion` | `Civic Tools & CSO` (`/civictools`) | `Newsletter` (`/newsletter`) | `Contact` (`/contact`).
- **Accessibility:** Keyboard-focusable **Skip to content** link (`.skip-link` → `#main-content`), homepage visually hidden `<h1>`, CSS `.article-lead-p::first-letter` drop cap (no screen-reader word split), and dedicated **404 / Page not found** view in `App.tsx`.
- **Clerk Avatar Menu (`AdminUserButton`):** Role-gated shortcuts for `Newsroom` (`/write`), `Newsletter` (`/profile?panel=newsletter`), `Team Roles` (`/profile?panel=team`), and `Manage Banner` (`/profile?panel=banners`).

### Pages & Features (`src/pages/`, `src/components/`)
- **Homepage (`HomePage.tsx`):**
  - Edition utility strip, admin-managed banner carousel (`1332×260`), live D1 feed (`articlesCache.ts`), **Headlines + Top Stories**, **Latest Articles** (4 written articles, excluding Videos/Events), **Latest Videos** (1–3 dynamic grid), **Latest Events** (1–3 dynamic grid), **Long Read**, **Older Videos + Events** (`#4 onwards`, auto-shown when 4+ exist), **Opinion + Civic Tools** (matched column height, `margin: 'auto 0'` summaries, `25px` italic titles), and full-bleed **`NewsletterBand`** flush to `<Footer />`.
- **Category & Articles Hub (`CategoryPage.tsx`):**
  - Centered `.category-desk-band` header with a `.category-subnav` switcher (`All`, `Open Data`, `Budget`, `Elections`, `Policy`, `Digital Services`, `Tools`, `Community`) on `/category` and article subcategory pages.
- **Newsletter & About Page (`/newsletter`, `NewsletterPage.tsx`):**
  - Centered title band, **About Civic Tech PH**, **Our Mission**, and **Our Vision** alongside a height-matched **The Civic Tech Weekly** signup card (`POST /api/newsletter`).
- **Contact & Community Page (`/contact`, `ContactPage.tsx`):**
  - Centered title band, 2-column layout with height-matched **Newsroom & Tip Line** form (`POST /api/contact`) and **Community Channels** card (Facebook Page, Facebook Group, Discord, Messenger).
- **Article Reader (`ArticlePage.tsx`, `RichBody.tsx`) & Author Archives (`AuthorPage.tsx`):**
  - No `ARTICLES[0]` fallback flash on uncached D1 links (shows loading skeleton, then exact article or `"Article not found"`).
  - `RichBody.tsx` preserves single `\n` line breaks (`<br />`) and auto-links bare `http(s)://` URLs.
  - **Related Stories** combines live D1 articles + static `ARTICLES` (same-category-first).
  - Mobile `AuthorPage.tsx` uses compact inline `44×44` avatar header and `100×70` right-aligned story thumbnails.
  - Full-bleed `NewsletterBand` connected flush to `<Footer />`.
- **Videos & Events Support (`src/data/videoEmbed.ts`, `functions/article/[slug].ts`):**
  - `mqdefault.jpg` YouTube thumbnails on site cards (16:9, no black letterbox bars); `hqdefault.jpg` resolved in `functions/article/[slug].ts` for `og:image` / `twitter:image`.
- **Newsroom Studio (`/write`, `WritePage.tsx`, `src/lib/imageToWebp.ts`, `functions/api/upload-image.ts`):**
  - `1380px` workspace width, **Newsroom Archive** sidebar with category filter dropdown, Markdown toolbar + **Write | Preview** toggle.
  - **GitHub CDN Image Upload:** Client-side iOS/Safari-safe WebP converter (`max 1600px`, `0.82`/`0.72` quality) uploading via role-gated `POST /api/upload-image` to `civictech-ph/assets`.

### Backend (`functions/`, `db/schema.sql`)
- **`functions/api/articles.ts`:** `GET`/`POST`/`PATCH`/`DELETE` with `NFKD` Unicode-normalized `slugify()`, collision-only suffix (`findUniqueSlug`), and structured JSON error handling.
- **`functions/api/upload-image.ts`:** Role-gated (`admin`/`editor`) GitHub Contents API uploader using `GITHUB_ASSETS_TOKEN`.
- **`functions/api/newsletter.ts` & `functions/api/newsletter/send.ts`:** D1 subscribe/unsubscribe, Resend welcome email, stats/CSV export, and batch broadcast.
- **`functions/api/contact.ts`, `users.ts`, `banners.ts`:** Contact submissions, Clerk role management, and D1 banner management.

---

## 3. Environment & Dashboard Config
- **Local `.env.local`** (gitignored): `VITE_CLERK_PUBLISHABLE_KEY`
- **Cloudflare Pages → `civictech-ph` → Settings → Variables and secrets:**
  - `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `RESEND_API_KEY`, `GITHUB_ASSETS_TOKEN` (must be set for `/write` image uploads).
  - Optional Resend/Contact vars: `RESEND_FROM_EMAIL`, `RESEND_AUDIENCE_ID`, `SITE_URL`, `CONTACT_TO_EMAIL`.
  - **Bindings:** D1 database `DB` → `civictech-db`.

---

## 4. Pending / Next Steps
1. **Verify `GITHUB_ASSETS_TOKEN` in Cloudflare Pages** if not already added, then test `/write` image upload on staging (desktop & iOS Safari).
2. **Production Custom Domain (`civictech.ph`), Clerk Live Keys & Resend Domain:**
   - Point `civictech.ph` in Cloudflare Pages and update `SITE_URL` (`index.html`, `public/robots.txt`, `src/data/seo.ts`, `scripts/prerender-seo.mjs`) from `civictech-ph.pages.dev` to `https://civictech.ph`.
   - Swap Clerk `pk_test_` / `sk_test_` for `pk_live_` / `sk_live_` (and update `DEFAULT_CLERK_ISSUER` / `CLERK_ISSUER` in `functions/_lib/clerkAuth.ts`).
   - Verify `civictech.ph` (or `mail.bettergov.ph`) in Resend DNS and set `RESEND_FROM_EMAIL` + `CONTACT_TO_EMAIL`.
3. **Analytics:** Enable Cloudflare Web Analytics in the Cloudflare Dashboard.

---

## 5. Working Rules Remembered from User
- **Never run `git push` until the user explicitly tells you to push.**
- **Do not add unrequested features to pages outside what the user specifically asked for.**
- Keep responses concise and avoid exposing internal file paths in boss-facing summaries.
