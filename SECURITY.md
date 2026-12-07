# Security Policy

CivicTech Journal is run by volunteers, and readers, sources, newsletter subscribers, and newsroom staff trust it with their information. We take that responsibility seriously and appreciate researchers who help us protect it.

## Supported versions

CivicTech Journal is a continuously deployed website, not a versioned package. Security fixes are made only to the current `main` branch and its live deployment.

| Version | Supported |
| --- | --- |
| `main` branch and the current production deployment | ✅ |
| Older commits, forks, and self-hosted copies | ❌ |

If you run your own copy, keep it in sync with `main` to receive fixes.

## Reporting a vulnerability

**Please don't open public GitHub issues, pull requests, or discussions about security vulnerabilities, and don't post them on Discord or social media.**

1. **Preferred:** report privately through GitHub at **[Security → Report a vulnerability](https://github.com/bettergovph/civictech-ph/security/advisories/new)**. Only you and the maintainers can see the report.
2. **If that form isn't available:** send a message through the [contact form](https://civictech.ph/contact) with the topic **General Inquiry**. Ask for a private channel and include your contact details, but **don't include any vulnerability details**. A maintainer will reply with a private way to share them.

Include as much of the following as you can:

- The affected URL, API route (for example `/api/articles` or `/api/mcp`), or file and line in this repository.
- The vulnerability type (for example broken access control, injection, XSS, or secret exposure) and its potential impact.
- Step-by-step reproduction instructions or a minimal proof of concept.
- Any accounts, roles (signed-in reader, `writer`, `editor`, or `admin`), or API keys the issue requires. Use test accounts only.
- Whether the issue is already public or known to anyone else.

## What happens next

The project is maintained by volunteers, so these are good-faith targets, not contractual guarantees:

| Step | Target |
| --- | --- |
| We acknowledge your report | Within 5 business days |
| Initial assessment and severity rating | Within 10 business days |
| Fix or mitigation for critical and high-severity issues | As fast as possible, normally within 30 days |
| Fix for medium and low-severity issues | Planned into regular maintenance |

We'll keep you updated, tell you when the issue is fixed, and credit you in the advisory if you'd like to be credited. Please give us a reasonable chance to fix the issue before you disclose it publicly. We'll agree on a disclosure date with you, normally after a fix has shipped.

## Scope

**In scope**

- The production site and its preview deployments built from this repository.
- The Cloudflare Worker in `worker/` and API handlers in `functions/`, including the REST API, the MCP server (`/api/mcp`), API-key handling, Clerk session and role checks, image uploads, the newsletter, and the contact form.
- Client-side code in `src/`, for example XSS through article content, search, or directory data.
- Exposed secrets, tokens, or personal data in this repository or its build output.
- The GitHub Actions workflow in `.github/workflows/`, for example injection through issue-form input.

**Out of scope**

- Vulnerabilities in third-party platforms we depend on (Cloudflare, Clerk, Resend, GitHub, Google Fonts, jsDelivr). Report those to the vendor. Do tell us if our configuration of one of them is the problem.
- Denial-of-service, load, or volumetric testing.
- Social engineering, phishing, or physical attacks on volunteers or staff.
- Reports from automated scanners with no demonstrated impact, and missing best-practice headers with no realistic exploit.
- Projects and organizations listed in the directory. Contact them directly.

## Safe harbor

We won't pursue or support legal action against anyone who researches and reports vulnerabilities in good faith under this policy. That means you:

- Only access, change, or keep data you need to demonstrate the issue, and never data belonging to other users, subscribers, or sources.
- Use your own test accounts, and stop as soon as you've confirmed a vulnerability.
- Avoid degrading the service or harming the experience of other users.
- Follow applicable law, including the Philippine Data Privacy Act of 2012 (Republic Act No. 10173).

If you're unsure whether something is allowed, ask us first through one of the reporting channels above.

## For contributors

- Never commit secrets. `.env.local`, `.dev.vars`, and other `*.local` files are git-ignored. Put production secrets in Cloudflare Worker settings or Wrangler secrets.
- Track real resource binding IDs in `wrangler.jsonc`; never commit tokens, secret keys, private SQL dumps, or placeholder resource IDs.
- Treat every article body, directory entry, and issue-form value as untrusted input. Escape it on output and validate it on the server.
- Enforce role checks on the server in `functions/`. Client-side role gating is only a convenience.
- If you think you've exposed a secret, tell the maintainers privately right away so it can be rotated.
