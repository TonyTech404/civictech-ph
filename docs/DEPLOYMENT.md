# Production deployment

GitHub Actions deploys the `main` branch to the existing `civictech-ph` Worker at https://civictech.ph. See [deployment runs](https://github.com/bettergovph/civictech-ph/actions/workflows/deploy.yml).

Every push or merged pull request reaching `main` starts the deployment workflow. It installs locked dependencies, checks required settings, runs type checks and tests, verifies the live Clerk instance, builds the site, deploys the Worker/assets, and checks the public site and articles API. Deployments run one at a time; a new push does not interrupt an active deployment.

For a manual redeploy, use **Actions → Deploy civictech.ph → Run workflow**, selecting `main`. Other branches cannot run the production job. The GitHub `production` environment also restricts access to `main`.

## GitHub environment settings

Store these under **Settings → Environments → production**:

| Kind | Name |
| --- | --- |
| Secret | `CLOUDFLARE_API_TOKEN` |
| Secret | `CLERK_SECRET_KEY` |
| Variable | `CLOUDFLARE_ACCOUNT_ID` |
| Variable | `CLERK_ISSUER` |
| Variable | `VITE_CLERK_PUBLISHABLE_KEY` |
| Variable | `VITE_TURNSTILE_SITE_KEY` |

The public Vite values are compiled into the browser bundle. The Clerk secret is used only by the production configuration check. CI reads configuration from its environment and does not need `.env.local` or `.dev.vars`.

Use a dedicated CI deployment token for `CLOUDFLARE_API_TOKEN` with Workers deployment access to the configured account and an IP policy that permits GitHub-hosted runners. The shared workspace token is IP-restricted: Cloudflare rejected a hosted runner with error 9109 even though local deployment succeeded. Keep that shared token's policy unchanged. The workflow checks Cloudflare access early and cannot publish until the CI credential is configured.

Worker runtime secrets remain configured in Cloudflare and are preserved by deployment. This workflow does not replace Clerk, Turnstile, newsletter signing, or email runtime secrets. If rotating Clerk instances, update the build settings and Worker secrets together before deployment. Configuring automatic deployment does not enable newsletter delivery; Resend still needs its separate runtime configuration.

Database migrations are a manual prerequisite when a change adds or modifies schema. Apply them from the authorized workspace with `npm run db:migrate:remote` before merging dependent application changes to `main`. The existing deployment credential can query D1 from the workspace, but remote D1 queries from the GitHub runner returned Cloudflare error 7403. CI publishes the Worker/assets without running database queries or migrations. No database import, asset reimport, or data reset runs in CI. Future migrations should remain compatible with the currently running Worker during deployment.

## Manual deployment and rollback

Local deployment remains available with the ignored local configuration, the required BetterGov Cloudflare credentials, and `npm run deploy`. Run `npm run typecheck` and `npm test` first. The Cloudflare migration runbook documents the existing database and bucket.

To roll back application code, revert the relevant commit on `main` and let the workflow deploy the revert. A Cloudflare Worker rollback can restore an earlier Worker version more quickly, but does not reverse D1 migrations or newer article/upload data.

GitHub Actions is used because the available Cloudflare token can deploy the Worker but cannot manage native Workers Builds Git connections. Avoid enabling a second production pipeline for the same Worker without retiring this one.
