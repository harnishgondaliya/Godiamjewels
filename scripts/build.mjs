#!/usr/bin/env node
// Builds one store ("tenant") into public/ and writes the Worker's settings.
//
//   node scripts/build.mjs                 -> tenants/default
//   node scripts/build.mjs --tenant acme   -> tenants/acme
//
// What it does
//   - reads tenants/<store>/site.json (brand, theme, collections, features, pricing)
//   - bundles and minifies the TypeScript front ends with esbuild, then obfuscates them
//   - generates theme CSS + self-hosted @font-face, minifies CSS
//   - content-hashes every asset and data file (cached forever; a change gets a new name)
//   - fills the HTML templates, writes public/_headers (security + caching)
//   - writes worker/site.generated.json (the server-side part of the settings)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import JavaScriptObfuscator from 'javascript-obfuscator';
import { buildProducts } from './products.mjs';
import { writePages } from './pages.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv.indexOf('--tenant');
const TENANT = arg > -1 ? process.argv[arg + 1] : 'default';
const tdir = join(ROOT, 'tenants', TENANT);
if (!existsSync(join(tdir, 'site.json'))) throw new Error(`No tenants/${TENANT}/site.json`);
const site = JSON.parse(readFileSync(join(tdir, 'site.json'), 'utf8'));
const PUB = join(ROOT, 'public');
const hash = buf => createHash('sha256').update(buf).digest('hex').slice(0, 10);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- clean generated output (images, media and video are source files and stay) ----
for (const d of ['assets', 'data']) rmSync(join(PUB, d), { recursive: true, force: true });
for (const f of ['index.html', 'admin.html', '404.html', '_headers']) rmSync(join(PUB, f), { force: true });
mkdirSync(join(PUB, 'assets/fonts'), { recursive: true });
mkdirSync(join(PUB, 'data'), { recursive: true });

function emit(dir, base, ext, content) {
  const name = `${base}.${hash(content)}.${ext}`;
  writeFileSync(join(PUB, dir, name), content);
  return `/${dir}/${name}`;
}

// ---- data: tenant data folder overrides the shared data/ folder ----
const DATA = {}, DOBJ = {};
for (const n of ['rings', 'more', 'more2', 'designer', 'photos', 'weights']) {
  const src = existsSync(join(tdir, 'data', n + '.json')) ? join(tdir, 'data', n + '.json') : join(ROOT, 'data', n + '.json');
  const obj = DOBJ[n] = JSON.parse(readFileSync(src, 'utf8'));
  DATA[n] = emit('data', n, 'json', JSON.stringify(obj));
}

// ---- product list for the sales portal's "Product prices" tab: [key, style number, tab, option] ----
// keys match the catalog's: slug, plus "#n" for pieces with several options (e.g. carat sizes)
{
  const tabs = Object.fromEntries(site.catalog.tabs.map(([id, label]) => [id, label]));
  const rows = [], add = (tab, slug, code, opts) => {
    if (!(tab in tabs)) return;
    if (opts && opts.length > 1) opts.forEach((o, i) => rows.push([`${slug}#${i}`, code, tabs[tab], o.label || `Option ${i + 1}`]));
    else rows.push([slug, code, tabs[tab], null]);
  };
  const { rings, more, more2, designer, photos, weights } = DOBJ;
  rings.forEach(r => add('rings', r.code.toLowerCase(), r.code));
  (more.pendants || []).forEach(p => add('pendants', p.code.toLowerCase(), p.code));
  (more.bracelets || []).forEach(p => add('bracelets', p.slug, p.code));
  ['fancy', 'earrings', 'tanmaniya', 'chainbracelets', 'combo', 'everyday'].forEach(t => (more2[t] || []).forEach(p => add(t, p.slug, p.code)));
  (photos.necklaces || []).forEach(p => add('necklaces', p.slug, p.code));
  (photos.bracelets || []).forEach(p => add('bracelets', p.slug, p.code));
  designer.forEach(d => add(d.tab, 's-' + d.slug, d.code, d.opts));
  const priced = rows.filter(r => weights[r[0]]);
  DATA.products = emit('data', 'products', 'json', JSON.stringify(priced));
  console.log(`product price list: ${priced.length} priced pieces`);
}

// ---- one clean product list (source for product pages now; Drive sync and product database next) ----
const PRODUCTS = buildProducts(DOBJ, site);
mkdirSync(join(ROOT, 'generated'), { recursive: true });
writeFileSync(join(ROOT, 'generated/products.json'), JSON.stringify(PRODUCTS, null, 1) + '\n');

// ---- brand files (logo, favicons) from tenants/<store>/brand/, content-hashed ----
const BRAND = {};
for (const [k, f] of Object.entries(site.brand.logo || {})) {
  if (k.startsWith('$') || !f) continue;
  const fp = join(tdir, 'brand', f);
  if (!existsSync(fp)) throw new Error(`brand file missing: ${fp}`);
  const [b, ext] = [f.replace(/\.[^.]+$/, ''), f.split('.').pop()];
  BRAND[k] = emit('assets', 'brand-' + b, ext, readFileSync(fp));
}
const logoHtml = BRAND.wordmark
  ? `<span class="logo">${BRAND.icon ? `<img class="lg-icon" src="${BRAND.icon}" alt="" width="64" height="48">` : ''}<img class="lg-word" src="${BRAND.wordmark}" alt="${esc(site.brand.name)}" width="160" height="50"></span>`
  : esc(site.brand.name);
const favicons = (BRAND.favicon ? `<link rel="icon" type="image/png" sizes="32x32" href="${BRAND.favicon}">` : '') + (BRAND.appleTouch ? `<link rel="apple-touch-icon" href="${BRAND.appleTouch}">` : '');

// ---- fonts (self-hosted woff2; no third-party requests) ----
const FONT_FILES = {
  'Bodoni Moda': { pkg: 'bodoni-moda', weights: [500, 600] },
  'Jost': { pkg: 'jost', weights: [400, 500] },
};
const fontFaces = [], fontUrls = {};
for (const role of ['display', 'text']) {
  const fam = site.theme.fonts[role], spec = FONT_FILES[fam];
  if (!spec) { console.warn(`font "${fam}" not bundled; falls back to system fonts`); continue; }
  for (const w of spec.weights) {
    const file = join(ROOT, 'node_modules/@fontsource', spec.pkg, 'files', `${spec.pkg}-latin-${w}-normal.woff2`);
    const url = emit('assets/fonts', `${spec.pkg}-${w}`, 'woff2', readFileSync(file));
    fontUrls[role] ??= url;
    fontFaces.push(`@font-face{font-family:"${fam}";font-style:normal;font-weight:${w};font-display:swap;src:url(${url}) format("woff2")}`);
  }
}

// ---- theme CSS from the tenant's colours ----
const L = site.theme.light, D = site.theme.dark, pair = k => `light-dark(${L[k]},${D[k]})`;
const themeCss = `${fontFaces.join('')}
:root{color-scheme:${site.theme.scheme || 'light dark'};--art:${site.theme.scheme === 'dark' ? 1 : 0};--bg:${pair('bg')};--ink:${pair('ink')};--soft:${pair('soft')};--rule:${pair('rule')};--chip:${pair('chip')};--plate:${site.theme.plate};--accent:${pair('accent')};--accent-tint:${pair('accentTint')};--ok:${pair('ok')};--bad:${pair('bad')};--shade:light-dark(rgba(20,20,20,.06),rgba(4,10,20,.5));--fd:"${site.theme.fonts.display}",Georgia,serif;--ft:"${site.theme.fonts.text}",system-ui,sans-serif}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
`;
async function css(file, base) {
  const src = themeCss + readFileSync(join(ROOT, file), 'utf8');
  const out = await esbuild.transform(src, { loader: 'css', minify: true, target: ['chrome111', 'safari16.4', 'firefox113'] });
  return emit('assets', base, 'css', out.code);
}

// ---- what the browser may know about the store (never secrets or server settings) ----
const clientSite = {
  brand: site.brand, catalog: site.catalog, features: site.features,
  pricing: { karats: site.pricing.karats, sellKarats: site.pricing.sellKarats || site.pricing.karats, smallPieceSurcharge: site.pricing.smallPieceSurcharge || null, silver: site.pricing.silver, weightRatios: site.pricing.weightRatios },
  orders: { ringSizes: site.orders.ringSizes, thankYou: site.orders.thankYou || {} },
  custom: site.custom || {},
};

const OBFUSCATE = {
  compact: true, simplify: true, target: 'browser',
  identifierNamesGenerator: 'hexadecimal', renameGlobals: false,
  stringArray: true, stringArrayEncoding: ['base64'], stringArrayThreshold: 0.75, rotateStringArray: true, shuffleStringArray: true,
  splitStrings: true, splitStringsChunkLength: 12,
  numbersToExpressions: true, transformObjectKeys: false,
  controlFlowFlattening: false, deadCodeInjection: false,          // off: they slow the catalog down
  selfDefending: false, debugProtection: false, disableConsoleOutput: false, // off: need eval-like code (blocked by our CSP)
  sourceMap: false, unicodeEscapeSequence: false,
};
async function js(entry, base, define) {
  const r = await esbuild.build({
    entryPoints: [join(ROOT, entry)], bundle: true, write: false, format: 'iife',
    minify: true, target: ['chrome100', 'safari15', 'firefox100'], legalComments: 'none',
    define: Object.fromEntries(Object.entries(define).map(([k, v]) => [k, JSON.stringify(v)])),
  });
  const code = r.outputFiles[0].text;
  const obf = JavaScriptObfuscator.obfuscate(code, OBFUSCATE).getObfuscatedCode();
  if (/\bFunction\(|\beval\(/.test(obf)) throw new Error(`${entry}: obfuscated code needs eval; check options`);
  return emit('assets', base, 'js', `/*! ${site.brand.copyright} */\n` + obf);
}

function page(tpl, vars) {
  return readFileSync(join(ROOT, tpl), 'utf8').replace(/\{\{([\w.]+)\}\}/g, (m, k) => {
    if (k in vars) return vars[k];
    const v = k.split('.').reduce((o, p) => o?.[p], site);
    if (v === undefined) throw new Error(`${tpl}: unknown placeholder ${m}`);
    return esc(v);
  }).replace(/\n\s*\n/g, '\n');
}

const CUR = { USD: 'USD $', INR: 'INR ₹', GBP: 'GBP £', EUR: 'EUR €', AED: 'AED', CAD: 'CAD $', AUD: 'AUD $' };
const currencyButtons = site.features.currencies.map((c, i) => `<button type="button" data-cur="${esc(c)}" aria-pressed="${i === 0}">${esc(CUR[c] || c)}</button>`).join('');
const seriesButtons = (site.catalog.ringSeries || []).map(([k, n]) => `<button type="button" data-s="${esc(k)}" aria-pressed="false">${esc(n)}</button>`).join('');

const [catCss, catJs, admCss, admJs, nfCss, nfJs, pdCss] = await Promise.all([
  css('src/catalog/styles.css', 'catalog'),
  js('src/catalog/app.ts', 'catalog', { __SITE__: clientSite, __DATA__: DATA }),
  css('src/admin/admin.css', 'portal'),
  js('src/admin/admin.ts', 'portal', { __SITE__: clientSite, __DATA__: { products: DATA.products, weights: DATA.weights } }),
  css('src/notfound/notfound.css', 'notfound'),
  js('src/notfound/notfound.ts', 'notfound', { __SITE__: { notFound: site.notFound || null } }),
  css('src/product/product.css', 'product'),
]);
const pagesOut = writePages(PUB, site, PRODUCTS, { css: pdCss, font: fontUrls.display || '', logoHtml, favicons });
console.log(`pages: ${pagesOut.products} products, ${pagesOut.collections} collections, search indexing ${pagesOut.indexed ? 'ON' : 'off'}`);
writeFileSync(join(PUB, 'index.html'), page('src/catalog/index.html', { css: catCss, js: catJs, 'font.display': fontUrls.display || '', currencyButtons, seriesButtons, logoHtml, favicons }));
writeFileSync(join(PUB, 'admin.html'), page('src/admin/index.html', { css: admCss, js: admJs, favicons }));
writeFileSync(join(PUB, '404.html'), page('src/notfound/index.html', { css: nfCss, js: nfJs, 'font.display': fontUrls.display || '', favicons }));

// ---- security + caching headers for the static files (served without running the Worker) ----
const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self'", "style-src-attr 'unsafe-inline'", "img-src 'self' data: blob:",
  "media-src 'self'", "font-src 'self'", "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'", "object-src 'none'",
  'upgrade-insecure-requests'].join('; ');
writeFileSync(join(PUB, '_headers'), `/*
  Content-Security-Policy: ${CSP}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
  Cross-Origin-Opener-Policy: same-origin
  Strict-Transport-Security: max-age=31536000; includeSubDomains
/p/*
  Cache-Control: public, max-age=300, stale-while-revalidate=86400
/c/*
  Cache-Control: public, max-age=300, stale-while-revalidate=86400
/admin*
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-store
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/data/*
  Cache-Control: public, max-age=31536000, immutable
  Cross-Origin-Resource-Policy: same-origin
/img/*
  Cache-Control: public, max-age=31536000, immutable
  Cross-Origin-Resource-Policy: same-origin
/images/*
  Cache-Control: public, max-age=86400
  Cross-Origin-Resource-Policy: same-origin
/video/*
  Cache-Control: public, max-age=604800
  Cross-Origin-Resource-Policy: same-origin
`);

// ---- the server's part of the settings ----
writeFileSync(join(ROOT, 'worker/site.generated.json'), JSON.stringify({
  id: site.id, brand: { name: site.brand.name, portalName: site.brand.portalName },
  features: site.features, pricing: site.pricing, orders: site.orders, custom: site.custom || {}, currencyByCountry: site.currencyByCountry || { default: 'USD' },
}, null, 2) + '\n');

const size = p => readFileSync(join(PUB, p.replace(/^\//, ''))).length;
console.log(`built "${TENANT}": catalog js ${(size(catJs) / 1024).toFixed(0)} KB, css ${(size(catCss) / 1024).toFixed(0)} KB; portal js ${(size(admJs) / 1024).toFixed(0)} KB; data ${Object.values(DATA).reduce((a, p) => a + size(p), 0) / 1024 | 0} KB`);
