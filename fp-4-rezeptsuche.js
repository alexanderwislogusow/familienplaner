/* ---------------- Internet-Rezeptsuche (Wikibooks Kochbuch) ---------------- */
const WB='https://de.wikibooks.org/w/api.php';
const wbClean=t=>t.replace(/<ref[^>]*>[\s\S]*?<\/ref>/g,'').replace(/<!--[\s\S]*?-->/g,'').replace(/<br\s*\/?>/gi,' ').replace(/<[^>]+>/g,'').replace(/\{\{[^{}]*\}\}/g,'').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g,'$1').replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g,'$1').replace(/'{2,}/g,'').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
function wbParse(title,wt){
  const box=(wt.match(/\|\s*Portionen\s*=\s*([^\n|]*)/)||[])[1],zeit=(wt.match(/\|\s*Zubereitungszeit\s*=\s*([^\n|]*)/)||[])[1];
  const sec=n=>{const m=wt.match(new RegExp('==\\s*'+n+'[^=\\n]*==([\\s\\S]*?)(?=\\n==[^=]|$)','i'));return m?m[1]:''};
  const ing=[];sec('Zutaten').split('\n').forEach(l=>{l=l.trim();if(/^\*/.test(l)){const c=wbClean(l.replace(/^\*+/,''));if(c)ing.push(c)}else if(/^;/.test(l)||/^={3,}/.test(l)){const c=wbClean(l.replace(/^[;=\s]+|=+$/g,''));if(c)ing.push('— '+c+' —')}});
  let steps=[];sec('Zubereitung').split('\n').forEach(l=>{l=l.trim();if(!l||/^={2,}/.test(l))return;const c=wbClean(l.replace(/^[#*:]+/,''));if(c)steps.push(c)});
  if(steps.length<2&&steps[0])steps=steps[0].split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ])/).reduce((a,x)=>{if(a.length&&x.length<35)a[a.length-1]+=' '+x;else a.push(x);return a},[]);
  return {title:title.replace(/^Kochbuch\/\s*/,''),url:'https://de.wikibooks.org/wiki/'+encodeURIComponent(title.replace(/ /g,'_')),por:(box||'').trim(),zeit:(zeit||'').trim(),ing,steps};
}
async function wbSearch(q){
  const r=await fetch(WB+'?action=query&list=search&srsearch='+encodeURIComponent(q+' Kochbuch')+'&srnamespace=0&srlimit=20&format=json&origin=*');
  if(!r.ok)throw new Error('http');const j=await r.json();
  return (j.query.search||[]).map(x=>x.title).filter(t=>/^Kochbuch\/\s*\S/.test(t)&&!/Vorlage|Navigation|Druckversion|Hauptseite|Projekt|verwaiste|Rezeptsammlung|Alle Rezepte|Kategorie|Kochbuch\/\s*$/i.test(t)).slice(0,8);
}
async function wbGet(title){
  const r=await fetch(WB+'?action=parse&page='+encodeURIComponent(title)+'&prop=wikitext&redirects=1&format=json&origin=*');
  if(!r.ok)throw new Error('http');const j=await r.json();return wbParse(j.parse.title,j.parse.wikitext['*']);
}

const GAS='https://script.google.com/macros/s/AKfycbxqAhfjbeMmdNUKU1TaFbxJ25kYswUW3Z7CtajLJH-ecm-jlfI8XKg18dWSH2LXt4YM/exec';
const PROXIES=[u=>GAS+'?url='+encodeURIComponent(u),u=>'https://api.allorigins.win/raw?url='+encodeURIComponent(u),u=>'https://corsproxy.io/?url='+encodeURIComponent(u),u=>'https://api.codetabs.com/v1/proxy?quest='+encodeURIComponent(u),u=>'https://thingproxy.freeboard.io/fetch/'+u,u=>'https://api.cors.lol/?url='+encodeURIComponent(u)];
function oneProxy(p,u){return new Promise((res,rej)=>{const ctl=new AbortController(),to=setTimeout(()=>{ctl.abort();rej(new Error('t'))},25000);fetch(p(u),{signal:ctl.signal}).then(r=>r.ok?r.text():Promise.reject(new Error('s'))).then(t=>{clearTimeout(to);t.length>2000&&!/^\s*\{"data":null/.test(t)?res(t):rej(new Error('x'))}).catch(e=>{clearTimeout(to);rej(e)})})}
async function proxyFetch(u,rounds=3){
  for(let i=0;i<rounds;i++){try{return await Promise.any(PROXIES.map(p=>oneProxy(p,u)))}catch(e){}}
  throw new Error('proxy');
}
async function ckSearch(q){
  const h=await proxyFetch('https://www.chefkoch.de/rs/s0/'+encodeURIComponent(q).replace(/%20/g,'+')+'/Rezepte.html');
  const seen=new Set(),out=[];
  for(const m of h.matchAll(/\/rezepte\/(\d+)\/([A-Za-z0-9-]+)\.html/g)){
    if(seen.has(m[1]))continue;seen.add(m[1]);
    out.push({t:m[2].replace(/-/g,' '),u:'https://www.chefkoch.de/rezepte/'+m[1]+'/'+m[2]+'.html',src:'Chefkoch'});
    if(out.length>=8)break;
  }
  return out;
}
const isoMin=v=>{const m=/PT(?:(\d+)H)?(?:(\d+)M)?/.exec(v||'');return m?((+m[1]||0)*60+(+m[2]||0)):0};
const ckKey=u=>{const m=/\/bilder\/(\d+)\//.exec(u);return m?m[1]:u.split('?')[0]};
const ckImgs=(x,h)=>{const out=[];const a=v=>{v=typeof v==='string'?v:(v&&(v.url||v.contentUrl))||'';if(/^https?:\/\//.test(v))out.push(v.replace(/&amp;/g,'&'))};
  [].concat(x||[]).forEach(a);
  for(const m of (h||'').matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)["']/gi))a(m[1]);
  for(const m of (h||'').matchAll(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/gi))a(m[1]);
  return out};
const ckHtmlImgs=(h,u)=>{const id=(/\/rezepte\/(\d+)\//.exec(u)||[])[1];if(!id)return [];
  const t=(h||'').replace(/\\\//g,'/').replace(/&amp;/g,'&');
  const re=new RegExp('https?://[a-z0-9.-]*chefkoch[a-z0-9.-]*/rezepte/'+id+'/bilder/(\\d+)/[a-z0-9_-]+/[^"\'\\s\\\\)<>,]+','gi');
  const out=[];for(const m of t.matchAll(re))out.push(m[0].replace(/\/bilder\/(\d+)\/[a-z0-9_-]+\//i,'/bilder/$1/crop-960x540/'));return out};
const ckUniq=l=>{const seen=new Set();return l.filter(u=>{const k=ckKey(u);if(seen.has(k))return false;seen.add(k);return true}).slice(0,12)};
function oneJson(p,u){return new Promise((res,rej)=>{const ctl=new AbortController(),to=setTimeout(()=>{ctl.abort();rej(new Error('t'))},12000);fetch(p(u),{signal:ctl.signal}).then(r=>r.ok?r.text():Promise.reject(new Error('s'))).then(t=>{clearTimeout(to);const j=JSON.parse(t);j&&j.results?res(j):rej(new Error('x'))}).catch(e=>{clearTimeout(to);rej(e)})})}
async function ckAlbum(u){
  const id=(/\/rezepte\/(\d+)\//.exec(u)||[])[1];if(!id)return [];
  try{const j=await Promise.any(PROXIES.map(p=>oneJson(p,'https://api.chefkoch.de/v2/recipes/'+id+'/images?limit=12&offset=0')));
    return (j.results||[]).map(x=>(x.urlTemplate||'').replace(/<format>|%3Cformat%3E/gi,'crop-960x540')).filter(v=>/^https?:\/\//.test(v))}catch(e){return []}
}
const ckGal=l=>{if(!l||!l.length)return '';
  const im=l.map(u=>`<img src="${esc(u)}" data-o="${esc(u)}" alt="" referrerpolicy="no-referrer" style="flex:0 0 100%;width:100%;height:240px;object-fit:cover;scroll-snap-align:center;border-radius:20px" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='https://images.weserv.nl/?w=900&url='+encodeURIComponent(this.dataset.o)}else{this.remove()}">`).join('');
  return `<div style="position:relative;margin-bottom:10px"><div class="gal" style="display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;border-radius:20px">${im}</div>${l.length>1?`<span class="galn" style="position:absolute;right:10px;bottom:10px;background:rgba(0,0,0,.55);color:#fff;font-weight:800;font-size:.8rem;padding:3px 10px;border-radius:99px">1 / ${l.length} · wischen ↔</span>`:''}</div>`};
async function ckGet(u){
  const [h,album]=await Promise.all([proxyFetch(u),ckAlbum(u)]);let rec=null;
  for(const m of h.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)){
    try{const d=JSON.parse(m[1]);const L=Array.isArray(d)?d:(d['@graph']||[d]);const f=L.find(x=>x&&(x['@type']==='Recipe'||(Array.isArray(x['@type'])&&x['@type'].includes('Recipe'))));if(f){rec=f;break}}catch(e){}
  }
  if(!rec)throw new Error('norecipe');
  let steps=[];const walk=x=>{if(!x)return;if(typeof x==='string'){x.split(/\n+/).forEach(l=>{l=wbClean(l);if(l)steps.push(l)})}else if(Array.isArray(x))x.forEach(walk);else if(x.itemListElement)walk(x.itemListElement);else if(x.text)walk(x.text)};
  walk(rec.recipeInstructions);
  const y=[].concat(rec.recipeYield||[]).map(String).find(v=>/portion|person|stück/i.test(v))||'';
  const mins=isoMin(rec.totalTime);
  return {title:wbClean(rec.name||''),url:u,por:y.replace(/\D*(\d+).*/,'$1'),zeit:mins?mins+' Min.':'',ing:(rec.recipeIngredient||[]).map(wbClean).filter(Boolean),steps,imgs:ckUniq([...album,...ckHtmlImgs(h,u),...ckImgs(rec.image,h)]),src:'Chefkoch'};
}
const extLinks=q=>`<div class="btnrow" style="margin-top:12px"><a class="btn" target="_blank" rel="noopener" href="https://www.chefkoch.de/rs/s0/${encodeURIComponent(q)}/Rezepte.html">🍳 Chefkoch</a><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(q+' Rezept')}">🔎 Google</a></div>`;
function webSheet(k,q,res,state){
  q=q||'';
  sheet(`<h3>🌐 Rezept im Internet suchen</h3>
  <div class="voice" style="box-shadow:none;background:var(--amber2)"><button class="mic" style="background:linear-gradient(135deg,#f0a53a,#d98a1c)" data-a="webMic">🎤</button><input id="wIn" value="${esc(q)}" placeholder="Gericht, z. B. Gulasch" enterkeyhint="search" autocomplete="off"></div>
  <div class="btnrow" style="margin-top:10px"><button class="btn amber big" data-a="webGo" data-k="${k||''}">🔎 Suchen</button></div>
  ${state==='load'?'<div class="empty">Suche läuft … das kann bis zu 20 Sekunden dauern</div>':''}
  ${state==='more'?'<p class="hint" style="margin-top:10px">Weitere Treffer werden noch gesucht …</p>':''}
  ${state==='err'?'<div class="empty">Die Suche hat gerade nicht geklappt. Bitte gleich noch einmal versuchen.</div>':''}
  ${res&&!res.length&&state!=='more'?`<div class="empty">Dazu wurde nichts gefunden. Versuch ein einfacheres Wort oder suche direkt bei:</div>${extLinks(q)}`:''}
  ${res&&res.length?`<div class="menu" style="margin-top:12px">${res.map(x=>`<button class="mi" data-a="webOpen" data-w="${esc(x.w||'')}" data-u="${esc(x.u||'')}" data-k="${k||''}" data-q="${esc(q)}">🍽️ ${esc(x.t)} <small style="color:var(--muted);font-weight:700">· ${x.src}</small></button>`).join('')}</div>${extLinks(q)}`:''}
  <p class="hint" style="margin-top:12px">Quellen: Chefkoch und Wikibooks Kochbuch</p>`);
  if(!res&&!state)setTimeout(()=>$('wIn')&&$('wIn').focus(),250);
}
async function webRun(k,q){
  q=q.trim();if(!q)return;k=k||S.wk||key(S.sel);S.wk=k;S.wq=q;const id=S.wid=(S.wid||0)+1;S.wres=[];let pend=2,fail=0;
  webSheet(k,q,null,'load');
  const done=(list,ok)=>{if(id!==S.wid)return;pend--;if(!ok)fail++;S.wres=[...S.wres,...list];
    if(!$('wIn'))return;
    if(S.wres.length)webSheet(k,q,S.wres,pend?'more':null);else if(pend)webSheet(k,q,null,'load');else webSheet(k,q,fail===2?null:[],fail===2?'err':null)};
  ckSearch(q).then(l=>done(l,true),e=>{console.warn('ck',e);done([],false)});
  wbSearch(q).then(t=>done(t.map(x=>({t:x.replace(/^Kochbuch\/\s*/,''),w:x,src:'Wikibooks'})),true),()=>done([],false));
}
async function webOpen(w,u,k,q){
  sheet('<div class="empty">Rezept wird geladen …</div>');
  try{
    const r=u?await ckGet(u):await wbGet(w);S.wr=r;const days=[0,1,2,3,4,5,6].map(j=>key(add(new Date(),j)));k=k||key(S.sel);
    sheet(`<div class="recipe">${ckGal(r.imgs)||`<span class="re" style="font-size:2.6rem;width:76px;height:76px;border-radius:24px;display:grid;place-items:center;background:var(--amber2)">🍽️</span>`}<h2>${esc(r.title)}</h2><div class="meta" style="display:flex;gap:6px;flex-wrap:wrap">${r.zeit?`<span class="mt">⏱ ${esc(r.zeit)}</span>`:''}${r.por?`<span class="mt">👥 ${esc(r.por)} Portionen</span>`:''}<span class="mt">🌐 Internet</span></div>
    <h4>Zutaten</h4>${r.ing.length?`<ul>${r.ing.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<p class="hint">Keine Zutatenliste gefunden – siehe Originalseite.</p>'}
    <h4>Zubereitung</h4>${r.steps.length?`<ol>${r.steps.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`:'<p class="hint">Keine Schritte gefunden – siehe Originalseite.</p>'}
    <p class="hint" style="margin-top:12px">Quelle: <a href="${r.url}" target="_blank" rel="noopener">${r.src||'Wikibooks Kochbuch'}</a>${r.src?'':' (CC BY-SA)'} · Originalseite öffnen für Fotos und Bewertungen</p>
    <h4>In den Essensplan</h4><label class="field"><select id="rDay">${(days.includes(k)?days:[k,...days]).map(d=>`<option value="${d}" ${d===k?'selected':''}>${esc(dayLabel(d))}${meal(d)?' – '+esc(meal(d)):''}</option>`).join('')}</select></label>
    <div class="btnrow"><button class="btn" data-a="webShop">🛒 Zutaten auf die Liste</button><button class="btn" data-a="favAddName" data-v="${esc(r.title)}">⭐ Merken</button><button class="btn" data-a="webBack" data-k="${k}" data-q="${esc(q||S.wq||'')}">‹ Zurück</button><button class="btn amber" data-a="webPlan">Eintragen</button></div></div>`);
  }catch(e){sheet('<div class="empty">Das Rezept konnte gerade nicht geladen werden. Bitte noch einmal versuchen.</div><div class="btnrow"><button class="btn" data-a="webBack" data-k="'+(k||'')+'" data-q="'+esc(q||'')+'">‹ Zurück</button></div>')}
}
function ideaSheet(k,cat){
  cat=cat||S.ideaCat||'Alle';S.ideaCat=cat;const pool=RECIPES.filter(r=>cat==='Alle'||r.cat===cat);
  const pick=[...pool].sort(()=>Math.random()-.5).slice(0,4);
  sheet(`<h3>💡 Ideen für ${esc(dayLabel(k))}</h3><div class="filters">${CATS.map(c=>`<button class="chipbtn ${cat===c?'on':''}" data-a="ideaCat" data-c="${c}" data-k="${k}">${CATI[c]} ${c}</button>`).join('')}</div>
  <div class="rgrid" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr))">${pick.map(r=>`<button class="rc" data-a="recipe" data-id="${r.id}" data-k="${k}"><span class="re cat-${r.cat}">${r.icon}</span><b>${esc(r.name)}</b><span class="meta"><span class="mt">⏱ ${r.min} Min.</span></span></button>`).join('')}</div>
  <div class="btnrow" style="margin-top:14px"><button class="btn amber big" data-a="ideaCat" data-c="${cat}" data-k="${k}">🔄 Andere Ideen</button></div>`);
}
function weekMealsSheet(){
  const m=monday(S.sel);
  sheet(`<h3>🗓️ Essen der Woche</h3><p class="hint">${fmt(m,{day:'numeric',month:'long'})} – ${fmt(add(m,6),{day:'numeric',month:'long'})} · wird beim Tippen gespeichert</p>${[0,1,2,3,4,5,6].map(j=>{const k=key(add(m,j));return `<div class="wmeal"><b>${WD[j]} ${add(m,j).getDate()}.</b><input data-meal="${k}" value="${esc(meal(k))}" placeholder="—"><button class="btn sm" data-a="favs" data-k="${k}">⭐</button><button class="btn sm" data-a="idea" data-k="${k}">💡</button></div>`}).join('')}<button class="btn green big" style="margin-top:14px" data-a="weekMealShop">🛒 Zutaten der Woche auf die Einkaufsliste</button><button class="btn primary big" style="margin-top:10px" data-a="closeSheet">Fertig</button>`);
}
function moreSheet(){
  sheet(`<h3>⚙️ Mehr</h3><div class="menu">
  <div class="mi" style="cursor:default">👤 <span style="flex:1">Ich bin <input id="meIn" value="${esc(ls.get('me',''))}" placeholder="z. B. Papa" style="width:130px;padding:8px 10px;border-radius:11px;border:2px solid var(--line);font-weight:800"></span><button class="btn sm" data-a="saveMe">OK</button></div>
  <button class="mi" data-a="parentArea">🔒 <span style="flex:1">Eltern-Bereich</span><small class="muted">Belohnungen · Aufgabenplan · PIN</small></button>
  <button class="mi" data-a="backupExport">💾 <span style="flex:1">Backup als Datei speichern</span></button>
  <button class="mi" data-a="backupImport">📂 <span style="flex:1">Backup / Termine aus Datei laden</span></button>
  <button class="mi" data-a="calendar">📅 <span style="flex:1">Kalender &amp; Google Kalender</span><small class="muted">.ics laden / speichern</small></button>
  <button class="mi" data-a="remindCfg">🔔 <span style="flex:1">Termin-Erinnerungen</span><b style="margin-left:auto">${remindCfg().enabled===false?'Aus':'An'}</b></button>
  <button class="mi" data-a="wake">💡 Bildschirm anlassen: <b style="margin-left:auto">${ls.get('wake',false)?'An':'Aus'}</b></button>
  <button class="mi" data-a="install">📲 Als App auf den Startbildschirm</button>
  <button class="mi" data-a="whatsNew">✨ Was ist neu in ${VERSION}?</button>
  <div class="mi" style="cursor:default;display:block">☁️ ${S.mode==='cloud'?`Familienkonto: <b>${esc((auth&&auth.currentUser&&auth.currentUser.email)||'')}</b><div class="hint">Auf allen Geräten mit diesem Konto anmelden – dann ist alles synchron.</div>`:'Testmodus: Daten nur auf diesem Gerät. Tipp: Backup als Datei speichern.'}</div>
  ${S.mode==='cloud'?'<button class="mi" data-a="logout" style="color:var(--red)">🚪 Abmelden</button>':'<button class="mi" data-a="toLogin">☁️ Familienkonto verbinden</button>'}
  </div><p class="hint" style="text-align:center;margin-top:12px">Familienplaner ${VERSION}</p>`);
}
