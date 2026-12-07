# CivicTech Journal Cloudflare migration

## Current state (2026-12-07)

Worktree: `/home/jason/.codex/worktrees/civictech-d1-r2/civictech-ph`

Migration merged in [PR #6](https://github.com/bettergovph/civictech-ph/pull/6). Follow-up changes are reviewed separately on `codex/article-author-transfer` and `codex/legacy-cover-url`.

The project is deployed at **https://civictech.ph** as one Worker named `civictech-ph`, serving the Vite build, existing REST/MCP handlers, article SEO responses, and uploaded images. The original Pages project and original database have not been changed. The deployed editor includes both follow-up changes, which have separate review branches.

Deployment version: `86ff4309-51ab-4b28-a82f-00f7b4ec1fc4` (2026-12-07). `wrangler.jsonc` tracks the custom domain, canonical email origin, and Clerk allowed browser origin. Cloudflare manages the proxied DNS record and certificate; the zone redirects HTTP to HTTPS and requires TLS 1.2 or newer. Clerk issuer and secret key were uploaded with the Worker version, with no credential values committed. The matching live Clerk keys are deployed; the production instance and domain records have been verified. Public forms use a provisioned Turnstile widget and native rate-limit bindings. Login/signup use Clerk-managed verification, MFA, and password reset, including continuation after page refresh.

The December 7 follow-up adds admin-only author transfers in the editor and fixes native form validation for relative R2 cover paths, including legacy images. Transfers update the byline, biography and editing ownership in one D1 statement, resolving the target from an active Clerk staff account with a verified primary email. Other article fields and unsaved form edits are preserved. No schema migration is required.

Validation: 12 Node tests passed, including authorization, ineligible/removed targets, spoofed attribution, content preservation, and old/new writer access. Browser checks exercised the transfer controls and the full editor on desktop/mobile, confirming that legacy and new R2 paths pass validation and save, while unsafe/non-URL input is rejected. Typecheck, build, deployment dry run and production Clerk checks passed. After deployment, the editor bundle matched the local build, the reported legacy image returned HTTP 200, and unauthenticated transfer/directory requests returned 401. Browser authentication and editor API responses were mocked for UI checks; no real article was reassigned during verification.

| Resource | Binding | Migration result |
| --- | --- | --- |
| D1 `civictech-db` | `DB` | Created in the BetterGov account; ID tracked in `wrangler.jsonc`. |
| R2 `civictech-uploads` | `UPLOADS` | Created as a private bucket. Images are read through `/media/images/*`. |
| Clerk | Runtime settings + build publishable key | Matching key pair verified against Clerk's signing keys; local credentials stay ignored. |

The SQL dump imported **28 articles**, **2 newsletter subscribers**, **1 site settings row**, and **1 API key**. All imported rows were compared to the source before asset migration. The `contact_messages` table is created empty because it was absent from the dump. Existing IDs, author attribution, timestamps, bilingual content, events, and API-key hashes were retained.

**23 CivicTech GitHub image URLs** were copied to both local and remote R2. Every destination was downloaded and compared using SHA-256 before article/body/banner references changed to `/media/images/legacy-<content-hash>.<ext>`. External media from other repositories and video providers retains its original URLs. Article timestamps are preserved during the reference update.

At initial migration, the supplied Clerk instance had no existing users. Sign up normally and set the first administrator's public metadata to `{ "role": "admin" }` in Clerk. Subsequent team roles can be managed through `/profile/roles`. Default session tokens work because the server reads current role/email from Clerk after verifying the token. Legacy API keys have been revoked by the security migration. New keys bind to the configured Clerk issuer and check their owner’s current role and account status on every use. See [security remediation](SECURITY_REMEDIATION.md).

## Local setup

1. Use Node.js 22.16+ and Python 3, then run `npm ci`.
2. Run `npm run auth:configure -- /path/to/Clerk.env`. Required input names: `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`. Optional names: `CLERK_ISSUER`, `CLERK_AUTHORIZED_PARTIES`, `VITE_SITE_URL`. The issuer is derived and checked against the publishable key; no secret is printed.
3. Run `npm run db:migrate:local` to initialize the schema.
4. For a fresh store, run `npm run db:prepare-import -- /path/to/civictech-db-dump.sql`, then `npm run db:import:local`. The importer checks all application tables are empty before execution. It does not merge into or reset occupied databases.
5. Run `npm run assets:migrate:local` after importing the data.
6. Run `npm run build`, then `npm run dev:worker` in one terminal and `npm run dev -- --host 100.79.209.24` in another.

Open <http://100.79.209.24:5164/> over Tailscale. Vite uses strict port 5164, the Worker uses loopback port 5563, and both are reserved in `~/projects/ports.md`. The proxy only reaches local resources. Keep `.env.local`, `.dev.vars`, `.local/`, and `.wrangler/` outside Git.

The migration worktree is already initialized. Do not reimport its data. Numbered migrations and legacy image migration commands can be rerun; an already-imported database is deliberately rejected by the data import command.

## Remote provisioning and import

The resources for this worktree already exist and are populated. For another account or isolated environment:

```bash
npx wrangler d1 create civictech-db
npx wrangler r2 bucket create civictech-uploads
```

Update `wrangler.jsonc` with the returned D1 ID and the intended bucket. Authenticate Wrangler using **only** the required BetterGov `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; never copy the full shared environment into the repository.

```bash
npm run db:migrate:remote
npm run db:prepare-import -- /path/to/civictech-db-dump.sql
npm run db:import:remote
npm run assets:migrate:remote
```

Dump conversion runs in in-memory SQLite, rejects filesystem attachment/extension loading, and writes explicit-column inserts to ignored `.local/d1-import.sql` with owner-only permissions. Do not place dumps or generated data under `public/` or `dist/`. The source dump can contain private emails and API-key hashes.

The legacy image tool copies only `civictech-ph/assets` URLs found in D1 article media/body columns and site settings. All uploads and byte verification finish before D1 references change. Content-based keys and replacement queries make retries safe. A verification manifest stays under `.local/`. Original GitHub objects are retained.

## Deployment and cutover

1. Set build-time `VITE_CLERK_PUBLISHABLE_KEY` and `VITE_SITE_URL` for the final public origin. `VITE_SITE_URL` controls client metadata, pre-rendered HTML, sitemap, and robots. Its default is `https://civictech.ph`.
2. Configure Worker `CLERK_SECRET_KEY`, `CLERK_ISSUER`, and `CLERK_AUTHORIZED_PARTIES`. The latter must contain the actual deployed browser origin, without paths or trailing slashes. The local helper's Tailscale/loopback origins are for local use. `.dev.vars` is not deployed.
3. Configure build `VITE_TURNSTILE_SITE_KEY` and Worker secret `TURNSTILE_SECRET_KEY` from a Turnstile widget for the deployed hostname. Preserve existing `NEWSLETTER_SIGNING_SECRET` for unsubscribe compatibility. Add `RESEND_API_KEY`, verified `RESEND_FROM_EMAIL`, optional `RESEND_AUDIENCE_ID`, `CONTACT_TO_EMAIL`, and runtime `SITE_URL` when email is being enabled. These credentials were not supplied for this migration; no live email delivery was tested.
4. Run `npm run db:migrate:remote`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run deploy:check`.
5. Publish the Worker with `npm run deploy`. Set runtime values through the Worker dashboard or `wrangler secret put NAME`; use secret stdin/prompt rather than literal command arguments. No R2 public access setting or S3 credentials is needed by the application.
6. Check published articles, article social metadata, a staff upload and its returned URL, team-role management, and draft editing on the deployed origin. Enable email only after its credentials/domain are ready.
7. Switch the intended domain only after those checks and an explicit cutover decision. The old Pages URL remains independent.

## Verification and rollback boundaries

Automated tests use disposable local D1/R2 and generated signing keys. They cover database writes, legacy JSON and browser multipart uploads, MCP upload compatibility, role rejection, file size/type rejection, public image bytes/ETags/HEAD, issuer/origin/expiry checks, and Clerk metadata lookup. They do not authenticate a real browser user or send emails.

The migration was checked in Wrangler against the imported local database, and then over production HTTPS: homepage, directory, login/studio/profile routes, 28 published articles, banners, article title/canonical injection, sitemap/robots origins, unknown API 404, and unauthenticated upload rejection. All 23 migrated image URLs were downloaded from `civictech.ph` and matched to their original SHA-256 checksums. A temporary writer API key successfully uploaded an image to production R2, and the downloaded bytes matched exactly. The temporary key and object were removed afterward; the original imported API key was subsequently revoked by the security migration. HTTP-to-HTTPS redirects were also verified. Type checks, integration tests, the frontend build, and the Worker deployment dry run pass. A real user browser sign-in was not exercised; raw requests to Clerk with development keys require the SDK development-browser handshake.

The original Pages deployment remains available independently. The new database/bucket are separate. Production traffic now serves the new Worker at `civictech.ph`; account for any new D1 writes or R2 uploads before reverting traffic; a previous dump cannot contain newer submissions. Keep the source dump and `.local/` manifests available privately. No automatic deletion or destructive reset is part of these scripts.
