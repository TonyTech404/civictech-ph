# Security remediation — 2026-12-05

The security fixes are deployed to `https://civictech.ph`, Worker version `fdf6ef1f-1fd9-445d-86ae-d9ce029b5270`. All nine identified audit findings have been addressed. Clerk now uses the verified production instance for civictech.ph, with matching live build/runtime keys and the required DNS records.

| Finding | Status | Change |
| --- | --- | --- |
| Draft access | Fixed | Published articles are public. Drafts require their writer or an editor/admin; unauthorized slug requests return 404. |
| API-key authority | Fixed | Keys bind to a Clerk issuer. Every use resolves the current owner, rejects deleted/banned/locked/non-staff accounts, and caps authority at both the key's original scope and the current role. Role changes revoke existing keys. Legacy keys were revoked and must be reissued. |
| Newsletter ownership | Fixed | Only a verified email owner can directly change a subscription. Anonymous signup requires an emailed, expiring, single-use confirmation. Anonymous unsubscribe requires the signed newsletter link. GET never activates a subscription. Opt-out invalidates pending confirmations atomically. |
| Spreadsheet injection | Fixed | Subscriber CSV quotes every field and neutralizes formula prefixes, including legacy records. Email validation excludes formula payloads. |
| Remote image downloads | Fixed | HTTPS only, fixed provider allowlist, manually validated redirects, ten-second timeout, streamed 5 MB cap, and image content checks before R2 storage. |
| Newsletter HTML | Fixed | Article and composer text are escaped; article slugs are URL encoded. |
| Request abuse | Fixed | Bounded streaming before JSON parsing, object/type checks, authentication before large staff payloads, native rate limits, and server-verified Turnstile on public submissions. |
| Development Clerk instance | Fixed | Matching live keys deployed together for the verified civictech.ph production instance. All five required DNS-only CNAME records match, the issuer signing keys are reachable, and deployment preflight rejects development keys and mismatched instances. |
| Legacy TLS | Fixed | Zone minimum TLS is 1.2; live handshakes reject 1.0/1.1 and accept 1.2 with a valid certificate. |

## Operational details

- Rate bindings: `API_RATE_LIMITER` allows 180 API requests/minute per IP; `FORM_RATE_LIMITER` allows five public form attempts/minute per IP; `USER_RATE_LIMITER` allows 60 privileged mutations/minute per verified user. Native limits are approximate and local to each Cloudflare location, not strict global counters. Missing bindings fail closed.
- Contact/newsletter/signed-link bodies are limited to 32 KiB; article and newsletter composition to 512 KiB; uploads and MCP to 7 MiB to accommodate base64. Image bytes remain capped at 5 MiB. Body reads time out after ten seconds. These limits apply at the single Worker entry point.
- Remote image mirroring accepts `images.unsplash.com`, `cdn.jsdelivr.net`, `raw.githubusercontent.com`, `upload.wikimedia.org`, and `civictech.ph`. Use a file/base64 upload for other sources; do not broaden the allowlist to arbitrary domains.
- Turnstile is provisioned for `civictech.ph`. `VITE_TURNSTILE_SITE_KEY` is a public build setting; `TURNSTILE_SECRET_KEY` is an ignored local/Worker secret. Production validation checks token success, hostname, and form action. Tokens are single-use at the Turnstile service.
- Anonymous signup confirmation links expire after 24 hours. D1 atomically limits confirmation mail requests for an address to one per 15 minutes. Only token hashes are stored. No welcome mail is sent repeatedly on direct subscription updates.
- The Worker has a new newsletter signing secret because none was configured there. Preserve it for future deployments. No prior signing secret was supplied; compatibility with links from the independent old Pages deployment has not been established.
- Resend credentials and a verified sender are still unconfigured. Anonymous signup reports that confirmation is unavailable, rather than activating an unverified address. Verified signed-in owners can manage their subscription. Contact messages are stored in D1; email notifications and newsletter broadcasts remain disabled until email configuration is supplied.
- Apply migrations `0002_key_identity.sql` and `0003_newsletter_consent.sql` before deploying this code. They are applied to both the local and production D1 databases. Do not roll back to the vulnerable handlers to restore old API keys.

## Verification

`npm test` passes 11 tests using generated session signatures, disposable real D1/R2, and mocked Clerk/Turnstile/Resend responses. Coverage includes own/other drafts, role changes, banned/locked/deleted owners, instance binding, unchanged key scope after promotion, missing secret rejection, verified versus unverified email addresses, consent, confirmation expiry/replay, opt-out invalidation, recipient cooldown, CSV/HTML payloads, private-address redirects, image download caps, body caps, malformed bodies, and rate-limit responses. Type checks, production build, and Worker deployment dry run pass.

Live verification used one temporary draft, removed in a `finally` block. Anonymous draft reads returned 404, full draft listing returned 403, unsigned subscription/opt-out requests returned 403, invalid JSON shapes returned 400, an oversized public body returned 413, and unauthenticated uploads/MCP returned 401. All 28 real published articles remain available. No active API keys remain. All three numbered schema migrations are applied. TLS was verified using actual handshakes.

Browser checks use the deployed frontend. Public pages and responsive layouts are checked with the actual scripts; controlled request/challenge interception checks submission failure and pending states without sending messages or email. The live production Clerk SDK loaded successfully on the login page, and the actual Turnstile iframe rendered. These checks do not replace a real production Clerk sign-in or end-to-end live email delivery test. Private audit evidence and screenshots remain under ignored `.local/`.

## Sign-in flow follow-up

The former custom form stopped at “Additional verification is required” and only initiated password reset. The login/signup pages now use Clerk-managed components, preserving the site shell and brand styling. Explicit hash routing and callback URLs keep device verification, MFA, password reset, and OAuth continuation on the SPA's authentication routes. Common authentication labels follow the site's English/Filipino language choice.

`npm run test:auth` replays required device verification (including page reload), authenticator MFA, incorrect-code rejection, password-reset code entry/new-password fields, and Filipino/mobile layout against the real Clerk UI with intercepted sign-in responses. No real account sign-in, email send, or verification bypass is part of these browser checks.
