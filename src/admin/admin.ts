// @ts-nocheck  -- sales portal front end. Signs in once (HttpOnly session cookie set by the Worker);
// the password is never stored in the browser. Built and obfuscated by scripts/build.mjs.
declare const __SITE__: any, __DATA__: Record<string, string>;
const SITE = __SITE__;
{
const METALS=[['k10','10K gold'],['k14','14K gold'],['k18','18K gold'],['k22','22K gold'],['k24','24K gold'],['ag','Silver 925']];
const TROY=31.1034768;
const $=id=>document.getElementById(id);
let D=null,cur='USD',ov={};
const fxOf=c=>c==='USD'?1:(parseFloat($('fx'+c).value)||D?.liveFx?.[c]||null);
const sym={USD:'$',INR:'₹',GBP:'£'};
const money=(usd,c=cur,dec=2)=>{if(usd==null)return '–';const f=fxOf(c);if(!f)return '–';return new Intl.NumberFormat({USD:'en-US',INR:'en-IN',GBP:'en-GB'}[c],{style:'currency',currency:c,minimumFractionDigits:dec,maximumFractionDigits:dec}).format(usd*f)};
function defaults(){const d={};if(!D?.spot)return d;const prem=parseFloat($('prem').value),premAg=parseFloat($('premAg').value);
  const k24=D.spot.xauOz/TROY*(1+(isNaN(prem)?D.premium:prem)/100);
  for(const k in D.purity)d[k]=k24*D.purity[k]/D.purity.k24;
  d.ag=D.spot.xagOz/TROY*D.silverPurity*(1+(isNaN(premAg)?D.premiumAg:premAg)/100);return d}
function render(){
  const d=defaults();
  $('mkt').textContent=money(d.k24);$('mktNote').textContent=D?.spot?`spot ${money(D.spot.xauOz/TROY)} + ${$('prem').value||D.premium}%`:'';
  $('rates').innerHTML=METALS.map(([k,n])=>{const pur=k==='ag'?'92.5%':(D?.purity?.[k]*100).toFixed(1)+'%';const f=fxOf(cur);
    const shown=ov[k]!=null&&f?+(ov[k]*f).toFixed(2):'';
    return `<tr><td>${n}</td><td class="r hide-s small">${pur}</td><td class="r">${money(d[k])}</td><td><div class="num"><span>${sym[cur]}</span><input type="number" min="0" step="0.01" inputmode="decimal" data-k="${k}" value="${shown}" placeholder="${d[k]&&f?(d[k]*f).toFixed(2):''}" aria-label="${n} your price per gram in ${cur}"></div></td><td class="r used" id="u-${k}">${money(ov[k]??d[k])}</td></tr>`}).join('');
}
function used(){const d=defaults();METALS.forEach(([k])=>{const e=$('u-'+k);if(e)e.textContent=money(ov[k]??d[k])})}
function fill(){
  if(D.spot){$('xauOz').textContent=money(D.spot.xauOz,'USD');$('xauG').textContent=`${money(D.spot.xauG,'USD')} per gram`;$('xagOz').textContent=money(D.spot.xagOz,'USD');$('xagG').textContent=`${money(D.spot.xagG,'USD')} per gram`;
    $('spotNote').textContent=`Spot from ${D.spot.source}, ${new Date(D.spot.at).toLocaleString()}.`}
  else $('spotNote').textContent='Live spot price is not available right now. Type your prices below.';
  $('prem').value=D.premium;$('premAg').value=D.premiumAg;
  ['INR','GBP'].forEach(c=>{$('live'+c).textContent=D.liveFx?.[c]?(+D.liveFx[c]).toFixed(c==='GBP'?4:2):'–';$('fx'+c).value=D.fxOverride?.[c]??'';$('fx'+c).placeholder=D.liveFx?.[c]?(+D.liveFx[c]).toFixed(c==='GBP'?4:2):''});
  if(D.liveFx)$('fxNote').textContent=`Live rates from ${D.liveFx.source}${D.liveFx.asOf?', '+D.liveFx.asOf:''}. Customers can switch the catalog between USD, INR and GBP.`;
  showSwitch(D.showPrices!==false);
  ov={...(D.overrides||{})};$('updated').textContent=D.updatedAt?`Settings last saved ${new Date(D.updatedAt).toLocaleString()}`:'Using market defaults (nothing saved yet).';render();
}
function status(t,c=''){const s=$('status');s.textContent=t;s.className='status '+c}
const api=(path,opts={})=>fetch(path,{cache:'no-store',credentials:'same-origin',...opts,headers:{...(opts.body?{'content-type':'application/json'}:{}),...(opts.headers||{})}});
function locked(msg){const ls=$('lockStatus');if(msg){ls.textContent=msg;ls.className='status bad'}$('lock').hidden=false;$('main').hidden=true;$('pw').value='';typeof pwShow==='function'&&pwShow(false)}
async function load(refresh=false){
  try{const r=await api('/api/prices?full=1'+(refresh?'&refresh=1':''));const d=await r.json();
    if(r.status===401){locked(d.error==='Sign in first.'?'':d.error);return false}
    if(!r.ok)throw new Error(d.error||'Could not load the prices.');
    D=d;$('lock').hidden=true;$('main').hidden=false;fill();loadOrders();loadTeam();return true}
  catch(e){locked(e.message);return false}
}
async function signIn(){const pw=$('pw').value,ls=$('lockStatus');if(!pw){ls.textContent='Enter the admin password.';ls.className='status bad';return}
  $('unlock').disabled=true;ls.textContent='Signing in…';ls.className='status';
  try{const r=await api('/api/login',{method:'POST',body:JSON.stringify({password:pw})});const d=await r.json().catch(()=>({}));$('pw').value='';pwShow(false);
    if(!r.ok)throw new Error(d.error||'Could not sign in.');ls.textContent='';await load()}
  catch(e){ls.textContent=e.message;ls.className='status bad'}finally{$('unlock').disabled=false}}
$('unlock').addEventListener('click',signIn);
$('signout').addEventListener('click',async()=>{await api('/api/logout',{method:'POST'}).catch(()=>{});locked('');$('lockStatus').textContent='Signed out.';$('lockStatus').className='status ok'});
let ORD=[],ofilter='open';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd=v=>v==null?'–':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(v);
async function loadOrders(){try{const r=await api('/api/orders');const d=await r.json();if(!r.ok)throw new Error(d.error);ORD=d.orders||[];renderOrders()}catch(e){$('olist').innerHTML=`<p class="status bad">${esc(e.message||'Could not load orders.')}</p>`}}
const itemsBlock=o=>`    <table class="oitems"><thead><tr><th>Piece</th><th>Details</th><th class="r">Qty</th><th class="r">Est.</th></tr></thead><tbody>${(o.items||[]).map(i=>`<tr><td><a href="/#${encodeURIComponent(i.slug)}" target="_blank" rel="noopener">${esc(i.code)}</a></td><td>${[i.kind,i.option,i.color,i.karatName,i.size?'Size '+i.size:null].filter(Boolean).map(esc).join(' · ')}${i.note?`<br><span class="small">Note: ${esc(i.note)}</span>`:''}</td><td class="r">${i.qty}</td><td class="r">${usd(i.estUsd)}</td></tr>`).join('')}</tbody></table>
    <p class="ototal">Estimated total ${usd(o.estTotalUsd)}</p>`;
const kbs=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
function customBlock(o){const z=o.custom||{},F=o.files||[];
  const facts=[['Piece',z.piece],['Metal',z.metal],['Colour',z.color],['Ring size',z.size],['Budget',z.budget]].filter(x=>x[1]&&x[1]!=='Not sure');
  return `<div class="ocustom"><span class="otag">Custom design</span><p class="oidea">${esc(z.description)}</p>${facts.length?`<p class="small">${facts.map(([k,v])=>`${k}: <b>${esc(v)}</b>`).join(' · ')}</p>`:''}
  ${F.length?`<div class="ofiles">${F.map(f=>{const u='/api/files/'+encodeURIComponent(f.id),img=/^image\/(jpeg|png|webp)$/.test(f.type);
    return `<a class="ofile" href="${u}${img?'':'?download=1'}" target="_blank" rel="noopener" title="${esc(f.name)}">${img?`<img src="${u}" alt="${esc(f.name)}" loading="lazy">`:`<span class="odoc">${esc((f.name.split('.').pop()||'').toUpperCase())}</span>`}<span>${esc(f.name)}<small>${kbs(f.size)}${img?'':' · download'}</small></span></a>`}).join('')}</div>`:'<p class="small">No files attached.</p>'}</div>`}
function renderOrders(){const n=ORD.filter(o=>o.status==='new').length;const b=$('newN');b.textContent=n;b.hidden=!n;
  const L=ORD.filter(o=>ofilter==='all'||(ofilter==='open'?['new','contacted'].includes(o.status):o.status===ofilter));
  if(!L.length){$('olist').innerHTML=`<p class="small" style="padding:20px 0">${ORD.length?'No orders here.':'No order requests yet. They appear here as soon as a customer checks out.'}</p>`;return}
  $('olist').innerHTML=L.map(o=>{const c=o.contact||{},digits=(c.phone||'').replace(/[^\d+]/g,'');
    return `<div class="order ${o.status}" data-id="${esc(o.id)}"><div class="ohead"><h3>${esc(o.id)}</h3><span class="small">${new Date(o.createdAt).toLocaleString()}</span>
    <select data-st aria-label="Status of ${esc(o.id)}">${['new','contacted','completed','cancelled'].map(s=>`<option value="${s}" ${s===o.status?'selected':''}>${s[0].toUpperCase()+s.slice(1)}</option>`).join('')}</select></div>
    <div class="ocontact"><b>${esc(c.name)}</b><span><a href="tel:${esc(digits)}">${esc(c.phone)}</a> · <a href="https://wa.me/${esc(digits.replace(/^\+/,''))}" target="_blank" rel="noopener">WhatsApp</a> · <a href="mailto:${esc(c.email)}?subject=${encodeURIComponent('Your order request '+o.id)}">${esc(c.email)}</a></span>
    <span class="small">Prefers: ${esc(c.prefer)}${o.currency&&o.currency!=='USD'?` · Browsing in ${esc(o.currency)}`:''}</span>${c.address?`<span class="small">Address: ${esc(c.address)}</span>`:''}${c.message?`<span>Message: ${esc(c.message)}</span>`:''}</div>
    ${o.kind==='custom'?customBlock(o):itemsBlock(o)}
    <label class="small">Staff notes<textarea data-note>${esc(o.staffNote||'')}</textarea></label><div class="row" style="margin-top:6px"><button type="button" class="btn small" data-savenote>Save note</button><span class="small" data-msg></span></div></div>`}).join('')}
async function patchOrder(id,patch,msgEl){try{const r=await api('/api/orders/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify(patch)});const d=await r.json();if(!r.ok)throw new Error(d.error);
  ORD=ORD.map(o=>o.id===id?d:o);if(msgEl)msgEl.textContent='Saved.';else renderOrders()}catch(e){if(msgEl)msgEl.textContent=e.message;else alertBox(e.message)}}
function alertBox(t){$('olist').insertAdjacentHTML('afterbegin',`<p class="status bad">${esc(t)}</p>`)}
$('olist').addEventListener('change',e=>{if(!e.target.matches('[data-st]'))return;const id=e.target.closest('.order').dataset.id;patchOrder(id,{status:e.target.value})});
$('olist').addEventListener('click',e=>{if(!e.target.matches('[data-savenote]'))return;const card=e.target.closest('.order');patchOrder(card.dataset.id,{staffNote:card.querySelector('[data-note]').value},card.querySelector('[data-msg]'))});
$('ofilter').addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(!b)return;ofilter=b.dataset.s;document.querySelectorAll('#ofilter button').forEach(x=>x.setAttribute('aria-pressed',x===b));renderOrders()});
$('oreload').addEventListener('click',loadOrders);
$('tabs').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;document.querySelectorAll('#tabs button').forEach(x=>x.setAttribute('aria-pressed',x===b));['orders','prices','products','team'].forEach(t=>$(t+'View').hidden=b.dataset.t!==t);if(b.dataset.t==='products')loadProducts()});
let TEAM=[],teamDirty=false;
const EMAIL_RE=/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
function tstatus(t,c=''){const e=$('teamStatus');e.textContent=t;e.className='status '+c}
function renderTeam(setup){$('chips').innerHTML=TEAM.length?TEAM.map(e=>`<span class="chip">${esc(e)}<button type="button" data-rm="${esc(e)}" aria-label="Remove ${esc(e)}">×</button></span>`).join(''):'<span class="small">No emails yet.</span>';
  if(setup!==undefined)$('mailSetup').textContent=setup&&setup.sender?`Alerts are sent from ${setup.from} (${({cloudflare:'Cloudflare Email Service',resend:'Resend',brevo:'Brevo'})[setup.sender]}). Replies go straight to the customer.`:'Email sending is not switched on yet, so alerts are not sent. The list is saved and starts working as soon as it is.'}
async function loadTeam(){try{const r=await api('/api/alerts');const d=await r.json();if(!r.ok)throw new Error(d.error);TEAM=d.emails||[];teamDirty=false;renderTeam(d.setup)}catch(e){tstatus(e.message||'Could not load the list.','bad')}}
function addEmails(){const parts=$('newEmail').value.split(/[\s,;]+/).map(x=>x.trim().toLowerCase()).filter(Boolean);if(!parts.length)return;
  const bad=parts.filter(x=>!EMAIL_RE.test(x));const good=parts.filter(x=>EMAIL_RE.test(x)&&!TEAM.includes(x));
  TEAM=TEAM.concat(good);teamDirty=teamDirty||good.length>0;renderTeam();$('newEmail').value=bad.join(', ');
  tstatus(bad.length?`Not a valid email: ${bad.join(', ')}`:(good.length?'Added. Click Save list to keep the changes.':'Already on the list.'),bad.length?'bad':'')}
$('addEmail').addEventListener('click',addEmails);
$('newEmail').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addEmails()}});
$('chips').addEventListener('click',e=>{const b=e.target.closest('[data-rm]');if(!b)return;TEAM=TEAM.filter(x=>x!==b.dataset.rm);teamDirty=true;renderTeam();tstatus('Removed. Click Save list to keep the changes.')});
$('saveEmails').addEventListener('click',async()=>{if($('newEmail').value.trim())addEmails();const b=$('saveEmails');b.disabled=true;
  try{const r=await api('/api/alerts',{method:'PUT',body:JSON.stringify({emails:TEAM})});const d=await r.json();if(!r.ok)throw new Error(d.error);TEAM=d.emails;teamDirty=false;renderTeam(d.setup);tstatus(`Saved. ${TEAM.length} email${TEAM.length===1?'':'s'} will get each new order.`,'ok')}
  catch(e){tstatus(e.message,'bad')}finally{b.disabled=false}});
$('testEmail').addEventListener('click',async()=>{if(teamDirty){tstatus('Save the list first, then send the test.','bad');return}const b=$('testEmail');b.disabled=true;tstatus('Sending…');
  try{const r=await api('/api/alerts/test',{method:'POST'});const d=await r.json();if(!r.ok)throw new Error(d.error);tstatus(`Test email sent to ${d.to.join(', ')}.`,'ok')}
  catch(e){tstatus(e.message,'bad')}finally{b.disabled=false}});
$('pw').addEventListener('keydown',e=>{if(e.key==='Enter')signIn()});
// show / hide the password while typing; it goes back to hidden after each sign-in attempt
function pwShow(on){const i=$('pw'),b=$('pwEye');i.type=on?'text':'password';b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',on?'Hide password':'Show password');b.title=on?'Hide password':'Show password'}
$('pwEye').addEventListener('click',()=>{pwShow($('pw').type==='password');$('pw').focus()});
$('rates').addEventListener('input',e=>{const k=e.target.dataset.k;if(!k)return;const v=parseFloat(e.target.value),f=fxOf(cur);
  if(v>0&&f)ov[k]=v/f;else delete ov[k];used()});
['prem','premAg'].forEach(id=>$(id).addEventListener('input',()=>{render()}));
['fxINR','fxGBP'].forEach(id=>$(id).addEventListener('input',()=>{render()}));
$('cur').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(!b||b.dataset.c===cur)return;if(!fxOf(b.dataset.c)){status('No rate for '+b.dataset.c+' yet.','bad');return}
  cur=b.dataset.c;document.querySelectorAll('#cur button').forEach(x=>x.setAttribute('aria-pressed',x===b));render();status('')});
$('refresh').addEventListener('click',async()=>{const b=$('refresh');b.disabled=true;await load(true);b.disabled=false;status('Live prices refreshed.','ok')});
$('reload').addEventListener('click',()=>{status('');load()});

$('save').addEventListener('click',async()=>{
  const b=$('save');b.disabled=true;status('Saving…');
  const body={premium:$('prem').value,premiumAg:$('premAg').value,overrides:ov,fxOverride:{INR:$('fxINR').value,GBP:$('fxGBP').value}};
  try{const r=await api('/api/prices',{method:'PUT',body:JSON.stringify(body)});
    const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not save.');
    D=d;fill();status('Saved. The catalog now shows these prices.','ok')}
  catch(e){status(e.message,'bad')}finally{b.disabled=false}});
load();   // already signed in? (session cookie)

// ---------- Show prices on the catalog: one switch, saved straight away ----------
function showSwitch(on){$('pswitchCard').hidden=!SITE.features.prices;const b=$('pswitch');b.setAttribute('aria-checked',on);
  $('pswitchNote').textContent=on?'On: customers see prices on the pieces, in the cart and at checkout.':'Off: prices are hidden from customers. They can still browse and send order requests; your team confirms the price.'}
$('pswitch').addEventListener('click',async()=>{const b=$('pswitch'),st=$('pswitchStatus'),on=b.getAttribute('aria-checked')!=='true';
  b.disabled=true;showSwitch(on);st.hidden=false;st.className='status';st.textContent='Saving…';
  try{const r=await api('/api/show-prices',{method:'PUT',body:JSON.stringify({show:on})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not save.');
    if(D)D.showPrices=d.showPrices;showSwitch(d.showPrices);st.className='status ok';st.textContent=d.showPrices?'Prices are now showing on the catalog.':'Prices are now hidden on the catalog.'}
  catch(e){showSwitch(!on);st.className='status bad';st.textContent=e.message}
  finally{b.disabled=false}});

// ---------- Product prices: your own price for a piece, per karat (USD) ----------
let PRODS=null,PW=null,pLoading=null;
const PK=[...(SITE.pricing.sellKarats||['k10','k14','k18','k22']),'ag'];
const PKN={k10:'10K',k14:'14K',k18:'18K',k22:'22K',k24:'24K',ag:'Silver 925'};
const usd2=v=>v==null?'–':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(v);
const SPS=SITE.pricing.smallPieceSurcharge,WR=SITE.pricing.weightRatios||{};
const autoPrice=(w,k)=>{const r=D&&D.rates&&D.rates[k];if(!w||!r)return null;const g=k==='ag'?w.ag:k==='k22'?(w.k14!=null?w.k14*WR.k22:null):w[k];if(g==null)return null;const v=g*r;return SPS&&v<SPS.belowUsd?v+SPS.addUsd:v};
const norm=t=>String(t).toLowerCase().replace(/[\s_-]+/g,'');
async function loadProducts(){
  if(!pLoading)pLoading=Promise.all([fetch(__DATA__.products).then(r=>r.json()),fetch(__DATA__.weights).then(r=>r.json())]).then(([p,w])=>{PRODS=p;PW=w});
  try{await pLoading;$('pcount').textContent=`${PRODS.length.toLocaleString()} pieces can be priced. Type at least 2 characters to search.`;renderOwned();if($('psearch').value)psearch()}
  catch(e){$('pcount').textContent='Could not load the product list. Reload the page to try again.'}}
function prow(p){const [key,code,tab,opt]=p,w=PW[key]||{},own=(D.products||{})[key]||{};
  const ks=PK.filter(k=>k==='ag'?w.ag!=null&&SITE.pricing.silver:w.k14!=null);
  return `<div class="prow" data-key="${esc(key)}"><div class="phead"><b>${esc(code)}</b><span class="small">${esc(tab)}${opt?' · '+esc(opt):''}</span>${Object.keys(own).length?'<span class="otag">Your price</span>':''}<a class="small" href="/#${encodeURIComponent(key.split('#')[0])}" target="_blank" rel="noopener">View ↗</a></div>
  <table class="ptable"><thead><tr><th></th>${ks.map(k=>`<th class="r">${PKN[k]}</th>`).join('')}</tr></thead><tbody>
  <tr><td class="small">Automatic</td>${ks.map(k=>`<td class="r small">${usd2(autoPrice(w,k))}</td>`).join('')}</tr>
  <tr><td class="small">Your price</td>${ks.map(k=>`<td class="r"><div class="num"><span>$</span><input type="number" min="1" step="1" inputmode="decimal" data-pk="${k}" value="${own[k]??''}" placeholder="${autoPrice(w,k)!=null?Math.round(autoPrice(w,k)):''}" aria-label="${esc(code)} ${PKN[k]} your price in USD"></div></td>`).join('')}</tr>
  </tbody></table><div class="row" style="margin-top:8px"><button type="button" class="btn small primary" data-psave>Save</button><button type="button" class="btn small" data-pclear ${Object.keys(own).length?'':'disabled'}>Use automatic prices</button><span class="small" data-pmsg role="status"></span></div></div>`}
function psearch(){if(!PRODS)return;const q=norm($('psearch').value);if(q.length<2){$('plist').innerHTML='';$('pcount').textContent=`${PRODS.length.toLocaleString()} pieces can be priced. Type at least 2 characters to search.`;return}
  const hits=PRODS.filter(p=>norm(p[1]).includes(q)||norm(p[0]).includes(q));
  $('pcount').textContent=hits.length?`${hits.length} match${hits.length>1?'es':''}${hits.length>25?' (showing the first 25)':''}.`:'No piece matches that style number.';
  $('plist').innerHTML=hits.slice(0,25).map(prow).join('')}
function renderOwned(){const keys=Object.keys(D.products||{});if(!PRODS)return;
  const rows=keys.map(k=>PRODS.find(p=>p[0]===k)).filter(Boolean);
  $('powned').innerHTML=rows.length?rows.map(prow).join(''):'<p class="small">None yet. Search for a piece above to set its price.</p>'}
let pT=null;$('psearch').addEventListener('input',()=>{clearTimeout(pT);pT=setTimeout(psearch,150)});
async function psaveRow(row,clear){const key=row.dataset.key,msg=row.querySelector('[data-pmsg]');const prices={};
  if(!clear)row.querySelectorAll('[data-pk]').forEach(i=>{if(i.value.trim()!=='')prices[i.dataset.pk]=i.value.trim()});
  msg.textContent='Saving…';
  try{const r=await api('/api/product-prices',{method:'PUT',body:JSON.stringify({key,prices:clear?{}:prices})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not save.');
    D.products=d.products;renderOwned();psearch();
    const again=document.querySelector(`#plist .prow[data-key="${CSS.escape(key)}"] [data-pmsg]`)||document.querySelector(`#powned .prow[data-key="${CSS.escape(key)}"] [data-pmsg]`);
    if(again)again.textContent=clear?'Back to automatic prices. Live on the catalog now.':'Saved. Live on the catalog now.'}
  catch(e){msg.textContent=e.message}}
['plist','powned'].forEach(id=>$(id).addEventListener('click',e=>{const row=e.target.closest('.prow');if(!row)return;
  if(e.target.closest('[data-psave]'))psaveRow(row,false);if(e.target.closest('[data-pclear]'))psaveRow(row,true)}));
['plist','powned'].forEach(id=>$(id).addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-pk]')){e.preventDefault();psaveRow(e.target.closest('.prow'),false)}}));
}
