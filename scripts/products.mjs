// One clean product list, built from the catalog's source data files.
//
// Every product gets the same shape, whatever file it came from:
//   { key, style, category, categoryLabel, name, metals, options, media, weights, stones, video }
// - key:      the catalog's id for the piece (also its page URL /p/<key>/ and the catalog link /#<key>)
// - media:    { <metal>: [ { src, n, v } ] }  n/v set when the image is a strip of n views and this is view v
// - weights:  grams per karat (k10, k14, k18, k22, k24), silver (ag), diamond carats (dw), gross
//
// This is the single list the product pages, sitemap and (next) the Google Drive sync and
// product database are built from. Adding a product source means adding one mapper below.

const METALS = ['yellow', 'white', 'rose', 'silver'];
const sortMetals = ms => METALS.filter(m => ms.includes(m));
const num = v => (v === null || v === undefined || v === '' || isNaN(+v) ? null : +v);

function weightsFor(key, W, extra) {
  const w = W[key] || W[key + '#0'] || null;
  const out = {};
  if (w) for (const k of ['k10', 'k14', 'k18', 'k22', 'k24', 'ag', 'dw', 'gross']) if (num(w[k]) !== null) out[k] = num(w[k]);
  if (extra) for (const [k, v] of Object.entries(extra)) if (out[k] === undefined && num(v) !== null) out[k] = num(v);
  return Object.keys(out).length ? out : null;
}

function fromSpec(spec) {
  const stones = [], gold = {};
  for (const [kind, a, b] of spec || []) {
    if (kind === 'st' && num(b)) stones.push({ type: a || 'Diamond', ct: num(b) });
    if (kind === 'au' && /^\d+K$/i.test(a || '') && num(b)) gold['k' + a.slice(0, -1)] = num(b);
  }
  return { stones, gold };
}

export function buildProducts(D, site) {
  const label = Object.fromEntries(site.catalog.tabs.map(([id, l]) => [id, l]));
  const W = D.weights || {};
  const out = [];
  const push = p => { if (label[p.category]) out.push({ ...p, categoryLabel: label[p.category], name: `${p.style} ${singular(label[p.category])}` }); };

  // Studio rings with 4 views per metal (image strips) and optional 360° videos
  for (const r of D.rings || []) {
    const metals = sortMetals(Object.keys(r.sk));
    const media = {}, video = {};
    for (const m of metals) {
      media[m] = [0, 1, 2, 3].map(v => ({ src: '/' + r.sk[m], n: 4, v }));
      if ((r.metals[m]?.spins || []).includes('main')) video[m] = `/video/${encodeURIComponent(r.code)}-${m}.mp4`;
    }
    const key = r.code.toLowerCase();
    push({ key, style: r.code, category: 'rings', metals, options: [], media, video, weights: weightsFor(key, W), stones: stoneFromW(key, W) });
  }

  // Designer pieces: several views per image strip, sometimes several options (e.g. carat sizes)
  for (const d of D.designer || []) {
    const key = 's-' + d.slug, o0 = d.opts[0], n = d.views.length;
    const metals = sortMetals(Object.keys(o0.metals));
    const media = {};
    for (const m of metals) media[m] = d.views.map((_, v) => ({ src: '/' + o0.metals[m], n, v }));
    const options = d.opts.length > 1 ? d.opts.map(o => ({ label: o.label, style: o.code })) : [];
    push({ key, style: d.code, category: d.tab, metals, options, media, video: {}, weights: weightsFor(key, W), stones: stoneFromW(key, W) });
  }

  // Pendants and bracelets photographed once per metal
  for (const p of D.more?.pendants || []) {
    const key = p.code.toLowerCase(), metals = sortMetals(p.metals);
    const media = Object.fromEntries(metals.map(m => [m, [{ src: `/images/pnd/${encodeURIComponent(p.code)}-${m}.webp` }]]));
    const extra = { k10: p.weights?.['10K'], k14: p.weights?.['14K'], k18: p.weights?.['18K'], dw: p.weights?.DW };
    push({ key, style: p.code, category: 'pendants', metals, options: [], media, video: {}, weights: weightsFor(key, W, extra), stones: stoneFromW(key, W, extra.dw) });
  }
  for (const p of D.more?.bracelets || []) {
    const metals = sortMetals(p.metals);
    const media = Object.fromEntries(metals.map(m => [m, [{ src: `/images/brc/${encodeURIComponent(p.slug)}-${m}.webp` }]]));
    push({ key: p.slug, style: p.code, category: 'bracelets', metals, options: [], media, video: {}, weights: weightsFor(p.slug, W), stones: stoneFromW(p.slug, W) });
  }

  // Catalog-page pieces: one photo in one metal, with stone and gold weights from the spec sheet
  for (const cat of ['fancy', 'earrings', 'tanmaniya', 'chainbracelets', 'combo']) {
    for (const p of D.more2?.[cat] || []) {
      const { stones, gold } = fromSpec(p.spec);
      const metals = p.metal ? [p.metal] : [];
      const media = { [p.metal || 'any']: [{ src: '/' + p.img }] };   // 'any': metal not recorded
      push({ key: p.slug, style: p.code, category: cat, metals, options: [], media, video: {}, weights: weightsFor(p.slug, W, gold), stones });
    }
  }
  for (const p of D.more2?.everyday || []) {
    const metals = sortMetals(p.metals);
    const media = Object.fromEntries(metals.map(m => [m, [{ src: '/' + p.img[m] }]]));
    push({ key: p.slug, style: p.code, category: 'everyday', metals, options: [], media, video: {}, weights: weightsFor(p.slug, W), stones: [] });
  }

  // Phone photos of necklaces and bracelets
  for (const cat of ['necklaces', 'bracelets']) {
    for (const p of D.photos?.[cat] || []) {
      const metals = p.metal ? [p.metal] : [];
      const media = { [p.metal || 'any']: [{ src: '/images/' + p.file }] };
      push({ key: p.slug, style: p.code, category: cat, metals, options: [], media, video: {}, weights: weightsFor(p.slug, W), stones: [] });
    }
  }

  // keys must be unique: they are page URLs
  const seen = new Set();
  for (const p of out) { if (seen.has(p.key)) throw new Error(`duplicate product key ${p.key}`); seen.add(p.key); }
  return out;
}

function stoneFromW(key, W, fallback) {
  const w = W[key] || W[key + '#0'];
  const ct = num(w?.dw) ?? num(fallback);
  return ct ? [{ type: 'Diamond', ct }] : [];
}

function singular(l) {
  if (/earrings$/i.test(l)) return l;                 // a pair: "Earrings"
  if (/^everyday$/i.test(l)) return 'Everyday piece';
  return l.replace(/s$/, '');
}
