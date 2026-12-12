// Static pages generated from the clean product list:
//   /p/<key>/   one page per product (gallery per metal, specs, weights, link to price + order)
//   /c/<cat>/   one page per collection, linking every product in it
//   /sitemap.xml and /robots.txt (indexing stays OFF until site.seo.indexing is true)
//
// Pages carry no JavaScript at all: the metal switch is pure HTML/CSS. That keeps them fast,
// crawlable by search engines, and gives attackers nothing to work with.
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const METAL = { yellow: 'Yellow gold', white: 'White gold', rose: 'Rose gold', silver: 'Sterling silver', any: 'Shown' };
const KARAT = [['k10', '10K gold'], ['k14', '14K gold'], ['k18', '18K gold'], ['k22', '22K gold'], ['k24', '24K gold'], ['ag', 'Silver']];
const fmt = (n, d = 2) => Number(n).toFixed(d).replace(/\.?0+$/, '');

function img(m, cls = '', lazy = true, alt = '') {
  const strip = m.n ? ` class="strip${cls ? ' ' + cls : ''}" style="--n:${m.n};--v:${m.v}"` : cls ? ` class="${cls}"` : '';
  return `<img${strip} src="${esc(m.src)}" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ' fetchpriority="high"'} decoding="async" draggable="false">`;
}

function shell(site, a, { title, desc, path, body, jsonld }) {
  const base = site.seo?.domain ? site.seo.domain.replace(/\/$/, '') : '';
  const index = !!site.seo?.indexing;
  const nav = site.catalog.tabs.map(([id, l]) => `<a href="/c/${id}/"${a.activeCat === id ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
${index ? '' : '<meta name="robots" content="noindex">'}${base ? `<link rel="canonical" href="${esc(base + path)}">` : ''}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">${a.ogImage && base ? `<meta property="og:image" content="${esc(base + a.ogImage)}">` : ''}
<link rel="preload" href="${a.font}" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${a.css}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}</head>
<body><header class="top"><a class="brand" href="/"><span class="logo" aria-hidden="true">${esc(site.brand.logoText || 'LOGO')}</span><span class="bn">${esc(site.brand.name)}</span></a>
<a class="cta" href="/">Full catalog</a></header>
<nav class="cats" aria-label="Collections">${nav}</nav>
<main>${body}</main>
<footer><p>${esc(site.brand.copyright)}</p></footer></body></html>`;
}

function productPage(site, a, p, related) {
  const metals = Object.keys(p.media);
  const first = p.media[metals[0]][0];
  const alt = m => `${p.name}${m !== 'any' ? ' in ' + METAL[m].toLowerCase() : ''}`;
  // pure-CSS metal switch: one radio per metal, galleries shown by :checked
  const radios = metals.length > 1 ? metals.map((m, i) => `<input type="radio" name="metal" id="m-${m}" class="mr"${i ? '' : ' checked'}>`).join('') : '';
  const galleries = metals.map((m, i) => `<div class="gal g-${m}"${metals.length > 1 ? '' : ' data-only'}>${
    p.media[m].map((x, j) => `<figure class="ph${j ? '' : ' lead'}">${img(x, '', !(i === 0 && j === 0), j ? '' : alt(m))}</figure>`).join('')
  }${p.video?.[m] ? `<figure class="ph vid"><video src="${esc(p.video[m])}" controls muted loop playsinline preload="none" aria-label="360° view"></video></figure>` : ''}</div>`).join('');
  const swatches = metals.length > 1 ? `<div class="sw" role="group" aria-label="Metal">${metals.map(m => `<label for="m-${m}" class="s-${m}"><i></i>${esc(METAL[m])}</label>`).join('')}</div>`
    : metals[0] !== 'any' ? `<p class="one">${esc(METAL[metals[0]])}</p>` : '';
  const w = p.weights || {};
  const rows = KARAT.filter(([k]) => w[k]).map(([k, l]) => `<tr><th scope="row">${l}</th><td>${fmt(w[k])} g</td></tr>`).join('');
  const stones = p.stones.map(s => `<tr><th scope="row">${esc(s.type)}</th><td>${fmt(s.ct, 3)} ct</td></tr>`).join('');
  const opts = p.options.length ? `<p class="opts"><span>Available in</span>${p.options.map(o => `<b>${esc(o.label)}</b>`).join('')}</p>` : '';
  const rel = related.map(r => card(r)).join('');
  const desc = `${p.name} (style ${p.style}) from the ${p.categoryLabel.toLowerCase()} collection${metals[0] !== 'any' ? `, in ${metals.filter(m => m !== 'any').map(m => METAL[m].toLowerCase()).join(', ')}` : ''}${p.stones[0] ? `, with ${fmt(p.stones[0].ct, 3)} ct of ${p.stones[0].type.toLowerCase()}s` : ''}.`;
  const base = site.seo?.domain ? site.seo.domain.replace(/\/$/, '') : '';
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.style, category: p.categoryLabel, description: desc,
    brand: { '@type': 'Brand', name: site.brand.name },
    image: metals.map(m => (base || '') + p.media[m][0].src),
    ...(w.gross ? { weight: { '@type': 'QuantitativeValue', value: w.gross, unitCode: 'GRM' } } : {}),
  };
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Catalog</a><span>/</span><a href="/c/${p.category}/">${esc(p.categoryLabel)}</a><span>/</span><span aria-current="page">${esc(p.style)}</span></nav>
${radios}<article class="pd"><div class="media">${galleries}</div>
<div class="info"><p class="kicker">${esc(p.categoryLabel)}</p><h1>${esc(p.name)}</h1><p class="sku">Style ${esc(p.style)}</p>
${swatches}${opts}
<a class="buy" href="/#${encodeURIComponent(p.key)}">See price and request this piece</a>
<a class="ghost" href="/#customize">Customize this design</a>
${rows || stones ? `<h2>Specifications${p.options.length ? ` <small>(${esc(p.options[0].label)})</small>` : ''}</h2><table class="spec">${stones}${rows}${w.gross ? `<tr><th scope="row">Gross weight</th><td>${fmt(w.gross)} g</td></tr>` : ''}</table><p class="fine">Weights are approximate and vary slightly with ring size and finishing.</p>` : ''}
</div></article>
${rel ? `<section class="rel"><h2>More ${esc(p.categoryLabel.toLowerCase())}</h2><div class="grid">${rel}</div></section>` : ''}`;
  return shell(site, { ...a, activeCat: p.category, ogImage: first.src }, { title: `${p.name} | ${site.brand.name}`, desc, path: `/p/${p.key}/`, body, jsonld });
}

function card(p) {
  const m = Object.keys(p.media)[0], x = p.media[m][0];
  return `<a class="card" href="/p/${encodeURIComponent(p.key)}/"><span class="plate">${img(x, '', true, '')}</span><span class="code">${esc(p.style)}</span>${p.stones[0] ? `<span class="ct">${fmt(p.stones[0].ct, 2)} ct</span>` : ''}</a>`;
}

function categoryPage(site, a, id, label, items) {
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Catalog</a><span>/</span><span aria-current="page">${esc(label)}</span></nav>
<header class="ch"><h1>${esc(label)}</h1><p>${items.length} ${items.length === 1 ? 'design' : 'designs'}</p></header>
<div class="grid">${items.map(card).join('')}</div>`;
  const first = items[0] && items[0].media[Object.keys(items[0].media)[0]][0].src;
  return shell(site, { ...a, activeCat: id, ogImage: first }, { title: `${label} | ${site.brand.name}`, desc: `${items.length} ${label.toLowerCase()} designs from ${site.brand.name}: views by metal, stone and gold weights.`, path: `/c/${id}/`, body });
}

export function writePages(PUB, site, products, assets) {
  for (const d of ['p', 'c']) rmSync(join(PUB, d), { recursive: true, force: true });
  const byCat = {};
  for (const p of products) (byCat[p.category] ||= []).push(p);
  for (const p of products) {
    const list = byCat[p.category], i = list.indexOf(p);
    const related = [];
    for (let k = 1; related.length < 8 && k < list.length; k++) related.push(list[(i + k) % list.length]);
    mkdirSync(join(PUB, 'p', p.key), { recursive: true });
    writeFileSync(join(PUB, 'p', p.key, 'index.html'), productPage(site, assets, p, related));
  }
  for (const [id, label] of site.catalog.tabs) {
    if (!byCat[id]) continue;
    mkdirSync(join(PUB, 'c', id), { recursive: true });
    writeFileSync(join(PUB, 'c', id, 'index.html'), categoryPage(site, assets, id, label, byCat[id]));
  }
  const base = site.seo?.domain ? site.seo.domain.replace(/\/$/, '') : '';
  const index = !!site.seo?.indexing && base;
  writeFileSync(join(PUB, 'robots.txt'), index ? `User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
  rmSync(join(PUB, 'sitemap.xml'), { force: true });
  if (index) writeFileSync(join(PUB, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
    '/', ...site.catalog.tabs.filter(([id]) => byCat[id]).map(([id]) => `/c/${id}/`), ...products.map(p => `/p/${encodeURIComponent(p.key)}/`),
  ].map(u => `<url><loc>${esc(base + u)}</loc></url>`).join('\n')}\n</urlset>\n`);
  return { products: products.length, collections: Object.keys(byCat).length, indexed: !!index };
}
