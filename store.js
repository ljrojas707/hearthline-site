/* Hearthline store: loads products from Fourthwall (through /api/fw on Vercel),
   fills the set boxes with real mockups and prices, and runs the bag and checkout.
   If the API is not reachable (local preview, token missing) the page keeps its placeholders. */
{
const $=s=>document.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();

/* How product names map to sets and pieces. A product belongs to a set when its name
   contains one of the set's words, and to a piece by its garment word.
   To pin a product by hand, add its Fourthwall slug to PIN, e.g. 'my-hoodie-slug':'vol-001/set-1/hoodie'. */
const SETWORDS={
 'vol-001/set-1':['snath'],'vol-001/set-2':['duchas'],'vol-001/set-3':['solas'],
 'vol-002/set-1':['bottega'],'vol-002/set-2':['radici'],'vol-002/set-3':['luce'],
 'vol-003/set-1':['sashiko'],'vol-003/set-2':['irori'],'vol-003/set-3':['aizome'],
 'vol-004/set-1':['μαιανδρος','maiandros','meander'],'vol-004/set-2':['κεντημα','kentima','kentema'],'vol-004/set-3':['ελια','elia'],
 'vol-005/set-1':['luadh'],'vol-005/set-2':['teallach'],'vol-005/set-3':['fir-chlis','fir chlis','firchlis','nimble men']
};
const PIECEWORDS=[['hoodie',['hoodie','hooded','zip']],['pants',['pant','jogger','trouser','bottom']],['shirt',['shirt','tee','crew','top','long sleeve']]];
const PIN={};

const S={cfg:{checkout:'',currency:'USD',collection:'all'},products:[],slots:{},cart:null,ok:false};
const api=async(p,body)=>{const r=await fetch('/api/fw?p='+encodeURIComponent(p),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});if(!r.ok)throw new Error('fw '+r.status);return r.json()};

const imgs=(p,vs)=>{const a=[...(p.images||[]),...(vs||p.variants||[]).flatMap(v=>v.images||[])];const seen=new Set();return a.filter(i=>i&&i.url&&!seen.has(i.url)&&seen.add(i.url))};
const price=v=>v&&(v.unitPrice||v.price);
const money=m=>{if(!m)return'';try{return new Intl.NumberFormat(undefined,{style:'currency',currency:m.currency||S.cfg.currency}).format(m.value)}catch{return m.value+' '+(m.currency||'')}};
const minPrice=p=>{const ps=(p.variants||[]).map(price).filter(Boolean);return ps.sort((a,b)=>a.value-b.value)[0]};
const inStock=v=>!v.stock||v.stock.type==='UNLIMITED'||v.stock.inStock!==false&&(v.stock.inStock||v.stock.quantity>0||v.stock.type!=='LIMITED');
const attr=(v,k)=>{const a=v.attributes||{};const x=a[k]||a[k[0].toUpperCase()+k.slice(1)];return x?(x.name||x.value||x):''};

function slotOf(p){
 if(PIN[p.slug])return PIN[p.slug];
 const n=norm(p.name+' '+(p.slug||''));
 const set=Object.keys(SETWORDS).find(k=>SETWORDS[k].some(w=>n.includes(w)));if(!set)return null;
 const piece=PIECEWORDS.find(([,ws])=>ws.some(w=>n.includes(w)));
 return piece?set+'/'+piece[0]:null;
}

async function loadCol(slug){
 const out=[];for(let page=0;page<20;page++){const d=await api(`/v1/collections/${encodeURIComponent(slug)}/products?size=50&page=${page}`);out.push(...(d.results||[]).filter(p=>p.type!=='BUNDLE'));if(!d.paging||!d.paging.hasNextPage)break}
 return out;
}
async function loadAll(){
 let out=[];try{out=await loadCol(S.cfg.collection)}catch(e){}
 if(!out.length){ /* fall back to every collection in the shop */
  const cs=await api('/v1/collections');const seen=new Set();
  for(const c of (cs.results||[])){try{for(const p of await loadCol(c.slug))if(!seen.has(p.id||p.slug)){seen.add(p.id||p.slug);out.push(p)}}catch(e){}}
 }
 return out;
}

/* front photo, plus the second photo (the back) that fades in on hover */
const pics=p=>{const [a,b]=imgs(p);if(!a)return'';return `<img class="front" src="${esc(a.url)}" alt="${esc(p.name)}" loading="lazy">`+(b?`<img class="back" src="${esc(b.url)}" alt="" loading="lazy">`:'')};
/* paint the page with real products */
function paint(){
 if(!S.ok)return;
 $$('[data-fw-slot]').forEach(box=>{
  const p=S.slots[box.dataset.fwSlot];if(!p||box.dataset.painted===p.slug)return;box.dataset.painted=p.slug;
  box.querySelector('.im').innerHTML=pics(p);
  box.querySelector('h4').textContent=p.name;
  const soon=box.querySelector('.soon');soon.textContent=(p.variants||[]).some(inStock)?money(minPrice(p)):'Sold out';soon.className='soon price';
  box.classList.add('live');box.tabIndex=0;box.setAttribute('role','button');box.setAttribute('aria-label','View '+p.name);
 });
 $$('[data-set]').forEach(card=>{
  const ps=['hoodie','shirt','pants'].map(k=>S.slots[card.dataset.set+'/'+k]).filter(Boolean);if(!ps.length||card.dataset.painted)return;card.dataset.painted=1;
  const lo=ps.map(minPrice).filter(Boolean).sort((a,b)=>a.value-b.value)[0];
  const s=card.querySelector('.soon');if(s&&lo){s.textContent='From '+money(lo);s.className='soon price'}
  const im=card.querySelector('.im');if(im&&imgs(ps[0]).length){im.classList.add('photo');im.innerHTML=pics(ps[0])}
 });
}

/* product details: Fourthwall's own info (materials, returns, size guide) plus Hearthline care */
const ALLOW=new Set(['P','UL','OL','LI','STRONG','B','EM','I','BR','TABLE','THEAD','TBODY','TR','TH','TD','H4','H5','SPAN','IMG']);
function clean(html){
 if(!html)return'';const d=new DOMParser().parseFromString(String(html),'text/html');
 const walk=n=>{for(const c of [...n.childNodes]){if(c.nodeType===1){if(/^(SCRIPT|STYLE|IFRAME|OBJECT|TEMPLATE)$/.test(c.tagName)){c.remove();continue}if(!ALLOW.has(c.tagName)){c.replaceWith(...c.childNodes);continue}
  for(const a of [...c.attributes])if(!(c.tagName==='IMG'&&a.name==='src'&&/^https:/.test(a.value))&&!(a.name==='colspan'||a.name==='rowspan'))c.removeAttribute(a.name);walk(c)}else if(c.nodeType!==3)c.remove()}};
 walk(d.body);return d.body.innerHTML;
}
const CARE=`<ul><li>Turn inside out and machine wash cold (30°C / 86°F) with similar colours.</li><li>Use a mild detergent. No bleach or fabric softener.</li><li>Line dry for best results, or tumble dry on low.</li><li>Iron inside out on low heat. Never iron directly on the print.</li><li>Do not dry clean.</li><li>Fleece pieces can shed a little lint at first, so wash them separately the first few times.</li></ul>`;
function fitLine(p){const t=(p.additionalInformation||[]).map(x=>x.bodyHtml||'').join(' ').toLowerCase();return /boxy/.test(t)?'Boxy fit: wide and slightly cropped. Take your usual size for the boxy look, or size down for a closer fit.':/relaxed/.test(t)?'Relaxed fit: roomy through the body. Take your usual size.':/regular/.test(t)?'Regular fit: true to size. Size up for a looser fit.':''}
function extras(p,sizes){
 const info=p.additionalInformation||[],get=t=>info.find(x=>x.type===t),det=get('MORE_DETAILS'),ret=get('GUARANTEE_AND_RETURNS');
 const sg=p.sizeGuide,sgHtml=sg?(typeof sg==='string'?clean(sg):clean(sg.bodyHtml||sg.html||'')+(sg.imageUrl||sg.image?.url?`<img src="${esc(sg.imageUrl||sg.image.url)}" alt="Size chart">`:'')):'';
 const fit=fitLine(p);
 const rows=[
  ['Size & fit',(sgHtml||'')+(fit?`<p>${esc(fit)}</p>`:'')+(sizes.length?`<p>Available in ${esc(sizes.join(', '))}.</p>`:'')+(sgHtml?'':'<p>Measure a piece you love lying flat and compare. Need help choosing? Get in touch before you order.</p>'),true],
  ['Materials & details',det?clean(det.bodyHtml):'',false],
  ['Washing & care',CARE,false],
  [ret?ret.title||'Quality guarantee & returns':'',ret?clean(ret.bodyHtml):'',false],
  ...info.filter(x=>x!==det&&x!==ret&&x.bodyHtml).map(x=>[x.title||'More',clean(x.bodyHtml),false])
 ].filter(r=>r[0]&&r[1]);
 return `<div class="acc">${rows.map(([t,b,o])=>`<details${o?' open':''}><summary>${esc(t)}</summary><div class="ab">${b}</div></details>`).join('')}</div>`;
}
/* product sheet */
const sheet=document.createElement('dialog');sheet.className='sheet';document.body.appendChild(sheet);
function openProduct(p){
 const ims=imgs(p),vs=p.variants||[];
 const colors=[...new Set(vs.map(v=>attr(v,'color')).filter(Boolean))],sizes=[...new Set(vs.map(v=>attr(v,'size')).filter(Boolean))];
 let color=colors[0]||'',size=sizes.length===1?sizes[0]:'';
 const pick=()=>vs.find(v=>(!colors.length||attr(v,'color')===color)&&(!sizes.length||attr(v,'size')===size))||(vs.length===1?vs[0]:null);
 sheet.innerHTML=`<button class="x" type="button" aria-label="Close">×</button><div class="sg"><div class="gal"><div class="main" id="gm"></div><div class="th scroll" id="gt"></div></div>
  <div class="info"><h3>${esc(p.name)}</h3><p class="pr" id="pr"></p>
  ${colors.length>1?`<p class="lab">Colour</p><div class="opts" id="oc">${colors.map(c=>`<button type="button" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>`:''}
  ${sizes.length?`<p class="lab">Size</p><div class="opts" id="os">${sizes.map(z=>`<button type="button" data-s="${esc(z)}">${esc(z)}</button>`).join('')}</div>`:''}
  <button class="pill add" id="add" type="button">Add to bag</button><p class="msg" id="msg" role="status"></p>
  <div class="desc">${clean(p.description)}</div>${extras(p,sizes)}</div></div>`;
 const gal=()=>{const cv=colors.length?vs.filter(v=>attr(v,'color')===color):vs;const list=(()=>{const seen=new Set(),out=[];for(const i of [...cv.flatMap(v=>v.images||[]),...(p.images||[])])if(i&&i.url&&!seen.has(i.url)){seen.add(i.url);out.push(i)}return out.length?out:ims})();
  const show=k=>{const i=list[k];sheet.querySelector('#gm').innerHTML=i?`<img src="${esc(i.url)}" alt="${esc(p.name)}">`:'<div class="ph"></div>';$$('#gt button',sheet).forEach((b,j)=>b.setAttribute('aria-current',j===k))};
  sheet.querySelector('#gt').innerHTML=list.length>1?list.map((i,k)=>`<button type="button" data-g="${k}" aria-label="Photo ${k+1}"><img src="${esc(i.url)}" alt="" loading="lazy"></button>`).join(''):'';
  sheet._show=show;sheet._n=list.length;sheet._k=0;show(0)};
 let lastColor=null;
 const upd=()=>{if(color!==lastColor){lastColor=color;gal()}const v=pick();$$('#oc button',sheet).forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===color));
  $$('#os button',sheet).forEach(b=>{b.setAttribute('aria-pressed',b.dataset.s===size);const vv=vs.find(x=>attr(x,'size')===b.dataset.s&&(!colors.length||attr(x,'color')===color));b.disabled=!vv||!inStock(vv)});
  sheet.querySelector('#pr').textContent=money(price(v)||minPrice(p));const add=sheet.querySelector('#add');
  add.disabled=!v||!inStock(v);add.textContent=!v?'Choose a size':inStock(v)?'Add to bag':'Sold out'};
 sheet.onclick=async e=>{
  if(e.target===sheet||e.target.closest('.x'))return sheet.close();
  const g=e.target.closest('[data-g]');if(g){sheet._k=+g.dataset.g;sheet._show(sheet._k)}
  if(e.target.closest('#gm')&&sheet._n>1){sheet._k=(sheet._k+1)%sheet._n;sheet._show(sheet._k)}
  const c=e.target.closest('[data-c]'),z=e.target.closest('[data-s]');
  if(c){color=c.dataset.c;upd()}if(z){size=z.dataset.s;upd()}
  if(e.target.closest('#add')){const v=pick();if(!v)return;const m=sheet.querySelector('#msg');m.textContent='Adding…';
   try{await addToCart(v.id,1);m.textContent='Added to your bag.';setTimeout(()=>{sheet.close();openBag()},500)}catch{m.textContent='Could not add that. Try again in a moment.'}}
 };
 sheet.onkeydown=e=>{if(sheet._n>1&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){sheet._k=(sheet._k+(e.key==='ArrowRight'?1:sheet._n-1))%sheet._n;sheet._show(sheet._k)}};
 upd();sheet.showModal();
}
document.addEventListener('click',e=>{const b=e.target.closest('.box.live');if(b){const p=S.slots[b.dataset.fwSlot];if(p)openProduct(p)}});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('.box.live')){e.preventDefault();e.target.click()}});

/* cart */
const CK='hl_cart';
const getId=()=>{try{return localStorage.getItem(CK)}catch{return null}},setId=id=>{try{id?localStorage.setItem(CK,id):localStorage.removeItem(CK)}catch{}};
async function ensureCart(){let id=getId();if(id){try{S.cart=await api('/v1/carts/'+id);return S.cart}catch{setId(null)}}S.cart=await api('/v1/carts',{currency:S.cfg.currency});setId(S.cart.id);return S.cart}
async function addToCart(variantId,quantity){const c=await ensureCart();S.cart=await api(`/v1/carts/${c.id}/add`,{items:[{variantId,quantity}]});count()}
async function changeQty(variantId,quantity){S.cart=await api(`/v1/carts/${S.cart.id}/change`,{items:[{variantId,quantity}]});count();drawBag()}
async function removeItem(variantId){S.cart=await api(`/v1/carts/${S.cart.id}/remove`,{items:[{variantId}]});count();drawBag()}
const items=()=>(S.cart&&S.cart.items)||[];
const count=()=>{const n=items().reduce((a,i)=>a+(i.quantity||0),0);$$('[data-cart]').forEach(a=>a.textContent=`Bag (${n})`)};

const bag=document.createElement('dialog');bag.className='bag-d';document.body.appendChild(bag);
function drawBag(){
 const its=items();
 const sub=S.cart&&S.cart.totals&&(S.cart.totals.subtotal||S.cart.totals.total);
 const co=S.cfg.checkout&&S.cart?`https://${S.cfg.checkout}/checkout/?cartCurrency=${encodeURIComponent(S.cfg.currency)}&cartId=${encodeURIComponent(S.cart.id)}`:'';
 bag.innerHTML=`<div class="bh"><h3>Bag</h3><button class="x" type="button" aria-label="Close">×</button></div>
 ${its.length?`<ul class="bl">${its.map(i=>{const v=i.variant||{},p=v.product||i.product||{},im=(v.images||[])[0]||imgs(p)[0];const vid=v.id||i.variantId;
  return `<li><div class="bi">${im?`<img src="${esc(im.url)}" alt="">`:''}</div><div><b>${esc(p.name||v.name||'Item')}</b><span>${esc([attr(v,'color'),attr(v,'size')].filter(Boolean).join(' · ')||v.name||'')}</span><span>${esc(money(price(v)))}</span>
  <div class="q"><button type="button" data-q="${esc(vid)}" data-n="${i.quantity-1}" aria-label="One less">−</button><em>${i.quantity}</em><button type="button" data-q="${esc(vid)}" data-n="${i.quantity+1}" aria-label="One more">+</button><button type="button" class="rm" data-rm="${esc(vid)}">Remove</button></div></div></li>`}).join('')}</ul>
  <div class="bf">${sub?`<p><span>Subtotal</span><b>${esc(money(sub))}</b></p>`:''}<p class="small">Shipping and taxes are worked out at checkout.</p>
  ${co?`<a class="pill" href="${esc(co)}">Checkout</a>`:'<p class="small">Checkout is not connected yet.</p>'}</div>`
  :'<p class="empty">Your bag is empty.</p><a class="pill" href="#shop" data-jump data-close>Shop the collection</a>'}`;
}
async function openBag(){drawBag();if(!bag.open)bag.showModal();if(S.ok&&getId()&&!S.cart){try{await ensureCart();drawBag();count()}catch{}}}
bag.addEventListener('click',async e=>{
 if(e.target===bag||e.target.closest('.x')||e.target.closest('[data-close]'))return bag.close();
 const q=e.target.closest('[data-q]'),r=e.target.closest('[data-rm]');
 try{if(q){const n=+q.dataset.n;n<1?await removeItem(q.dataset.q):await changeQty(q.dataset.q,n)}if(r)await removeItem(r.dataset.rm)}catch{}
});
document.addEventListener('click',e=>{const a=e.target.closest('[data-cart]');if(!a||!S.ok)return;e.preventDefault();e.stopImmediatePropagation();openBag()},true);

/* boot */
(async()=>{
 try{
  const r=await fetch('/api/config');if(!r.ok)return;S.cfg={...S.cfg,...await r.json()};
  S.products=await loadAll();
  for(const p of S.products){const k=slotOf(p);if(k&&!S.slots[k])S.slots[k]=p}
  S.ok=true;document.documentElement.classList.add('store-live');
  const unmatched=S.products.filter(p=>!Object.values(S.slots).includes(p)).map(p=>p.name);
  if(unmatched.length)console.info('Hearthline: products not placed on the site (rename them or add to PIN in store.js):',unmatched);
  paint();
  new MutationObserver(()=>paint()).observe(document.body,{childList:true,subtree:true});
  if(getId()){try{S.cart=await api('/v1/carts/'+getId());count()}catch{setId(null)}}
 }catch(e){console.info('Hearthline: store offline, showing placeholders.',e.message)}
})();
}
