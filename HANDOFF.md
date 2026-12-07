# civictech.ph — Session Handoff

> **2026-12-05 migration update:** See [the current Cloudflare runbook](docs/CLOUDFLARE_MIGRATION.md) and [README](README.md). The target now uses a single Worker, D1, and R2; the dev proxy is local and Clerk is configured from the supplied key pair. The Pages/GitHub deployment details below describe the previous deployment. The Worker is now deployed at https://civictech.ph with D1/R2 and the supplied Clerk keys; production HTTPS and authenticated uploads were verified. The migration was pushed and merged in PR #6.

**Security update (2026-12-05):** [Remediation status](docs/SECURITY_REMEDIATION.md) records the current security deployment, revoked legacy API keys, public-form protections, and production Clerk verification and pending email configuration.

**Author/editor update (2026-12-07):** Deployment `86ff4309-51ab-4b28-a82f-00f7b4ec1fc4` adds admin-only author transfers and accepts relative R2 cover-image paths in the editor. Follow-up changes are reviewed separately on `codex/article-author-transfer` and `codex/legacy-cover-url`; see the current runbook for verification. The sections below retain historical implementation notes.

**CivicTech Journal rebrand (2026-12-07):** The publication is now **CivicTech Journal** ("CivicTech" is one word) at `https://civictech.ph/`. `branding/` holds only the `civictech-journal_civictech-journal-*` assets; `npm run brand:assets` regenerates every derived file in `public/` (favicons, app icons, and the PNG logo for Worker-rendered pages). The social card is the supplied `public/civictech-opengraph.png` (1200 × 630). The header shows the CivicTech Journal lockup alone, 40px tall (34px on mobile); BetterGov.ph is credited in the footer's legal bar, after Terms of Use, as "A Project of" plus the white `branding/bettergovph-logo.svg` (36px, 32px on mobile) linking to https://bettergov.ph/ in a new tab. The footer logo is 48px (44px on mobile). SEO/GEO/AEO: site-wide `NewsMediaOrganization` + `WebSite` JSON-LD in `index.html`, per-page `WebPage`/`BreadcrumbList` JSON-LD from `scripts/prerender-seo.mjs`, `NewsArticle` JSON-LD and article meta from the Worker, a sitemap index (`/sitemap.xml` → `/sitemap-pages.xml` + live `/sitemap-articles.xml`), an RSS feed at `/feed.xml`, and `public/llms.txt`. The newsletter is **The CivicTech Journal Weekly**, and its confirmation page now uses the same branded shell as the unsubscribe page.

**Last updated:** 2026-11-29
**Repository:** `https://github.com/bettergovph/civictech-ph` (branch `main`)
**Production URL:** `https://civictech.ph/` (the legacy Pages staging URL `https://civictech-ph.pages.dev/` is no longer canonical)
**Local project path:** `/Users/brucedlc/.gemini/antigravity/scratch/civictech-ph`

---

## 1. Tech Stack & Architecture
- **Frontend:** Vite + React 19 + TypeScript (`npm run build` runs `sync:directory` → `tsc -b && vite build` → `scripts/prerender-seo.mjs` for 25 SEO routes + `sitemap.xml`).
  - **Local Dev Proxy (`vite.config.ts`):** Proxies `/api/*` to `https://civictech-ph.pages.dev` during `npm run dev` so `localhost:5173` loads live D1 articles, videos, events, and banners.
- **Styling & Typography:** `src/index.css` design tokens (`:root`) + inline styles; **Inter** only (Google Fonts variable `opsz`/`wght`, exposed as `--font-sans`); official CivicTech Journal brand blue `#0A44BD` (`--brand`); brand-blue footer with the dark-background wordmark; official logos imported from `branding/` via `src/brand.ts`; sharp `0px` corners; universal `1380px` desktop container width, including article pages (`720px` reading column between a share/contents rail and an author/latest/directory rail; `760px` submit form, `440px` auth card); uniform `40px` desktop / `28px` mobile `h1` page titles; bilingual **English | Filipino** (`en` | `fil`).
  - *Article reader:* header text and body share a centered `720px` measure (`.article-measure`); hero media stays at the full `1020px` column.
  - *Constraints:* Keep desktop layout untouched unless asked; no global `box-sizing: border-box` in `src/index.css`; tablet rules under `@media (min-width: 769px) and (max-width: 1160px)` (with portrait tablet `769px–1100px` switching automatically to the hamburger menu); mobile rules under `@media (max-width: 768px)` (`overflow-x: clip` on `html, body` so sticky header works).
  - *Touch Feedback:* Universal `:active` press feedback (`scale: 0.975`, `opacity: 0.85`, `touch-action: manipulation`, respecting `prefers-reduced-motion`) applied to all `<button>` elements and button-styled links (`.info-cta`, `.site-auth-btn`, `.profile-cta`, `.btn-press`).
- **Hosting:** Cloudflare Pages Free Tier (`dist/` build output, `functions/` automatically compiled as Pages Functions).
- **Auth:** **Clerk** (`@clerk/react` v6.19.7 + `@clerk/react/legacy` custom flow hooks).
- **Database:** **Cloudflare D1** (`civictech-db`), bound to Pages as `DB` via the Cloudflare Dashboard (do **not** commit a `wrangler.toml` with placeholder D1 IDs or it overrides Dashboard bindings).
- **Image CDN:** GitHub repo `civictech-ph/assets` (`main` branch, `images/` folder) served via `https://cdn.jsdelivr.net/gh/civictech-ph/assets@main/images/...`.
- **Email / Newsletter:** **Resend** HTTP API (`RESEND_API_KEY` stored in Cloudflare Pages secrets; live email sending pending standalone domain verification).

---

## 2. What Is Built & Live
### Header, Navigation & Footer (`SiteHeader.tsx`, `MobileMenu.tsx`, `Footer.tsx`, `src/data/articles.ts`)
- **Desktop Top Nav:** `Home` (`/`) | `Articles` (`/category`) | `Videos` | `Events` | `Civic Tools & CSO` (`/civictools`) | `Newsletter` (`/newsletter`) | `Contact` (`/contact`).
  - **Concise Filipino Header Labels:** `Tahanan` | `Artikulo` | `Bidyo` | `Kaganapan` | `Civic Tool at CSO` | `Newsletter` | `Ugnayan` (category pages & section headings retain `Mga Bidyo` and `Mga Kaganapan`).
- **Mobile Drawer (`MobileMenu.tsx`):** `Opinion` moved into `Articles` subcategories; `Newsletter` removed from the drawer list and `Subscribe` button wired directly to `/newsletter`; language dropdown renders as an absolute overlay (`position: 'absolute'`) so toggling it does not shift menu items below.
- **Brand Lockup (`SiteHeader.tsx`):** The CivicTech Journal logo on its own (no endorsement line). Logo height comes from `--brand-logo-h` (40px desktop/tablet, 34px mobile).
- **Footer Brand Column (`Footer.tsx`):** Logo, description (`t.footer.desc`), and BetterGov.ph social icons (LinkedIn, Facebook, Instagram from `SOCIAL_LINKS` in `src/brand.ts`) as 40px square links (44px on mobile) that open in a new tab with descriptive `aria-label`s.
- **Footer Legal Bar (`Footer.tsx`):** `© 2026 CivicTech Journal. Code: MIT · Content: CC BY 4.0.` (license URLs in `LICENSES`, `src/brand.ts`) on the left; on the right, `Privacy Policy` (`/privacy`) + `Terms of Use` (`/terms`), then a hairline and the BetterGov.ph credit: `A Project of` (`t.footer.projectOf`, `Isang Proyekto ng` in Filipino) and `BRAND.parentLogo` linking to `https://bettergov.ph/` (`target="_blank" rel="noopener noreferrer"`, with an sr-only new-tab note). Negative margins on `.footer-parent-link` cancel the artwork's built-in clear space. Stacked and center-aligned on mobile and tablet portrait, with the credit on its own line.
- **Accessibility:** Keyboard-focusable **Skip to content** link (`.skip-link` → `#main-content`), homepage visually hidden `<h1>`, CSS `.article-lead-p::first-letter` drop cap, and dedicated **404 / Page not found** view in `App.tsx`.
- **Clerk Avatar Menu (`AdminUserButton`):** Role-gated shortcuts for `Newsroom` (`/write`), `Newsletter` (`/profile?panel=newsletter`), `Team Roles` (`/profile?panel=team`), and `Manage Banner` (`/profile?panel=banners`).

### Pages & Features (`src/pages/`, `src/components/`)
- **100% D1-Driven Content (`articles.ts`, `articlesCache.ts`):** All hardcoded placeholder articles removed; `HomePage`, `CategoryPage`, `AuthorPage`, `ArticlePage`, `SearchModal`, and `ProfilePage` read exclusively from Cloudflare D1 (`civictech_d1_articles_v2` cache).
- **Dynamic Read Time (`articlesCache.ts`):** `estimateReadTime()` strips Markdown/URLs and calculates realistic reading times at `210` wpm (minimum `1 min read`) in both English and Filipino.
- **Homepage (`HomePage.tsx`):**
  - Edition utility strip, admin-managed banner carousel (`1332×260`), live D1 feed, **Headlines + Top Stories**, **Latest Articles**, **Latest Videos**, **Latest Events**, **Long Read**, **Older Videos + Events**, **Opinion + Civic Tools** (with author name + dynamic read time, no circular avatar), and full-bleed **`NewsletterBand`** flush to `<Footer />`.
- **Category & Articles Hub (`CategoryPage.tsx`):**
  - Centered `.category-desk-band` header with `.category-subnav` switcher (`All`, `Open Data`, `Budget`, `Elections`, `Policy`, `Digital Services`, `Tools`, `Opinion`, `Community`) on `/category` and article subcategory pages.
- **Legal & Info Pages (`src/data/infoPages.ts`, `InfoPage.tsx`):**
  - Bilingual **Privacy Policy** (`/privacy`, aligned with Philippine RA 10173), **Terms of Use** (`/terms`), expanded **Corrections** (`/corrections`, covering articles, Opinion, Videos, Events, `/civictools`, newsletter dispatches, and translations), **Our Mission** (`/mission`), **Editorial Standards** (`/editorial-standards`), and **Volunteer** (`/volunteer`), all sharing the `1380px` desktop width and `16px` body / `40px` (`28px` mobile) title typography.
- **Newsletter & About (`/newsletter`, `NewsletterPage.tsx`) & Contact (`/contact`, `ContactPage.tsx`):**
  - Both aligned to `1380px` desktop width and uniform `16px` body copy (`About CivicTech Journal`, `Our Mission`, `Our Vision`).
- **Article Reader (`ArticlePage.tsx`, `RichBody.tsx`):**
  - Semantic HTML5 `<article>` structure (`<header>`, `<section>`, `<footer>` author block).
  - Admin-only `Edit article` button in the article meta bar routing directly to `/write?edit=<slug>`.
- **Profile Page (`ProfilePage.tsx`):**
  - Mobile-aligned `Manage team roles` and `Manage banners` header buttons (`profile-nl-header`) matching `Export CSV` / `Compose issue`.
- **Newsroom Studio (`/write`, `WritePage.tsx`, `src/lib/imageToWebp.ts`, `functions/api/upload-image.ts`):**
  - Supports `?edit=<slug>` deep-linking from article pages.
  - Inline **"Update author attribution to my name"** checkbox when editing (preserves original author by default).
  - Confirmation modals before publishing/updating/saving drafts and before deleting articles.
  - User-friendly success/error notices without internal `D1` terminology.
  - Equal-width side-by-side `Publish` and `Cancel` buttons on mobile (`.write-form-actions`).
  - Client-side WebP converter (`max 1600px`) uploading via `POST /api/upload-image` to `civictech-ph/assets` (**confirmed working on staging**).

### Backend (`functions/`, `db/schema.sql`)
- **`functions/api/articles.ts`:** `GET`/`POST`/`PATCH`/`DELETE` with `updateAuthor` support on `PATCH`, `NFKD` Unicode-normalized `slugify()`, collision-only suffix (`findUniqueSlug`), and structured JSON error handling.
- **`functions/api/upload-image.ts`:** Role-gated (`admin`/`editor`) GitHub Contents API uploader using `GITHUB_ASSETS_TOKEN` (**confirmed working**).
- **`functions/api/newsletter.ts` & `functions/api/newsletter/send.ts`:** D1 subscribe/unsubscribe, Resend welcome email, stats/CSV export, and batch broadcast *(live email delivery pending Resend domain verification)*. Every broadcast carries a signed per-subscriber unsubscribe link and `List-Unsubscribe` one-click headers, handled by `functions/api/newsletter/unsubscribe.ts` (needs `NEWSLETTER_SIGNING_SECRET`).
- **`functions/api/contact.ts`, `users.ts`, `banners.ts`:** Contact submissions *(Resend delivery pending domain verification)*, Clerk role management, and D1 banner management.
- **`functions/article/[slug].ts`:** Server-side OG/Twitter meta tag injection from D1 (including YouTube `hqdefault.jpg` thumbnails).

---

## 3. Environment & Dashboard Config
- **Local `.env.local`** (gitignored): `VITE_CLERK_PUBLISHABLE_KEY`
- **Cloudflare Pages → `civictech-ph` → Settings → Variables and secrets:**
  - `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `RESEND_API_KEY`, `NEWSLETTER_SIGNING_SECRET`, `GITHUB_ASSETS_TOKEN`.
  - Optional Resend/Contact vars: `RESEND_FROM_EMAIL`, `RESEND_AUDIENCE_ID`, `SITE_URL`, `CONTACT_TO_EMAIL`.
  - **Bindings:** D1 database `DB` → `civictech-db`.

---

## 4. Pending / Next Steps
1. **Production Custom Domain (`civictech.ph`), Clerk Live Keys & Resend Domain:**
   - ~~Point `civictech.ph` and update `SITE_URL`~~ Done: the Worker serves `https://civictech.ph`, which is the canonical origin in all metadata.
   - Swap Clerk `pk_test_` / `sk_test_` for `pk_live_` / `sk_live_` (requires custom domain; update `DEFAULT_CLERK_ISSUER` / `CLERK_ISSUER` in `functions/_lib/clerkAuth.ts`).
   - Verify `civictech.ph` (or `mail.bettergov.ph`) in Resend DNS and set `RESEND_FROM_EMAIL` + `CONTACT_TO_EMAIL` so Newsletter & Contact emails deliver live.
2. **Analytics:** Enable Cloudflare Web Analytics in the Cloudflare Dashboard.

---

## 5. Working Rules Remembered from User
- **Never run `git push` until the user explicitly tells you to push.**
- **Do not add unrequested features to pages outside what the user specifically asked for.**
- Keep responses concise and avoid exposing internal file paths in boss-facing summaries.
