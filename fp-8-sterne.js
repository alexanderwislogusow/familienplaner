/* ---------------- Sterne-Konto & Belohnungen ---------------- */
const RSTART='2026-12-07';
const R=()=>S.data.meta.rewards||{};
const rStart=()=>R().start||RSTART;
const rTiers=()=>[...(R().tiers||[])].sort((a,b)=>a.n-b.n);
const rLog=()=>R().log||[];
const rSave=o=>{const n={...R(),...o};Object.keys(n).forEach(k=>{if(n[k]===undefined)delete n[k]});put('meta','rewards',n,false)};
const MI='display:flex;align-items:center;gap:8px;width:100%';

/* Aufgaben-Einstellungen: Sterne/Minus je Aufgabe, entfernte Aufgaben */
const TC=()=>S.data.meta.tcfg||{};
const tcSave=o=>{const n={...TC(),...o};Object.keys(n).forEach(k=>{if(n[k]===undefined)delete n[k]});put('meta','tcfg',n,false)};
const pts=id=>{const x=(TC().pts||{})[id]||{};return {p:x.p??1,m:x.m??1}};
const isHidden=(id,kid)=>!!(TC().hide||{})[id+'-'+kid];
function tfx(ts,kid){return ts.filter(t=>!isHidden(t.id,kid))}
function taskName(id){
  if(id.startsWith('c_')){const c=ctasks().find(x=>x.id===id.slice(2));return c?{t:c.t,i:c.i||'⭐'}:{t:'Aufgabe',i:'⭐'}}
  const x=famPlan().tasks.find(t=>t.id===id);if(x)return {t:x.t+(x.sub?' ('+x.sub+')':''),i:x.i||'⭐'}
  return {t:id,i:'⭐'};
}

function dayNet(k,kid){
  let d=0,m=0;
  tasksFor(parse(k),kid).forEach(t=>{const q=pts(t.id);if(isDone(k,kid,t.id))d+=q.p;else m+=q.m});
  return {d,m};
}
function balance(kid){
  const today=key(new Date());let bal=0;
  for(let k=rStart();k<today;k=key(add(parse(k),1))){const x=dayNet(k,kid);bal=Math.max(0,bal+x.d-x.m)}
  if(today>=rStart())bal+=dayNet(today,kid).d;
  const spent=rLog().filter(x=>x.kid===kid).reduce((s,x)=>s+x.n,0);
  return Math.max(0,bal-spent);
}
const rewardsActive=()=>rTiers().length>0||!!R().goal;
/* Eltern-Schutz: PIN-Pflicht, sobald Belohnungen aktiv sind (und im
   Eltern-Bereich immer). PIN liegt nur als Hash in den Daten (fp-10). */
async function parentOk(what){return pinGate(what)}
const rBar=p=>`<div style="height:10px;border-radius:99px;background:var(--c2,#e8e8f0);overflow:hidden"><div style="width:${Math.max(0,Math.min(100,p))}%;height:100%;border-radius:99px;background:var(--c,#7c5cff);transition:width .5s"></div></div>`;

function decorate(){
  if(S.view!=='heute'||!$('main'))return;
  const bals={};
  document.querySelectorAll('#main .kid').forEach(sec=>{
    const head=sec.querySelector('.kid-head');if(!head)return;
    const kid=sec.dataset.kidkey,b=bals[kid]=balance(kid),tiers=rTiers();
    const st=sec.querySelector('.stars');if(st)st.textContent='⭐ '+b+(b===1?' Stern':' Sterne');
    const nxt=tiers.find(t=>t.n>b),can=tiers.filter(t=>t.n<=b).pop();
    let info;
    if(can&&nxt)info=`🎁 ${esc(can.i||'')} ${esc(can.t)} kannst du einlösen – noch ${nxt.n-b} ⭐ bis ${esc(nxt.i||'')} ${esc(nxt.t)}.`;
    else if(can)info=`🎁 ${esc(can.i||'')} ${esc(can.t)} kannst du einlösen!`;
    else if(nxt)info=`Noch ${nxt.n-b} ⭐ bis ${esc(nxt.i||'🎁')} ${esc(nxt.t)}.`;
    else info='Noch keine Belohnungen festgelegt.';
    const html=`<div style="margin:4px 0 10px"><div style="font-weight:800;font-size:.9rem;margin-bottom:6px">${info}</div>${nxt?rBar(b/nxt.n*100):''}<button class="btn sm" style="margin-top:8px" data-a="rewards" data-kid="${kid}">🏆 Belohnungen</button></div>`;
    head.insertAdjacentHTML('afterend',html);
  });
  const g=R().goal,w=document.querySelector('#main .kidswrap');
  if(g&&w){
    const sum=kidKeys().reduce((s,kd)=>s+(bals[kd]??balance(kd)),0),ok=sum>=g.n;
    w.insertAdjacentHTML('beforeend',`<section class="card" style="grid-column:1/-1"><h2><span class="ic vio">${esc(g.i||'🏆')}</span>Gemeinsames Ziel: ${esc(g.t)}</h2>${rBar(sum/g.n*100)}<div style="font-weight:800;margin:8px 0">⭐ ${sum} von ${g.n} · ${ok?'geschafft! 🎉':'noch '+(g.n-sum)+' zusammen'}</div>${ok?'<button class="btn amber" data-a="goalRedeem">🎁 Ziel einlösen</button>':''}</section>`);
  }
}
const _doRender=doRender;
doRender=function(){_doRender();decorate()};

function rewardsSheet(kid){
  const b=balance(kid),ts=rTiers(),hist=rLog().filter(x=>x.kid===kid).slice(-3).reverse();
  sheet(`<h3>${kidIcon(kid)} ${esc(kidName(kid))}: ⭐ ${b}</h3>
  ${ts.length?`<div class="menu">${ts.map(t=>{const ok=b>=t.n;return `<button class="mi" style="${MI};${ok?'':'opacity:.55'}" data-a="rwRedeem" data-id="${t.id}" data-kid="${kid}"><span>${esc(t.i||'🎁')} ${esc(t.t)}</span><b style="margin-left:auto">${ok?'Einlösen · ':'noch '+(t.n-b)+' · '}⭐ ${t.n}</b></button>`}).join('')}</div>`:'<div class="empty">Noch keine Belohnungen festgelegt.</div>'}
  ${hist.length?`<p class="hint" style="margin-top:10px">Zuletzt eingelöst: ${hist.map(x=>esc(x.t)+' ('+fmt(parse(x.at),{day:'numeric',month:'numeric'})+')').join(', ')}</p>`:''}
  <div class="btnrow" style="margin-top:10px"><button class="btn soft" data-a="rwManage">⚙️ Verwalten (Mama/Papa)</button><button class="btn primary" data-a="closeSheet">Schließen</button></div>`);
}
function manageSheet(){
  const g=R().goal,nh=Object.values(TC().hide||{}).filter(Boolean).length;
  sheet(`<h3>⚙️ Belohnungen verwalten</h3>
  <p class="hint" style="margin-bottom:10px">Zählung seit ${fmt(parse(rStart()),{day:'numeric',month:'long',year:'numeric'})}. Standard: ein ⭐ pro erledigter Aufgabe, −1 ⭐ pro unerledigter Aufgabe am Tagesende (nie unter 0). Pro Aufgabe änderbar über den ⋯-Knopf an der Aufgabe.</p>
  <div class="menu" style="margin-bottom:10px">${kidKeys().map(kd=>{const tk=tasksFor(new Date(),kd),pl=tk.reduce((s,t)=>s+pts(t.id).p,0),mi=tk.reduce((s,t)=>s+pts(t.id).m,0),got=tk.filter(t=>isDone(key(new Date()),kd,t.id)).reduce((s,t)=>s+pts(t.id).p,0),risk=tk.filter(t=>!isDone(key(new Date()),kd,t.id)).reduce((s,t)=>s+pts(t.id).m,0);return `<div class="mi" style="cursor:default;display:block">${kidIcon(kd)} <b>${esc(kidName(kd))}</b>: ⭐ ${balance(kd)}<div class="hint">Heute möglich +${pl} ⭐ · bei Nichtstun −${mi} ⭐ · schon geholt +${got}, noch offen −${risk}</div></div>`}).join('')}</div>
  <div class="menu">${rTiers().map(t=>`<button class="mi" style="${MI}" data-a="rwEdit" data-id="${t.id}"><span>${esc(t.i||'🎁')} ${esc(t.t)}</span><b style="margin-left:auto">⭐ ${t.n}</b></button>`).join('')}<button class="mi" style="${MI}" data-a="rwEdit" data-id="">＋ Neue Belohnung</button></div>
  <div class="menu" style="margin-top:10px"><button class="mi" style="${MI}" data-a="rwGoal">${g?`<span>${esc(g.i||'🏆')} Gemeinsames Ziel: ${esc(g.t)}</span><b style="margin-left:auto">⭐ ${g.n}</b>`:'🏆 Gemeinsames Ziel festlegen'}</button>${nh?`<button class="mi" style="${MI}" data-a="rwHidden">↩️ Entfernte Aufgaben (${nh})</button>`:''}<button class="mi" style="${MI}" data-a="rwPin">🔒 ${R().pinHash||R().pin?'Eltern-PIN ändern':'Eltern-PIN festlegen'}</button></div>
  <div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-a="parentArea">Eltern-Bereich</button><button class="btn primary" data-a="closeSheet">Fertig</button></div>`);
}
function hiddenSheet(){
  const hs=Object.keys(TC().hide||{}).filter(k=>TC().hide[k]);
  sheet(`<h3>↩️ Entfernte Aufgaben</h3>${hs.length?`<div class="menu">${hs.map(k=>{const kid=kidKeys().find(kd=>k.endsWith('-'+kd))||k.slice(k.lastIndexOf('-')+1),id=k.slice(0,k.length-kid.length-1),n=taskName(id);return `<button class="mi" style="${MI}" data-a="tkRestore" data-key="${esc(k)}"><span>${n.i} ${esc(n.t)} · ${esc(kidName(kid))}</span><b style="margin-left:auto">Zurückholen</b></button>`}).join('')}</div>`:'<div class="empty">Keine entfernten Aufgaben.</div>'}<button class="btn primary big" style="margin-top:10px" data-a="parentArea">Zurück zum Eltern-Bereich</button>`);
}
function rwForm(kind,id){
  const t=kind==='goal'?(R().goal||{}):(rTiers().find(x=>x.id===id)||{});
  sheet(`<h3>${kind==='goal'?'🏆 Gemeinsames Ziel':(id?'✏️ Belohnung ändern':'＋ Neue Belohnung')}</h3>
  <label class="field"><span>Was ist die Belohnung?</span><input id="rT" value="${esc(t.t||'')}" placeholder="z. B. Eis essen gehen" autocomplete="off"></label>
  <div class="two"><label class="field"><span>Ab wie vielen ⭐?</span><input id="rN" type="number" min="1" inputmode="numeric" value="${t.n||''}"></label><label class="field"><span>Symbol</span><input id="rI" value="${esc(t.i||(kind==='goal'?'🏆':'🎁'))}" maxlength="4"></label></div>
  <div class="btnrow" style="margin-top:8px">${(id||(kind==='goal'&&t.t))?`<button class="btn danger" data-a="rwDel" data-kind="${kind}" data-id="${id||''}">Löschen</button>`:''}<button class="btn ghost" data-a="rwBack">Abbrechen</button><button class="btn vio" data-a="rwSave" data-kind="${kind}" data-id="${id||''}">Speichern</button></div>`);
}

taskMenu=function(a){
  const [id,kid]=String(a).split('|'),tid=kid?id:'c_'+id,cid=tid.startsWith('c_')?tid.slice(2):'';
  if(cid&&!ctasks().find(x=>x.id===cid))return;
  const n=taskName(tid),q=pts(tid);
  sheet(`<h3>${n.i} ${esc(n.t)}</h3><p class="hint" style="margin-bottom:10px">Erledigt: +${q.p} ⭐ · Nicht erledigt: −${q.m} ⭐</p>
  <div class="menu">${cid?`<button class="mi" data-a="taskEdit" data-id="${cid}">✏️ Ändern</button>`:''}<button class="mi" data-a="tkPts" data-id="${tid}">⭐ Sterne und Minus einstellen</button><button class="mi" data-a="tkDel" data-id="${tid}" data-kid="${kid||''}" style="color:var(--red)">🗑️ Entfernen</button><button class="mi" data-a="closeSheet">Abbrechen</button></div>`);
};

Object.assign(A,{
  tick:el=>{const {kid,id,k}=el.dataset;
    if(k!==key(new Date())){toast('Aufgaben kann man nur am heutigen Tag abhaken 🔒');return}
    const was=isDone(k,kid,id);vibe();put('done',k,{[id+'-'+kid]:!was});
    if(!was){const ts=tasksFor(parse(k),kid);if(ts.every(t=>t.id===id||isDone(k,kid,t.id))){confetti();toast('Super, '+kidName(kid)+'! Alles erledigt 🎉')}}},
  tkPts:async el=>{const id=el.dataset.id;if(!await parentOk('Sterne für diese Aufgabe ändern'))return;const n=taskName(id),q=pts(id);
    sheet(`<h3>⭐ ${n.i} ${esc(n.t)}</h3><div class="two"><label class="field"><span>⭐ bei Erledigt</span><input id="pP" type="number" min="0" inputmode="numeric" value="${q.p}"></label><label class="field"><span>− ⭐ wenn nicht erledigt</span><input id="pM" type="number" min="0" inputmode="numeric" value="${q.m}"></label></div>
    <p class="hint">Gilt für diese Aufgabe bei beiden Kindern. Standard ist +1 und −1.</p>
    <div class="btnrow" style="margin-top:8px"><button class="btn ghost" data-a="closeSheet">Abbrechen</button><button class="btn vio" data-a="tkPtsSave" data-id="${id}">Speichern</button></div>`)},
  tkPtsSave:el=>{const p=Math.max(0,Math.round(+$('pP').value)),m=Math.max(0,Math.round(+$('pM').value));
    tcSave({pts:{...(TC().pts||{}),[el.dataset.id]:{p:isNaN(p)?1:p,m:isNaN(m)?1:m}}});closeSheet();toast('Gespeichert')},
  tkDel:async el=>{const id=el.dataset.id,kid=el.dataset.kid,n=taskName(id);
    if(!await parentOk('„'+n.t+'“ entfernen'))return;
    if(id.startsWith('c_')){put('meta','ctasks',{list:ctasks().filter(x=>x.id!==id.slice(2))},false);closeSheet();toast('Aufgabe gelöscht');return}
    tcSave({hide:{...(TC().hide||{}),[id+'-'+kid]:true}});closeSheet();toast('Entfernt für '+kidName(kid)+' – zurückholen im Eltern-Bereich')},
  tkRestore:el=>{tcSave({hide:{...(TC().hide||{}),[el.dataset.key]:false}});toast('Zurückgeholt');setTimeout(hiddenSheet,300)},
  rwHidden:()=>hiddenSheet(),
  rewards:el=>rewardsSheet(el.dataset.kid),
  rwRedeem:async el=>{const kid=el.dataset.kid,t=rTiers().find(x=>x.id===el.dataset.id);if(!t)return;
    if(balance(kid)<t.n){toast('Noch nicht genug Sterne – es fehlen '+(t.n-balance(kid))+' ⭐');return}
    if(!await parentOk('„'+t.t+'“ für '+kidName(kid)+' einlösen ('+t.n+' ⭐)'))return;
    rSave({log:[...rLog(),{kid,n:t.n,t:t.t,at:key(new Date())}]});confetti();toast('🎁 '+t.t+' eingelöst!');setTimeout(()=>rewardsSheet(kid),300)},
  goalRedeem:async()=>{const g=R().goal;if(!g)return;const keys=kidKeys(),b={};keys.forEach(kd=>b[kd]=balance(kd));
    const sum=keys.reduce((s,kd)=>s+b[kd],0);
    if(sum<g.n){toast('Noch nicht genug Sterne');return}
    if(!await parentOk('Gemeinsames Ziel „'+g.t+'“ einlösen ('+g.n+' ⭐)'))return;
    const c={};keys.forEach(kd=>c[kd]=0);
    for(let i=0;i<g.n;i++){const kid=keys.reduce((x,y)=>b[x]>=b[y]?x:y);b[kid]--;c[kid]++}
    const at=key(new Date()),add2=keys.filter(kd=>c[kd]).map(kd=>({kid:kd,n:c[kd],t:g.t+' (Ziel)',at}));
    rSave({log:[...rLog(),...add2]});confetti();toast('🎉 '+g.t+' – Ziel eingelöst!')},
  rwManage:async()=>{if(await parentOk('Belohnungen verwalten'))manageSheet()},
  rwEdit:el=>rwForm('tier',el.dataset.id),
  rwGoal:()=>rwForm('goal'),
  rwBack:()=>manageSheet(),
  rwSave:el=>{const t=$('rT').value.trim(),n=Math.round(+$('rN').value),i=$('rI').value.trim()||(el.dataset.kind==='goal'?'🏆':'🎁');
    if(!t||!(n>0)){toast('Bitte Name und Sternezahl eintragen');return}
    if(el.dataset.kind==='goal')rSave({goal:{t,n,i}});
    else{const id=el.dataset.id||uid(),list=(R().tiers||[]).filter(x=>x.id!==id);list.push({id,t,n,i});rSave({tiers:list})}
    toast('Gespeichert');setTimeout(manageSheet,300)},
  rwDel:el=>{if(!confirm('Wirklich löschen?'))return;
    if(el.dataset.kind==='goal')rSave({goal:null});else rSave({tiers:(R().tiers||[]).filter(x=>x.id!==el.dataset.id)});
    toast('Gelöscht');setTimeout(manageSheet,300)},
  rwPin:async()=>{if(await pinSetupSheet('Neue Eltern-PIN festlegen')){toast('PIN gespeichert 🔒');manageSheet()}},
});
