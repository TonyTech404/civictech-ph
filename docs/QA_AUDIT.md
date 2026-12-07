# Quality assurance audit — December 2026

End-to-end audit of the CivicTech site and its Cloudflare Pages Functions, run after the CivicTech rebrand. It covers UI consistency, functional integrity, responsiveness, performance, accessibility (WCAG 2.2 AA), SEO, security, code quality, cross-browser support, and regressions.

Every issue found is either **fixed** in this pass or listed under **Open issues** with its severity, impact, and recommended fix. The last section, **Not verified**, lists what this environment couldn't test.

**Severity scale:** High = privacy, legal, or security exposure, or a broken core flow. Medium = real user or search impact with a workaround or mitigation. Low = hardening, polish, or maintainability.

## Summary

| Area | Result |
| --- | --- |
| Type checks (`src/` and `functions/`) | Pass |
| Production build and prerender | Pass: 25 routes pre-rendered, 22 URLs in the sitemap |
| Dependency audit (`npm audit`) | 0 known vulnerabilities |
| Layout: 18 routes at 1440, 1024, 820, and 390 px | No horizontal overflow; one `<main>` and one `<h1>` per page |
| Automated accessibility checks, 18 routes at 1280 and 390 px | No contrast failures, unnamed controls, unlabeled fields, duplicate IDs, or heading skips |
| Internal links (41 unique paths) | All resolve; none land on the 404 view |
| Layout stability | CLS 0.00 on home and article pages |
| Fixed in this pass | 13 issues (2 High, 4 Medium, 7 Low) |
| Still open | 0 High, 7 Medium, 10 Low |

## Fixed in this pass

| # | Severity | Issue | Fix |
| --- | --- | --- | --- |
| F1 | High | `GET /api/newsletter?email=…` returned any address's subscription status, language, and signup date **without authentication**, which exposed subscriber data. | It now requires a Clerk session. Readers can check only their own address (from the token or the Clerk Backend API); editors and admins can check any. It returns only `subscribed: true/false` with `Cache-Control: no-store`. The Profile page sends its session token. |
| F2 | Medium | The "Skip to content" link targeted `#main-content`, which existed on only 4 page types. The article view also had **no `<main>` landmark** (WCAG 2.4.1, 1.3.1). | Every page's `<main>` now has `id="main-content"`, and the article view is wrapped in `<main>`. Verified: after the skip link, the next Tab lands inside the article. |
| F3 | Medium | The sitemap listed `/article` (a 404 view prerendered with a stale demo headline), omitted `/category` (the Articles index), and listed `/login`, `/signup`, and `/profile`. | `/article` is replaced by `/category`. Account pages get `noindex` and are left out of the sitemap. The app also sets `noindex` on the 404, sign-in, profile, and editor views. |
| F4 | Medium | Static responses had no security headers. | Added `public/_headers` with `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, and HSTS. |
| F5 | Medium | Article event URLs accepted any scheme. A `javascript:` URL saved by a writer would be rendered as a link for readers. React 19 blocks it at render, but nothing stopped it at input. | The API (`POST`/`PATCH /api/articles`) now rejects event URLs that aren't `http(s)`, and the article page renders the link only for `http(s)` URLs. |
| F6 | Low | Contact-form `name` and `topic` go into the notification email's subject without stripping line breaks. | Line breaks are collapsed before storage and sending. |
| F7 | Low | A validly signed token **without** an `exp` claim was accepted. | Tokens must carry `exp`; Clerk's always do. |
| F8 | Low | Desktop footer links were 23.6 px tall and the "217 entries →" link was 18 px (WCAG 2.5.8; both passed only on the spacing exception). | Both now meet the 24 px minimum. |
| F9 | Low | `functions/` was never type-checked. | Added `tsconfig.functions.json` to `npm run typecheck` (strict mode); it passes with no changes needed. |
| F10 | Low | Organization JSON-LD had no `sameAs` profiles. | Added the BetterGov.ph LinkedIn, Facebook, and Instagram URLs. |
| F11 | Low | Fingerprinted assets were served without long-lived caching. | `/assets/*` is now `Cache-Control: public, max-age=31536000, immutable`. |
| F12 | Low | Without a Clerk key (local or preview), the sign-in page had no `<h1>`. | Added a visually hidden heading; with Clerk configured, its form supplies the heading. |
| F13 | High | Newsletter emails had no unsubscribe link or `List-Unsubscribe` header, though the Privacy Policy promises "the unsubscribe link in every email." This was a consent gap under RA 10173 and a deliverability risk under Gmail and Yahoo bulk-sender rules. (Previously open as H1.) | `functions/_lib/newsletterTokens.ts` signs each subscriber's address with HMAC-SHA-256 under a new `NEWSLETTER_SIGNING_SECRET` and verifies it in constant time. `send.ts` gives every recipient, including test sends, their own link in the HTML and text bodies, plus `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers. It refuses to send if the secret is missing or shorter than 32 characters. The new `/api/newsletter/unsubscribe` shows a bilingual confirmation page on `GET` (which never unsubscribes, because mail scanners prefetch links) and unsubscribes on `POST`, including RFC 8058 one-click. Bad links get a 400 page. Responses are `no-store` and `noindex`. |

## Open issues

### High

None. H1 (newsletter unsubscribe link) is fixed as F13.

### Medium

**M1. Anyone can subscribe or unsubscribe any address.**
- **Impact:** `POST /api/newsletter` takes any email with no confirmation, so a third party can sign someone up or remove them.
- **Fix:** Double opt-in (pending until confirmed through an emailed link). Accept unsubscribes only through the signed link from F13 (`/api/newsletter/unsubscribe`) or from a signed-in session for the same address.

**M2. No rate limiting or bot protection on public forms.**
- **Impact:** `/api/contact` and `/api/newsletter` write to D1 and send email, so they can be used for spam or to run up costs.
- **Fix:** Add Cloudflare Turnstile to the contact and newsletter forms, check the token on the server, and add a Cloudflare WAF rate-limiting rule for `POST /api/*`.

**M3. No Content-Security-Policy.**
- **Impact:** There's no defense in depth against script injection.
- **Fix:** Deploy a `Content-Security-Policy-Report-Only` header in `_headers` first. It should allow `'self'`, the Clerk frontend API domains, `fonts.googleapis.com`, `fonts.gstatic.com`, `cdn.jsdelivr.net`, `img.youtube.com`, and YouTube embed frames. Watch the reports, then enforce. Use Report-Only first because Clerk needs several domains that can only be confirmed in production.

**M4. Articles aren't in the sitemap, and article pages lack `NewsArticle` structured data.** *Resolved in the CivicTech Journal rebrand (see below).*
- **Impact:** Article discovery depends on crawlers rendering JavaScript, and article pages aren't eligible for rich results.
- **Resolution:** `/sitemap.xml` is now an index of `/sitemap-pages.xml` (static routes) and `/sitemap-articles.xml` (published articles and author archives from D1, with `lastmod` and images). `functions/article/[slug].ts` writes `NewsArticle` (or `OpinionNewsArticle`) and `BreadcrumbList` JSON-LD with `HTMLRewriter`, escaping `<`, `>`, and `&`.

**M5. Unknown URLs return HTTP 200 (soft 404).**
- **Impact:** `_redirects` sends every path to `index.html`. The app shows a 404 view, and it's now marked `noindex` (F3), but the HTTP status is still 200.
- **Fix:** Add a Pages Functions middleware that returns status 404 for paths the router doesn't recognize.

**M6. The social share image is out of date.** *Resolved in the CivicTech Journal rebrand (see below).*
- **Impact:** `public/og-image.jpg` still showed the old serif "Civic Tech" wordmark, and at 1024 × 537 it was below the recommended 1200 × 630.
- **Resolution:** Replaced by the supplied `public/civictech-opengraph.png` (1200 × 630).

**M7. No automated tests or linter.**
- **Impact:** Regressions can only be caught by hand.
- **Fix:**
  - Add ESLint with `typescript-eslint`, `react-hooks`, and `jsx-a11y`.
  - Add Vitest for pure logic (`RichBody` parsing, `seo.ts`, route parsing).
  - Add Playwright smoke tests with `@axe-core/playwright` at mobile, tablet, and desktop widths in CI.

### Low

| # | Issue | Recommended fix |
| --- | --- | --- |
| L1 | The main bundle is 586 KB (152 KB gzipped), mostly Clerk. | Load Clerk's UI only on the auth, profile, and editor routes, or split it into a separate vendor chunk. |
| L2 | `DEFAULT_CLERK_ISSUER` falls back to a Clerk **development** instance when `CLERK_ISSUER` isn't set. | Require `CLERK_ISSUER` in production and fail closed when it's missing. |
| L3 | Image upload trusts the declared MIME type (authenticated writers only). | Check the file's magic bytes (JPEG, PNG, WebP) before committing it to the assets repository. |
| L4 | Duplication: 13 copies of the `pushState` and `popstate` navigation snippet, 17 local `ACCENT` constants, about 780 inline `style` objects, and `ProfilePage.tsx` at about 2,600 lines. | Add a shared `navigate()` helper, use the CSS tokens instead of `ACCENT`, and split the largest pages into section components. |
| L5 | ~~The brand name appears as "Civic Tech" in page titles, meta tags, and copy, but as "CivicTech" in the logo. The homepage meta description mentions only the directory.~~ | **Resolved:** the brand is "CivicTech Journal" everywhere, and the homepage description covers both the newsroom and the directory. |
| L6 | The `contact_messages` table is created at runtime in `functions/api/contact.ts` and isn't in `db/schema.sql`. | Add it to the schema file. |
| L7 | Terms of Use §3 still says visitors may not "use automated tools to scrape" the site. That's a rule about server load, not a license restriction. | Optionally reword it to "overload our servers or APIs with automated traffic." |
| L8 | The footer's MIT link (`/blob/main/LICENSE`) returns 404 until `LICENSE` is pushed to `main`. | Resolves on merge. |
| L9 | GitHub private vulnerability reporting is disabled on the repository. | A maintainer should enable it under Settings → Code security (see `SECURITY.md`). |
| L10 | The new CC BY 4.0 terms (§2) and their Filipino translation haven't had legal or native-speaker review. | Have BetterGov.ph's legal contact and a fluent Filipino reviewer check §2. |

## CivicTech Journal rebrand — 2026-12-07

The site was renamed from CivicTech to **CivicTech Journal**, with `https://civictech.ph/` as the canonical URL. This pass resolved M4, M6, and L5.

- **Brand assets:** the header, mobile menu, and footer use the new lockups from `branding/`. The header shows the lockup alone; BetterGov.ph is credited after Terms of Use in the footer's legal bar ("A Project of" plus the outlined white `bettergovph-logo.svg`, linking to https://bettergov.ph/ in a new tab). The old `branding/civictech_civictech-*` files, `public/og-image.jpg`, and the old email logo are removed. Favicons, app icons, the maskable icon, and the email logo are regenerated by `npm run brand:assets`; the social card is the supplied `public/civictech-opengraph.png`.
- **Metadata:** titles, descriptions, canonical URLs, Open Graph, X cards, the robots directive, and the web manifest name the new brand. `index.html` carries `NewsMediaOrganization` and `WebSite` JSON-LD with the editorial policy links; each prerendered route adds a `WebPage`-type node and a `BreadcrumbList`.
- **Discovery:** new RSS feed at `/feed.xml`, sitemap index with an article sitemap from D1, `robots.txt` pointing to the index, and `llms.txt` for AI answer engines.
- **Checks run:**
  - `npm run typecheck`, `npm test` (14 passing, including a new feed and sitemap test), and `npm run build` (25 routes prerendered, 22 URLs in `sitemap-pages.xml`) pass.
  - Every prerendered title is at most 60 characters and every description at most 155; each page has exactly one robots tag.
  - Under `wrangler dev`: article pages return the right meta, canonical URL, and `NewsArticle`/`OpinionNewsArticle` JSON-LD; drafts and unknown slugs fall back to the app shell; the feed and both sitemaps are well-formed XML; the newsletter confirm and unsubscribe pages render with the new logo.
  - Visual checks of the header at 1440, 1024, 820, and 390 px, the footer at 1440 and 390 px, the mobile menu, an article page at desktop and mobile, and the newsletter pages at desktop and mobile.
- **Note for the brand team:** in the official dark-background lockup, the red "JOURNAL" line has about 2:1 contrast on the brand-blue footer. Logos are exempt from WCAG contrast rules, but a lighter red or white variant would read better.
- **After deploying:** social platforms cache share cards. Re-scrape key URLs (Facebook Sharing Debugger, LinkedIn Post Inspector) so they pick up `civictech-opengraph.png`, and submit `https://civictech.ph/sitemap.xml` in Google Search Console and Bing Webmaster Tools.

## Not verified in this environment

- **Other browsers:** testing ran in Chromium only. The CSS used is supported in current Chrome, Edge, Firefox, and Safari 16+, with fallbacks: `initial-letter` sits behind `@supports`, and `text-wrap: pretty` degrades gracefully. Spot-check Safari (macOS and iOS) and Firefox before release.
- **Screen readers:** checks were automated and keyboard-only. Confirm with VoiceOver (Safari) and NVDA (Firefox or Chrome), especially the search dialog, the mobile menu, and article pages.
- **Signed-in flows:** sign-in, the Newsroom editor (create, edit, publish), Profile, Team Roles, Banners, API keys, and newsletter sending need a Clerk key, which isn't configured locally.
- **Live API calls:** the dev server proxies `/api` to production, so no forms were submitted during this audit.
- **Server changes (F1, F5, F6, F7):** these are type-checked but weren't executed. Verify them on a preview deployment:
  - The Profile page shows the correct newsletter state.
  - An event article saves with an `https://` URL and is rejected with a `javascript:` URL.
  - The contact form still sends.
  - Signed-in API calls still succeed.
- **Newsletter unsubscribe (F13):** token signing, the unsubscribe pages, and the request handling were run locally against a stubbed D1 and a stubbed Resend API. Real delivery and the real D1 write weren't. After setting `NEWSLETTER_SIGNING_SECRET` on a preview deployment:
  - Send a test email from the newsletter studio and confirm the footer link and the `List-Unsubscribe` and `List-Unsubscribe-Post` headers (Gmail: **Show original**).
  - Open the link, confirm, and check that the subscriber's `status` is `unsubscribed` in D1.
  - Check that Gmail shows its own **Unsubscribe** button next to the sender name. Gmail only shows it for senders with enough volume and a verified domain.
- **Performance:** measurements came from the local dev server. Run Lighthouse or WebPageTest against the preview deployment for Core Web Vitals representative of production.
