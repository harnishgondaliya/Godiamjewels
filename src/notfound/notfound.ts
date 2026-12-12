// @ts-nocheck  -- 404 page: a rotating funny line, a polishable diamond, and a style-number search.
declare const __SITE__: any;
const QUIPS: string[] = (__SITE__.notFound && __SITE__.notFound.quips) || [
  'We checked the jewelry box, behind the sofa and down the sink drain. No luck.',
  'Our appraiser examined this page under a loupe and found nothing. Not even a carat.',
  'Diamonds are forever. This page, sadly, was not.',
  'This link has fewer facets than a cubic zirconia: precisely none.',
  'Even our finest jeweler can’t set a stone that isn’t there.',
  'Like a single earring after a wedding, this page has gone missing.',
  'We’d engrave an apology, but there’s no page to engrave it on.',
  'This page has been sent out for resizing. It may be some time.',
];
const $ = (id: string) => document.getElementById(id)!;
let i = Math.floor(Math.random() * QUIPS.length);
const quip = $('quip'); quip.textContent = QUIPS[i];
const ring = $('ring');
ring.addEventListener('click', () => {
  if (typeof playing !== 'undefined' && playing) return;
  i = (i + 1 + Math.floor(Math.random() * (QUIPS.length - 1))) % QUIPS.length;
  quip.classList.add('fade'); ring.classList.add('polish');
  for (let k = 0; k < 14; k++) {                      // sparkle burst around the diamond
    const sp = document.createElement('span'); sp.className = 'spark';
    const ang = (Math.PI * 2 * k) / 14 + Math.random() * 0.4, dist = 60 + Math.random() * 70;
    sp.style.setProperty('--dx', Math.cos(ang) * dist + 'px'); sp.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
    sp.style.animationDelay = Math.random() * 0.12 + 's'; ring.appendChild(sp); setTimeout(() => sp.remove(), 1100);
  }
  setTimeout(() => { quip.textContent = QUIPS[i]; quip.classList.remove('fade'); }, 250);
  setTimeout(() => ring.classList.remove('polish'), 650);
});
$('find').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = ($('code') as HTMLInputElement).value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  location.href = '/' + (v ? '#' + encodeURIComponent(v) : '');
});


// ---------- "The Runaway Ring": a short cartoon played with the Web Animations API ----------
// The page's HTML is already the final scene, so without this script (or with reduced motion)
// visitors simply see the ring in place, the empty box and the shrugging jeweler.
const q = (sel: string) => document.querySelector(sel) as HTMLElement;
const stage = $('stage'), jw = $('jw'), box = $('box'), lid = $('lid'), paper = $('paper'), eyes = $('eyes');
const legL = q('.legL'), legR = q('.legR'), armL = q('.armL'), armR = q('.armR'), head = q('.head'), bang = q('.bang'), sweat = q('.sweat');
const digits = [...document.querySelectorAll('.digits > span')] as HTMLElement[];
const outro = ['.title', '.quip', '.actions', '.find', '.hint'].map(q);
let running: Animation[] = [], playing = false, token = 0;
const A = (el: Element, k: Keyframe[], o: KeyframeAnimationOptions) => { const a = el.animate(k, { fill: 'forwards', ...o }); running.push(a); return a; };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
function run(on: boolean, fast = false) {               // little running legs
  const d = fast ? 240 : 320;
  if (on) { A(legL, [{ transform: 'rotate(28deg)' }, { transform: 'rotate(-28deg)' }], { duration: d, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
            A(legR, [{ transform: 'rotate(-28deg)' }, { transform: 'rotate(28deg)' }], { duration: d, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); }
  else { A(legL, [{ transform: 'rotate(0)' }], { duration: 120 }); A(legR, [{ transform: 'rotate(0)' }], { duration: 120 }); }
}
async function scene() {
  const me = ++token; playing = true;
  running.forEach(a => a.cancel()); running = [];
  ring.classList.remove('idle'); document.documentElement.classList.add('scene-on');
  const R = ring.getBoundingClientRect(), B = box.getBoundingClientRect(), J = jw.getBoundingClientRect(), S = stage.getBoundingClientRect();
  const vw = document.documentElement.clientWidth, sc = 0.48;
  const rx = (x: number) => x - (R.left + R.width / 2), floorY = B.bottom - R.height * sc / 2 - (R.height * sc * 0.06) - (R.top + R.height / 2);
  const T = (x: number, y: number, r: number, s = sc) => ({ transform: `translate(${x}px,${y}px) rotate(${r}deg) scale(${s})` });
  const boxIn = T(rx(B.left + B.width / 2), (B.top + B.height * 0.62) - (R.top + R.height / 2), 0, 0.3);
  const offR = vw - R.left + R.width, offL = -(R.right + R.width), rollDeg = (dx: number) => dx / (Math.PI * R.width * sc) * 360;
  const jOffL = -(J.right + 20), jOffR = vw - J.left + 20;
  // set the stage
  A(ring, [{ ...boxIn, opacity: 0 }], { duration: 1 });
  A(jw, [{ transform: `translateX(${jOffL}px)` }], { duration: 1 });
  A(lid, [{ transform: 'rotate(0)' }], { duration: 1 });
  A(paper, [{ opacity: 0 }], { duration: 1 });
  [bang, sweat].forEach(e => A(e, [{ opacity: 0 }], { duration: 1 }));
  A(armL, [{ transform: 'rotate(0)' }], { duration: 1 }); A(armR, [{ transform: 'rotate(0)' }], { duration: 1 });
  outro.forEach(e => A(e, [{ opacity: 0, transform: 'translateY(14px)' }], { duration: 1 }));
  await wait(500); if (me !== token) return;
  // 1. the box wiggles, the lid pops, the ring springs up and looks around
  await A(box, [{ transform: 'rotate(0)' }, { transform: 'rotate(-7deg)' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(0)' }], { duration: 650, easing: 'ease-in-out' }).finished;
  A(lid, [{ transform: 'rotate(0)' }, { transform: 'rotate(-118deg)' }], { duration: 260, easing: 'cubic-bezier(.3,1.7,.6,1)' });
  const topY = (B.top - R.height * 0.42) - (R.top + R.height / 2), bx = rx(B.left + B.width / 2);
  await A(ring, [{ ...boxIn, opacity: 0 }, { ...T(bx, topY, -6, 0.5), opacity: 1, offset: 0.7 }, { ...T(bx, topY + 6, 0, 0.5), opacity: 1 }], { duration: 420, easing: 'ease-out' }).finished;
  await A(eyes, [{ transform: 'translateX(0)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 900 }).finished;
  if (me !== token) return;
  // 2. it hops down and makes a run for it, off to the right
  const landX = rx(B.right + R.width * sc * 0.6);
  await A(ring, [{ ...T(bx, topY + 6, 0, 0.5), opacity: 1 }, { ...T((bx + landX) / 2, topY - R.height * 0.18, 140, sc), opacity: 1 }, { ...T(landX, floorY, 260, sc), opacity: 1 }], { duration: 480, easing: 'ease-in' }).finished;
  const escape = A(ring, [{ ...T(landX, floorY, 260), opacity: 1 }, { ...T(offR, floorY, 260 + rollDeg(offR - landX)), opacity: 1 }], { duration: 950, easing: 'cubic-bezier(.5,0,.9,.6)' });
  await wait(250);
  // 3. the jeweler hurries in, peers into the empty box, and jumps
  run(true);
  await A(jw, [{ transform: `translateX(${jOffL}px)` }, { transform: 'translateX(0)' }], { duration: 950, easing: 'cubic-bezier(.3,.7,.5,1)' }).finished;
  run(false); await escape.finished; if (me !== token) return;
  await A(head, [{ transform: 'rotate(0)' }, { transform: 'rotate(18deg) translateX(4px)' }], { duration: 300, easing: 'ease-out' }).finished;
  await wait(380);
  A(head, [{ transform: 'rotate(18deg) translateX(4px)' }, { transform: 'rotate(0)' }], { duration: 160 });
  A(bang, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 160 });
  await A(jw, [{ transform: 'translateY(0)' }, { transform: 'translateY(-22%)', offset: 0.45 }, { transform: 'translateY(0)' }], { duration: 420, easing: 'ease-out' }).finished;
  // 4. a loose page flutters away while he gives chase
  A(paper, [
    { opacity: 0, transform: `translate(${S.width * 0.05}px,0) rotate(-20deg)` }, { opacity: 1, offset: 0.08 },
    { transform: `translate(${S.width * 0.3}px,${S.height * 0.25}px) rotate(25deg)`, offset: 0.35 },
    { transform: `translate(${S.width * 0.55}px,${S.height * 0.1}px) rotate(-15deg)`, offset: 0.62 },
    { opacity: 1, offset: 0.85 }, { opacity: 0, transform: `translate(${S.width * 0.95}px,${-S.height * 0.25}px) rotate(40deg)` }], { duration: 2300, easing: 'ease-in-out' });
  A(bang, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 250 });
  run(true, true);
  await A(jw, [{ transform: 'translateX(0)' }, { transform: `translateX(${jOffR}px)` }], { duration: 700, easing: 'ease-in' }).finished;
  if (me !== token) return;
  await wait(450);
  // 5. cartoon loop: the ring comes back round from the left and leaps into the 0
  const underX = 0;
  await A(ring, [{ ...T(offL, floorY, 0), opacity: 1 }, { ...T(underX - R.width * 0.35, floorY, rollDeg(underX - R.width * 0.35 - offL)), opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.2,.5,.5,1)' }).finished;
  await A(ring, [{ ...T(underX - R.width * 0.35, floorY, 0), opacity: 1 }, { ...T(-R.width * 0.12, -R.height * 0.45, -200, 0.8), opacity: 1, offset: 0.55 }, { ...T(0, 0, -360, 1), opacity: 1 }], { duration: 620, easing: 'ease-out' }).finished;
  A(ring, [T(0, 0, 0, 1), T(0, -R.height * 0.06, 0, 1.03), T(0, 0, 0, 1)], { duration: 300, easing: 'ease-out' });
  digits.forEach((d, i) => A(d, [{ transform: 'translateY(.04em) rotate(0)' }, { transform: `translate(${i ? .05 : -.05}em,.02em) rotate(${i ? 8 : -8}deg)`, offset: 0.35 }, { transform: 'translateY(.04em) rotate(0)' }], { duration: 650, easing: 'ease-out' }));
  // 6. the jeweler skids back in beside the empty box and shrugs
  run(true, true);
  await A(jw, [{ transform: `translateX(${jOffL}px)` }, { transform: 'translateX(14px) rotate(8deg)', offset: 0.82 }, { transform: 'translateX(0) rotate(0)' }], { duration: 1050, easing: 'ease-out' }).finished;
  run(false); if (me !== token) return;
  A(armL, [{ transform: 'rotate(0)' }, { transform: 'rotate(118deg)' }], { duration: 320, easing: 'cubic-bezier(.3,1.6,.6,1)' });
  A(armR, [{ transform: 'rotate(0)' }, { transform: 'rotate(-118deg)' }], { duration: 320, easing: 'cubic-bezier(.3,1.6,.6,1)' });
  A(head, [{ transform: 'rotate(0)' }, { transform: 'rotate(-8deg)' }], { duration: 320 });
  A(sweat, [{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 300, delay: 150 });
  outro.forEach((e, i) => A(e, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: 200 + i * 140, easing: 'ease-out' }));
  await wait(400);
  ring.classList.add('idle'); playing = false;
}
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { scene(); } else { ring.classList.add('idle'); }
$('replay').addEventListener('click', () => scene());
