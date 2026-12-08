# Production deployment

The single `civictech-ph` Cloudflare Worker serves https://civictech.ph with static assets, D1, and R2. Deployments are manual until a native Cloudflare Git connection is configured. GitHub has no deployment workflow or `production` environment. The separate directory-submission workflow remains available.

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
