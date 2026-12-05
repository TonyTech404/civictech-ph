# Contributing to CivicTech

Thank you for helping make Philippine civic information easier to find, read, and trust. CivicTech is built by volunteers, and every contribution counts, whether it's a typo fix, a translation, a new directory entry, or a feature.

By taking part, you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Contents

- [Ways to contribute](#ways-to-contribute)
- [Reporting issues](#reporting-issues)
- [Development workflow](#development-workflow)
- [Coding conventions](#coding-conventions)
- [Accessibility and design requirements](#accessibility-and-design-requirements)
- [Testing requirements](#testing-requirements)
- [Pull requests](#pull-requests)
- [Directory entries](#directory-entries)
- [Editorial contributions](#editorial-contributions)
- [Security issues](#security-issues)
- [License of contributions](#license-of-contributions)

## Ways to contribute

| You want to… | Do this |
| --- | --- |
| Add or update a civic tech project or CSO | Use the [submission form](https://civictech-ph.pages.dev/civictools/submit). See [Directory entries](#directory-entries). |
| Report a bug or a broken link | [Open an issue](https://github.com/bettergovph/civictech-ph/issues/new). |
| Improve the code, design, or accessibility | Read [Development workflow](#development-workflow), then open a pull request. |
| Improve a Filipino translation | Edit the strings in `src/data/i18n.ts` (interface) or `src/data/directoryI18n.ts` (directory summaries). |
| Send a news tip, story pitch, or correction | Use the [contact form](https://civictech-ph.pages.dev/contact). |
| Report a security vulnerability | **Don't open an issue.** Follow [SECURITY.md](SECURITY.md). |

## Reporting issues

Search [existing issues](https://github.com/bettergovph/civictech-ph/issues) first. If none matches, open one that includes:

- **What happened and what you expected,** with the page URL.
- **Steps to reproduce.**
- **Your environment:** device, browser and version, and screen width if it's a layout problem.
- **The language you were using** (English or Filipino).
- **Screenshots or a screen recording** for visual issues.

For larger changes, such as new features, new dependencies, or redesigns, open an issue to discuss the approach **before** writing code. That way no one's effort goes to waste.

## Development workflow

1. **Fork** the repository, or create a branch if you have write access. Never commit directly to `main`.
2. **Set up** the project by following [Getting started](README.md#getting-started) in the README.
3. **Create a branch** with a short, descriptive name:

   ```bash
   git checkout -b fix/mobile-footer-overflow
   ```

   Use prefixes like `feat/`, `fix/`, `docs/`, `a11y/`, `content/`, or `chore/`.
4. **Make focused changes.** One topic per pull request is much easier to review than a bundle.
5. **Write clear commit messages** in the imperative mood, matching the existing history. For example: *"Center-align footer links on portrait tablets"*. Keep the summary line under about 72 characters, and add a body if the reason isn't obvious.
6. **Run the checks** in [Testing requirements](#testing-requirements).
7. **Open a pull request** against `main`.

Keep your branch up to date with `main` by rebasing or merging, whichever you prefer. Maintainers may squash commits when merging.

## Coding conventions

### General

- **TypeScript strict mode** is on, including `noUnusedLocals` and `noUnusedParameters`. Fix type errors; don't silence them with `any` or `@ts-ignore`.
- Use **function components and hooks**. Prefer small, readable components over clever abstractions.
- **Match the surrounding code.** Follow the patterns of the file you're editing rather than introducing a new style.
- **Don't add dependencies** without discussing them in an issue first. The project deliberately keeps its dependency list short.
- **Never commit secrets,** environment files, `.dev.vars`, or `.local/` data exports. `wrangler.jsonc` intentionally tracks the real D1/R2 binding identifiers; they are not credentials.

### Styling and design tokens

- Global styles, design tokens, and responsive rules live in `src/index.css`. Component-specific layout often uses inline `style` props.
- **Use the tokens** rather than hard-coded values for brand and type:
  - Colors: `var(--brand)` (`#0A44BD`), `var(--brand-strong)`, `var(--ink)`, `var(--ink-3)`, `var(--rule)`, and so on.
  - Type: `var(--font-sans)` (Inter).
- **Put responsive behavior in CSS classes,** not inline styles. Inline styles can't respond to media queries, and overriding them forces `!important`.
- Use the existing **breakpoints**:
  - Mobile: `max-width: 768px`.
  - Tablet: `769px` to `1240px`. The header switches to the hamburger menu at `769px`–`1000px` and on portrait tablets up to `1100px`.
  - Desktop: above `1240px`, with a `1380px` content container.
- Don't add a global `box-sizing: border-box` reset. Existing layouts depend on the current box model.
- Use only the official brand assets from `branding/` (see [Brand assets](README.md#brand-assets)), and don't recolor or distort the logos.

### Bilingual content

- Every user-facing string needs **both English (`en`) and Filipino (`fil`)** versions. Add them to `src/data/i18n.ts`, or use the `lang === 'en' ? … : …` pattern for one-off strings.
- Don't machine-translate without a review. If you aren't confident in the Filipino, say so in your pull request so a fluent reviewer can check it.

### Worker and API handlers (`worker/`, `functions/`)

- Validate all input on the server, and return structured JSON errors.
- Enforce authentication and roles on the server using `functions/_lib/clerkAuth.ts` and `functions/_lib/apiKeys.ts`. Client-side checks are only for convenience.
- Use parameterized D1 queries (`.prepare(...).bind(...)`). Never build SQL by concatenating strings.
- If you change an API used by the MCP server or REST clients, update [`docs/API_AND_MCP.md`](docs/API_AND_MCP.md).

## Accessibility and design requirements

CivicTech targets **WCAG 2.2 Level AA**. Pull requests that change the interface must:

- Keep text contrast at **4.5:1 or higher** (3:1 for large text and for meaningful non-text UI). `#666` on white is the lightest permitted text gray.
- Make every interactive element reachable and operable **by keyboard**, with a **visible focus state**.
- Give touch and click targets **at least 24 × 24 CSS pixels**.
- Give images meaningful `alt` text (or `alt=""` for decorative ones), give form fields `<label>`s, and give icon-only buttons an `aria-label`.
- Use semantic HTML: headings in order, landmarks (`header`, `nav`, `main`, `footer`), and lists for lists.
- Use the `useDialogFocus` hook (`src/lib/useDialogFocus.ts`) for any modal so focus is trapped and restored.
- Respect `prefers-reduced-motion`.
- Avoid layout shift: give images and embeds dimensions or an aspect ratio.

## Testing requirements

The project doesn't have an automated test suite yet. Adding one is a welcome contribution, so please open an issue to discuss it. Until then, every pull request must pass:

```bash
npm run typecheck
```

```bash
npm run build
```

Then check your change by hand in `npm run dev`:

- [ ] Mobile (about 390 px), tablet (about 820 px and 1024 px), and desktop (1280 px or wider).
- [ ] No horizontal scrolling or overlapping content.
- [ ] Keyboard only: Tab through the change, check that focus is visible and in a logical order, and that Escape closes any dialog.
- [ ] Both **English** and **Filipino**.
- [ ] No new errors in the browser console.
- [ ] If you changed `functions/`, tested with Wrangler or on a preview deployment.

## Pull requests

A good pull request:

- Has a clear title in the imperative mood and **links the issue** it resolves (for example "Closes #123").
- Explains **what changed and why**, plus anything reviewers should look at closely.
- Includes **before and after screenshots** at mobile and desktop widths for any visual change.
- Lists the checks you ran, and anything you **couldn't** verify.
- Stays focused. Separate refactors from behavior changes.

A maintainer will review it. Be ready for questions and requested changes. Reviews are about the code, not the person. Once approved and passing, a maintainer will merge it.

## Directory entries

The Civic Tools & CSO directory is built from Markdown files:

- Projects: `content/projects/<slug>/index.md`
- Civil society organizations: `content/csos/<slug>/index.md`

**The easiest way** to add or update an entry is the [submission form](https://civictech-ph.pages.dev/civictools/submit). It opens a pre-filled GitHub issue, and the `issue-to-pr` workflow turns it into a pull request for volunteer review.

You can also add an entry directly in a pull request. Front matter looks like this:

```markdown
---
title: 'Project or organization name'
summary: 'One sentence about what it does and who it helps (max 240 characters).'
status: 'beta'                 # planning | alpha | beta | stable | archived
sectors: ['Transparency & Procurement']
website: 'https://example.org'
repoUrl: 'https://github.com/org/repo'
license: 'MIT'
tags: ['Open Data']
maintainers: ['maintainer handle or contact']
dateAdded: '2026-12-01'
---

A longer description of the project (max 1,200 characters).
```

Valid sectors are defined in `src/data/sectors.ts` and character limits in `src/data/schema.ts`. Run `npm run sync:directory` to check that your entry compiles. To be listed, an entry must be relevant to the Philippine public interest, and disclose any affiliation you have with it (see the [Code of Conduct](CODE_OF_CONDUCT.md#civic-and-editorial-conduct)).

## Editorial contributions

Articles, videos, and events are published through the Newsroom Studio (`/write`) by team members with `writer`, `editor`, or `admin` roles. They aren't submitted as pull requests. To pitch a story, share a tip, or request a correction, use the [contact form](https://civictech-ph.pages.dev/contact). All published work follows the [Editorial Standards](https://civictech-ph.pages.dev/editorial-standards) and [Corrections](https://civictech-ph.pages.dev/corrections) policies.

## Security issues

Never report vulnerabilities in public issues or pull requests. See [SECURITY.md](SECURITY.md).

## License of contributions

By contributing code to this repository, you agree that it will be released under the project's [MIT License](LICENSE). Content published on the site is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and brand assets aren't covered by either license (see [License](README.md#license)).

Salamat sa pagtulong! Thank you for helping build a better Philippines.
