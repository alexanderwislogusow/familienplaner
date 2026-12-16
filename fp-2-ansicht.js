/* ---------------- Rendering ---------------- */
const NAV=[['heute','🏠','Heute'],['woche','🗓️','Woche'],['besorgen','🛒','Besorgen'],['rezepte','👩‍🍳','Rezepte'],['mehr','⚙️','Mehr']];
function renderNav(){const open=Object.values(S.data.shop).filter(x=>!x.done).length;$('nav').innerHTML=`<div class="brand">🏡</div>`+NAV.map(([v,i,l])=>`<button class="navb ${S.view===v?'on':''}" data-a="view" data-v="${v}"><span class="ni">${i}</span>${l}${v==='besorgen'&&open?`<span class="dot">${open}</span>`:''}</button>`).join('')}
let rT=0;
function render(){cancelAnimationFrame(rT);rT=requestAnimationFrame(doRender)}
function doRender(){
  if(S.mode==null)return;
  const f=document.activeElement,fid=f&&f.id&&$('main').contains(f)?f.id:null,fv=fid?f.value:null,fs=fid&&f.selectionStart;
  renderNav();
  const v={heute:viewToday,woche:viewWeek,besorgen:viewShop,rezepte:viewRecipes}[S.view]||viewToday;
  $('main').innerHTML=v();
  if(fid&&$(fid)){const e=$(fid);e.value=fv;e.focus();try{e.setSelectionRange(fs,fs)}catch{}}
}
const sameDay=(a,b)=>key(a)===key(b);
function dayStrip(){const m=monday(S.sel),t=key(new Date());return `<div class="daynav"><button class="btn soft round" data-a="shift" data-n="-1" aria-label="Vorheriger Tag">‹</button>${[0,1,2,3,4,5,6].map(j=>{const d=add(m,j),k=key(d);return `<button class="dayb ${k===key(S.sel)?'on':''} ${k===t?'today':''}" data-a="pick" data-k="${k}"><small>${WD[j]}</small><b>${d.getDate()}</b>${eventsOn(k).length?'<i class="evdot"></i>':''}</button>`}).join('')}<button class="btn soft round" data-a="shift" data-n="1" aria-label="Nächster Tag">›</button>${sameDay(S.sel,new Date())?'':'<button class="btn vio" data-a="today">Heute</button>'}</div>`}
function evRow(e,showDate){const d=parse(e.occ||e.date);return `<button class="ev ${e.game?'game':''}" data-a="editEvent" data-id="${esc(e.id)}" data-k="${e.occ||e.date}"><span class="when">${showDate?`<small>${WD[(d.getDay()+6)%7]}</small><b>${d.getDate()}.${d.getMonth()+1}.</b>`:`<b>${e.time||'–'}</b><small>${e.time?(e.game?'Treff':'Uhr'):'ganztags'}</small>`}</span><span class="what"><b>${esc(e.title)}</b><span>${[showDate&&e.time?(e.game?'Treffpunkt ':'')+e.time+' Uhr':'',e.who&&e.who!=='Alle'?kidName(e.who):'',e.place,e.repeat==='weekly'?'jede Woche':''].filter(Boolean).map(esc).join(' · ')}</span></span><span class="emo">${e.icon||'📌'}</span></button>`}
function viewToday(){
  const d=S.sel,k=key(d),isT=sameDay(d,new Date()),w=weatherFor(k),p=plan(d);
  const nx=upcoming(4),first=nx[0],evs=eventsOn(k),m=meal(k);
  const openShop=Object.values(S.data.shop).filter(x=>!x.done).sort((a,b)=>b.at-a.at);
  const now=new Date();
  return `
  <header class="hero">
    <div class="hero-date"><div class="wd">${fmt(d,{weekday:'long'})}${isT?'<span class="today-pill">Heute</span>':''}</div><div class="dt">${fmt(d,{day:'numeric',month:'long',year:'numeric'})} · <span class="sync ${S.mode==='cloud'&&S.online?'':'off'}"><i></i>${S.mode==='local'?'Nur dieses Gerät':S.online?'Synchronisiert':'Offline – wird nachgeholt'}</span></div></div>
    ${isT?`<div class="pill"><span class="em">🕒</span><div><span class="big" id="clock">${pad(now.getHours())}:${pad(now.getMinutes())}</span><small>Uhrzeit</small></div></div>`:''}
    ${w?`<div class="pill"><span class="em">${w.e}</span><div><span class="big">${w.t}°</span><small>${w.l} · ${w.min}° / ${w.max}°</small></div></div>`:''}
    <div class="badge-swap">🔄 ${p.swap?'Woche B':'Woche A'} · Dienste tauschen jeden Montag</div>
  </header>
  ${dayStrip()}
  <div class="grid today">
    <div class="kidswrap">${kidKeys().map(kid=>kidCard(d,kid)).join('')}</div>
      <div class="col c-ev">
      <section class="card"><h2><span class="ic vio">📅</span>Termine<button class="btn sm act" data-a="newEvent">＋ Termin</button></h2>
        ${first?`<div class="next"><div class="lbl">Als Nächstes · ${countdown(first.at)}</div><div class="tt">${first.icon||'📌'} ${esc(first.title)}</div><div>${fmt(first.at,{weekday:'long',day:'numeric',month:'long'})}${first.time?' · '+(first.game?'Treffpunkt ':'')+first.time+' Uhr':''}</div>${first.place?`<div style="opacity:.85">📍 ${esc(first.place)}</div>`:''}</div>`:''}
        <div class="lbl muted" style="font-weight:800;font-size:.75rem;text-transform:uppercase;letter-spacing:.06em;margin:6px 4px">${isT?'Heute':fmt(d,{weekday:'long'})}</div>
        ${evs.length?evs.map(e=>evRow(e)).join(''):'<div class="empty">Keine Termine an diesem Tag 🌿</div>'}
        ${nx.length>1?`<div class="lbl muted" style="font-weight:800;font-size:.75rem;text-transform:uppercase;letter-spacing:.06em;margin:12px 4px 4px">Danach</div>${nx.slice(1).map(e=>evRow(e,true)).join('')}`:''}
      </section>
    </div>
    <div class="col c-food">
      <section class="card"><h2><span class="ic amber">🍲</span>Was gibt's zu essen?</h2>
        <button class="meal" data-a="editMeal" data-k="${k}" style="width:100%"><div class="emo">${m?mealIcon(m):'🤔'}</div><div class="name ${m?'':'none'}">${m?esc(m):'Noch nichts geplant – tippen zum Eintragen'}</div></button>
        <div class="btnrow"><button class="btn sm" data-a="mealVoice" data-k="${k}">🎤 Sagen</button><button class="btn sm" data-a="favs" data-k="${k}">⭐ Favoriten</button><button class="btn sm" data-a="idea" data-k="${k}">💡 Idee</button><button class="btn sm" data-a="weekMeals">🗓️ Woche</button></div>
      </section>
      <section class="card"><h2><span class="ic green">🛒</span>Besorgen<button class="btn sm act" data-a="view" data-v="besorgen">Liste</button></h2>
        ${openShop.length?`<div class="mini-shop">${openShop.slice(0,10).map(x=>`<span class="tag">${shopIcon(x.t)} ${esc(x.t)}</span>`).join('')}${openShop.length>10?`<span class="tag">+${openShop.length-10}</span>`:''}</div>`:'<div class="empty">Alles da 🎉</div>'}
        <button class="btn green big" data-a="shopVoice">🎤 Reinsprechen, was fehlt</button>
      </section>
    </div>
</div>`;
}
function kidCard(d,kid){
  const k=key(d),ts=tasksFor(d,kid),done=ts.filter(t=>isDone(k,kid,t.id)),open=ts.filter(t=>!isDone(k,kid,t.id));
  const pct=ts.length?Math.round(done.length/ts.length*100):0,C=2*Math.PI*24;
  const row=t=>{const dn=isDone(k,kid,t.id);return `<div class="taskwrap"><button class="task ${dn?'done':''}" data-lp="task" data-i="${t.id}|${kid}" data-a="tick" data-kid="${kid}" data-id="${t.id}" data-k="${k}"><span class="ti">${t.i}</span><span class="tw"><span>${esc(t.t)}</span>${t.sub?`<small>${esc(t.sub)}</small>`:''}</span><span class="ck">✓</span></button><button class="taskmore" data-a="taskMenuBtn" data-i="${t.id}|${kid}" aria-label="Aufgabe bearbeiten">⋯</button></div>`};
  return `<section class="kid ${kidCls(kid)}" data-kidkey="${esc(kid)}"><div class="kid-head"><span class="ava">${kidIcon(kid)}</span><div><h3>${esc(kidName(kid))}</h3><div class="stars">⭐ ${weekStars(kid)} ${weekStars(kid)===1?'Stern':'Sterne'} diese Woche</div></div><div class="ring"><svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="24" fill="none" stroke="var(--c2)" stroke-width="7"/><circle cx="28" cy="28" r="24" fill="none" stroke="var(--c)" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-pct/100)}" style="transition:stroke-dashoffset .5s"/></svg><span class="pct">${done.length}/${ts.length}</span></div></div>
  ${!open.length?`<div class="allgood">🎉 Alles geschafft, ${esc(kidName(kid))}!</div>`:''}${open.map(row).join('')}${done.length&&open.length?'<div class="donehead">Erledigt</div>':''}${done.map(row).join('')}<button class="addtask" data-a="taskNew" data-kid="${kid}">＋ Aufgabe hinzufügen</button></section>`;
}
function viewWeek(){
  const m=monday(S.sel),t=key(new Date());
  return `<div class="pagehead"><h1>Wochenübersicht</h1><button class="btn soft" data-a="weekShift" data-n="-7">‹ Vorwoche</button><button class="btn soft" data-a="weekShift" data-n="7">Nächste ›</button><button class="btn amber" data-a="weekMeals">🍲 Essen planen</button></div>
  <div class="muted" style="font-weight:800;margin:-8px 0 16px">${fmt(m,{day:'numeric',month:'long'})} – ${fmt(add(m,6),{day:'numeric',month:'long',year:'numeric'})} · 🔄 ${plan(m).swap?'Woche B':'Woche A'} – Dienste tauschen jeden Montag</div>
  <div class="week">${[0,1,2,3,4,5,6].map(j=>{const d=add(m,j),k=key(d),evs=eventsOn(k),me=meal(k),p=plan(d),w=weatherFor(k);
    const sp=p.tasks.find(x=>x.id==='spuel');const cnt=kid=>{const ts=tasksFor(d,kid);return ts.filter(x=>isDone(k,kid,x.id)).length+'/'+ts.length};
    return `<article class="wday ${k===t?'today':''}" style="animation-delay:${j*40}ms"><h3>${fmt(d,{weekday:'long'})}<small>${w?w.e+' '+w.max+'° · ':''}${d.getDate()}.${d.getMonth()+1}.</small></h3>
    ${evs.map(e=>`<div class="wrow"><span class="e">${e.icon||'📌'}</span><button data-a="editEvent" data-id="${esc(e.id)}" data-k="${k}">${e.time?`<b>${e.time}</b> `:''}${esc(e.title)}</button></div>`).join('')}
    <div class="wrow"><span class="e">${me?mealIcon(me):'🍽️'}</span><button data-a="editMeal" data-k="${k}" class="${me?'':'m'}">${me?esc(me):'Essen eintragen'}</button></div>
    <div class="wrow"><span class="e">🍽️</span><span class="m">Tisch morgens <b style="color:var(--ink)">${esc(kidName(p.first))}</b>, abends <b style="color:var(--ink)">${esc(kidName(p.second))}</b></span></div>
    ${sp&&sp.w?`<div class="wrow"><span class="e">🫧</span><span class="m">Spülmaschine <b style="color:var(--ink)">${esc(kidName(sp.w))}</b></span></div>`:''}
    <div class="kidbar">${kidKeys().map((kd,x)=>`<span class="${x?'m':'l'}">${kidIcon(kd)} ${cnt(kd)}</span>`).join('')}</div>
    <button class="btn sm" style="width:100%;margin-top:10px" data-a="pick" data-k="${k}" data-go="heute">Tag öffnen</button></article>`}).join('')}</div>`;
}
function viewShop(){
  const all=Object.entries(S.data.shop).map(([id,x])=>({id,...x}));const open=all.filter(x=>!x.done).sort((a,b)=>b.at-a.at),done=all.filter(x=>x.done).sort((a,b)=>(b.doneAt||0)-(a.doneAt||0));
  const row=x=>`<button class="si ${x.done?'done':''}" data-a="shopTick" data-id="${x.id}"><span class="sic">${shopIcon(x.t)}</span><span class="st">${esc(x.t)}${x.by&&!x.done?`<small>von ${esc(x.by)}</small>`:''}</span><span class="ck">✓</span></button>`;
  return `<div class="pagehead"><h1>Besorgen</h1>${done.length?`<button class="btn soft" data-a="shopClear">🧹 ${done.length} Erledigte löschen</button>`:''}<button class="btn amber" data-a="shopPing">🔔 Familie benachrichtigen</button><button class="btn soft" data-a="shopShare">📤 Teilen</button></div>
  <div class="voice"><button class="mic ${rec&&S.recShop?'rec':''}" data-a="shopVoice" aria-label="Spracheingabe">🎤</button><input id="shopIn" placeholder="z. B. „Milch, Eier und Katzenfutter“" enterkeyhint="done" autocomplete="off"><button class="btn green" data-a="shopAdd">Hinzufügen</button></div>
  ${S.interim?`<div class="recinfo">🎙️ ${esc(S.interim)}</div>`:''}
  ${open.length?`<div class="shoplist">${open.map(row).join('')}</div>`:`<div class="card" style="text-align:center;padding:34px"><div style="font-size:3rem">🧺</div><h2 style="justify-content:center">Alles da!</h2><p class="muted" style="font-weight:700">Tippe aufs Mikrofon und sag einfach, was fehlt.<br>Mehrere Sachen mit „und“ oder Komma trennen.</p></div>`}
  ${done.length?`<div class="donehead" style="margin-top:22px">Im Wagen (${done.length}) – tippen zum Zurückholen</div><div class="shoplist">${done.slice(0,30).map(row).join('')}</div>`:''}`;
}
const CATS=['Alle','Leicht','Deftig','Würzig','Süß','Snacks'];
const CATI={Alle:'✨',Leicht:'🥗',Deftig:'🍲',Würzig:'🌶️',Süß:'🍰',Snacks:'🍿'};
function viewRecipes(){
  const q=S.rq.toLowerCase();const list=RECIPES.filter(r=>(S.rf==='Alle'||r.cat===S.rf)&&(!q||r.name.toLowerCase().includes(q)||r.ing.join(' ').toLowerCase().includes(q)));
  return `<div class="pagehead"><h1>Rezepte</h1><button class="btn amber" data-a="randomRecipe">🎲 Überrasch mich</button></div>
  <input class="search" id="rq" placeholder="🔍 Suchen – Gericht oder Zutat, z. B. „Zucchini“" value="${esc(S.rq)}" autocomplete="off">
  <button class="btn amber" style="width:100%;margin-bottom:10px" data-a="web">🌐 Im Internet nach „${esc(S.rq)||'einem Gericht'}“ suchen</button>
  <div class="filters">${CATS.map(c=>`<button class="chipbtn ${S.rf===c?'on':''}" data-a="rf" data-c="${c}">${CATI[c]} ${c}</button>`).join('')}</div>
  <div class="rgrid">${list.map((r,i)=>`<button class="rc" data-a="recipe" data-id="${r.id}" style="animation-delay:${Math.min(i,20)*20}ms"><span class="re cat-${r.cat}">${r.icon}</span><b>${esc(r.name)}</b><span class="meta"><span class="mt">⏱ ${r.min} Min.</span><span class="mt cat-${r.cat}">${CATI[r.cat]} ${r.cat}</span></span></button>`).join('')||'<div class="empty">Nichts gefunden.</div>'}</div>`;
}

