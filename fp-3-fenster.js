/* ---------------- Sheets ---------------- */
let shHist=false,ignorePop=0;
function sheet(html){if($('sheet').classList.contains('hidden')&&!shHist){history.pushState({fpSheet:1},'');shHist=true}$('sheet').innerHTML='<div class="grab"></div>'+html;$('sheet').classList.remove('hidden');$('scrim').classList.remove('hidden');$('sheet').scrollTop=0}
function closeSheet(){closeSheet0();if(shHist){shHist=false;ignorePop++;history.back()}}
function closeSheet0(){$('sheet').classList.add('hidden');$('scrim').classList.add('hidden');$('sheet').innerHTML='';if(rec){try{rec.stop()}catch{}}}
const dayLabel=k=>{const d=parse(k),t=key(new Date());return k===t?'heute':k===key(add(new Date(),1))?'morgen':fmt(d,{weekday:'long',day:'numeric',month:'long'})};
const EMOS=['📌','🩺','🦷','🎂','🏫','⚽','🤾','🏊','🎵','🚗','✈️','🛍️','👪','🎉','💉','📞'];
function eventSheet(e={}){
  sheet(`<h3>${e.id?'Termin bearbeiten':'Neuer Termin'}</h3>
  <label class="field"><span>Was?</span><input id="eT" value="${esc(e.title||'')}" placeholder="z. B. Arzttermin"></label>
  <div class="two"><label class="field"><span>Datum</span><input id="eD" type="date" value="${e.date||key(S.sel)}"></label><label class="field"><span>Uhrzeit</span><input id="eZ" type="time" value="${e.time||''}"></label></div>
  <label class="field"><span>Wo? (optional)</span><input id="eP" value="${esc(e.place||'')}" placeholder="z. B. Praxis Dr. Müller"></label>
  <div class="field"><span>Für wen?</span><div class="seg" id="eW">${[['Alle','Alle'],...kidKeys().map(kd=>[kd,kidIcon(kd)+' '+kidName(kd)]),['Mama','Mama'],['Papa','Papa']].map(([w,l])=>`<button class="chipbtn ${(e.who||'Alle')===w?'on':''}" data-a="segPick" data-v="${esc(w)}">${esc(l)}</button>`).join('')}</div></div>
  <div class="field"><span>Erinnerung (auf diesem Gerät, wenn die App offen ist)</span><div class="seg" id="eRem">${[['','Standard'],['0','Keine'],['15','15 Min. vorher'],['60','1 Std. vorher'],['1440','1 Tag vorher']].map(([v,l])=>`<button class="chipbtn ${String(e.remind??'')===v?'on':''}" data-a="segPick" data-v="${v}">${l}</button>`).join('')}</div></div>
  <div class="field"><span>Symbol</span><div class="emopick" id="eI">${EMOS.map(x=>`<button class="${(e.icon||'📌')===x?'on':''}" data-a="emoPick" data-v="${x}">${x}</button>`).join('')}</div></div>
  <div class="field"><span>Wiederholen</span><div class="seg" id="eR">${[['none','Einmalig'],['weekly','Jede Woche']].map(([v,l])=>`<button class="chipbtn ${(e.repeat||'none')===v?'on':''}" data-a="segPick" data-v="${v}">${l}</button>`).join('')}</div></div>
  <div class="btnrow" style="margin-top:8px">${e.id?`<button class="btn danger" data-a="delEvent" data-id="${e.id}" data-k="${e.occ||''}">Löschen</button><button class="btn" data-a="evPing" data-id="${e.id}" data-k="${e.occ||e.date||''}">🔔 Familie erinnern</button>`:''}<button class="btn ghost" data-a="closeSheet">Abbrechen</button><button class="btn vio" data-a="saveEvent" data-id="${e.id||''}">Speichern</button></div>`);
  if(!e.id)setTimeout(()=>$('eT')&&$('eT').focus(),250);
}
function mealSheet(k){
  sheet(`<h3>🍲 Essen ${esc(dayLabel(k))}</h3>
  <div class="voice" style="box-shadow:none;background:var(--amber2)"><button class="mic" style="background:linear-gradient(135deg,#f0a53a,#d98a1c)" data-a="mealMic" data-k="${k}">🎤</button><input id="mIn" value="${esc(meal(k))}" placeholder="z. B. Spaghetti Bolognese" enterkeyhint="done"></div>
  ${favs().length?`<div class="field"><span>Lieblingsgerichte</span><div class="favs">${favs().map(f=>`<button class="fav" data-a="useFav" data-k="${k}" data-v="${esc(f)}">${mealIcon(f)} ${esc(f)}</button>`).join('')}</div></div>`:''}
  <div class="btnrow"><button class="btn" data-a="web" data-k="${k}">🌐 Rezept suchen</button><button class="btn" data-a="idea" data-k="${k}">💡 Rezeptidee</button>${meal(k)?`<button class="btn danger" data-a="clearMeal" data-k="${k}">Leeren</button>`:''}<button class="btn" data-a="favAddCur">⭐ Merken</button><button class="btn amber" data-a="saveMeal" data-k="${k}">Speichern</button></div>`);
}
function favSheet(k){
  const f=favs();
  sheet(`<h3>⭐ Lieblingsgerichte</h3><p class="hint" style="margin-bottom:12px">Tippen = für ${esc(dayLabel(k))} übernehmen · ✎ = umbenennen oder entfernen</p>
  ${f.length?`<div class="favs">${f.map((x,i)=>`<span class="favwrap"><button class="fav" data-lp="fav" data-i="${i}" data-a="useFav" data-k="${k}" data-v="${esc(x)}">${mealIcon(x)} ${esc(x)}</button><button class="favedit" data-a="favMenuBtn" data-i="${i}" data-k="${k}" aria-label="Favorit bearbeiten">✎</button></span>`).join('')}</div>`:'<div class="empty">Noch keine Favoriten gespeichert.</div>'}
  <div class="voice" style="box-shadow:none;background:var(--bg);margin-top:8px"><input id="favIn" placeholder="Neues Lieblingsgericht…"><button class="btn amber" data-a="favAdd" data-k="${k}">＋</button></div>`);
}

const TEMOS=['⭐','📖','🧹','🧸','🐈','🐕','🌱','🗑️','👕','🛏️','🎹','✏️','📚','🥣','🪥','🚿','🧺','🎒','🚲','💧'];
const WDS=['Mo','Di','Mi','Do','Fr','Sa','So'];
function taskSheet(id,kid){
  const c=ctasks().find(x=>x.id===id)||{who:kid||'Beide',days:[0,1,2,3,4,5,6],i:'⭐'};
  sheet(`<h3>${id?'✏️ Aufgabe ändern':'＋ Neue Aufgabe'}</h3>
  <label class="field"><span>Was ist zu tun?</span><input id="tT" value="${esc(c.t||'')}" placeholder="z. B. Blumen gießen" autocomplete="off"></label>
  <div class="field"><span>Für wen?</span><div class="seg" id="tW">${[...kidKeys().map(kd=>[kd,kidIcon(kd)+' '+kidName(kd)]),['Beide','👫 Beide']].map(([w,l])=>`<button class="chipbtn ${c.who===w?'on':''}" data-a="segPick" data-v="${esc(w)}">${esc(l)}</button>`).join('')}</div></div>
  <div class="field"><span>An welchen Tagen?</span><div class="seg" id="tD">${WDS.map((d,j)=>`<button class="chipbtn ${(c.days||[]).includes(j)&&!c.date?'on':''}" data-a="dayTog" data-v="${j}">${d}</button>`).join('')}</div></div>
  <label class="field"><span>Oder nur einmalig am (optional)</span><input id="tDt" type="date" value="${c.date||''}"></label>
  <div class="field"><span>Symbol</span><div class="emopick" id="tI">${TEMOS.map(x=>`<button class="${(c.i||'⭐')===x?'on':''}" data-a="emoPick" data-v="${x}">${x}</button>`).join('')}</div></div>
  <div class="btnrow" style="margin-top:8px">${id?`<button class="btn danger" data-a="taskDel" data-id="${id}">Löschen</button>`:''}<button class="btn ghost" data-a="closeSheet">Abbrechen</button><button class="btn vio" data-a="taskSave" data-id="${id||''}">Speichern</button></div>`);
  if(!id)setTimeout(()=>$('tT')&&$('tT').focus(),250);
}
function taskMenu(id){const c=ctasks().find(x=>x.id===id);if(!c)return;sheet(`<h3>${c.i||'⭐'} ${esc(c.t)}</h3><div class="menu"><button class="mi" data-a="taskEdit" data-id="${id}">✏️ Ändern</button><button class="mi" data-a="taskDel" data-id="${id}" style="color:var(--red)">🗑️ Löschen</button><button class="mi" data-a="closeSheet">Abbrechen</button></div>`)}
function favMenu(i,k){const x=favs()[i];sheet(`<h3>${mealIcon(x)} ${esc(x)}</h3><div class="menu"><button class="mi" data-a="favRename" data-i="${i}" data-k="${k}">✏️ Umbenennen</button><button class="mi" data-a="favDel" data-i="${i}" data-k="${k}" style="color:var(--red)">🗑️ Aus Favoriten entfernen</button><button class="mi" data-a="favs" data-k="${k}">Abbrechen</button></div>`)}
function recipeSheet(id,k){
  const r=RECIPES.find(x=>x.id===id);if(!r)return;const days=[0,1,2,3,4,5,6].map(j=>key(add(new Date(),j)));k=k||key(S.sel);
  sheet(`<div class="recipe"><span class="re cat-${r.cat}" style="font-size:2.6rem;width:76px;height:76px;border-radius:24px;display:grid;place-items:center">${r.icon}</span><h2>${esc(r.name)}</h2><div class="meta" style="display:flex;gap:6px;flex-wrap:wrap"><span class="mt">⏱ ca. ${r.min} Min.</span><span class="mt">👥 2 Portionen</span><span class="mt cat-${r.cat}">${CATI[r.cat]} ${r.cat}</span></div>
  <h4>Zutaten</h4><ul>${r.ing.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>
  <h4>Zubereitung</h4><ol>${r.steps.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>
  <h4>In den Essensplan</h4><label class="field"><select id="rDay">${(days.includes(k)?days:[k,...days]).map(d=>`<option value="${d}" ${d===k?'selected':''}>${esc(dayLabel(d))}${meal(d)?' – '+esc(meal(d)):''}</option>`).join('')}</select></label>
  <div class="btnrow"><button class="btn" data-a="recipeShop" data-id="${r.id}">🛒 Zutaten auf die Liste</button><button class="btn" data-a="favAddName" data-v="${esc(r.name)}">⭐ Merken</button><button class="btn amber" data-a="recipePlan" data-id="${r.id}">Eintragen</button></div></div>`);
}

