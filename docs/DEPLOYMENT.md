# Production deployment

The single `civictech-ph` Cloudflare Worker serves https://civictech.ph with static assets, D1, and R2. Native Cloudflare Git builds and manual deployments use the same Worker configuration. GitHub has no deployment workflow or `production` environment. The separate directory-submission workflow remains available.

## Native Cloudflare Git builds

In **civictech-ph → Settings → Builds → Build variables and secrets**, configure:

| Build variable | Value source |
| --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | Matching production `pk_live_` key from the ignored local `.env.local` |
| `VITE_TURNSTILE_SITE_KEY` | Production site key from the ignored local `.env.local` |
| `VITE_SITE_URL` | `https://civictech.ph` (also the application default) |

Use `npm run build` as the build command and `npx wrangler deploy` as the deploy command. Vite compiles the public `VITE_*` settings into the browser bundle. Production builds fail if the live Clerk publishable key or Turnstile site key is absent. A Worker runtime variable does not supply a Vite build variable.

Keep `CLERK_SECRET_KEY`, `CLERK_ISSUER`, `TURNSTILE_SECRET_KEY`, and `NEWSLETTER_SIGNING_SECRET` in Worker runtime secrets. Native builds using the commands above do not need the Clerk secret. Do not copy secret keys into any `VITE_*` variable or commit local environment files.

If login reports “Authentication is not configured in this environment,” check the build publishable key and rebuild. Setting a Worker runtime secret alone cannot repair an already-built browser bundle. The local `npm run deploy` command can restore service using the ignored local configuration while build settings are corrected.

The Builds API requires a user-owned token with **Workers Builds Configuration: Edit** and **Workers Scripts: Read**; an account-owned deployment token cannot manage these settings. See [Cloudflare’s Builds API prerequisites](https://developers.cloudflare.com/workers/ci-cd/builds/api-reference/#create-an-api-token).

## Manual deployment

Use the ignored local configuration and the required Cloudflare credentials from `~/.bettergov/.env`. Load only the credentials needed for deployment; do not commit environment files or credentials.

The build needs the production `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_TURNSTILE_SITE_KEY`, and `VITE_SITE_URL`. The production authentication check also needs the matching `CLERK_SECRET_KEY` and `CLERK_ISSUER`, supplied through the local configuration or environment. See the [Cloudflare migration runbook](CLOUDFLARE_MIGRATION.md) for runtime settings and bindings.

From the reviewed application commit, install locked dependencies and run the checks:

```bash
npm ci
npm run typecheck
npm test
```

If the change adds or modifies database schema, apply pending migrations before deploying dependent application code:

```bash
npm run db:migrate:remote
```

Keep migrations compatible with the currently running Worker. Do not reimport the database dump or reset production data.

Publish the Worker and assets:

```bash
npm run deploy
```

This command verifies the production Clerk configuration, builds the site, and runs Wrangler deployment. Existing Worker runtime secrets are preserved. After deployment, check the homepage, `/api/articles`, `/feed.xml`, and `/sitemap-articles.xml` at the production origin.

## Rollback

Revert the relevant application commit and deploy the reviewed revert manually. A Cloudflare Worker rollback can restore an earlier Worker version more quickly, but does not reverse D1 migrations or newer article/upload data.
