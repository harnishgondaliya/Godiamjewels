# Jewelry catalog platform

A fast, secure jewelry catalog with live metal pricing, a cart that sends order requests (no online payment), and a private sales portal. It is set up so each store has its own **tenant** settings (brand, colours, tabs, features, pricing), which makes it straightforward to run for other jewelry stores.

Private and proprietary (`UNLICENSED`). Do not share the repository.

## How it is built

| Part | Language | Why |
|---|---|---|
| Catalog and sales portal (`src/`) | TypeScript, HTML, CSS | Typed source, bundled and minified by esbuild, then obfuscated |
| Server (`worker/index.ts`) | TypeScript on Cloudflare Workers | Runs at the edge near every customer; only handles `/api/*` |
| Prices, orders, team emails (`Prices` Durable Object) | SQLite-backed storage | Strongly consistent, single source of truth, free tier |
| Build (`scripts/build.mjs`) | Node.js | Bundles, hashes and writes `public/` and the security headers |
| Image migration (`scripts/packs_to_images.py`) | Python | One-time conversion of the old image packs into real image files |

Static files (pages, images, data) are served straight from Cloudflare's CDN with long-lived caching, and they do not use the Worker's daily request allowance. Asset file names carry a content hash, so browsers keep them for a year and still get new versions immediately.

## Product pages and the clean product list

`scripts/products.mjs` merges the catalog's data files into one product list (`generated/products.json`): style number, collection, metals, options, photos per metal, gold weight per karat, silver, stones. `scripts/pages.mjs` turns that list into a page per product (`/p/<id>/`), a page per collection (`/c/<id>/`), `robots.txt` and, once a domain is set, `sitemap.xml`. These pages use no JavaScript (the metal switch is plain HTML and CSS), so they load fast and search engines can read them. Search indexing stays off until `seo.domain` and `seo.indexing` are set in the store's `site.json`.

## Product database (Cloudflare D1)

The `DB` binding is a D1 database named `godiamjewels`. Wrangler creates it on the first deploy, and the Cloudflare deploy command then applies `migrations/` (`npx wrangler deploy && npx wrangler d1 migrations apply godiamjewels --remote`).

- `migrations/0001_catalog_schema.sql`: `products` (public fields), `product_specs` (private weights and stones), `setting_rules` and `stones` (for the ring builder), `sync_runs`.
- `migrations/0002_seed_products.sql`: the one-time load of the catalog's 2,189 products (`npm run db:seed-sql` regenerates it from `generated/products.json`). After that, products change through the Google Drive sync and the portal.
- Public: `GET /api/catalog?category=<id>&page=<n>` and `GET /api/catalog/<id>` return photos, metals and options only.
- Staff (signed in to the portal): `GET /api/admin/catalog` (counts and sync history) and `GET /api/admin/catalog/<id>` (with weights and stones).

## Security

- **Strict Content Security Policy:** only the site's own scripts, styles, fonts and images can load; no inline scripts, no `eval`, and the site cannot be framed (clickjacking).
- **HSTS, nosniff, Referrer-Policy, Permissions-Policy, COOP** on every response (`public/_headers`).
- **Hotlink protection:** images and data carry `Cross-Origin-Resource-Policy: same-origin`, so other sites cannot embed them.
- **Sales portal sign-in:**
  - The password lives only as the Cloudflare secret `ADMIN_PASSWORD`; it is never in code or in the browser.
  - Signing in sets an HMAC-signed, `HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to `/api` (12 hours). Page scripts cannot read it.
  - Changing the password signs everyone out.
  - Wrong passwords: 10 per visitor per 15 minutes, 200 overall per hour.
  - Comparisons run in constant time.
- **CSRF:** state-changing requests must come from the site's own origin.
- **Orders:**
  - Every field is validated and length-capped on the server.
  - 8 per hour per visitor, with a honeypot field for bots.
  - Customer details are visible only in the portal, and the portal is `noindex` and `no-store`.
- **Customize uploads:**
  - Up to 5 files per request, 10 MB each, and 26 MB per request.
  - Each file's type is checked from its contents, not its name: JPG, PNG, WebP, HEIC and PDF only.
  - Photos are resized in the browser first.
  - Files are stored in the Durable Object and can only be opened by signed-in staff.
  - Files are served with a sandboxing Content Security Policy and `nosniff`; PDFs and HEIC files download instead of opening in the browser.
- **Source files are not public:** only `public/` is served; `worker/`, `src/`, `tenants/`, `data/` and config all return 404.

## Copy protection

What a browser must download can never be made fully secret, but it is made expensive to reuse:

- **Obfuscated scripts:** the catalog and portal scripts are minified and obfuscated (renamed identifiers, encoded strings), and carry a copyright banner.
- **Server-side business logic:** pricing formulas, live spot and FX sources, premiums, order handling and email delivery run only on the server.
- **Image protection:** images are same-origin only and right-click and drag are disabled (tenant feature `imageProtection`).
- **Ownership mark:** the footer copyright line identifies the owner.

## Everyday work

```bash
npm install                      # once
npm run build                    # regenerate public/ for the default store after editing src/, data/ or tenants/
npm run typecheck                # type-check the server
npm run dev                      # local server at http://localhost:8787 (needs .dev.vars with ADMIN_PASSWORD=...)
```

Commit the regenerated `public/` along with your change. Cloudflare Workers Builds deploys `main` automatically; every other branch gets a preview at `<branch>-jewelry-catalog.plum-price.workers.dev`.

## Setting up another store (white-label)

1. Copy `tenants/default/` to `tenants/<store-id>/` and edit `site.json`:
   - `brand`: name, title, tagline, copyright line, portal name.
   - `theme`: fonts and light/dark colours.
   - `catalog.tabs`: which collections appear, their order and labels; `defaultTab`; `ringSeries`.
   - `features`: turn on or off `weights`, `prices`, `cart`, `orderAlerts`, `liveMetalPrices`, `imageProtection`, `customRequests`; set `currencies`.
   - `custom`: the Customize button label and intro, and the upload limits (`maxFiles`, `maxFileMB`).
   - `pricing`: karats offered, silver on or off, purity, default premiums, weight ratios.
   - `currencyByCountry`: the currency a visitor starts in, by country code (default USD; GBP for Europe and INR for India here). A visitor's own choice is remembered and wins. Add `?cc=IN` to the catalog address to preview another country.
   - `pricing.sellKarats`: the karats customers can choose (24K stays portal-only as the pricing base).
   - `pricing.smallPieceSurcharge`: pieces priced under `belowUsd` get `addUsd` added (here: under $30, add $30). Prices set by hand in the Sales portal's **Product prices** tab are used exactly as typed.
   - `notFound.quips` (optional): your own funny lines for the 404 page.
   - `orders`: order number prefix, rate limit, ring sizes, thank-you message.
2. Put the store's own catalog files in `tenants/<store-id>/data/` (same names as `data/`: `rings.json`, `more.json`, …); any file not there falls back to the shared `data/`. Images go in `public/img/`.
3. Build: `npm run build -- --tenant <store-id>`.
4. Deploy as its own Worker, so each store has separate prices, orders and passwords:
   - Add an `env.<store-id>` block to `wrangler.jsonc` with its own `name` (and custom domain route).
   - Run `npx wrangler deploy --env <store-id>`.
   - Run `npx wrangler secret put ADMIN_PASSWORD --env <store-id>`.
5. Optional order emails: set `ALERT_FROM` (and `ALERT_FROM_NAME`) plus one sender: an `EMAIL` binding (Cloudflare Email Service), `RESEND_API_KEY` or `BREVO_API_KEY`.

Features that are turned off are removed from the page; with `cart` off the order endpoint returns 404, and with `prices` off no prices are sent to customers.

## Secrets (Cloudflare dashboard → Worker → Settings → Variables and secrets)

| Name | Needed for |
|---|---|
| `ADMIN_PASSWORD` | Sales portal sign-in (required) |
| `ALERT_FROM`, `ALERT_FROM_NAME` | Sender of order alert emails |
| `RESEND_API_KEY` or `BREVO_API_KEY`, or an `EMAIL` binding | Sending order alert emails |
