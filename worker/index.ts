/**
 * Jewelry catalog platform: Cloudflare Worker.
 *
 * Static files (catalog, portal, images, data) are served by Workers Static Assets with the
 * security and caching headers from public/_headers; this script only runs for /api/*.
 *
 *   GET   /api/prices                 public: prices per gram in use + FX (what the catalog needs)
 *   GET   /api/prices?full=1          portal: spot, premiums, defaults, overrides   [session]
 *   PUT   /api/prices                 portal: save premiums / overrides / FX         [session]
 *   PUT   /api/product-prices         portal: your own price for one piece (per karat) [session]
 *   PUT   /api/show-prices            portal: show or hide prices on the catalog     [session]
 *   POST  /api/orders                 catalog checkout (rate-limited, honeypot)
 *   GET   /api/orders                 portal: list                                   [session]
 *   PATCH /api/orders/:id             portal: status, staff note                     [session]
 *   GET|PUT /api/alerts, POST /api/alerts/test   portal: team emails                 [session]
 *   POST  /api/custom                 customize request with photos, sketches or PDFs (rate-limited)
 *   GET   /api/files/:id              portal: open an uploaded file                  [session]
 *   POST  /api/login, /api/logout     portal session (HttpOnly cookie)
 *
 * Store settings come from tenants/<store>/site.json via worker/site.generated.json (scripts/build.mjs).
 * Secrets: ADMIN_PASSWORD (required for the portal); for order emails one of EMAIL (binding),
 * RESEND_API_KEY or BREVO_API_KEY, plus ALERT_FROM (and optional ALERT_FROM_NAME).
 */
import { DurableObject } from 'cloudflare:workers';
import SITE from './site.generated.json';

interface Env {
  ASSETS: Fetcher;
  PRICES: DurableObjectNamespace<Prices>;
  DB?: D1Database;                                                   // product database (D1)
  ADMIN_PASSWORD?: string;
  EMAIL?: { send(msg: unknown): Promise<unknown> };
  RESEND_API_KEY?: string;
  BREVO_API_KEY?: string;
  ALERT_FROM?: string;
  ALERT_FROM_NAME?: string;
}

const TROY_OZ_G = 31.1034768;
const P = SITE.pricing as any, F = SITE.features as any, O = SITE.orders as any;
const PURITY: Record<string, number> = P.purity;
const METAL_KEYS = [...P.karats, ...(P.silver ? ['ag'] : [])];
const CURRENCIES: string[] = (F.currencies as string[]).filter(c => c !== 'USD');
// starting currency by visitor country (Cloudflare's cf.country); visitors can still switch
const CBC: Record<string, any> = (SITE as any).currencyByCountry || { default: 'USD' };
function currencyFor(country: string | null) {
  let cur = CBC.default || 'USD';
  if (country) for (const [c, list] of Object.entries(CBC)) if (c !== 'default' && Array.isArray(list) && list.includes(country)) { cur = c; break; }
  return (F.currencies as string[]).includes(cur) ? cur : 'USD';
}
const SPOT_TTL = 15 * 60_000, FX_TTL = 6 * 3600_000;
const SESSION_HOURS = 12;
const STATUSES = ['new', 'contacted', 'completed', 'cancelled'];
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const C = (SITE as any).custom || {};
const MAX_FILES = C.maxFiles || 5, MAX_FILE_BYTES = (C.maxFileMB || 10) * 1048576, MAX_UPLOAD_BYTES = 26 * 1048576;
const CHUNK = 1048576;                                               // Durable Object values stay well under 2 MB
const PIECES = ['Ring', 'Engagement ring', 'Wedding band', 'Earrings', 'Pendant', 'Necklace', 'Bracelet', 'Other'];
const METALS = ['10K gold', '14K gold', '18K gold', '22K gold', 'Silver 925', 'Not sure'];
const COLORS = ['Yellow', 'White', 'Rose', 'Two-tone', 'Not sure'];

// identify a file by its first bytes (never trust the browser's name or type)
function sniff(b: Uint8Array): { type: string; ext: string } | null {
  const at = (o: number, ...v: number[]) => v.every((x, i) => b[o + i] === x);
  const ascii = (o: number, n: number) => String.fromCharCode(...b.slice(o, o + n));
  if (at(0, 0xff, 0xd8, 0xff)) return { type: 'image/jpeg', ext: 'jpg' };
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { type: 'image/png', ext: 'png' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return { type: 'image/webp', ext: 'webp' };
  if (ascii(0, 5) === '%PDF-') return { type: 'application/pdf', ext: 'pdf' };
  if (ascii(4, 4) === 'ftyp' && /^(heic|heix|hevc|heim|heis|mif1|msf1|heif)$/.test(ascii(8, 4))) return { type: 'image/heic', ext: 'heic' };
  return null;
}
const safeName = (n: string, ext: string) => (n.replace(/\.[^.]*$/, '').replace(/[^\w .()-]+/g, '').trim().slice(0, 80) || 'file') + '.' + ext;

function cleanContact(c: any) {
  const contact = { name: str(c?.name, 100), phone: str(c?.phone, 30), email: str(c?.email, 200).toLowerCase(), address: str(c?.address, 500),
    prefer: ['phone', 'whatsapp', 'text', 'email'].includes(c?.prefer) ? c.prefer : 'phone', message: str(c?.message, 1000) };
  if (!contact.name) return { error: 'Please enter your name.' };
  if (!/^[+()\d\s.-]{6,30}$/.test(contact.phone) || contact.phone.replace(/\D/g, '').length < 6) return { error: 'Please enter a phone number we can call.' };
  if (!EMAIL_RE.test(contact.email)) return { error: 'Please enter a valid email address.' };
  return { contact };
}

// ---------- helpers ----------
const SEC_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'cross-origin-resource-policy': 'same-origin',
  'x-robots-tag': 'noindex',
  'referrer-policy': 'strict-origin-when-cross-origin',
};
const json = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { ...SEC_HEADERS, ...extra } });
const r4 = (x: number) => Math.round(x * 10000) / 10000;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function sameText(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
async function readJson(req: Request, limit = 64_000): Promise<any> {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > limit) throw new Error('Request too large.');
  const text = await req.text();
  if (text.length > limit) throw new Error('Request too large.');
  return JSON.parse(text || '{}');
}
const ipOf = (req: Request) => req.headers.get('cf-connecting-ip') || 'unknown';

// ---------- portal session: HMAC-signed, HttpOnly cookie; the key changes with the password ----------
async function hmacKey(env: Env) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode('jc-session:' + env.ADMIN_PASSWORD));
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
async function makeSession(env: Env) {
  const exp = Date.now() + SESSION_HOURS * 3600_000;
  const body = `${exp}.${b64url(crypto.getRandomValues(new Uint8Array(12)))}`;
  const sig = b64url(await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(body)));
  return `${body}.${sig}`;
}
async function validSession(env: Env, req: Request) {
  if (!env.ADMIN_PASSWORD) return false;
  const m = /(?:^|;\s*)jc_s=([^;]+)/.exec(req.headers.get('cookie') || '');
  if (!m) return false;
  const parts = m[1].split('.');
  if (parts.length !== 3) return false;
  const [exp, nonce, sig] = parts;
  if (!(Number(exp) > Date.now())) return false;
  const want = b64url(await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(`${exp}.${nonce}`)));
  return sameText(sig, want);
}
const cookie = (value: string, maxAge: number) =>
  `jc_s=${value}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

// state-changing portal requests must come from our own pages (CSRF defence on top of SameSite=Strict)
function sameOrigin(req: Request, url: URL) {
  const o = req.headers.get('origin');
  if (o) return o === url.origin;
  const site = req.headers.get('sec-fetch-site');
  return site === 'same-origin' || site === null;
}

// ---------- live market data ----------
async function swissquote(sym: string) {
  const r = await fetch(`https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/${sym}/USD`);
  if (!r.ok) throw new Error('swissquote ' + r.status);
  const d: any = await r.json();
  const mids: number[] = [];
  for (const p of d || []) for (const s of p.spreadProfilePrices || []) if (s.bid > 0 && s.ask > 0) mids.push((s.bid + s.ask) / 2);
  if (!mids.length) throw new Error('swissquote empty');
  mids.sort((a, b) => a - b);
  return mids[Math.floor(mids.length / 2)];
}
async function goldApi(sym: string) {
  const d: any = await (await fetch(`https://api.gold-api.com/price/${sym}`)).json();
  if (!(d?.price > 0)) throw new Error('gold-api empty');
  return d.price as number;
}
async function spotOf(sym: string) {
  try { return { price: await swissquote(sym), source: 'Swissquote' }; }
  catch { return { price: await goldApi(sym), source: 'gold-api.com' }; }
}

// ---------- Durable Object: prices, orders, alerts, rate limits ----------
type Settings = { premium: number; premiumAg: number; overrides: Record<string, number>; fxOverride: Record<string, number>; updatedAt: string | null };

export class Prices extends DurableObject<Env> {
  private async settings(): Promise<Settings> {
    return { premium: P.defaultPremium, premiumAg: P.defaultPremiumSilver, overrides: {}, fxOverride: {}, updatedAt: null,
      ...((await this.ctx.storage.get<Settings>('settings')) || {}) };
  }
  private async market(force = false) {
    const m: any = (await this.ctx.storage.get('market')) || {};
    const now = Date.now();
    if (F.liveMetalPrices && (force || !m.spot || now - (m.spot.fetchedAt || 0) > SPOT_TTL)) {
      try {
        const [au, ag] = await Promise.all([spotOf('XAU'), spotOf('XAG')]);
        m.spot = { xauOz: au.price, xagOz: ag.price, source: au.source, fetchedAt: now };
      } catch (e: any) { m.spotError = String(e?.message || e); }
    }
    if (CURRENCIES.length && (force || !m.fx || now - (m.fx.fetchedAt || 0) > FX_TTL)) {
      try {
        const d: any = await (await fetch('https://open.er-api.com/v6/latest/USD')).json();
        const rates: Record<string, number> = {};
        for (const c of CURRENCIES) if (d?.rates?.[c] > 0) rates[c] = d.rates[c];
        if (!Object.keys(rates).length) throw new Error('fx empty');
        m.fx = { ...rates, asOf: d.time_last_update_utc || null, source: 'open.er-api.com', fetchedAt: now };
      } catch (e: any) { m.fxError = String(e?.message || e); }
    }
    await this.ctx.storage.put('market', m);
    return m;
  }
  async view(force = false) {
    const s = await this.settings(), m = await this.market(force);
    const defaults: Record<string, number> = {};
    if (m.spot) {
      const k24 = m.spot.xauOz / TROY_OZ_G * (1 + s.premium / 100);
      for (const k of P.karats) defaults[k] = r4(k24 * PURITY[k] / PURITY.k24);
      if (P.silver) defaults.ag = r4(m.spot.xagOz / TROY_OZ_G * P.silverPurity * (1 + s.premiumAg / 100));
    }
    const rates: Record<string, number> = {};
    for (const k of METAL_KEYS) { const v = s.overrides[k] ?? defaults[k]; if (v > 0) rates[k] = v; }
    const fx: Record<string, number> = {}, liveFx: any = m.fx ? { asOf: m.fx.asOf, source: m.fx.source } : null;
    for (const c of CURRENCIES) { if (liveFx && m.fx[c]) liveFx[c] = m.fx[c]; const v = s.fxOverride[c] ?? m.fx?.[c]; if (v > 0) fx[c] = v; }
    return {
      spot: m.spot ? { xauOz: m.spot.xauOz, xagOz: m.spot.xagOz, xauG: r4(m.spot.xauOz / TROY_OZ_G), xagG: r4(m.spot.xagOz / TROY_OZ_G), source: m.spot.source, at: new Date(m.spot.fetchedAt).toISOString() } : null,
      liveFx, premium: s.premium, premiumAg: s.premiumAg, purity: PURITY, silverPurity: P.silverPurity,
      defaults, overrides: s.overrides, fxOverride: s.fxOverride, rates, fx, currencies: CURRENCIES, updatedAt: s.updatedAt,
      products: await this.productPrices(), showPrices: await this.showPrices(),
    };
  }
  // with prices switched off in the portal, customers are sent no prices at all (not just hidden on the page)
  async publicView() { const v = await this.view(false), on = !!F.prices && v.showPrices; return { rates: on ? v.rates : {}, products: on ? v.products : {}, fx: v.fx, showPrices: on, updatedAt: v.updatedAt }; }
  // ---- the portal's "Show prices on the catalog" switch (on unless turned off) ----
  async showPrices(): Promise<boolean> { return (await this.ctx.storage.get<boolean>('showPrices')) !== false; }
  async setShowPrices(on: boolean) { await this.ctx.storage.put('showPrices', on); return on; }
  // ---- your own price for individual pieces: { "<key>": { k14: 120, ag: 45 } } in USD ----
  async productPrices(): Promise<Record<string, Record<string, number>>> { return (await this.ctx.storage.get('productPrices')) || {}; }
  async setProductPrice(key: string, prices: Record<string, number> | null) {
    const all = await this.productPrices();
    if (prices && Object.keys(prices).length) all[key] = prices; else delete all[key];
    if (Object.keys(all).length > 5000) throw new Error('Too many product prices (5,000 at most).');
    await this.ctx.storage.put('productPrices', all);
    return all;
  }
  async save(body: any) {
    const num = (v: unknown, lo: number, hi: number, label: string) => {
      if (v === null || v === undefined || v === '') return undefined;
      const n = Number(v);
      if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`${label} must be a number from ${lo} to ${hi}.`);
      return r4(n);
    };
    const premium = num(body.premium, 0, 100, 'Gold premium'), premiumAg = num(body.premiumAg, 0, 100, 'Silver premium');
    const overrides: Record<string, number> = {}, fxOverride: Record<string, number> = {};
    for (const k of METAL_KEYS) { const v = num(body.overrides?.[k], 0.0001, 1e6, `Price ${k}`); if (v !== undefined) overrides[k] = v; }
    for (const c of CURRENCIES) { const v = num(body.fxOverride?.[c], 0.0001, 1e6, `USD to ${c}`); if (v !== undefined) fxOverride[c] = v; }
    await this.ctx.storage.put('settings', { premium: premium ?? P.defaultPremium, premiumAg: premiumAg ?? P.defaultPremiumSilver, overrides, fxOverride, updatedAt: new Date().toISOString() });
    return this.view();
  }

  // ---- sign-in attempts: 10 wrong per visitor per 15 min, 200 wrong overall per hour ----
  async loginAllowed(ip: string) {
    const now = Date.now();
    const mine = ((await this.ctx.storage.get<number[]>('fail:' + ip)) || []).filter(t => now - t < 15 * 60_000);
    const all = ((await this.ctx.storage.get<number[]>('failAll')) || []).filter(t => now - t < 3600_000);
    return mine.length < 10 && all.length < 200;
  }
  async loginFailed(ip: string) {
    const now = Date.now();
    const mine = ((await this.ctx.storage.get<number[]>('fail:' + ip)) || []).filter(t => now - t < 15 * 60_000);
    const all = ((await this.ctx.storage.get<number[]>('failAll')) || []).filter(t => now - t < 3600_000);
    await this.ctx.storage.put({ ['fail:' + ip]: mine.concat(now), failAll: all.concat(now) });
  }
  async loginOk(ip: string) { await this.ctx.storage.delete('fail:' + ip); }

  // ---- order alert recipients ----
  async getAlerts() { return (await this.ctx.storage.get<any>('alerts')) || { emails: [] }; }
  async setAlerts(emails: string[]) { const a = { emails, updatedAt: new Date().toISOString() }; await this.ctx.storage.put('alerts', a); return a; }

  // ---- order requests ----
  async addOrder(o: any, ip: string) {
    const now = Date.now(), key = 'rl:' + ip;
    const hits = ((await this.ctx.storage.get<number[]>(key)) || []).filter(t => now - t < 3600_000);
    if (hits.length >= O.maxPerHourPerVisitor) return { error: 'Too many requests from your connection. Please try again later or contact us directly.' };
    const n = ((await this.ctx.storage.get<number>('orderSeq')) || 1000) + 1;
    const order = { ...o, id: `${O.prefix}-${n}`, n, status: 'new', createdAt: new Date().toISOString() };
    await this.ctx.storage.put({ [key]: hits.concat(now), orderSeq: n, ['order:' + String(n).padStart(8, '0')]: order });
    return { id: order.id, order };
  }
  async addCustom(o: any, files: { name: string; type: string; data: ArrayBuffer }[], ip: string) {
    const now = Date.now(), key = 'rl:' + ip;
    const hits = ((await this.ctx.storage.get<number[]>(key)) || []).filter(t => now - t < 3600_000);
    if (hits.length >= O.maxPerHourPerVisitor) return { error: 'Too many requests from your connection. Please try again later or contact us directly.' };
    const n = ((await this.ctx.storage.get<number>('orderSeq')) || 1000) + 1, id = `${O.prefix}-${n}`;
    const meta: { id: string; name: string; type: string; size: number }[] = [];
    for (const f of files) {
      const fid = crypto.randomUUID(), bytes = new Uint8Array(f.data), chunks = Math.ceil(bytes.length / CHUNK) || 1;
      const put: Record<string, unknown> = { ['fm:' + fid]: { name: f.name, type: f.type, size: bytes.length, chunks, order: id } };
      for (let i = 0; i < chunks; i++) put[`fc:${fid}:${i}`] = bytes.slice(i * CHUNK, (i + 1) * CHUNK);
      await this.ctx.storage.put(put);
      meta.push({ id: fid, name: f.name, type: f.type, size: bytes.length });
    }
    const order = { ...o, kind: 'custom', items: [], files: meta, id, n, status: 'new', createdAt: new Date().toISOString() };
    await this.ctx.storage.put({ [key]: hits.concat(now), orderSeq: n, ['order:' + String(n).padStart(8, '0')]: order });
    return { id, order };
  }
  async getFile(fid: string) {
    const m: any = await this.ctx.storage.get('fm:' + fid);
    if (!m) return null;
    const parts = await this.ctx.storage.get<Uint8Array>(Array.from({ length: m.chunks }, (_, i) => `fc:${fid}:${i}`));
    const out = new Uint8Array(m.size);
    let off = 0;
    for (let i = 0; i < m.chunks; i++) { const p = parts.get(`fc:${fid}:${i}`); if (!p) return null; out.set(p, off); off += p.length; }
    return { ...m, data: out.buffer };
  }
  async listOrders() { return [...(await this.ctx.storage.list({ prefix: 'order:', reverse: true, limit: 500 })).values()]; }
  async updateOrder(id: string, patch: any) {
    const n = parseInt(String(id).replace(/\D/g, ''), 10);
    if (!n) return null;
    const key = 'order:' + String(n).padStart(8, '0');
    const o: any = await this.ctx.storage.get(key);
    if (!o) return null;
    Object.assign(o, patch, { updatedAt: new Date().toISOString() });
    await this.ctx.storage.put(key, o);
    return o;
  }
}

// ---------- order alert emails ----------
function mailer(env: Env) {
  if (!F.orderAlerts || !env.ALERT_FROM) return null;
  if (env.EMAIL) return 'cloudflare';
  if (env.RESEND_API_KEY) return 'resend';
  if (env.BREVO_API_KEY) return 'brevo';
  return null;
}
const h = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
function orderEmail(o: any, site: string) {
  const c = o.contact || {}, usd = (v: number | null) => v == null ? '–' : '$' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const det = (i: any) => [i.kind, i.option, i.color, i.karatName, i.size ? 'Size ' + i.size : null].filter(Boolean);
  const td = 'padding:6px 8px;border-bottom:1px solid #eee', th = 'padding:6px 8px;border-bottom:2px solid #ddd';
  const rows = (o.items || []).map((i: any) => `<tr><td style="${td}"><a href="${h(site)}/#${encodeURIComponent(i.slug)}">${h(i.code)}</a></td><td style="${td}">${det(i).map(h).join(' · ')}${i.note ? '<br><i>Note: ' + h(i.note) + '</i>' : ''}</td><td style="${td};text-align:right">${i.qty}</td><td style="${td};text-align:right">${usd(i.estUsd)}</td></tr>`).join('');
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#161514;max-width:640px">
<h2 style="margin:0 0 6px">New order request ${h(o.id)}</h2><p style="margin:0 0 14px;color:#6b6862">${new Date(o.createdAt).toUTCString()}</p>
<p style="margin:0"><b>${h(c.name)}</b><br>Phone: <a href="tel:${h((c.phone || '').replace(/[^\d+]/g, ''))}">${h(c.phone)}</a><br>Email: <a href="mailto:${h(c.email)}">${h(c.email)}</a><br>Prefers: ${h(c.prefer)}${c.address ? '<br>Address: ' + h(c.address) : ''}${c.message ? '<br>Message: ' + h(c.message) : ''}</p>
<table style="border-collapse:collapse;width:100%;margin:16px 0"><tr><th style="text-align:left;${th}">Piece</th><th style="text-align:left;${th}">Details</th><th style="text-align:right;${th}">Qty</th><th style="text-align:right;${th}">Est.</th></tr>${rows}</table>
<p style="margin:0 0 16px"><b>Estimated total: ${usd(o.estTotalUsd)}</b> (the estimate the customer saw)</p>
<p><a href="${h(site)}/admin" style="display:inline-block;background:#161514;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none">Open the ${h(SITE.brand.portalName)}</a></p>
<p style="color:#6b6862;font-size:13px">Reply to this email to write to the customer directly.</p></div>`;
  const text = `New order request ${o.id}\n${c.name}\nPhone: ${c.phone}\nEmail: ${c.email}\nPrefers: ${c.prefer}${c.address ? '\nAddress: ' + c.address : ''}${c.message ? '\nMessage: ' + c.message : ''}\n\n` +
    (o.items || []).map((i: any) => `- ${i.code} (${det(i).join(', ')}) x${i.qty} ~${usd(i.estUsd)}${i.note ? '\n  Note: ' + i.note : ''}`).join('\n') +
    `\n\nEstimated total: ${usd(o.estTotalUsd)}\n${SITE.brand.portalName}: ${site}/admin`;
  if (o.kind === 'custom') {
    const z = o.custom || {}, files = o.files || [];
    const facts: [string, string][] = ([['Piece', z.piece], ['Metal', z.metal], ['Colour', z.color], ['Ring size', z.size], ['Budget', z.budget]] as [string, string][]).filter(x => x[1]);
    const chtml = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#161514;max-width:640px">
<h2 style="margin:0 0 6px">New custom design request ${h(o.id)}</h2><p style="margin:0 0 14px;color:#6b6862">${new Date(o.createdAt).toUTCString()}</p>
<p style="margin:0"><b>${h(c.name)}</b><br>Phone: <a href="tel:${h((c.phone || '').replace(/[^\d+]/g, ''))}">${h(c.phone)}</a><br>Email: <a href="mailto:${h(c.email)}">${h(c.email)}</a><br>Prefers: ${h(c.prefer)}</p>
<p style="margin:14px 0 6px"><b>Their idea</b></p><p style="margin:0;white-space:pre-wrap">${h(z.description)}</p>
${facts.length ? `<p style="margin:12px 0 0">${facts.map(([k, v]) => `${k}: ${h(v)}`).join('<br>')}</p>` : ''}
<p style="margin:12px 0 16px">${files.length ? `${files.length} file${files.length > 1 ? 's' : ''} attached (${files.map((f: any) => h(f.name)).join(', ')}), viewable in the ${h(SITE.brand.portalName)}.` : 'No files attached.'}</p>
<p><a href="${h(site)}/admin" style="display:inline-block;background:#161514;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none">Open the ${h(SITE.brand.portalName)}</a></p>
<p style="color:#6b6862;font-size:13px">Reply to this email to write to the customer directly.</p></div>`;
    const ctext = `New custom design request ${o.id}\n${c.name}\nPhone: ${c.phone}\nEmail: ${c.email}\nPrefers: ${c.prefer}\n\nTheir idea:\n${z.description}\n\n${facts.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nFiles: ${files.map((f: any) => f.name).join(', ') || 'none'}\n${SITE.brand.portalName}: ${site}/admin`;
    return { subject: `New custom design request ${o.id} from ${c.name}`, html: chtml, text: ctext, replyTo: c.email as string };
  }
  return { subject: `New order request ${o.id} from ${c.name}`, html, text, replyTo: c.email as string };
}
async function sendMail(env: Env, to: string[], msg: ReturnType<typeof orderEmail>) {
  const kind = mailer(env);
  if (!kind) throw new Error('Email sending is not set up yet.');
  if (!to.length) throw new Error('No teammate emails are saved.');
  const from = env.ALERT_FROM!, name = env.ALERT_FROM_NAME || SITE.brand.name;
  if (kind === 'cloudflare') {
    await env.EMAIL!.send({ to, from: { email: from, name }, replyTo: msg.replyTo, subject: msg.subject, html: msg.html, text: msg.text });
  } else if (kind === 'resend') {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ from: `${name} <${from}>`, to, reply_to: msg.replyTo || undefined, subject: msg.subject, html: msg.html, text: msg.text }) });
    if (!r.ok) throw new Error('Resend: ' + (await r.text()).slice(0, 300));
  } else {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_API_KEY!, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { email: from, name }, to: to.map(email => ({ email })), replyTo: msg.replyTo ? { email: msg.replyTo } : undefined, subject: msg.subject, htmlContent: msg.html, textContent: msg.text }) });
    if (!r.ok) throw new Error('Brevo: ' + (await r.text()).slice(0, 300));
  }
  return kind;
}

// ---------- request handling ----------
export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await api(req, env, ctx, url); }
    catch (e: any) {
      if (e instanceof SyntaxError) return json({ error: 'Send valid JSON.' }, 400);
      if (e?.message === 'Request too large.') return json({ error: e.message }, 413);
      console.log('api error', url.pathname, e?.stack || e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  },
};

async function api(req: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  // typed loosely: Durable Object RPC stubs make TypeScript's types recurse too deeply
  const stub: any = env.PRICES.get(env.PRICES.idFromName('catalog'));
  const path = url.pathname, method = req.method;
  const mutating = method !== 'GET' && method !== 'HEAD';

  // ----- public -----
  if (path === '/api/prices' && method === 'GET' && url.searchParams.get('full') !== '1') {
    const test = (url.searchParams.get('cc') || '').toUpperCase();     // ?cc=IN lets staff preview another country
    const country = /^[A-Z]{2}$/.test(test) ? test : ((req as any).cf?.country as string | undefined) || null;
    return json({ ...(await stub.publicView()), country, currency: currencyFor(country) });
  }
  // ----- product database: public fields only (never weights, stones or costs) -----
  if (path === '/api/catalog' && method === 'GET') {
    if (!env.DB) return json({ error: 'The product database is not connected yet.' }, 503);
    const cat = url.searchParams.get('category') || '';
    if (cat && !/^[a-z0-9-]{1,40}$/.test(cat)) return json({ error: 'Unknown collection.' }, 400);
    const page = Math.max(1, Math.min(500, parseInt(url.searchParams.get('page') || '1', 10) || 1)), size = 60;
    const where = cat ? "WHERE status = 'active' AND category = ?1" : "WHERE status = 'active'";
    const binds = cat ? [cat] : [];
    const [rows, total] = await Promise.all([
      env.DB.prepare(`SELECT id, style, name, category, metals, options, media, video FROM products ${where} ORDER BY sort LIMIT ${size} OFFSET ${(page - 1) * size}`).bind(...binds).all(),
      env.DB.prepare(`SELECT COUNT(*) AS n FROM products ${where}`).bind(...binds).first<{ n: number }>(),
    ]);
    return json({ items: rows.results.map(publicProduct), page, pageSize: size, total: total?.n || 0 }, 200, { 'cache-control': 'public, max-age=300' });
  }
  if (path.startsWith('/api/catalog/') && method === 'GET') {
    if (!env.DB) return json({ error: 'The product database is not connected yet.' }, 503);
    const id = decodeURIComponent(path.slice('/api/catalog/'.length));
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)) return json({ error: 'Unknown product.' }, 400);
    const row = await env.DB.prepare("SELECT id, style, name, category, metals, options, media, video FROM products WHERE id = ?1 AND status = 'active'").bind(id).first();
    return row ? json(publicProduct(row), 200, { 'cache-control': 'public, max-age=300' }) : json({ error: 'No such product.' }, 404);
  }
  if (path === '/api/orders' && method === 'POST') {
    if (!F.cart) return json({ error: 'Not found' }, 404);
    if (!sameOrigin(req, url)) return json({ error: 'Forbidden' }, 403);
    const b = await readJson(req);
    if (b?.hp) return json({ id: `${O.prefix}-0` }, 201);                 // honeypot: drop bots quietly
    const cc = cleanContact(b?.contact);
    if (cc.error) return json({ error: cc.error }, 400);
    const contact = cc.contact!;
    const raw = Array.isArray(b.items) ? b.items.slice(0, 50) : [];
    if (!raw.length) return json({ error: 'Your cart is empty.' }, 400);
    const items = raw.map((i: any) => ({
      slug: str(i.slug, 80), code: str(i.code, 80), kind: str(i.kind, 60), option: str(i.option, 60) || null,
      color: str(i.color, 40) || null, karatName: str(i.karatName, 30) || null, size: str(i.size, 10) || null,
      qty: Math.max(1, Math.min(20, parseInt(i.qty, 10) || 1)), note: str(i.note, 500) || null,
      estUsd: Number.isFinite(Number(i.estUsd)) && i.estUsd !== null ? Math.round(Number(i.estUsd) * 100) / 100 : null,
    }));
    const currency = F.currencies.includes(b.currency) ? b.currency : 'USD';
    const estTotalUsd = items.every((i: any) => i.estUsd != null) ? Math.round(items.reduce((a: number, i: any) => a + i.estUsd, 0) * 100) / 100 : null;
    const r: any = await stub.addOrder({ contact, items, currency, estTotalUsd }, ipOf(req));
    if (r.error) return json({ error: r.error }, 429);
    if (mailer(env)) ctx.waitUntil((async () => {                         // email the team without making the customer wait
      try { const { emails } = await stub.getAlerts(); if (emails.length) await sendMail(env, emails, orderEmail(r.order, url.origin)); }
      catch (e: any) { console.log('order alert failed', e?.message); }
    })());
    return json({ id: r.id }, 201);
  }

  if (path === '/api/custom' && method === 'POST') {
    if (!F.customRequests) return json({ error: 'Not found' }, 404);
    if (!sameOrigin(req, url)) return json({ error: 'Forbidden' }, 403);
    if (Number(req.headers.get('content-length') || 0) > MAX_UPLOAD_BYTES) return json({ error: 'Your files are too large together. Please send fewer or smaller files.' }, 413);
    if (!(req.headers.get('content-type') || '').startsWith('multipart/form-data')) return json({ error: 'Send the form as multipart/form-data.' }, 400);
    const form = await req.formData();
    let b: any;
    try { b = JSON.parse(String(form.get('data') || '{}')); } catch { return json({ error: 'Send valid form data.' }, 400); }
    if (b?.hp) return json({ id: `${O.prefix}-0` }, 201);
    const cc = cleanContact(b?.contact);
    if (cc.error) return json({ error: cc.error }, 400);
    const description = str(b.description, 2000);
    if (description.length < 5) return json({ error: 'Please describe the piece you would like.' }, 400);
    const pick = (v: unknown, list: string[]) => (list.includes(v as string) ? (v as string) : null);
    const custom = { description, piece: pick(b.piece, PIECES), metal: pick(b.metal, METALS), color: pick(b.color, COLORS), size: str(b.size, 12) || null, budget: str(b.budget, 60) || null };
    const files: { name: string; type: string; data: ArrayBuffer }[] = [];
    const entries = form.getAll('files');
    if (entries.length > MAX_FILES) return json({ error: `Please attach at most ${MAX_FILES} files.` }, 400);
    for (const e of entries) {
      if (typeof e === 'string') continue;
      const file = e as unknown as File;
      if (file.size > MAX_FILE_BYTES) return json({ error: `${str(file.name, 80)} is larger than ${MAX_FILE_BYTES / 1048576} MB.` }, 413);
      const data = await file.arrayBuffer(), kind = sniff(new Uint8Array(data, 0, Math.min(16, data.byteLength)));
      if (!kind) return json({ error: `${str(file.name, 80)} is not a photo (JPG, PNG, WebP, HEIC) or PDF.` }, 415);
      files.push({ name: safeName(String(file.name || ''), kind.ext), type: kind.type, data });
    }
    const r: any = await stub.addCustom({ contact: cc.contact, custom, currency: F.currencies.includes(b.currency) ? b.currency : 'USD' }, files, ipOf(req));
    if (r.error) return json({ error: r.error }, 429);
    if (mailer(env)) ctx.waitUntil((async () => {
      try { const { emails } = await stub.getAlerts(); if (emails.length) await sendMail(env, emails, orderEmail(r.order, url.origin)); }
      catch (e: any) { console.log('custom alert failed', e?.message); }
    })());
    return json({ id: r.id }, 201);
  }

  // ----- portal sign-in -----
  if (path === '/api/login' && method === 'POST') {
    if (!sameOrigin(req, url)) return json({ error: 'Forbidden' }, 403);
    if (!env.ADMIN_PASSWORD) return json({ error: 'The ADMIN_PASSWORD secret is not set on this Worker yet.' }, 503);
    const ip = ipOf(req);
    if (!(await stub.loginAllowed(ip))) return json({ error: 'Too many wrong passwords. Try again in 15 minutes.' }, 429);
    const b = await readJson(req, 2000);
    if (typeof b?.password !== 'string' || !sameText(b.password, env.ADMIN_PASSWORD)) {
      await stub.loginFailed(ip);
      return json({ error: 'Wrong password.' }, 401);
    }
    await stub.loginOk(ip);
    return json({ ok: true }, 200, { 'set-cookie': cookie(await makeSession(env), SESSION_HOURS * 3600) });
  }
  if (path === '/api/logout' && method === 'POST') return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });

  // ----- everything below needs a portal session -----
  if (!env.ADMIN_PASSWORD) return json({ error: 'The ADMIN_PASSWORD secret is not set on this Worker yet.' }, 503);
  if (!(await validSession(env, req))) return json({ error: 'Sign in first.' }, 401);
  // ----- product database: staff view, specs included -----
  if (path === '/api/admin/catalog' && method === 'GET') {
    if (!env.DB) return json({ error: 'The product database is not connected yet.' }, 503);
    const [cats, stones, runs] = await env.DB.batch([
      env.DB.prepare('SELECT category, status, COUNT(*) AS n FROM products GROUP BY category, status ORDER BY category'),
      env.DB.prepare('SELECT status, COUNT(*) AS n FROM stones GROUP BY status'),
      env.DB.prepare('SELECT source, started_at, finished_at, added, updated, removed, note FROM sync_runs ORDER BY id DESC LIMIT 10'),
    ]);
    return json({ categories: cats.results, stones: stones.results, syncRuns: runs.results });
  }
  if (path.startsWith('/api/admin/catalog/') && method === 'GET') {
    if (!env.DB) return json({ error: 'The product database is not connected yet.' }, 503);
    const id = decodeURIComponent(path.slice('/api/admin/catalog/'.length));
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)) return json({ error: 'Unknown product.' }, 400);
    const row: any = await env.DB.prepare('SELECT p.*, s.weights, s.stones, s.notes FROM products p LEFT JOIN product_specs s ON s.product_id = p.id WHERE p.id = ?1').bind(id).first();
    if (!row) return json({ error: 'No such product.' }, 404);
    return json({ ...publicProduct(row), status: row.status, source: row.source, weights: parse(row.weights, {}), stones: parse(row.stones, []), notes: row.notes, updatedAt: row.updated_at });
  }
  if (mutating && !sameOrigin(req, url)) return json({ error: 'Forbidden' }, 403);

  if (path === '/api/prices') {
    if (method === 'GET') return json(await stub.view(url.searchParams.get('refresh') === '1'));
    if (method === 'PUT') { try { return json(await stub.save(await readJson(req))); } catch (e: any) { if (e instanceof SyntaxError) throw e; return json({ error: e.message }, 400); } }
  }
  if (path === '/api/show-prices' && method === 'PUT') {
    const b = await readJson(req);
    if (typeof b?.show !== 'boolean') return json({ error: 'Send { "show": true } or { "show": false }.' }, 400);
    return json({ showPrices: await stub.setShowPrices(b.show) });
  }
  if (path === '/api/product-prices' && method === 'PUT') {
    const b = await readJson(req);
    const key = typeof b?.key === 'string' ? b.key : '';
    if (!/^[a-z0-9][a-z0-9-]{0,70}(#\d{1,2})?$/.test(key)) return json({ error: 'Unknown product.' }, 400);
    const prices: Record<string, number> = {};
    for (const k of METAL_KEYS) {
      const v = b?.prices?.[k];
      if (v === null || v === undefined || v === '') continue;
      const n = Number(v);
      if (!Number.isFinite(n) || n < 1 || n > 1e6) return json({ error: `Price for ${k === 'ag' ? 'Silver 925' : k.slice(1) + 'K'} must be from $1 to $1,000,000.` }, 400);
      prices[k] = Math.round(n * 100) / 100;
    }
    try { return json({ products: await stub.setProductPrice(key, prices) }); }
    catch (e: any) { return json({ error: e.message }, 400); }
  }
  if (path === '/api/orders' && method === 'GET') return json({ orders: await stub.listOrders() });
  if (path.startsWith('/api/files/') && method === 'GET') {
    const fid = path.slice('/api/files/'.length);
    if (!/^[0-9a-f-]{36}$/.test(fid)) return json({ error: 'No such file.' }, 404);
    const f = await stub.getFile(fid);
    if (!f) return json({ error: 'No such file.' }, 404);
    const inline = /^image\/(jpeg|png|webp)$/.test(f.type) && url.searchParams.get('download') !== '1';
    return new Response(f.data, { headers: {
      'content-type': f.type, 'content-length': String(f.size),
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex',
      'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox", 'cross-origin-resource-policy': 'same-origin',
    } });
  }
  if (path.startsWith('/api/orders/') && method === 'PATCH') {
    const b = await readJson(req), patch: any = {};
    if (b.status !== undefined) { if (!STATUSES.includes(b.status)) return json({ error: 'Unknown status.' }, 400); patch.status = b.status; }
    if (b.staffNote !== undefined) patch.staffNote = str(b.staffNote, 2000);
    const o = await stub.updateOrder(decodeURIComponent(path.split('/')[3] || ''), patch);
    return o ? json(o) : json({ error: 'No such order.' }, 404);
  }
  if (path === '/api/alerts' || path === '/api/alerts/test') {
    const setup = { sender: mailer(env), from: env.ALERT_FROM || null };
    if (path === '/api/alerts' && method === 'GET') return json({ ...(await stub.getAlerts()), setup });
    if (path === '/api/alerts' && method === 'PUT') {
      const b = await readJson(req);
      const list = [...new Set((Array.isArray(b?.emails) ? b.emails : []).map((e: unknown) => String(e).trim().toLowerCase()).filter(Boolean))] as string[];
      const wrong = list.filter(e => !EMAIL_RE.test(e) || e.length > 200);
      if (wrong.length) return json({ error: 'Not a valid email: ' + wrong.join(', ') }, 400);
      if (list.length > 25) return json({ error: 'At most 25 emails.' }, 400);
      return json({ ...(await stub.setAlerts(list)), setup });
    }
    if (path === '/api/alerts/test' && method === 'POST') {
      const { emails } = await stub.getAlerts();
      const sample = { id: `${O.prefix}-TEST`, createdAt: new Date().toISOString(), estTotalUsd: null,
        contact: { name: 'Test customer', phone: '+1 555 010 0000', email: emails[0] || 'test@example.com', prefer: 'phone', message: 'This is a test of the order alert email.' },
        items: [{ slug: 's-lr-14', code: 'LR-14-1CT', kind: 'Engagement ring', option: '1 ct', color: 'White gold', karatName: '14K gold', size: '6', qty: 1, estUsd: null }] };
      try { const via = await sendMail(env, emails, orderEmail(sample, url.origin)); return json({ ok: true, via, to: emails }); }
      catch (e: any) { return json({ error: e.message }, 400); }
    }
  }
  return json({ error: 'Not found' }, 404);
}

// ----- product database helpers -----
function parse<T>(s: unknown, fallback: T): T {
  if (typeof s !== 'string') return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}
// What anyone may see about a product: never weights, stones, costs or notes.
function publicProduct(r: any) {
  return {
    id: r.id, style: r.style, name: r.name, category: r.category,
    metals: parse<string[]>(r.metals, []),
    options: parse<{ label: string }[]>(r.options, []).map(o => o.label),
    media: parse<Record<string, unknown>>(r.media, {}),
    video: parse<Record<string, string>>(r.video, {}),
  };
}
