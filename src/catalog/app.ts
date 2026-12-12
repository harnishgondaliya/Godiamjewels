// @ts-nocheck  -- catalog front end. Built by scripts/build.mjs (esbuild + obfuscation); the store's
// settings (tenants/<store>/site.json) and the hashed data-file paths are injected at build time.
declare const __SITE__: any, __DATA__: Record<string, string>;
const SITE = __SITE__, FEAT = SITE.features;
{
const METALS=[['white','White gold'],['yellow','Yellow gold'],['rose','Rose gold'],['silver','Silver']];
const SPIN={main:'Spin',gallery2:'Side spin',gallery3:'Front spin',rollover:'Top spin'};
const CATS=SITE.catalog.tabs;
const KIND={rings:'Ring',engagement:'Engagement ring',stackable:'Stackable ring',initials:'Initial ring',fancy:'Ring',mens:"Men's ring",pendants:'Pendant',tanmaniya:'Tanmaniya pendant',necklaces:'Necklace',earrings:'Earrings',bracelets:'Bracelet',chainbracelets:'Chain bracelet',combo:'Combo set piece',everyday:'Everyday piece'};
const WORD={rings:['ring','rings'],engagement:['style','styles'],stackable:['ring','rings'],initials:['ring','rings'],fancy:['ring','rings'],mens:['ring','rings'],pendants:['pendant','pendants'],tanmaniya:['tanmaniya','tanmaniyas'],necklaces:['necklace','necklaces'],earrings:['pair','pairs'],bracelets:['bracelet','bracelets'],chainbracelets:['bracelet','bracelets'],combo:['piece','pieces'],everyday:['piece','pieces']};
// view names for render strips, by tab
const VL={main:'Angle',gallery2:'Side',gallery3:'Front',gallery:'Side',rollover:'Top',angle:'Angle',side:'Side',top:'Top',view4:'Back'};
const VLT={pendants:{main:'Front',gallery:'Side',rollover:'Angle'},earrings:{main:'Front',gallery2:'Side',gallery3:'Angle',rollover:'Back'},bracelets:{gallery2:'Top',rollover:'Close-up',main:'Side',gallery3:'Angle'}};
const vlab=(c,k)=>(VLT[c]&&VLT[c][k])||VL[k]||k;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const grid=$('grid'),view=$('view');
let all={},cat=SITE.catalog.defaultTab||CATS[0][0],metal='white',mf='all',series='all',q='',list=[],cur=-1,curView=0;
CATS.forEach(([k])=>all[k]=[]);
try{const m=localStorage.getItem('rc-metal');if(METALS.some(x=>x[0]===m))metal=m}catch(e){}
const mname=k=>{const x=METALS.find(x=>x[0]===k);return x?x[1]:''};
const ename=k=>k==='white'?'White finish':'Rose finish';
const nm=k=>cat==='everyday'?ename(k):mname(k);
const O=r=>r.opts?r.opts[r._o||0]:null;
const mets=r=>r.mode==='strip'?O(r).metals:r.metals;
const has=(r,m)=>!!mets(r)[m];
const pick=(r,m)=>has(r,m)?m:(has(r,'white')?'white':Object.keys(mets(r))[0]);
const avail=r=>METALS.map(x=>x[0]).filter(k=>has(r,k));
const isS=r=>r.mode==='single';
const filt=()=>all[cat].some(isS);
const dm=r=>pick(r,filt()&&mf!=='all'?mf:metal);
// images are plain, content-hashed webp files: the browser lazy-loads and caches them
const fill=img=>{};
const watch=root=>{};
const srcAttr=(r,m)=>`src="${r.ref?r.ref(m):r.img(m)}" loading="lazy" decoding="async"`;
const sref=(r,m)=>O(r).metals[m].ref;
const hov=r=>{const i=r.views.indexOf('rollover');return i>0?i:Math.min(1,r.views.length-1)};
const stripImg=(r,m,v,cls='strip')=>`<img class="${cls}" style="--n:${r.views.length};--v:${v};--h:${hov(r)}" alt="" data-ref="${sref(r,m)}" src="${sref(r,m)}" loading="lazy" decoding="async" draggable="false">`;
function cardImg(r,m){return r.mode==='strip'?stripImg(r,m,0):`<img class="single${r.photo?' photo':''}" alt="" draggable="false" ${srcAttr(r,m)}>`}
const btn=(k,n,on,dis,cls='')=>`<button type="button" class="mbtn ${cls}" data-m="${k}" aria-label="${n}" title="${n}" aria-pressed="${on}" ${dis?'disabled':''}>${k==='all'?'':`<i class="dot ${k}"></i>`}<span>${n}</span></button>`;
const tabMetals=()=>METALS.filter(([k])=>all[cat].some(r=>isS(r)?r.metal===k:has(r,k)));
function metalBar(){
  const present=tabMetals();if(!present.length)return '';
  if(filt())return btn('all','All metals',mf==='all',false,'all')+present.map(([k,n])=>btn(k,n,mf===k,false)).join('');
  return present.map(([k])=>btn(k,nm(k),k===metal,false)).join('');
}
const codes=r=>(r.opts?r.opts.map(o=>o.code).join(' '):r.code).toLowerCase().replace(/[^a-z0-9 ]/g,'');
function render(){
  $('cats').innerHTML=CATS.map(([k,n])=>`<button type="button" role="tab" data-c="${k}" aria-selected="${k===cat}">${n}<small>${all[k].length}</small></button>`).join('');
  const sel=$('cats').querySelector('[aria-selected=true]');sel&&sel.scrollIntoView({block:'nearest',inline:'nearest'});catArrows();
  const mb=metalBar();$('metals').innerHTML=mb;$('metals').hidden=!mb;
  $('series').hidden=cat!=='rings'||!(SITE.catalog.ringSeries||[]).length;
  const F=filt();
  list=all[cat].filter(r=>(cat!=='rings'||series==='all'||r.code.startsWith(series))
    &&(!F||mf==='all'||(isS(r)?r.metal===mf:has(r,mf)))
    &&(!q||codes(r).replace(/ /g,'|').split('|').some(c=>c.includes(q))));
  grid.innerHTML=list.map((r,i)=>{
    if(isS(r))return `<button type="button" class="card" data-i="${i}" aria-label="${esc(r.code)}${r.metal?', '+esc(mname(r.metal)):''}"><div class="plate">${cardImg(r)}</div><div class="meta"><span class="code">${esc(r.code)}</span><span class="avail">${r.metal?`<i class="${r.metal}" title="${mname(r.metal)}"></i>`:''}</span></div>${cardPrice(r)}</button>`;
    const m=dm(r),want=F&&mf!=='all'?mf:metal,n=r.opts&&r.opts.length>1?r.opts.length:0;
    return `<button type="button" class="card" data-i="${i}" aria-label="${esc(r.code)}, ${esc(nm(m))}"><div class="plate">${cardImg(r,m)}${m!==want?`<span class="note">Shown in ${esc(nm(m).toLowerCase())}</span>`:n?`<span class="note">${n} options</span>`:''}</div><div class="meta"><span class="code">${esc(r.code)}</span><span class="avail">${avail(r).map(k=>`<i class="${k}" title="${nm(k)}"></i>`).join('')}</span></div>${cardPrice(r)}</button>`}).join('');
  $('empty').hidden=list.length>0;watch(grid);
  const w=WORD[cat];$('count').textContent=`${list.length} ${list.length===1?w[0]:w[1]}`;
}
function stage(){
  const r=list[cur],st=$('stage');
  st.classList.toggle('small',r.mode!=='strip');
  if(r.mode!=='strip'){const m=isS(r)?r.metal:pick(r,metal);st.innerHTML=`<img class="single${r.photo?' photo':''}" alt="${esc(r.code)}${m?' in '+esc(nm(m).toLowerCase()):''}" ${srcAttr(r,m)}>`;st.querySelectorAll('img[data-ref]').forEach(fill);$('thumbs').innerHTML='';return}
  const m=dm(r),o=O(r),spins=o.metals[m].spins||[],code=o.code;
  if(typeof curView==='string'&&spins.includes(curView)){
    const sv=curView,src=sv==='main'?`video/${encodeURIComponent(code)}-${m}.mp4`:`video/${encodeURIComponent(code)}-${m}-${sv}.mp4`;
    st.innerHTML=`<video src="${src}" autoplay muted loop playsinline></video>`;st.querySelector('video').play().catch(()=>{})}
  else{if(typeof curView==='string')curView=0;const ex=st.querySelector('img.strip'),ref=sref(r,m);
    if(ex&&ex.dataset.ref===ref){ex.style.setProperty('--v',curView)}
    else{st.innerHTML=stripImg(r,m,curView);fill(st.querySelector('img'))}
    st.querySelector('img').alt=`${code} ${vlab(r.cat,r.views[curView])} view`}
  $('thumbs').innerHTML=r.views.map((k,i)=>`<button type="button" class="thumb" data-v="${i}" aria-pressed="${curView===i}"><span class="t">${stripImg(r,m,i)}</span>${esc(vlab(r.cat,k))}</button>`).join('')
   +(spins.length?spins.map(s=>`<button type="button" class="thumb" data-v="${s}" aria-pressed="${curView===s}"><span class="t">360°</span>${SPIN[s]}</button>`).join(''):'');
  $('thumbs').querySelectorAll('img[data-ref]').forEach(fill);
}
const cell=v=>v?esc(v):'<span class="na">–</span>';
let WT={},PR={rates:{},fx:{}},CUR='USD',CUR_PICKED=false;// a visitor's own choice wins over the country default
try{const c=localStorage.getItem('rc-cur');if(['USD','INR','GBP'].includes(c)){CUR=c;CUR_PICKED=true}}catch(e){}
const KN={k10:'10K',k14:'14K',k18:'18K',k22:'22K',k24:'24K'},KARATS=(SITE.pricing.sellKarats||SITE.pricing.karats).map(k=>[k,KN[k]]),WR=SITE.pricing.weightRatios,R22=WR.k22,R24=WR.k24;
const kw=w=>w.k14==null?{}:{k10:w.k10,k14:w.k14,k18:w.k18,k22:w.k14*R22,k24:w.k14*R24};
const fxr=c=>c==='USD'?1:((PR.fx||{})[c]||null);
const ccy=()=>fxr(CUR)?CUR:'USD';
const LOC={USD:'en-US',INR:'en-IN',GBP:'en-GB'},SYM={USD:'$',INR:'₹',GBP:'£'};
const fmtMoney=(usd,dec=0)=>{if(usd==null)return '';const c=ccy(),v=usd*fxr(c);return new Intl.NumberFormat(LOC[c],{style:'currency',currency:c,minimumFractionDigits:dec,maximumFractionDigits:dec}).format(v)};
const hasRates=()=>Object.keys(PR.rates||{}).length>0;
const wkey=r=>r.slug+(r.opts&&r.opts.length>1?'#'+(r._o||0):'');
// pieces whose metal price comes to less than belowUsd get addUsd added (e.g. $4 -> $34); per piece, in USD before currency conversion
const SPS=SITE.pricing.smallPieceSurcharge;const adj=v=>v!=null&&SPS&&v<SPS.belowUsd?v+SPS.addUsd:v;
// a price the store set by hand for this piece and karat (Sales portal > Product prices) wins
const own=(key,k)=>{const p=PR.products&&PR.products[key];return p&&p[k]>0?p[k]:null};
function cardPrice(r){if(!hasRates())return '';const w=WT[wkey(r)];if(!w)return '';
  if(w.k14!=null&&PR.rates.k14)return `<span class="price">14K ≈ ${fmtMoney(own(wkey(r),'k14')??adj(w.k14*PR.rates.k14))}</span>`;
  if(w.k14==null&&w.ag!=null&&PR.rates.ag)return `<span class="price">Silver ≈ ${fmtMoney(own(wkey(r),'ag')??adj(w.ag*PR.rates.ag))}</span>`;
  return ''}
function ratesLine(){// the spot and per-gram rates are for the pricing portal only; customers get the currency switch
  $('rates').hidden=true;
  const cb=$('curr');cb.hidden=!hasRates()||!Object.keys(PR.fx||{}).length;
  cb.querySelectorAll('button').forEach(b=>{b.hidden=!fxr(b.dataset.cur);b.setAttribute('aria-pressed',b.dataset.cur===ccy())})}
const gfmt=v=>v==null?'<span class="na">–</span>':(+v).toFixed(2)+' g';
function weights(r){
  if(!FEAT.weights)return '';
  const w=WT[wkey(r)];
  if(w){const ap=w.src!=='p',a=ap?'≈ ':'';const v=selVals(r);let h='<div class="wt"><h3>Weights</h3>';
    if(v)h+=`<p>Metal weight (<span data-kn>${v.name}</span>): <span id="vmw">${a}${gfmt(v.g)}</span></p>`;
    if(w.dw)h+=`<p>Diamond weight: ${a}${(+w.dw).toFixed(2)} ct</p>`;
    if(w.oc)h+=`<p>Other stones: ${a}${(+w.oc).toFixed(2)} ct</p>`;
    h+=`<p>Gross weight${v?` (<span data-kn>${v.name}</span>)`:''}: <span id="vgw">${a}${gfmt(v?v.gross:w.gross)}</span></p>`;
    if(!FEAT.cart&&v&&v.price!=null)h+=`<p class="bprice">Price (<span data-kn>${v.name}</span>): <b id="bprice">≈ ${fmtMoney(v.price)}</b></p>`;
    h+=`<p class="na">${ap?'≈ approximate. ':''}Weights, and so prices, are subject to change with metal karat and product size: a smaller ring or bracelet uses less metal than a larger one.</p>`;
    return h+'</div>'}
  if(r.weights){const w=r.weights;
    return `<div class="wt"><h3>Weights</h3><table><thead><tr><th>Karat</th><th>10K</th><th>14K</th><th>18K</th></tr></thead><tbody><tr><td>Gold weight</td><td>${cell(w['10K'])}</td><td>${cell(w['14K'])}</td><td>${cell(w['18K'])}</td></tr></tbody></table><p>Diamond weight (DW): ${cell(w.DW)}</p></div>`}
  if(!r.spec||!r.spec.length)return '';
  const au=r.spec.filter(x=>x[0]==='au'),st=r.spec.filter(x=>x[0]==='st'),ag=r.spec.filter(x=>x[0]==='ag');
  let h='<div class="wt"><h3>Weights</h3><table><thead><tr><th>Item</th><th>Weight</th></tr></thead><tbody>';
  au.forEach(x=>h+=`<tr><td>Gold${x[1]?' '+esc(x[1]):''}</td><td>${x[2]?esc(x[2])+' g':cell(null)}</td></tr>`);
  ag.forEach(x=>h+=`<tr><td>Silver</td><td>${x[2]?esc(x[2])+' g':cell(null)}</td></tr>`);
  st.forEach(x=>h+=`<tr><td>${esc(x[1])}</td><td>${x[2]?esc(x[2])+' ct':cell(null)}</td></tr>`);
  h+='</tbody></table>';
  if(r.set)h+=`<p>Sold as a set with earrings ${esc(r.set.code)}: ${r.set.spec.map(x=>x[0]==='au'?`${esc(x[2])} g ${esc(x[1])} gold`:`${esc(x[2])} ct diamonds`).join(', ')}.</p>`;
  return h+'</div>';
}
const list3=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
function open(i,push=true){
  if(i<0||i>=list.length)return;cur=i;const r=list[i];
  const code=r.opts?O(r).code:r.code;
  $('vcode').textContent=code;$('vbig').textContent=code;
  $('vlabel').textContent=r.cat==='bracelets'&&!r.studio?'Bracelet':'Style number';
  const kind=KIND[r.cat];
  const oh=$('voh'),ob=$('vopts');
  if(r.opts&&r.opts.length>1){oh.hidden=false;ob.hidden=false;ob.innerHTML=r.opts.map((o,k)=>`<button type="button" class="mbtn" data-o="${k}" aria-pressed="${k===(r._o||0)}"><span>${esc(o.label)}</span></button>`).join('')}else{oh.hidden=true;ob.hidden=true;ob.innerHTML=''}
  if(isS(r)){
    $('vline').textContent=r.metal?`Shown in ${mname(r.metal).toLowerCase()}.`:'';
    $('vmh').hidden=true;$('vmetals').innerHTML='';
    $('vdl').innerHTML=`<dt>Type</dt><dd>${esc(kind)}</dd>`+(r.metal?`<dt>Shown in</dt><dd>${esc(mname(r.metal))}</dd>`:'');
  }else{
    const m=dm(r),av=avail(r);$('vmh').hidden=false;
    $('vmh').textContent=r.cat==='everyday'?'Finish':'Metal';
    $('vline').textContent=r.cat==='everyday'?(av.length===2?'Available in both finishes.':`Shown in ${nm(av[0]).toLowerCase()} only.`):`Available in ${list3(av.map(a=>mname(a).toLowerCase()))}.`;
    const bar=r.cat==='everyday'?METALS.filter(x=>x[0]==='white'||x[0]==='rose'):METALS.filter(([k])=>k!=='silver'||r.mode==='strip');
    $('vmetals').innerHTML=bar.map(([k])=>btn(k,nm(k),k===m,!av.includes(k))).join('');
    const o=O(r),spins=o?(o.metals[m].spins||[]).length:0;
    $('vdl').innerHTML=`<dt>Type</dt><dd>${kind}${r.cat==='rings'&&r.code.match(/^(CR|NV)/)?`, ${r.code.startsWith('CR')?'CR':'NV-RG'} series`:''}</dd>`
      +(r.opts&&r.opts.length>1?`<dt>Option</dt><dd>${esc(o.label)} (${r.opts.length} options)</dd>`:'')
      +`<dt>Shown in</dt><dd>${esc(nm(m))}</dd>`
      +(r.mode==='strip'?`<dt>Views</dt><dd>${esc(r.views.map(v=>vlab(r.cat,v)).join(', '))}${spins?`, ${spins>1?spins+' spins':'360° spin'}`:''}</dd>`:'');
  }
  $('vwt').innerHTML=weights(r);$('vbuy').innerHTML=FEAT.cart?buyBox(r):'';
  stage();view.classList.add('open');document.body.style.overflow='hidden';
  if(push&&location.hash!=='#'+r.slug)location.hash=r.slug;
  $('close').focus({preventScroll:true});
}
function close(){view.classList.remove('open');document.body.style.overflow='';$('stage').innerHTML='';if(location.hash)history.replaceState(null,'',location.pathname+location.search);const c=grid.querySelector(`[data-i="${cur}"]`);c&&c.focus({preventScroll:true})}
const step=d=>{if(!list.length)return;curView=0;open((cur+d+list.length)%list.length)};
function setCat(c){cat=c;series='all';q='';mf='all';$('q').value='';document.querySelectorAll('#series button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.s==='all'));if(c==='everyday'&&metal==='yellow')metal='white';render();window.scrollTo({top:0})}
function fromHash(){const h=location.hash.slice(1).toLowerCase();if(!h){if(view.classList.contains('open'))close();return}
  let i=list.findIndex(r=>r.slug===h);
  if(i<0){const c=CATS.map(x=>x[0]).find(k=>all[k].some(r=>r.slug===h));if(!c)return;setCat(c);i=list.findIndex(r=>r.slug===h)}
  if(i>=0&&(i!==cur||!view.classList.contains('open'))){curView=0;open(i,false)}}
const saveM=()=>{try{localStorage.setItem('rc-metal',metal)}catch(_){}};
function catArrows(){const c=$('cats'),max=c.scrollWidth-c.clientWidth;$('catl').hidden=c.scrollLeft<=2;$('catr').hidden=c.scrollLeft>=max-2}
const catBy=d=>{const c=$('cats');c.scrollBy({left:d*Math.max(160,c.clientWidth*.7)})};
$('catl').addEventListener('click',()=>catBy(-1));$('catr').addEventListener('click',()=>catBy(1));
$('cats').addEventListener('scroll',catArrows,{passive:true});window.addEventListener('resize',catArrows);
if('ResizeObserver' in window)new ResizeObserver(catArrows).observe($('cats'));
document.fonts&&document.fonts.ready.then(catArrows);
$('cats').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(b&&b.dataset.c!==cat)setCat(b.dataset.c)});
$('metals').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(!b)return;if(filt()){mf=b.dataset.m}else{metal=b.dataset.m;saveM()}render()});
$('vmetals').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(!b||b.disabled)return;const r=list[cur];metal=b.dataset.m;if(filt()&&mf!=='all')mf=metal;saveM();render();const j=list.indexOf(r);if(j>=0)open(j,false)});
$('vopts').addEventListener('click',e=>{const b=e.target.closest('[data-o]');if(!b)return;const r=list[cur];r._o=+b.dataset.o;render();const j=list.indexOf(r);if(j>=0)open(j,false)});
$('series').addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(!b)return;series=b.dataset.s;document.querySelectorAll('#series button').forEach(x=>x.setAttribute('aria-pressed',x===b));render()});
$('curr').addEventListener('click',e=>{const b=e.target.closest('[data-cur]');if(!b)return;CUR=b.dataset.cur;try{localStorage.setItem('rc-cur',CUR)}catch(_){}ratesLine();render();if(view.classList.contains('open')&&list[cur]){$('vwt').innerHTML=weights(list[cur]);buyEst()}if(!$('cart').hidden)renderCart()});
$('q').addEventListener('input',e=>{q=e.target.value.toLowerCase().replace(/[^a-z0-9]/g,'');render()});
grid.addEventListener('click',e=>{const c=e.target.closest('.card');if(c){curView=0;open(+c.dataset.i)}});
$('thumbs').addEventListener('click',e=>{const t=e.target.closest('[data-v]');if(!t||t.disabled)return;const v=t.dataset.v;curView=/^\d+$/.test(v)?+v:v;stage()});
/* ---- cart ---- */
let CART=[];try{CART=JSON.parse(localStorage.getItem('rc-cart')||'[]');if(!Array.isArray(CART))CART=[]}catch(e){CART=[]}
const saveCart=()=>{try{localStorage.setItem('rc-cart',JSON.stringify(CART))}catch(e){}cartBadge()};
const RING_CATS=new Set(['rings','engagement','stackable','initials','fancy','mens']);
const RS=SITE.orders.ringSizes,SIZES=[];for(let x=RS.from;x<=RS.to+1e-9;x+=RS.step)SIZES.push(String(+x.toFixed(2)));
let buyK='k14',cartView='list',lastOrder=null;
const bySlug=sl=>{for(const k in all){const r=all[k].find(x=>x.slug===sl);if(r)return r}return null};
const colorOf=r=>isS(r)?r.metal:dm(r);
function karatChoices(r){const w0=WT[wkey(r)];if(!w0)return [];const w=SITE.pricing.silver?w0:{...w0,ag:null};const col=colorOf(r);
  if(r.cat==='everyday'||col==='silver')return w.ag!=null?[['ag','Silver 925']]:[];
  return w.k14!=null?KARATS.map(([k,n])=>[k,n+' gold']):(w.ag!=null?[['ag','Silver 925']]:[])}
function unitPrice(sl,optIdx,k){const r=bySlug(sl);if(!r)return null;const key=sl+(r.opts&&r.opts.length>1?'#'+(optIdx||0):'');const w=WT[key];const o=own(key,k);if(o!=null&&w)return o;if(!w||!PR.rates||!PR.rates[k])return null;
  const g=k==='ag'?w.ag:kw(w)[k];return g!=null?adj(g*PR.rates[k]):null}
let buySlug=null;
function selK(r){// the karat the visitor has picked for this piece (14K by default)
  if(r.slug!==buySlug){buySlug=r.slug;buyK='k14'}
  const ch=karatChoices(r);if(!ch.some(x=>x[0]===buyK))buyK=(ch.find(x=>x[0]==='k14')||ch[0]||[null])[0];
  if(!buyK){const w=WT[wkey(r)];buyK=w&&w.k14!=null?'k14':(w&&w.ag!=null?'ag':null)}
  return buyK}
function selVals(r){const w=WT[wkey(r)],k=selK(r);if(!w||!k)return null;
  const g=k==='ag'?w.ag:kw(w)[k];if(g==null)return null;
  const base=w.k14!=null?w.k14:w.ag,gross=w.gross!=null&&base!=null?w.gross-base+g:null;
  return {k,name:k==='ag'?'Silver 925':KN[k]+' gold',g,gross,price:unitPrice(r.slug,r._o||0,k)}}
function selShow(){const r=list[cur];if(!r)return;const v=selVals(r);if(!v)return;const ap=(WT[wkey(r)]||{}).src!=='p'?'≈ ':'';
  document.querySelectorAll('#view [data-kn]').forEach(e=>e.textContent=v.name);
  const mw=$('vmw'),gw=$('vgw'),bp=$('bprice');
  if(mw)mw.textContent=ap+(+v.g).toFixed(2)+' g';if(gw&&v.gross!=null)gw.textContent=ap+(+v.gross).toFixed(2)+' g';
  if(bp)bp.textContent=v.price!=null?'≈ '+fmtMoney(v.price):'–'}
function buyBox(r){
  const ch=karatChoices(r);selK(r);const v=selVals(r);
  const ring=RING_CATS.has(r.cat);
  return `<div class="buy"><h3>Add to cart</h3>
  ${ch.length>1?`<div class="opts" id="bk" role="group" aria-label="Karat">${ch.map(([k,n])=>`<button type="button" class="mbtn" data-k="${k}" aria-pressed="${k===buyK}"><span>${n}</span></button>`).join('')}</div>`:ch.length===1?`<p style="margin:0 0 12px">Metal: ${ch[0][1]}</p>`:''}
  ${v&&v.price!=null?`<p class="bprice">Price (<span data-kn>${v.name}</span>): <b id="bprice">≈ ${fmtMoney(v.price)}</b></p>`:''}
  <div class="row2">${ring?`<label>${esc(RS.label)}<select id="bsize"><option value="">Not sure yet</option>${SIZES.map(z=>`<option>${z}</option>`).join('')}</select></label>`:''}
  <label>Quantity<input id="bqty" type="number" min="1" max="20" value="1" inputmode="numeric" style="width:90px"></label></div>
  <label style="margin-bottom:14px">Customization or notes (optional)<textarea id="bnote" class="bnote" maxlength="500" placeholder="Engraving, stone choice, length…"></textarea></label>
  <div class="buyrow"><button type="button" class="cta" id="badd">Add to cart</button></div></div>`}
const buyEst=selShow;
function addToCart(){const r=list[cur];if(!r)return;const o=r.opts?O(r):null;
  const kn=(KARATS.find(x=>x[0]===buyK)||[0,''])[1];
  const item={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),slug:r.slug,opt:r._o||0,code:o?o.code:r.code,kind:KIND[r.cat],
    option:o&&r.opts.length>1?o.label:null,colorKey:colorOf(r)||null,color:colorOf(r)?nm(colorOf(r)):null,karat:buyK,karatName:buyK==='ag'?'Silver 925':(kn?kn+' gold':null),
    size:$('bsize')?.value||null,qty:Math.max(1,Math.min(20,parseInt($('bqty').value)||1)),note:($('bnote').value||'').trim().slice(0,500)||null};
  CART.push(item);saveCart();toast(`${item.code} added to your cart.`,true);$('bnote').value='';$('bqty').value=1;buyEst()}
let toastT;function toast(t,link){const el=$('toast');el.innerHTML=esc(t)+(link?'<button type="button" id="toastView">View cart</button>':'');el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>el.hidden=true,4000);
  const b=$('toastView');b&&b.addEventListener('click',()=>{el.hidden=true;openCart()})}
function cartBadge(){const n=CART.reduce((a,i)=>a+i.qty,0);$('cartN').textContent=n;$('cartBtn').hidden=!FEAT.cart||(n===0&&cartView!=='done');$('cartBtn').setAttribute('aria-label',`Open cart, ${n} item${n===1?'':'s'}`)}
function cartTotal(){let t=0,all1=true;CART.forEach(i=>{const p=unitPrice(i.slug,i.opt,i.karat);if(p==null)all1=false;else t+=p*i.qty});return{t,all1}}
function thumb(r,i){if(r.mode==='strip'){const o=r.opts[i.opt]||r.opts[0],m=o.metals[i.colorKey]?i.colorKey:Object.keys(o.metals)[0];return `<img class="strip" style="--n:${r.views.length};--v:0" alt="" src="${o.metals[m].ref}" draggable="false">`}
  return cardImg(r,isS(r)?r.metal:(r.metals[i.colorKey]?i.colorKey:Object.keys(r.metals)[0]))}
function itemLine(i){return [i.kind,i.option,i.color,i.karatName,i.size?`Size ${i.size}`:null].filter(Boolean).map(esc).join(' · ')}
function renderCart(){const body=$('cartBody');
  $('cartH').textContent=cartView==='done'?'Order request sent':cartView==='checkout'?'Your details':'Your cart';
  if(cartView==='done'){const o=lastOrder||{},TY=SITE.orders.thankYou||{};
    const via={phone:'a phone call',whatsapp:'WhatsApp',text:'a text message',email:'email'}[o.prefer]||'phone';
    const to=o.prefer==='email'?o.email:o.phone;
    body.innerHTML=`<div class="thanks" role="status">
      <div class="tick" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <h3>Thank you${o.name?', '+esc(o.name):''}!</h3>
      <p class="tlead">${esc(TY.message||'Your order request has been received. Thank you for choosing us.')}</p>
      <div class="tref"><span>Order request number</span><b>${esc(o.id||'')}</b>${o.count?`<span>${o.count} ${o.count>1?'pieces':'piece'}${o.total?` · estimated ${esc(o.total)}`:''}</span>`:''}</div>
      <h4>What happens next</h4>
      <ol class="tsteps">
        <li>Our sales team will reach you by ${via}${to?` at <b>${esc(to)}</b>`:''} shortly.</li>
        <li>Together you'll confirm the size, metal, any customization and the final price.</li>
        <li>No payment has been taken. You pay only once you're happy with the details.</li>
      </ol>
      <p class="tnote">Please keep your order number handy when we contact you.</p>
      <button type="button" class="cta" id="ckDone">Continue browsing</button></div>`;
    $('ckDone').addEventListener('click',closeCart);$('ckDone').focus();return}
  if(!CART.length){body.innerHTML='<p class="empty-cart">Your cart is empty. Open any piece and choose "Add to cart".</p>';return}
  if(cartView==='list'){const {t,all1}=cartTotal();
    body.innerHTML=CART.map(i=>{const r=bySlug(i.slug),p=unitPrice(i.slug,i.opt,i.karat);
      const th=r?thumb(r,i):'';
      return `<div class="citem" data-id="${i.id}"><div class="cthumb">${th}</div><div><h4>${esc(i.code)}</h4><p>${itemLine(i)}</p>${i.note?`<p>Note: ${esc(i.note)}</p>`:''}
      <div class="cline"><span class="qty"><button type="button" class="qbtn" data-q="-1" aria-label="One fewer">−</button><span>${i.qty}</span><button type="button" class="qbtn" data-q="1" aria-label="One more">+</button></span>
      <span>${p!=null?'≈ '+fmtMoney(p*i.qty):''}</span><button type="button" class="lnk" data-rm="1">Remove</button></div></div></div>`}).join('')
      +(hasRates()?`<div class="ctotal"><span>Estimated total</span><b>${t>0?'≈ '+fmtMoney(t):'–'}</b></div><p class="cnote">${all1?'':'Some pieces are priced on request. '}Prices are estimates and change with metal karat and size. Our sales team confirms the final price, size and any customization with you before anything is charged.</p>`
        :`<p class="cnote">Our sales team will confirm the price, size and any customization with you before anything is charged.</p>`)
      +`<button type="button" class="cta" id="ckGo" style="width:100%">Continue to checkout</button>`;
    body.querySelectorAll('img[data-ref]').forEach(fill);
    $('ckGo').addEventListener('click',()=>{cartView='checkout';renderCart();$('ckName')?.focus()});return}
  // checkout
  body.innerHTML=`<p class="cnote" style="margin-top:0">Send us your details and our sales team will reach out to help you complete the order and any customization. No payment is taken now.</p>
  <form class="ck" id="ckForm" novalidate>
  <label>Full name *<input id="ckName" name="name" autocomplete="name" required maxlength="100"></label>
  <label>Phone number *<input id="ckPhone" name="phone" type="tel" autocomplete="tel" required maxlength="30" placeholder="+1 555 123 4567"></label>
  <label>Email *<input id="ckEmail" name="email" type="email" autocomplete="email" required maxlength="200"></label>
  <label>Address (optional)<textarea id="ckAddr" name="address" autocomplete="street-address" maxlength="500"></textarea></label>
  <label>Best way to reach you<select id="ckPrefer"><option value="phone">Phone call</option><option value="whatsapp">WhatsApp</option><option value="text">Text message</option><option value="email">Email</option></select></label>
  <label>Message (optional)<textarea id="ckMsg" maxlength="1000"></textarea></label>
  <div class="hp" aria-hidden="true"><label>Company<input id="ckCo" tabindex="-1" autocomplete="off"></label></div>
  <p class="ckerr" id="ckErr" role="alert"></p>
  <button type="submit" class="cta" id="ckSend">Send order request</button>
  <button type="button" class="lnk" id="ckBack">← Back to cart</button></form>`;
  $('ckBack').addEventListener('click',()=>{cartView='list';renderCart()});
  $('ckForm').addEventListener('submit',submitOrder)}
async function submitOrder(e){e.preventDefault();const err=$('ckErr');err.textContent='';
  const c={name:$('ckName').value.trim(),phone:$('ckPhone').value.trim(),email:$('ckEmail').value.trim(),address:$('ckAddr').value.trim(),prefer:$('ckPrefer').value,message:$('ckMsg').value.trim()};
  if(!c.name){err.textContent='Please enter your name.';$('ckName').focus();return}
  if(!/^[+()\d\s.-]{6,30}$/.test(c.phone)||c.phone.replace(/\D/g,'').length<6){err.textContent='Please enter a phone number we can call.';$('ckPhone').focus();return}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)){err.textContent='Please enter a valid email address.';$('ckEmail').focus();return}
  const items=CART.map(i=>({...i,estUsd:(()=>{const p=unitPrice(i.slug,i.opt,i.karat);return p!=null?Math.round(p*i.qty*100)/100:null})()}));
  const b=$('ckSend');b.disabled=true;b.textContent='Sending…';
  try{const r=await fetch('/api/orders',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items,contact:c,currency:ccy(),hp:$('ckCo').value,page:location.origin})});
    const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not send your request. Please try again.');
    const est=items.every(i=>i.estUsd!=null)?fmtMoney(items.reduce((t,i)=>t+i.estUsd,0)):null;
    lastOrder={id:d.id,name:c.name.split(' ')[0],prefer:c.prefer,phone:c.phone,email:c.email,count:items.reduce((t,i)=>t+(i.qty||1),0),total:est};CART=[];saveCart();cartView='done';renderCart()}
  catch(x){err.textContent=x.message;b.disabled=false;b.textContent='Send order request'}}
let cartReturn=null;
function openCart(){cartReturn=document.activeElement;if(cartView==='done')cartView='list';$('cart').hidden=false;document.body.style.overflow='hidden';renderCart();$('cartX').focus()}
function closeCart(){$('cart').hidden=true;if(!view.classList.contains('open'))document.body.style.overflow='';if(cartView==='done')cartView='list';cartBadge();cartReturn&&cartReturn.focus&&cartReturn.focus()}
$('cartBtn').addEventListener('click',openCart);$('cartX').addEventListener('click',closeCart);
$('cart').addEventListener('click',e=>{if(e.target.id==='cart')closeCart();
  const it=e.target.closest('.citem');if(!it)return;const i=CART.find(x=>x.id===it.dataset.id);if(!i)return;
  const q=e.target.closest('[data-q]');if(q){i.qty=Math.max(1,Math.min(20,i.qty+(+q.dataset.q)));saveCart();renderCart();return}
  if(e.target.closest('[data-rm]')){CART=CART.filter(x=>x!==i);saveCart();renderCart()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('cart').hidden){e.stopImmediatePropagation();closeCart()}},true);
$('vbuy').addEventListener('click',e=>{const k=e.target.closest('[data-k]');if(k){buyK=k.dataset.k;$('vbuy').querySelectorAll('[data-k]').forEach(b=>b.setAttribute('aria-pressed',b===k));buyEst();return}
  if(e.target.closest('#badd'))addToCart()});
cartBadge();
$('close').addEventListener('click',close);
['prev','prev2'].forEach(id=>$(id).addEventListener('click',()=>step(-1)));
['next','next2'].forEach(id=>$(id).addEventListener('click',()=>step(1)));
document.addEventListener('keydown',e=>{if(!view.classList.contains('open'))return;if(e.key==='Escape')close();if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)});
window.addEventListener('hashchange',fromHash);
const DIR={fancy:1,earrings:1,tanmaniya:1,chainbracelets:1,combo:1};
Promise.all(['rings','more','more2','designer','photos'].map(u=>fetch(__DATA__[u]).then(r=>r.json())).concat(FEAT.weights?fetch(__DATA__.weights).then(r=>r.json()).catch(()=>({})):Promise.resolve({}),FEAT.prices?fetch('/api/prices'+(/^[a-z]{2}$/i.test(new URLSearchParams(location.search).get('cc')||'')?'?cc='+new URLSearchParams(location.search).get('cc'):''),{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null):Promise.resolve(null))).then(([rings,more,m2,dz,ph,wt,pr])=>{
  WT=wt||{};if(pr&&pr.rates)PR={...pr,fx:pr.fx||{}};if(!CUR_PICKED&&pr&&pr.currency&&fxr(pr.currency))CUR=pr.currency;ratesLine();
  all.rings=rings.map(r=>{const ms={};Object.keys(r.sk).forEach(m=>ms[m]={ref:r.sk[m],spins:r.metals[m].spins||[]});return{cat:'rings',mode:'strip',code:r.code,slug:r.code.toLowerCase(),views:['main','gallery2','gallery3','rollover'],opts:[{label:null,code:r.code,metals:ms}]}});
  const mk=(arr,c,dir,slugOf)=>arr.map(p=>{const metals={};p.metals.forEach(m=>metals[m]={});const slug=slugOf(p);return{cat:c,mode:'multi',code:p.code,slug,metals,weights:p.weights,img:m=>`images/${dir}/${encodeURIComponent(c==='pendants'?p.code:p.slug)}-${m}.webp`}});
  all.pendants=mk(more.pendants,'pendants','pnd',p=>p.code.toLowerCase());
  all.bracelets=mk(more.bracelets,'bracelets','brc',p=>p.slug);
  Object.keys(DIR).forEach(c=>{if(!(c in all))return;all[c]=(m2[c]||[]).map(p=>({...p,cat:c,mode:'single',metals:p.metal?{[p.metal]:{}}:{},ref:()=>p.img}))});
  if('everyday' in all)all.everyday=(m2.everyday||[]).map(p=>{const metals={};p.metals.forEach(m=>metals[m]={});return{...p,cat:'everyday',mode:'multi',metals,ref:m=>p.img[m]}});
  const phot=(arr,c)=>(arr||[]).map(p=>({cat:c,mode:'single',code:p.code,slug:p.slug,metal:p.metal,metals:p.metal?{[p.metal]:{}}:{},img:()=>`images/${p.file}`}));
  all.necklaces=phot(ph.necklaces,'necklaces');
  all.bracelets=all.bracelets.concat(phot(ph.bracelets,'bracelets'));
  const add={};
  dz.forEach(d=>{const it={cat:d.tab,mode:'strip',studio:true,code:d.code,slug:'s-'+d.slug,views:d.views,opts:d.opts.map(o=>{const ms={};Object.keys(o.metals).forEach(m=>ms[m]={ref:o.metals[m]});return{label:o.label,code:o.code,metals:ms}})};(add[d.tab]=add[d.tab]||[]).push(it)});
  Object.keys(add).forEach(c=>{all[c]=c==='rings'?all[c].concat(add[c]).sort((a,b)=>a.code.localeCompare(b.code,undefined,{numeric:true})):add[c].concat(all[c]||[])});
  render();fromHash();
}).catch(()=>{grid.innerHTML='<p class="empty">The collection could not be loaded. Reload the page to try again.</p>'});
// light deterrent against saving product photos (right-click / drag); real protection is server-side
if(FEAT.imageProtection){
  document.addEventListener('contextmenu',e=>{if(e.target.closest&&e.target.closest('.plate,.stage,.thumb,.cthumb'))e.preventDefault()});
  document.addEventListener('dragstart',e=>{if(e.target.tagName==='IMG')e.preventDefault()});
}

// ---------- Customize: customers describe a design and upload photos, sketches or PDFs ----------
if(FEAT.customRequests){
  const CZ=SITE.custom||{},MAXF=CZ.maxFiles||5,MAXMB=CZ.maxFileMB||10;
  $('czLabel').textContent=CZ.button||'Customize your design';$('czIntro').textContent=CZ.intro||'';$('czHero').hidden=false;$('czH').textContent=CZ.button||'Customize your design';
  let FILES=[],czReturn=null,czDone=null;
  const PIECES=['Ring','Engagement ring','Wedding band','Earrings','Pendant','Necklace','Bracelet','Other'];
  const METALS=['Not sure','10K gold','14K gold','18K gold','22K gold','Silver 925'],COLORS=['Not sure','Yellow','White','Rose','Two-tone'];
  const opt=(l,v='')=>l.map(x=>`<option${x===v?' selected':''}>${esc(x)}</option>`).join('');
  const kb=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
  // photos are resized in the browser (max 2400 px) so uploads stay quick on phones
  async function shrink(f){if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size<600*1024)return f;
    try{const bm=await createImageBitmap(f);const sc=Math.min(1,2400/Math.max(bm.width,bm.height));const cv=document.createElement('canvas');cv.width=Math.round(bm.width*sc);cv.height=Math.round(bm.height*sc);
      cv.getContext('2d').drawImage(bm,0,0,cv.width,cv.height);bm.close&&bm.close();
      const b=await new Promise(r=>cv.toBlob(r,'image/jpeg',.86));if(!b||b.size>=f.size)return f;
      return new File([b],f.name.replace(/\.[^.]*$/,'')+'.jpg',{type:'image/jpeg'})}catch(_){return f}}
  function fileList(){const L=$('czList');if(!L)return;
    L.innerHTML=FILES.map((f,i)=>`<li>${f.url?`<img src="${f.url}" alt="">`:`<span class="czdoc">${esc((f.file.name.split('.').pop()||'').toUpperCase().slice(0,4))}</span>`}<span class="czfn">${esc(f.file.name)}<small>${kb(f.file.size)}</small></span><button type="button" class="lnk" data-czrm="${i}" aria-label="Remove ${esc(f.file.name)}">Remove</button></li>`).join('');
    $('czDrop').hidden=FILES.length>=MAXF}
  async function addFiles(list){const err=$('czErr');err.textContent='';
    for(const f0 of list){if(FILES.length>=MAXF){err.textContent=`You can attach up to ${MAXF} files.`;break}
      const ok=/^image\/(jpeg|png|webp|heic|heif)$/.test(f0.type)||/\.(jpe?g|png|webp|heic|heif|pdf)$/i.test(f0.name)||f0.type==='application/pdf';
      if(!ok){err.textContent=`${f0.name} isn't a photo or PDF.`;continue}
      const f=await shrink(f0);if(f.size>MAXMB*1048576){err.textContent=`${f0.name} is larger than ${MAXMB} MB.`;continue}
      FILES.push({file:f,url:/^image\/(jpeg|png|webp)$/.test(f.type)?URL.createObjectURL(f):null})}
    fileList()}
  function czForm(){const b=$('czBody');
    if(czDone){const o=czDone,via={phone:'a phone call',whatsapp:'WhatsApp',text:'a text message',email:'email'}[o.prefer]||'phone',to=o.prefer==='email'?o.email:o.phone;
      $('czH').textContent='Request sent';
      b.innerHTML=`<div class="thanks" role="status"><div class="tick" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <h3>Thank you${o.name?', '+esc(o.name):''}!</h3><p class="tlead">We've received your design idea${o.files?` and ${o.files} file${o.files>1?'s':''}`:''}. Our designers can't wait to bring it to life.</p>
      <div class="tref"><span>Request number</span><b>${esc(o.id)}</b></div>
      <h4>What happens next</h4><ol class="tsteps"><li>Our team will review your idea and reach you by ${via}${to?` at <b>${esc(to)}</b>`:''} shortly.</li><li>Together you'll go over the design, metal, stones, size and price.</li><li>No payment has been taken. You pay only once you're happy with the design.</li></ol>
      <p class="tnote">Please keep your request number handy when we contact you.</p><button type="button" class="cta" id="czDone">Continue browsing</button></div>`;
      $('czDone').addEventListener('click',czClose);$('czDone').focus();return}
    $('czH').textContent=CZ.button||'Customize your design';
    b.innerHTML=`<form class="ck" id="czForm" novalidate>
    <p class="czlead">Tell us about the piece you have in mind and attach any photos, sketches or PDFs that show what you like. Our team will get back to you to design it with you.</p>
    <label>What would you like?<select id="czPiece">${opt(PIECES,'Ring')}</select></label>
    <label>Describe your idea *<textarea id="czDesc" maxlength="2000" rows="4" placeholder="Style, stones, shape, engraving, anything you love about the photos…" required></textarea></label>
    <div class="row2"><label>Metal<select id="czMetal">${opt(METALS)}</select></label><label>Colour<select id="czColor">${opt(COLORS)}</select></label></div>
    <div class="row2"><label>Ring size (optional)<input id="czSize" maxlength="12" placeholder="e.g. 6.5"></label><label>Budget (optional)<input id="czBudget" maxlength="60" placeholder="e.g. $1,500"></label></div>
    <div class="czfiles"><span class="czlbl">Photos, sketches or PDFs (up to ${MAXF}, ${MAXMB} MB each)</span><ul class="czlist" id="czList"></ul>
    <label class="czdrop" id="czDrop"><input type="file" id="czFile" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,application/pdf" multiple><span><b>Choose files</b> or drag them here</span><small>JPG, PNG, WebP, HEIC or PDF</small></label></div>
    <h4 class="czsub">Your details</h4>
    <label>Name *<input id="czName" autocomplete="name" maxlength="100" required></label>
    <label>Phone *<input id="czPhone" type="tel" autocomplete="tel" maxlength="30" required></label>
    <label>Email *<input id="czEmail" type="email" autocomplete="email" maxlength="200" required></label>
    <label>Best way to reach you<select id="czPrefer"><option value="phone">Phone call</option><option value="whatsapp">WhatsApp</option><option value="text">Text message</option><option value="email">Email</option></select></label>
    <div class="hp" aria-hidden="true"><label>Company<input id="czCo" tabindex="-1" autocomplete="off"></label></div>
    <p class="ckerr" id="czErr" role="alert"></p>
    <button type="submit" class="cta" id="czSend">Send my design request</button>
    <p class="cnote">No payment is taken. Your files are only seen by our team.</p></form>`;
    fileList();
    $('czFile').addEventListener('change',e=>{addFiles([...e.target.files]);e.target.value=''});
    const d=$('czDrop');['dragenter','dragover'].forEach(t=>d.addEventListener(t,e=>{e.preventDefault();d.classList.add('over')}));
    ['dragleave','drop'].forEach(t=>d.addEventListener(t,e=>{e.preventDefault();d.classList.remove('over')}));
    d.addEventListener('drop',e=>addFiles([...(e.dataTransfer?.files||[])]));
    $('czList').addEventListener('click',e=>{const r=e.target.closest('[data-czrm]');if(!r)return;const f=FILES.splice(+r.dataset.czrm,1)[0];f&&f.url&&URL.revokeObjectURL(f.url);fileList()});
    $('czForm').addEventListener('submit',czSubmit)}
  async function czSubmit(e){e.preventDefault();const err=$('czErr');err.textContent='';
    const c={name:$('czName').value.trim(),phone:$('czPhone').value.trim(),email:$('czEmail').value.trim(),prefer:$('czPrefer').value};
    const desc=$('czDesc').value.trim();
    if(desc.length<5){err.textContent='Please describe the piece you would like.';$('czDesc').focus();return}
    if(!c.name){err.textContent='Please enter your name.';$('czName').focus();return}
    if(!/^[+()\d\s.-]{6,30}$/.test(c.phone)||c.phone.replace(/\D/g,'').length<6){err.textContent='Please enter a phone number we can call.';$('czPhone').focus();return}
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)){err.textContent='Please enter a valid email address.';$('czEmail').focus();return}
    const fd=new FormData();
    fd.append('data',JSON.stringify({contact:c,description:desc,piece:$('czPiece').value,metal:$('czMetal').value,color:$('czColor').value,size:$('czSize').value.trim(),budget:$('czBudget').value.trim(),currency:ccy(),hp:$('czCo').value}));
    FILES.forEach(f=>fd.append('files',f.file,f.file.name));
    const b=$('czSend');b.disabled=true;b.textContent=FILES.length?'Uploading…':'Sending…';
    try{const r=await fetch('/api/custom',{method:'POST',body:fd});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not send your request. Please try again.');
      czDone={id:d.id,name:c.name.split(' ')[0],prefer:c.prefer,phone:c.phone,email:c.email,files:FILES.length};
      FILES.forEach(f=>f.url&&URL.revokeObjectURL(f.url));FILES=[];czForm()}
    catch(x){err.textContent=x.message;b.disabled=false;b.textContent='Send my design request'}}
  function czOpenF(){czReturn=document.activeElement;czDone=null;$('cz').hidden=false;document.body.style.overflow='hidden';if(!$('czForm'))czForm();$('czX').focus()}
  function czClose(){$('cz').hidden=true;if(!view.classList.contains('open'))document.body.style.overflow='';if(czDone){czDone=null;$('czBody').innerHTML=''}czReturn&&czReturn.focus&&czReturn.focus()}
  $('czOpen').addEventListener('click',czOpenF);$('czX').addEventListener('click',czClose);
  if(location.hash==='#customize'){history.replaceState(null,'',location.pathname+location.search);setTimeout(czOpenF,50)}// link: /#customize opens the form
  $('cz').addEventListener('click',e=>{if(e.target.id==='cz')czClose()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('cz').hidden){e.stopImmediatePropagation();czClose()}},true);
}
}
