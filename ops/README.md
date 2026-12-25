# Beacon Labs Production Operations

The authoritative source repository is deployed to `/var/www/beaconlabs-ai` on the Beacon Brands Hub. The public site is served by Nginx from `dist/public`, while the `beaconlabs` PM2 process on port `3025` owns the application APIs.

Before a release, pull the approved GitHub commit on the origin, run `pnpm build`, and restart only the `beaconlabs` process. Verify `/`, `/pricing`, `/services`, `/signal-check`, and the required static bundle at the origin before reporting the release complete.

The canonical virtual-host record is `ops/nginx/beaconlabs-ai.conf`. Known pages are prerendered files. Unknown URLs, including `/llms-full.txt`, must return HTTP 404 with `404.html` and `noindex`. Do not restore an `/index.html` SPA fallback: that served the homepage for missing addresses. Retired routes such as `/pricing` stay 301s. A prior direct `/index.html` fallback generated an internal redirect cycle and returned a public 500 error for `/pricing`.

## Full Signal Check ($49)

Paid orders, HTML reports, and PDFs are written to `SIGNAL_CHECK_DATA_DIR` (production default `/var/lib/beaconlabs-ai/signal-check`). That directory has to stay outside `/var/www/beaconlabs-ai`, because the deploy cron replaces the repo directory from `main`.

Checkout is on-site (`POST /api/signal-check/full/create-intent`, Stripe Payment Element). The price is fixed in the server at 4900 cents. Point the Stripe webhook at `https://beaconlabs.ai/api/signal-check/stripe-webhook` and set `STRIPE_WEBHOOK_SECRET`. Nginx already proxies `/api/` to port 3025 and must leave the raw body intact.

Private reports are served only at `/api/signal-check/reports/:token` and `/api/signal-check/reports/:token/pdf`. Do not put them under the public `/reports/` alias.

Before a deploy, sample a real site with `pnpm smoke:signal-check -- https://example.com --out tmp/signal-check-sample` and read the HTML and PDF it writes. See `.env.example` for every new variable.
