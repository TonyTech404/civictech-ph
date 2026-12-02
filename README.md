<div align="center">

<a href="https://civictech-ph.pages.dev/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="branding/civictech_civictech-logo-dark-bacground.svg" />
    <img src="branding/civictech_civictech-logo-light-bacground.svg" alt="CivicTech" width="340" />
  </picture>
</a>

### Independent reporting and an open directory for Philippine civic technology

An initiative of [BetterGov.ph](https://bettergov.ph/), the volunteer-run movement for government transparency in the Philippines.

[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages%20%2B%20D1-F38020?logo=cloudflare&logoColor=white)](https://pages.cloudflare.com/)
[![Clerk](https://img.shields.io/badge/Auth-Clerk-6C47FF?logo=clerk&logoColor=white)](https://clerk.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-0A44BD.svg)](LICENSE)

[Live site](https://civictech-ph.pages.dev/) · [Report a bug](https://github.com/bettergovph/civictech-ph/issues) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

</div>

---

## Table of contents

- [About](#about)
- [Features](#features)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [Quality checks and testing](#quality-checks-and-testing)
- [Deployment](#deployment)
- [Brand assets](#brand-assets)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)
- [Acknowledgments](#acknowledgments)

## About

**CivicTech** is an independent, bilingual (English and Filipino) newsroom and public directory covering civic technology, open data, and digital government in the Philippines.

It has two jobs:

1. **Report.** Explainers, analysis, videos, and event coverage on how public data and digital services affect Filipinos, published under clear [editorial standards](https://civictech-ph.pages.dev/editorial-standards) with a public [corrections](https://civictech-ph.pages.dev/corrections) policy.
2. **Map the ecosystem.** An open, community-maintained directory of 200+ Philippine civic tech projects and civil society organizations (CSOs) across 15 public-interest sectors, so citizens, journalists, and builders can find and support each other's work.

CivicTech is built and run by volunteers as part of [BetterGov.ph](https://bettergov.ph/). The code is open source so that anyone can audit how it works, reuse it, or help improve it.

## Features

**Newsroom**

- Homepage with headlines, top stories, latest articles, videos, events, a long-read feature, Opinion, and an admin-managed banner carousel.
- Article sections for Open Data, Budget, Elections, Policy, Digital Services, Tools, Opinion, and Community, plus Videos and Events.
- Long-form article reader with YouTube/Vimeo/direct video embeds, reading progress, share actions, author pages, and related stories.
- Site-wide search across articles and directory entries.
- English and Filipino interface, with the reader's language choice remembered in the browser.

**Civic Tools & CSO directory** (`/civictools`)

- 200+ projects and CSOs sourced from Markdown files in [`content/`](content/), filterable by sector and searchable.
- Submissions and updates through [GitHub issue forms](.github/ISSUE_TEMPLATE/); the [`issue-to-pr`](.github/workflows/issue-to-pr.yml) workflow turns each submission into a pull request for volunteer review.

**Newsroom Studio and accounts** (Clerk authentication, role-based)

- `/write`: draft, publish, edit, and delete articles, with client-side WebP image conversion and uploads to the assets CDN. Roles: `admin`, `editor`, `writer`.
- `/profile`: reader profile and newsletter preferences, plus staff panels for team roles, homepage banners, the newsletter studio, and personal API keys.
- A private REST API and remote MCP server (`/api/mcp`) for managing articles. See [`docs/API_AND_MCP.md`](docs/API_AND_MCP.md).

**Platform**

- Newsletter sign-up and broadcast, and a contact form, sent through [Resend](https://resend.com/). Live email delivery is waiting on sender-domain verification.
- SEO: pre-rendered HTML and metadata for 25 static routes, `sitemap.xml`, and server-side Open Graph/Twitter tags for every article.
- Accessibility: skip link, semantic landmarks, visible focus states, keyboard-trapped dialogs that restore focus, reduced-motion support, and WCAG 2.2 AA color contrast.

## Technology stack

| Layer | Technology |
| --- | --- |
| UI | [React 19](https://react.dev/) and [TypeScript 5.8](https://www.typescriptlang.org/), with plain CSS ([`src/index.css`](src/index.css)) and design tokens |
| Build | [Vite 6](https://vite.dev/) with `@vitejs/plugin-react` |
| Typography | [Inter](https://rsms.me/inter/) via Google Fonts (variable weight and optical size) |
| Hosting | [Cloudflare Pages](https://pages.cloudflare.com/), with static assets from `dist/` |
| API | [Cloudflare Pages Functions](https://developers.cloudflare.com/pages/functions/) in [`functions/`](functions/) |
| Database | [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite), schema in [`db/schema.sql`](db/schema.sql) |
| Authentication | [Clerk](https://clerk.com/) (`@clerk/react`) |
| Email | [Resend](https://resend.com/) HTTP API |
| Image CDN | GitHub repository `civictech-ph/assets`, served through [jsDelivr](https://www.jsdelivr.com/) |
| Automation | GitHub Actions (directory submission to pull request) |

The app is a single-page application with a small custom router in [`src/App.tsx`](src/App.tsx). It does not use a client-side routing library.

## Architecture

```mermaid
flowchart LR
  Reader([Reader / Staff]) -->|HTTPS| Pages[Cloudflare Pages<br/>static SPA + pre-rendered SEO HTML]
  Pages --> Fn[Pages Functions<br/>/api/*  ·  /article/:slug]
  Fn --> D1[(Cloudflare D1<br/>articles · subscribers · contact messages<br/>site settings · api keys)]
  Fn --> Clerk[Clerk<br/>session + role verification]
  Fn --> Resend[Resend<br/>newsletter + contact email]
  Fn --> GH[GitHub Contents API<br/>image uploads → assets repo]
  GH --> CDN[jsDelivr CDN]
  Reader -.->|images| CDN
  Content[content/*.md<br/>directory entries] -->|npm run build<br/>sync:directory| Pages
  Issues[GitHub issue forms] -->|issue-to-pr workflow| PR[Pull request] --> Content
```

- **Articles, banners, newsletter subscribers, contact messages, and API keys** live in D1 and are read and written through `functions/api/*`. The browser caches the article list (`src/data/articlesCache.ts`) so pages paint immediately and then revalidate.
- **Directory entries** are Markdown files in `content/`. At build time, `scripts/build-directory-index.mjs` compiles them into `src/data/directory.generated.json`.
- **SEO**: after `vite build`, `scripts/prerender-seo.mjs` writes per-route HTML and `sitemap.xml`, and `functions/article/[slug].ts` injects article metadata at request time.

## Repository structure

```text
civictech-ph/
├── branding/                 Official CivicTech and BetterGov.ph brand assets (source of truth)
├── content/
│   ├── projects/<slug>/      Civic tech project entries (Markdown + front matter)
│   ├── csos/<slug>/          Civil society organization entries
│   └── pages/                Directory copy (about, mission, submit, …)
├── db/schema.sql             Cloudflare D1 schema
├── docs/API_AND_MCP.md       Private REST API and MCP server reference
├── functions/                Cloudflare Pages Functions
│   ├── _lib/                 Clerk session verification, API-key helpers
│   ├── api/                  articles, banners, contact, keys, mcp, newsletter, upload-image, users
│   └── article/[slug].ts     Server-side Open Graph tags for article URLs
├── public/                   Static files served as-is (favicon, app icons, manifest, images)
├── scripts/                  Build-time scripts (directory index, SEO pre-rendering)
├── src/
│   ├── brand.ts              Brand constants; imports logos from branding/
│   ├── components/           Site header, footer, mobile menu, search, newsletter band, rich text
│   ├── data/                 i18n strings, categories, SEO metadata, directory data, caches
│   ├── lib/                  Image conversion, dialog focus management
│   ├── pages/                Route-level views (home, article, category, directory, studio, …)
│   ├── App.tsx               Router and route-level SEO
│   └── index.css             Design tokens, global styles, responsive rules
├── .github/                  Issue forms, issue-to-PR workflow, README assets
├── index.html                App shell, fonts, base metadata
└── vite.config.ts            Vite config (dev proxy for /api)
```

## Getting started

### Prerequisites

- **Node.js 20.9 or newer** (required by `@clerk/react`). Node 22 LTS is recommended.
- **npm 10+**, which comes with Node.
- Optional: a [Clerk](https://clerk.com/) development instance, if you're working on sign-in, the Newsroom Studio, or profile pages.

### Install and run

```bash
git clone https://github.com/bettergovph/civictech-ph.git
```

```bash
cd civictech-ph
```

```bash
npm ci
```

```bash
npm run dev
```

The app runs at <http://localhost:5173>.

During `npm run dev`, Vite proxies every `/api/*` request to the staging deployment (`https://civictech-ph.pages.dev`, configured in [`vite.config.ts`](vite.config.ts)). That way the local homepage, articles, banners, and search show real content without a local database. Anything you submit through those forms while running locally (newsletter, contact) goes to staging.

### Running Pages Functions locally (optional)

To work on the API itself, build the site and serve `dist/` together with `functions/` using Cloudflare's [Wrangler](https://developers.cloudflare.com/workers/wrangler/). Wrangler isn't a project dependency, so `npx` downloads it on first use.

```bash
npm run build
```

```bash
npx wrangler pages dev dist
```

The functions expect a D1 database bound as `DB` with [`db/schema.sql`](db/schema.sql) applied. Run `npx wrangler pages dev --help` for the binding options, and see Cloudflare's [Pages Functions local development guide](https://developers.cloudflare.com/pages/functions/local-development/). Put the runtime secrets listed under [Configuration](#configuration) in a `.dev.vars` file in the project root. It's git-ignored.

## Configuration

### Front end (build-time)

Create `.env.local` in the project root. `*.local` files are git-ignored.

```bash
VITE_CLERK_PUBLISHABLE_KEY=pk_test_xxxxxxxxxxxxxxxxxxxx
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | For auth features | Enables Clerk sign-in, `/profile`, and `/write`. Without it, those routes say authentication isn't configured, and the rest of the site works normally. |

### Pages Functions (runtime)

Set these in **Cloudflare Pages → Settings → Variables and secrets**. Use a D1 **binding** for the database.

| Name | Type | Purpose |
| --- | --- | --- |
| `DB` | D1 binding | The `civictech-db` database. Required by every API route. |
| `CLERK_SECRET_KEY` | Secret | Server-side Clerk calls (role management). |
| `CLERK_ISSUER` | Variable | Clerk issuer URL used to verify session tokens. Falls back to the default in `functions/_lib/clerkAuth.ts`. |
| `RESEND_API_KEY` | Secret | Newsletter, welcome, and contact emails. |
| `RESEND_FROM_EMAIL` | Variable | Verified sender address. |
| `RESEND_AUDIENCE_ID` | Variable | Optional Resend audience to sync subscribers to. |
| `NEWSLETTER_SIGNING_SECRET` | Secret | Signs the per-subscriber unsubscribe link and `List-Unsubscribe` header in every newsletter email. Use at least 32 random characters, for example from `openssl rand -base64 32`. The newsletter studio refuses to send while it's missing. Changing it breaks the unsubscribe links in emails already sent. |
| `CONTACT_TO_EMAIL` | Variable | Inbox that receives contact-form messages. |
| `SITE_URL` | Variable | Canonical site URL used in emails, including newsletter unsubscribe links. Defaults to the request origin. |
| `GITHUB_ASSETS_TOKEN` | Secret | Token with contents write access to the image assets repository. |
| `GITHUB_ASSETS_REPO` | Variable | Image repository. Defaults to `civictech-ph/assets`. |
| `GITHUB_ASSETS_BRANCH` | Variable | Image branch. Defaults to `main`. |

> [!IMPORTANT]
> Don't commit a `wrangler.toml` with placeholder D1 IDs. It overrides the bindings set in the Cloudflare dashboard.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server at `localhost:5173`, with `/api` proxied to staging. |
| `npm run typecheck` | Type-checks `src/` (`tsc -b`) and the Pages Functions in `functions/` (`tsconfig.functions.json`). |
| `npm run sync:directory` | Rebuilds `src/data/directory.generated.json` from `content/`. Runs automatically before `build`. |
| `npm run build` | Runs `sync:directory`, then type-checks, runs a production `vite build` into `dist/`, and pre-renders SEO HTML and `sitemap.xml`. |
| `npm run preview` | Serves the production build locally. It doesn't run Pages Functions. |

## Quality checks and testing

The project doesn't have an automated test suite or linter yet. Before you open a pull request:

1. Run `npm run typecheck`, which must pass with no errors.
2. Run `npm run build`, which must finish and print `Pre-rendered SEO HTML for 25 routes + sitemap.xml`.
3. Check your change by hand in `npm run dev` at mobile (about 390 px), tablet (about 820 px and 1024 px), and desktop (1280 px or wider) widths. Look for horizontal overflow, keyboard focus order, and console errors.
4. If you changed text, check it in **both** English and Filipino.

`npm run typecheck` also type-checks the Pages Functions in `functions/`, but it can't exercise them against D1, Clerk, or Resend. Test API changes with Wrangler (see above) or on a preview deployment.

Adding automated tests (for example Vitest for `src/data/*` helpers and the directory build script) is a welcome contribution.

## Deployment

The site deploys to **Cloudflare Pages**:

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Functions directory | `functions` (detected automatically) |
| Bindings | D1 database bound as `DB` |

When the Pages project is connected to this repository, pushes to `main` deploy to production and other branches get preview deployments. `public/_redirects` sends unknown paths to the SPA so client-side routes resolve. `public/_headers` adds security headers (`nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, HSTS) to static responses and long-lived caching for fingerprinted files in `/assets/`.

To apply schema changes to the remote database (after `npx wrangler login`):

```bash
npx wrangler d1 execute civictech-db --remote --file=db/schema.sql
```

The schema uses `CREATE TABLE IF NOT EXISTS`, so it's safe to re-run. Write a migration for any change to an existing table.

## Brand assets

The [`branding/`](branding/) folder is the official, version-controlled reference for the CivicTech identity. Don't edit these files in place. Replace them with new official exports.

| Asset | Used for |
| --- | --- |
| `civictech_civictech-logo-light-bacground.svg` | Site header, mobile menu, and the README in light mode |
| `civictech_civictech-logo-dark-bacground.svg` | Site footer (on brand blue) and the README in dark mode |
| `civictech_civictech-favicon.png` | Source for `public/favicon.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` |
| `civictech_civictech-icon.*`, `civictech_civictech-favicon.svg`, `*.png` logos | Reserved for other channels (social, print, partners) |
| `bettergovph-logo.svg` | BetterGov.ph parent-organization mark |

How the assets reach the site:

- **Logos** are imported from `branding/` in [`src/brand.ts`](src/brand.ts), and Vite fingerprints them at build time. Replace the SVG in `branding/` and rebuild.
- **Icons with fixed URLs** (favicon, touch icon, manifest icons) live in `public/` because browsers and crawlers request them at well-known paths. To regenerate them on macOS:

  ```bash
  cp branding/civictech_civictech-favicon.png public/favicon.png && for s in 180 192 512; do sips -z $s $s branding/civictech_civictech-favicon.png --out public/icon-$s.png; done && mv public/icon-180.png public/apple-touch-icon.png
  ```

- **Logo for server-rendered pages:** pages that Pages Functions return directly, such as the newsletter unsubscribe page, can't use Vite's fingerprinted imports. They load `public/brand/civictech-logo-light-background.png`, an unmodified copy of the light-background PNG. When the logo changes, copy it again:

  ```bash
  cp branding/civictech_civictech-logo-light-bacground.png public/brand/civictech-logo-light-background.png
  ```

- **Brand color:** `#0A44BD` (`--brand` in `src/index.css`), which has an 8.2:1 contrast ratio with white. The red quill (`#ED1C24`) appears only in the logo and isn't used for text.
- **Typeface:** Inter, loaded from Google Fonts in `index.html` and exposed as `--font-sans`.
- `.github/assets/bettergovph-logo-readme.svg` is a README-only copy of the BetterGov.ph mark, with the wordmark converted to outlines on a brand-blue plate so it renders on GitHub without the Inter font.

## Contributing

Contributions are welcome, including code, design, translations, reporting, and directory entries. Start with [CONTRIBUTING.md](CONTRIBUTING.md), and follow the [Code of Conduct](CODE_OF_CONDUCT.md) in all project spaces.

- **Add or update a directory entry:** use the [submission form](https://civictech-ph.pages.dev/civictools/submit), which opens a pre-filled GitHub issue.
- **Report a bug or suggest an improvement:** [open an issue](https://github.com/bettergovph/civictech-ph/issues).
- **Talk with the community:** the BetterGov.ph [Discord](https://discord.gg/bettergovph) and [Facebook group](https://web.facebook.com/groups/bettergovph).

## Security

Please **don't** report security vulnerabilities in public issues. See [SECURITY.md](SECURITY.md) for how to report privately and what to expect.

## License

- **Code:** the source code is released under the [MIT License](LICENSE).
- **Content:** articles, images, and videos published on the site are licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/), unless otherwise noted.

Neither license covers:

- **Brand assets** in `branding/`, the CivicTech and BetterGov.ph names and logos, and `.github/assets/`. These identify the project and can't be used to imply endorsement.
- **Third-party material** credited to someone else, such as photos or embeds from other sources. It stays under its owner's terms.
- **Directory entries** in `content/`, which describe third-party projects and organizations. Their names, logos, and linked resources belong to their respective owners.

## Acknowledgments

- The [BetterGov.ph](https://bettergov.ph/) volunteers, reporters, and maintainers who build and run CivicTech.
- [OpenBayan](https://github.com/bettergovph/openbayan.org), the community catalog the directory's original entries were migrated from.
- Every project maintainer and civil society organization listed in the directory.
- [Inter](https://rsms.me/inter/) by Rasmus Andersson, licensed under the SIL Open Font License.
- The open-source tools and services this project runs on: React, Vite, TypeScript, Cloudflare, Clerk, Resend, and jsDelivr.

---

<div align="center">
  <a href="https://bettergov.ph/">
    <img src=".github/assets/bettergovph-logo-readme.svg" alt="BetterGov.PH" width="220" />
  </a>
  <p><strong><a href="https://bettergov.ph/">CivicTech by BetterGov.PH</a></strong></p>
</div>
