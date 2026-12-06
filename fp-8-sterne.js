/* ---------------- Sterne-Konto & Belohnungen ---------------- */
const RSTART='2026-12-06';
const R=()=>S.data.meta.rewards||{};
const rStart=()=>R().start||RSTART;
const rTiers=()=>[...(R().tiers||[])].sort((a,b)=>a.n-b.n);
const rLog=()=>R().log||[];
const rSave=o=>put('meta','rewards',{...R(),...o},false);
const MI='display:flex;align-items:center;gap:8px;width:100%';
function dayNet(k,kid){const ts=tasksFor(parse(k),kid),d=ts.filter(t=>isDone(k,kid,t.id)).length;return {d,m:ts.length-d}}
function balance(kid){
  const today=key(new Date());let bal=0;
  for(let k=rStart();k<today;k=key(add(parse(k),1))){const x=dayNet(k,kid);bal=Math.max(0,bal+x.d-x.m)}
  if(today>=rStart())bal+=dayNet(today,kid).d;
  const spent=rLog().filter(x=>x.kid===kid).reduce((s,x)=>s+x.n,0);
  return Math.max(0,bal-spent);
}
function parentOk(what){
  const pin=R().pin;
  if(pin){const v=prompt('🔒 '+what+'\nDas dürfen nur Mama oder Papa. Bitte PIN eingeben:');if(v===null)return false;if(v.trim()!==String(pin)){toast('PIN stimmt nicht');return false}return true}
  return confirm('🔒 '+what+'\n\nDas dürfen nur Mama oder Papa.\nBist du Mama oder Papa?');
}
const rBar=p=>`<div style="height:10px;border-radius:99px;background:var(--c2,#e8e8f0);overflow:hidden"><div style="width:${Math.max(0,Math.min(100,p))}%;height:100%;border-radius:99px;background:var(--c,#7c5cff);transition:width .5s"></div></div>`;

function decorate(){
  if(S.view!=='heute'||!$('main'))return;
  const today=key(new Date()),bals={};
  document.querySelectorAll('#main .kid').forEach(sec=>{
    const h=sec.querySelector('h3'),head=sec.querySelector('.kid-head');if(!h||!head)return;
    const kid=h.textContent.trim(),b=bals[kid]=balance(kid),tiers=rTiers();
    const st=sec.querySelector('.stars');if(st)st.textContent='⭐ '+b+(b===1?' Stern':' Sterne');
    const nxt=tiers.find(t=>t.n>b),can=tiers.filter(t=>t.n<=b).pop();
    const open=tasksFor(parse(today),kid).filter(t=>!isDone(today,kid,t.id)).length;
    let info=nxt?`Nächste Belohnung: ${esc(nxt.i||'🎁')} ${esc(nxt.t)} · noch ${nxt.n-b} ⭐`:(tiers.length?'Alle Belohnungen erreicht 🎉':'Noch keine Belohnungen festgelegt');
    if(can)info=`🎁 Einlösbar: ${esc(can.i||'🎁')} ${esc(can.t)}<br>`+info;
    const html=`<div style="margin:4px 0 10px"><div style="font-weight:800;font-size:.85rem;margin-bottom:6px">${info}</div>${nxt?rBar(b/nxt.n*100):''}${open&&today>=rStart()?`<div style="font-size:.75rem;opacity:.7;margin-top:6px">Heute noch offen: ${open} · unerledigt kostet am Abend je 1 ⭐</div>`:''}<button class="btn sm" style="margin-top:8px" data-a="rewards" data-kid="${kid}">🏆 Belohnungen</button></div>`;
    head.insertAdjacentHTML('afterend',html);
  });
  const g=R().goal,w=document.querySelector('#main .kidswrap');
  if(g&&w&&bals.Lukas!=null&&bals.Emilia!=null){
    const sum=bals.Lukas+bals.Emilia,ok=sum>=g.n;
    w.insertAdjacentHTML('afterbegin',`<section class="card" style="grid-column:1/-1"><h2><span class="ic vio">${esc(g.i||'🏆')}</span>Gemeinsames Ziel: ${esc(g.t)}</h2>${rBar(sum/g.n*100)}<div style="font-weight:800;margin:8px 0">⭐ ${sum} von ${g.n} · ${ok?'geschafft! 🎉':'noch '+(g.n-sum)+' zusammen'}</div>${ok?'<button class="btn amber" data-a="goalRedeem">🎁 Ziel einlösen</button>':''}</section>`);
  }
}
const _doRender=doRender;
doRender=function(){_doRender();decorate()};

function rewardsSheet(kid){
  const b=balance(kid),ts=rTiers(),hist=rLog().filter(x=>x.kid===kid).slice(-3).reverse();
  sheet(`<h3>${kid==='Lukas'?'🦊':'🐱'} ${kid}: ⭐ ${b}</h3>
  ${ts.length?`<div class="menu">${ts.map(t=>{const ok=b>=t.n;return `<button class="mi" style="${MI};${ok?'':'opacity:.55'}" data-a="rwRedeem" data-id="${t.id}" data-kid="${kid}"><span>${esc(t.i||'🎁')} ${esc(t.t)}</span><b style="margin-left:auto">${ok?'Einlösen · ':'noch '+(t.n-b)+' · '}⭐ ${t.n}</b></button>`}).join('')}</div>`:'<div class="empty">Noch keine Belohnungen festgelegt.</div>'}
  ${hist.length?`<p class="hint" style="margin-top:10px">Zuletzt eingelöst: ${hist.map(x=>esc(x.t)+' ('+fmt(parse(x.at),{day:'numeric',month:'numeric'})+')').join(', ')}</p>`:''}
  <div class="btnrow" style="margin-top:10px"><button class="btn soft" data-a="rwManage">⚙️ Verwalten (Mama/Papa)</button><button class="btn primary" data-a="closeSheet">Schließen</button></div>`);
}
function manageSheet(){
  const g=R().goal;
  sheet(`<h3>⚙️ Belohnungen verwalten</h3>
  <p class="hint" style="margin-bottom:10px">Zählung seit ${fmt(parse(rStart()),{day:'numeric',month:'long',year:'numeric'})}. Ein ⭐ pro erledigter Aufgabe, −1 ⭐ pro unerledigter Aufgabe am Tagesende (nie unter 0).</p>
  <div class="menu">${rTiers().map(t=>`<button class="mi" style="${MI}" data-a="rwEdit" data-id="${t.id}"><span>${esc(t.i||'🎁')} ${esc(t.t)}</span><b style="margin-left:auto">⭐ ${t.n}</b></button>`).join('')}<button class="mi" style="${MI}" data-a="rwEdit" data-id="">＋ Neue Belohnung</button></div>
  <div class="menu" style="margin-top:10px"><button class="mi" style="${MI}" data-a="rwGoal">${g?`<span>${esc(g.i||'🏆')} Gemeinsames Ziel: ${esc(g.t)}</span><b style="margin-left:auto">⭐ ${g.n}</b>`:'🏆 Gemeinsames Ziel festlegen'}</button><button class="mi" style="${MI}" data-a="rwPin">🔒 ${R().pin?'PIN ändern oder entfernen':'PIN festlegen (optional)'}</button></div>
  <button class="btn primary big" style="margin-top:10px" data-a="closeSheet">Fertig</button>`);
}
function rwForm(kind,id){
  const t=kind==='goal'?(R().goal||{}):(rTiers().find(x=>x.id===id)||{});
  sheet(`<h3>${kind==='goal'?'🏆 Gemeinsames Ziel':(id?'✏️ Belohnung ändern':'＋ Neue Belohnung')}</h3>
  <label class="field"><span>Was ist die Belohnung?</span><input id="rT" value="${esc(t.t||'')}" placeholder="z. B. Eis essen gehen" autocomplete="off"></label>
  <div class="two"><label class="field"><span>Ab wie vielen ⭐?</span><input id="rN" type="number" min="1" inputmode="numeric" value="${t.n||''}"></label><label class="field"><span>Symbol</span><input id="rI" value="${esc(t.i||(kind==='goal'?'🏆':'🎁'))}" maxlength="4"></label></div>
  <div class="btnrow" style="margin-top:8px">${(id||(kind==='goal'&&t.t))?`<button class="btn danger" data-a="rwDel" data-kind="${kind}" data-id="${id||''}">Löschen</button>`:''}<button class="btn ghost" data-a="rwBack">Abbrechen</button><button class="btn vio" data-a="rwSave" data-kind="${kind}" data-id="${id||''}">Speichern</button></div>`);
}

Object.assign(A,{
  tick:el=>{const {kid,id,k}=el.dataset;
    if(k!==key(new Date())){toast('Aufgaben kann man nur am heutigen Tag abhaken 🔒');return}
    const was=isDone(k,kid,id);vibe();put('done',k,{[id+'-'+kid]:!was});
    if(!was){const ts=tasksFor(parse(k),kid);if(ts.every(t=>t.id===id||isDone(k,kid,t.id))){confetti();toast('Super, '+kid+'! Alles erledigt 🎉')}}},
  rewards:el=>rewardsSheet(el.dataset.kid),
  rwRedeem:el=>{const kid=el.dataset.kid,t=rTiers().find(x=>x.id===el.dataset.id);if(!t)return;
    if(balance(kid)<t.n){toast('Noch nicht genug Sterne – es fehlen '+(t.n-balance(kid))+' ⭐');return}
    if(!parentOk('„'+t.t+'“ für '+kid+' einlösen ('+t.n+' ⭐)'))return;
    rSave({log:[...rLog(),{kid,n:t.n,t:t.t,at:key(new Date())}]});confetti();toast('🎁 '+t.t+' eingelöst!');setTimeout(()=>rewardsSheet(kid),300)},
  goalRedeem:()=>{const g=R().goal;if(!g)return;const b={Lukas:balance('Lukas'),Emilia:balance('Emilia')};
    if(b.Lukas+b.Emilia<g.n){toast('Noch nicht genug Sterne');return}
    if(!parentOk('Gemeinsames Ziel „'+g.t+'“ einlösen ('+g.n+' ⭐)'))return;
    const c={Lukas:0,Emilia:0};for(let i=0;i<g.n;i++){const kid=b.Lukas>=b.Emilia?'Lukas':'Emilia';b[kid]--;c[kid]++}
    const at=key(new Date()),add2=['Lukas','Emilia'].filter(kd=>c[kd]).map(kd=>({kid:kd,n:c[kd],t:g.t+' (Ziel)',at}));
    rSave({log:[...rLog(),...add2]});confetti();toast('🎉 '+g.t+' – Ziel eingelöst!')},
  rwManage:()=>{if(parentOk('Belohnungen verwalten'))manageSheet()},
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
  rwPin:()=>{const v=prompt('PIN für Mama/Papa festlegen (z. B. 4 Ziffern).\nLeer lassen = keine PIN, nur Rückfrage:',R().pin||'');if(v===null)return;rSave({pin:v.trim()});toast(v.trim()?'PIN gespeichert 🔒':'PIN entfernt');setTimeout(manageSheet,300)},
});
