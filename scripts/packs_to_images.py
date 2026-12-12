#!/usr/bin/env python3
"""One-time migration: turn the base64 image packs (packs/*.txt) into real webp files.

Every [pack, offset, length] reference in the catalog data becomes a path such as
"img/3f2a9c1b7d4e.webp" (name = first 12 hex of the file's SHA-256, so identical images
are stored once and every file can be cached forever). Writes the converted data to data/.
"""
import base64, hashlib, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACKS, OUT_IMG, OUT_DATA = (os.path.join(ROOT, p) for p in ('packs', 'public/img', 'data'))
_cache, written = {}, {}

def pack(pid):
    if pid not in _cache:
        path = os.path.join(PACKS, pid + '.txt')
        _cache[pid] = open(path).read() if os.path.exists(path) else None
    return _cache[pid]

def to_file(ref):
    pid, off, ln = ref
    text = pack(pid)
    if text is None:
        return None                       # pack not deployed (removed collections)
    raw = base64.b64decode(text[off:off + ln])
    if raw[:4] != b'RIFF' or raw[8:12] != b'WEBP':
        sys.exit(f'not a webp: {ref}')
    name = hashlib.sha256(raw).hexdigest()[:12] + '.webp'
    if name not in written:
        with open(os.path.join(OUT_IMG, name), 'wb') as f:
            f.write(raw)
        written[name] = len(raw)
    return 'img/' + name

def load(n): return json.load(open(os.path.join(ROOT, n)))
def save(n, obj):
    with open(os.path.join(OUT_DATA, n), 'w') as f:
        json.dump(obj, f, separators=(',', ':'), ensure_ascii=False)

# studio designs: each option's metal -> strip image
dz = load('designer.json')
for d in dz:
    for o in d['opts']:
        o['metals'] = {m: to_file(r) for m, r in o['metals'].items()}
save('designer.json', dz)

# CR / NV-RG rings: sk = strip per metal
rg = load('rings.json')
for r in rg:
    r['sk'] = {m: to_file(ref) for m, ref in r['sk'].items()}
save('rings.json', rg)

# lookbook collections (single image, or one per finish for Everyday)
m2 = load('more2.json')
kept = {}
RETIRED = {'mens', 'necklaces'}      # removed Dec 1 as too blurry; not published
for tab, items in m2.items():
    if tab in RETIRED: continue
    out = []
    for p in items:
        if isinstance(p['pk'], dict):
            p['img'] = {m: to_file(r) for m, r in p['pk'].items()}
            ok = all(p['img'].values())
        else:
            p['img'] = to_file(p['pk']); ok = bool(p['img'])
        del p['pk']
        if ok: out.append(p)
    if out: kept[tab] = out
save('more2.json', kept)

for n in ('more.json', 'photos.json', 'weights.json'):
    save(n, load(n))

total = sum(written.values())
print(f'{len(written)} images, {total/1e6:.1f} MB; tabs kept: {", ".join(f"{k} {len(v)}" for k, v in kept.items())}')
