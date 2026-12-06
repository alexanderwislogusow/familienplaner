/* ---------------- Aktionen ---------------- */
const segVal=id=>{const b=$(id)&&$(id).querySelector('.on');return b?b.dataset.v:''};
const setFavs=list=>put('meta','favs',{list},false);
function confetti(){['🎉','⭐','✨','🎈','🌟'].forEach((e,i)=>{for(let j=0;j<4;j++){const s=document.createElement('span');s.className='confetti';s.textContent=e;s.style.left=Math.random()*100+'vw';s.style.animationDelay=(Math.random()*.5)+'s';document.body.appendChild(s);setTimeout(()=>s.remove(),2400)}})}
let wakeLock=null;async function applyWake(){try{if(ls.get('wake',false)&&'wakeLock' in navigator&&document.visibilityState==='visible')wakeLock=await navigator.wakeLock.request('screen');else if(wakeLock){wakeLock.release();wakeLock=null}}catch{}}
let deferredInstall=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e});

const A={
  view:el=>{if(el.dataset.v==='mehr'){moreSheet();return}S.view=el.dataset.v;render();window.scrollTo({top:0,behavior:'smooth'})},
  pick:el=>{S.sel=parse(el.dataset.k);if(el.dataset.go)S.view=el.dataset.go;render()},
  shift:el=>{S.sel=add(S.sel,+el.dataset.n);render()},
  weekShift:el=>{S.sel=add(S.sel,+el.dataset.n);render()},
  today:()=>{S.sel=new Date();render()},
  closeSheet:()=>closeSheet(),
  tick:el=>{const {kid,id,k}=el.dataset;const was=isDone(k,kid,id);vibe();put('done',k,{[id+'-'+kid]:!was});
    if(!was){const ts=tasksFor(parse(k),kid);if(ts.every(t=>t.id===id||isDone(k,kid,t.id))){confetti();toast('Super, '+kid+'! Alles erledigt 🎉')}}},
  shopPing:()=>shopPing(),
  newEvent:()=>eventSheet(),
  editEvent:el=>{const e=S.data.events[el.dataset.id];if(e)eventSheet({id:el.dataset.id,...e,occ:el.dataset.k})},
  gameInfo:el=>{const g=GAMES.find(x=>x.id===el.dataset.id);sheet(`<h3>🤾 ${esc(g.title)}</h3><div class="menu"><div class="mi">📅 ${fmt(parse(g.date),{weekday:'long',day:'numeric',month:'long'})}</div><div class="mi">🕒 Treffpunkt ${g.time} Uhr</div><div class="mi">📍 ${esc(g.place)}</div><a class="mi" href="https://www.google.com/maps/search/${encodeURIComponent(g.place+' Karlsruhe')}" target="_blank" rel="noopener">🗺️ Route in Google Maps</a></div><button class="btn primary big" style="margin-top:10px" data-a="closeSheet">Schließen</button>`)},
  taskNew:el=>taskSheet('',el.dataset.kid),
  taskEdit:el=>taskSheet(el.dataset.id),
  dayTog:el=>el.classList.toggle('on'),
  taskSave:el=>{const t=$('tT').value.trim();if(!t){toast('Bitte eine Aufgabe eintragen');return}
    const who=($('tW').querySelector('.on')||{}).dataset?.v||'Beide',i=($('tI').querySelector('.on')||{}).dataset?.v||'⭐',date=$('tDt').value;
    let days=[...$('tD').querySelectorAll('.on')].map(b=>+b.dataset.v);if(!days.length&&!date)days=[0,1,2,3,4,5,6];
    const id=el.dataset.id||uid(),list=ctasks().filter(x=>x.id!==id);list.push({id,t,who,i,days,date:date||''});put('meta','ctasks',{list},false);closeSheet();toast('Aufgabe gespeichert')},
  taskDel:el=>{const c=ctasks().find(x=>x.id===el.dataset.id);if(c&&confirm('„'+c.t+'“ löschen?')){put('meta','ctasks',{list:ctasks().filter(x=>x.id!==c.id)},false);closeSheet();toast('Gelöscht')}},
  segPick:el=>{el.parentElement.querySelectorAll('.on').forEach(b=>b.classList.remove('on'));el.classList.add('on')},
  emoPick:el=>{el.parentElement.querySelectorAll('.on').forEach(b=>b.classList.remove('on'));el.classList.add('on')},
  saveEvent:el=>{const title=$('eT').value.trim(),date=$('eD').value;if(!title||!date){toast('Bitte Titel und Datum eintragen');return}
    const id=el.dataset.id||uid();const old=S.data.events[id]||{};put('events',id,{...old,title,date,time:$('eZ').value,place:$('eP').value.trim(),who:segVal('eW')||'Alle',icon:segVal('eI')||'📌',repeat:segVal('eR')||'none'},false);closeSheet();toast('Termin gespeichert');S.sel=parse(date);render()},
  delEvent:el=>{const e=S.data.events[el.dataset.id];if(!e)return;
    if(e.repeat==='weekly'&&el.dataset.k&&el.dataset.k!==e.date){const c=prompt('Wiederkehrender Termin:\n1 = nur diesen Tag entfernen\n2 = alle Termine löschen','1');if(c==='1'){put('events',el.dataset.id,{skip:[...(e.skip||[]),el.dataset.k]});closeSheet();return}if(c!=='2')return}
    else if(!confirm('Termin „'+e.title+'“ löschen?'))return;del('events',el.dataset.id);closeSheet();toast('Gelöscht')},
  editMeal:el=>mealSheet(el.dataset.k),
  mealVoice:el=>{mealSheet(el.dataset.k);setTimeout(()=>A.mealMic({dataset:{k:el.dataset.k}}),300)},
  mealMic:el=>{const mic=$('sheet').querySelector('.mic');const r=listen(t=>{if($('mIn'))$('mIn').value=t.charAt(0).toUpperCase()+t.slice(1)},t=>{if($('mIn'))$('mIn').value=t},()=>mic&&mic.classList.remove('rec'));if(r&&mic)mic.classList.add('rec')},
  saveMeal:el=>{const t=$('mIn').value.trim();t?put('meals',el.dataset.k,{t},false):del('meals',el.dataset.k);closeSheet();toast(t?'Essen gespeichert':'Geleert')},
  clearMeal:el=>{del('meals',el.dataset.k);closeSheet()},
  favs:el=>favSheet(el.dataset.k),
  useFav:el=>{if(lpFired){lpFired=false;return}const k=el.dataset.k,v=el.dataset.v,o=meal(k);if(o&&o!==v&&!confirm('„'+o+'“ durch „'+v+'“ ersetzen?'))return;put('meals',k,{t:v},false);closeSheet();toast(v+' für '+dayLabel(k))},
  favAdd:el=>{const v=$('favIn').value.trim();if(!v)return;if(!favs().includes(v))setFavs([...favs(),v]);setTimeout(()=>favSheet(el.dataset.k),50)},
  favAddCur:()=>{const v=$('mIn').value.trim();if(!v){toast('Erst ein Gericht eintragen');return}if(!favs().includes(v))setFavs([...favs(),v]);toast('⭐ Gemerkt')},
  favAddName:el=>{const v=el.dataset.v;if(!favs().includes(v))setFavs([...favs(),v]);toast('⭐ Gemerkt')},
  favRename:el=>{const f=favs(),i=+el.dataset.i;const n=prompt('Neuer Name:',f[i]);if(n&&n.trim()){f[i]=n.trim();setFavs([...f])}setTimeout(()=>favSheet(el.dataset.k),50)},
  favDel:el=>{const f=favs(),i=+el.dataset.i;if(confirm('„'+f[i]+'“ aus den Favoriten entfernen?'))setFavs(f.filter((_,j)=>j!==i));setTimeout(()=>favSheet(el.dataset.k),50)},
  web:el=>{const q=($('mIn')&&$('mIn').value.trim())||S.rq||'';webSheet(el.dataset.k||key(S.sel),q,null);if(q)webRun(el.dataset.k||key(S.sel),q)},
  webGo:el=>webRun(el.dataset.k,$('wIn').value),
  webOpen:el=>webOpen(el.dataset.w,el.dataset.u,el.dataset.k,el.dataset.q),
  webBack:el=>webSheet(el.dataset.k,el.dataset.q,S.wres||null),
  webMic:()=>{const mic=$('sheet').querySelector('.mic');const r=listen(t=>{if($('wIn')){$('wIn').value=t;webRun('',t)}},t=>{if($('wIn'))$('wIn').value=t},()=>mic&&mic.classList.remove('on'));if(r)mic&&mic.classList.add('on')},
  webPlan:()=>{const r=S.wr;if(!r)return;const k=$('rDay').value,o=meal(k);if(o&&o!==r.title&&!confirm('„'+o+'“ durch „'+r.title+'“ ersetzen?'))return;put('meals',k,{t:r.title},false);closeSheet();toast(r.title+' für '+dayLabel(k))},
  webShop:()=>{const r=S.wr;if(!r)return;const skip=/salz|pfeffer|öl\b|wasser|zucker\b|muskat/i;const items=r.ing.filter(x=>!/^—/.test(x)&&(!skip.test(x)||x.length>22));const n=addShop(items.join(';'));toast(n+' Zutaten auf der Liste')},
  idea:el=>ideaSheet(el.dataset.k),
  ideaCat:el=>ideaSheet(el.dataset.k,el.dataset.c),
  weekMeals:()=>weekMealsSheet(),
  recipe:el=>recipeSheet(el.dataset.id,el.dataset.k),
  randomRecipe:()=>{const p=RECIPES.filter(r=>S.rf==='Alle'||r.cat===S.rf);recipeSheet(p[Math.floor(Math.random()*p.length)].id)},
  recipePlan:el=>{const r=RECIPES.find(x=>x.id===el.dataset.id),k=$('rDay').value,o=meal(k);if(o&&o!==r.name&&!confirm('„'+o+'“ durch „'+r.name+'“ ersetzen?'))return;put('meals',k,{t:r.name,rid:r.id},false);closeSheet();toast(r.name+' für '+dayLabel(k))},
  recipeShop:el=>{const r=RECIPES.find(x=>x.id===el.dataset.id);const skip=/salz|pfeffer|öl\b|wasser|zucker\b|muskat|optional/i;const items=r.ing.filter(x=>!skip.test(x)||x.length>22);const n=addShop(items.join(';'));toast(n+' Zutaten auf der Liste')},
  rf:el=>{S.rf=el.dataset.c;render()},
  shopAdd:()=>{const v=$('shopIn').value;const n=addShop(v);$('shopIn').value='';if(n)toast(n===1?'Hinzugefügt':n+' Sachen hinzugefügt')},
  shopVoice:()=>{if(S.view!=='besorgen'){S.view='besorgen';render()}S.recShop=true;
    const r=listen(t=>{const n=addShop(t);toast(n?'🛒 '+parseItems(t).join(', '):'Schon auf der Liste');S.interim=''},t=>{S.interim=t;render()},()=>{S.recShop=false;S.interim='';render()});render()},
  shopTick:el=>{const x=S.data.shop[el.dataset.id];if(!x)return;vibe();put('shop',el.dataset.id,{done:!x.done,doneAt:Date.now()})},
  shopClear:()=>{const ids=Object.entries(S.data.shop).filter(([,x])=>x.done).map(([id])=>id);if(!confirm(ids.length+' erledigte Einträge löschen?'))return;
    if(S.mode==='local'){ids.forEach(id=>delete S.data.shop[id]);ls.set('local:shop',S.data.shop);render()}else{const b=writeBatch(db);ids.forEach(id=>b.delete(doc(db,'families',S.uid,'shop',id)));b.commit().catch(()=>toast('Löschen fehlgeschlagen'))}},
  shopShare:async()=>{const t='🛒 Besorgen:\n'+Object.values(S.data.shop).filter(x=>!x.done).map(x=>'• '+x.t).join('\n');try{if(navigator.share)await navigator.share({text:t});else{await navigator.clipboard.writeText(t);toast('Liste kopiert')}}catch{}},
  saveMe:()=>{ls.set('me',$('meIn').value.trim());toast('Gespeichert')},
  wake:()=>{ls.set('wake',!ls.get('wake',false));applyWake();moreSheet();toast(ls.get('wake',false)?'Bildschirm bleibt an, solange die App offen ist':'Bildschirm geht normal aus')},
  install:async()=>{if(deferredInstall){deferredInstall.prompt();deferredInstall=null}else alert('Im Browser-Menü (⋮ oder Teilen-Symbol) „Zum Startbildschirm hinzufügen“ bzw. „App installieren“ wählen.')},
  logout:async()=>{if(!confirm('Abmelden? Die Daten bleiben im Familienkonto gespeichert.'))return;closeSheet();await signOut(auth)},
  toLogin:()=>{closeSheet();ls.set('mode','');$('app').classList.add('hidden');$('login').classList.remove('hidden')},
  login:async()=>{$('lErr').textContent='';try{await signInWithEmailAndPassword(auth,$('lEmail').value.trim(),$('lPw').value)}catch(e){$('lErr').textContent=authErr(e)}},
  signup:async()=>{$('lErr').textContent='';try{await createUserWithEmailAndPassword(auth,$('lEmail').value.trim(),$('lPw').value);toast('Familienkonto erstellt 🎉')}catch(e){$('lErr').textContent=authErr(e)}},
  localMode:()=>{ls.set('mode','local');startLocal()},
};
const authErr=e=>({'auth/invalid-email':'Bitte eine gültige E-Mail eingeben.','auth/weak-password':'Das Passwort braucht mindestens 6 Zeichen.','auth/email-already-in-use':'Für diese E-Mail gibt es schon ein Konto – bitte anmelden.','auth/invalid-credential':'E-Mail oder Passwort stimmt nicht.','auth/wrong-password':'E-Mail oder Passwort stimmt nicht.','auth/user-not-found':'Kein Konto gefunden – erst erstellen.','auth/network-request-failed':'Keine Internetverbindung.','auth/operation-not-allowed':'Anmeldung mit E-Mail ist im Firebase-Projekt nicht aktiviert.'}[e.code]||'Das hat nicht geklappt ('+(e.code||e.message)+').');

/* Long-Press für Favoriten */
let lpT=0,lpFired=false,lpXY=null;
document.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-lp]');if(!b)return;lpFired=false;lpXY=[e.clientX,e.clientY];clearTimeout(lpT);lpT=setTimeout(()=>{lpFired=true;vibe();b.dataset.lp==='task'?taskMenu(b.dataset.i):favMenu(+b.dataset.i,b.dataset.k)},550)});
document.addEventListener('pointermove',e=>{if(lpXY&&Math.hypot(e.clientX-lpXY[0],e.clientY-lpXY[1])>10)clearTimeout(lpT)});
['pointerup','pointercancel'].forEach(t=>document.addEventListener(t,()=>{clearTimeout(lpT);lpXY=null}));
document.addEventListener('contextmenu',e=>{if(e.target.closest('[data-lp]'))e.preventDefault()});

document.addEventListener('click',e=>{const a=e.target.closest('[data-a]');if(!a)return;if(lpFired&&a.dataset.lp){lpFired=false;e.preventDefault();return}const f=A[a.dataset.a];if(f){e.preventDefault();f(a)}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='wIn'){e.preventDefault();webRun('',e.target.value)}});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='rq'){S.rq=t.value;render()}if(t.dataset.meal){clearTimeout(t._t);t._t=setTimeout(()=>{const v=t.value.trim();v?put('meals',t.dataset.meal,{t:v},false):del('meals',t.dataset.meal)},500)}});
document.addEventListener('keydown',e=>{if(e.key!=='Enter')return;const id=e.target.id;if(id==='shopIn')A.shopAdd();else if(id==='lPw')A.login();else if(id==='mIn'){const b=$('sheet').querySelector('[data-a=saveMeal]');b&&A.saveMeal(b)}else if(id==='favIn'){const b=$('sheet').querySelector('[data-a=favAdd]');b&&A.favAdd(b)}});

