import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut,setPersistence,browserLocalPersistence} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,collection,doc,onSnapshot,setDoc,deleteDoc,writeBatch} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {RECIPES} from './recipes.js';

const VERSION='2.5.1';
const firebaseConfig={apiKey:'AIzaSyA5mCYMz-g795FBTQIp4NKsxY8P26D3iFk',authDomain:'familienplaner-e763c.firebaseapp.com',projectId:'familienplaner-e763c',storageBucket:'familienplaner-e763c.firebasestorage.app',messagingSenderId:'575888813999',appId:'1:575888813999:web:96a7064ebcf36f5ae2c95a'};
const fb=initializeApp(firebaseConfig);
const auth=getAuth(fb);
const db=initializeFirestore(fb,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});
setPersistence(auth,browserLocalPersistence).catch(()=>{});

/* ---------------- Helfer ---------------- */
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=k=>new Date(k+'T12:00:00');
const add=(d,n)=>{const t=new Date(d);t.setDate(t.getDate()+n);return t};
const monday=d=>add(d,-((d.getDay()+6)%7));
const fmt=(d,o)=>d.toLocaleDateString('de-DE',o);
const WD=['Mo','Di','Mi','Do','Fr','Sa','So'];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const ls={get:(k,f)=>{try{const v=localStorage.getItem('fp:'+k);return v==null?f:JSON.parse(v)}catch{return f}},set:(k,v)=>{try{localStorage.setItem('fp:'+k,JSON.stringify(v))}catch{}}};
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('show'),2200)}
const vibe=()=>{try{navigator.vibrate&&navigator.vibrate(12)}catch{}};

/* ---------------- Daten (lokal oder Cloud) ---------------- */
const COLS=['events','meals','done','shop','meta'];
const S={mode:null,uid:null,data:{events:{},meals:{},done:{},shop:{},meta:{}},view:'heute',sel:new Date(),online:navigator.onLine,unsubs:[],rf:'Alle',rq:'',weather:null,showDoneShop:false};
function startLocal(){S.mode='local';COLS.forEach(c=>S.data[c]=ls.get('local:'+c,{}));showApp()}
function startCloud(u){S.mode='cloud';S.uid=u;S.unsubs.forEach(f=>f());S.unsubs=COLS.map(c=>onSnapshot(collection(db,'families',u,c),snap=>{const o={};snap.forEach(d=>o[d.id]=d.data());S.data[c]=o;if(c==='meta')checkPing();render()},err=>{console.error(err);if(err.code==='permission-denied')toast('Keine Berechtigung – bitte Firestore-Regeln prüfen')}));showApp();migrateLocal();setTimeout(regPush,2500)}
async function put(c,id,obj,merge=true){
  if(S.mode==='local'){S.data[c][id]=merge?{...(S.data[c][id]||{}),...obj}:obj;ls.set('local:'+c,S.data[c]);render();return}
  try{await setDoc(doc(db,'families',S.uid,c,id),obj,{merge})}catch(e){toast('Speichern fehlgeschlagen');console.error(e)}
}
async function del(c,id){
  if(S.mode==='local'){delete S.data[c][id];ls.set('local:'+c,S.data[c]);render();return}
  try{await deleteDoc(doc(db,'families',S.uid,c,id))}catch(e){toast('Löschen fehlgeschlagen')}
}
async function migrateLocal(){ // Testdaten vom Gerät einmalig ins Familienkonto übernehmen
  const has=COLS.some(c=>Object.keys(ls.get('local:'+c,{})).length);if(!has)return;
  if(!confirm('Auf diesem Gerät gibt es Einträge aus dem Testmodus. Ins Familienkonto übernehmen?'))return;
  const b=writeBatch(db);COLS.forEach(c=>Object.entries(ls.get('local:'+c,{})).forEach(([id,v])=>b.set(doc(db,'families',S.uid,c,id),v,{merge:true})));
  try{await b.commit();COLS.forEach(c=>localStorage.removeItem('fp:local:'+c));toast('Übernommen')}catch(e){toast('Übernahme fehlgeschlagen')}
}

/* ---------------- Handball-Spiele (Treffpunktzeiten) ---------------- */
const GAMES=`2026-09-19|10:50|Post Südstadt Karlsruhe|Carl-Benz-Halle
2026-09-27|09:40|HC Hardtwald 2|Hermann-Übelhör-Halle
2026-10-03|09:30|MTV Karlsruhe|Carl-Benz-Halle
2026-11-08|09:50|TV Knielingen 2|Carl-Benz-Halle
2026-11-22|12:10|HSG Li-Ho-Li|SH Linkenheim 1
2026-12-19|10:25|HV Stutensee 2|SH 1 Blankenloch
2026-12-20|11:10|Post Südstadt Karlsruhe|Eichelgartenhalle
2027-01-23|13:45|HC Hardtwald 2|Carl-Benz-Halle
2027-01-30|08:10|MTV Karlsruhe|Rennbuckelschule
2027-02-20|09:10|HV Stutensee 2|Carl-Benz-Halle
2027-03-06|09:10|HSG Li-Ho-Li|Carl-Benz-Halle
2027-03-20|12:25|TV Knielingen 2|Reinhold-Crocoll SH`.split('\n').map((l,i)=>{const [date,time,opp,place]=l.split('|');return {id:'g'+i,date,time,title:'Handball gegen '+opp,place,who:'Lukas',icon:'🤾',game:true}});

function eventsOn(k){
  const d=parse(k),wd=d.getDay();
  const own=Object.entries(S.data.events).map(([id,e])=>({id,...e})).filter(e=>e.date===k||(e.repeat==='weekly'&&e.date<=k&&parse(e.date).getDay()===wd&&!(e.skip||[]).includes(k)));
  return [...GAMES.filter(g=>g.date===k),...own.map(e=>({...e,occ:k}))].sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
}
function upcoming(n=4){
  const now=new Date(),out=[];
  for(let i=0;i<120&&out.length<n;i++){const k=key(add(now,i));eventsOn(k).forEach(e=>{const t=e.time?new Date(k+'T'+e.time):new Date(k+'T23:59');if(t>=now-6e4)out.push({...e,occ:k,at:t})})}
  return out.slice(0,n);
}
function countdown(t){
  const m=Math.round((t-new Date())/6e4);if(m<60)return m<=1?'jetzt':'in '+m+' Min.';
  const d0=new Date();d0.setHours(0,0,0,0);const days=Math.round((new Date(t).setHours(0,0,0,0)-d0)/864e5);
  if(days===0)return 'heute, in '+Math.floor(m/60)+' Std.';if(days===1)return 'morgen';return 'in '+days+' Tagen';
}

/* ---------------- Aufgabenplan mit Wochenrotation ---------------- */
function plan(d){
  const i=(d.getDay()+6)%7,mon=monday(d);
  const weeks=Math.round((Date.UTC(mon.getFullYear(),mon.getMonth(),mon.getDate())-Date.UTC(2026,10,23))/6048e5);
  const swap=((weeks%2)+2)%2===1;
  const a=i%2?'Emilia':'Lukas',b=i%2?'Lukas':'Emilia',first=swap?b:a,second=first==='Lukas'?'Emilia':'Lukas';
  const T=[
    {id:'lesen',t:'10 Min. lesen',i:'📖'},
    {id:'zaehne',t:'Zähne putzen',i:'🪥',rank:true},
    {id:'duschen',t:'Duschen',i:'🚿',rank:true},
    {id:'tischM',t:'Tisch decken',sub:'morgens',i:'🍽️',w:first},
    {id:'tischA',t:'Tisch decken',sub:'abends',i:'🍽️',w:second},
    {id:'katerM',t:'Kater füttern',sub:'morgens',i:'🐈',w:first},
    {id:'katerA',t:'Kater füttern',sub:'abends',i:'🐈',w:second},
    {id:'zimmer',t:'Zimmer aufräumen',i:'🧸'},
    ...(i<2?[{id:'staub',t:'Staub wischen',i:'🧹'}]:[]),
    ...(i===5?[{id:'spuel',t:'Spülmaschine',i:'🫧',w:swap?'Emilia':'Lukas'}]:[]),
    ...(i===6?[{id:'spuel',t:'Spülmaschine',i:'🫧',w:swap?'Lukas':'Emilia'},{id:'ranzen',t:'Schulranzen-Check',i:'🎒'}]:[]),
    ...(i>=5?[{id:'tischMi',t:'Tisch decken',sub:'mittags · gemeinsam',i:'🍽️'}]:[]),
  ];
  return {first,swap,tasks:T};
}
const ctasks=()=>((S.data.meta.ctasks||{}).list)||[];
const customFor=(d,kid)=>{const k=key(d),i=(d.getDay()+6)%7;return ctasks().filter(c=>(c.who==='Beide'||c.who===kid)&&(c.date?c.date===k:(c.days||[0,1,2,3,4,5,6]).includes(i))).map(c=>({id:'c_'+c.id,t:c.t,i:c.i||'⭐',sub:c.date?'einmalig':(c.who==='Beide'?'für beide':''),custom:c.id}))};
const tasksFor=(d,kid)=>{const p=plan(d);return [...p.tasks.filter(t=>!t.w||t.w===kid).map(t=>({...t,sub:t.rank?(kid===p.first?'1. dran':'2. dran'):t.sub})),...customFor(d,kid)]};
const isDone=(k,kid,id)=>!!(S.data.done[k]||{})[id+'-'+kid];
function weekStars(kid){let n=0;const m=monday(S.sel);for(let j=0;j<7;j++){const k=key(add(m,j)),dn=S.data.done[k]||{};n+=Object.entries(dn).filter(([x,v])=>v&&x.endsWith('-'+kid)).length}return n}

/* ---------------- Essen ---------------- */
const MEALICON=[[/pizza|flammkuchen/i,'🍕'],[/nudel|spaghetti|pasta|lasagne|maccaroni|makkaroni/i,'🍝'],[/suppe|eintopf/i,'🍲'],[/salat/i,'🥗'],[/burger/i,'🍔'],[/fisch|lachs/i,'🐟'],[/hähnchen|huhn|chicken|nugget/i,'🍗'],[/schnitzel|steak|fleisch|braten/i,'🥩'],[/wurst/i,'🌭'],[/pfannkuchen|pancake|crêpe|crepe|waffel/i,'🥞'],[/reis|curry/i,'🍛'],[/kartoffel|pommes|rösti/i,'🥔'],[/taco|wrap|fajita|burrito/i,'🌮'],[/ei\b|omelett/i,'🍳'],[/spätzle|käse/i,'🧀'],[/maultasche|knödel|dampfnudel/i,'🥟']];
function mealIcon(t){const r=RECIPES.find(r=>r.name===t);if(r)return r.icon;const m=MEALICON.find(([re])=>re.test(t||''));return m?m[1]:'🍽️'}
const meal=k=>(S.data.meals[k]||{}).t||'';
const favs=()=>((S.data.meta.favs||{}).list)||[];

/* ---------------- Einkauf ---------------- */
const SHOPICON=[[/milch|sahne|joghurt|quark|schmand|butter/i,'🥛'],[/käse|gouda|mozzarella|feta|parmesan/i,'🧀'],[/ei(er)?\b/i,'🥚'],[/brot|brötchen|toast|brezel|semmel/i,'🥖'],[/apfel|äpfel/i,'🍎'],[/banane/i,'🍌'],[/tomate/i,'🍅'],[/gurke/i,'🥒'],[/karotte|möhre/i,'🥕'],[/kartoffel/i,'🥔'],[/zwiebel|knoblauch/i,'🧅'],[/salat/i,'🥬'],[/paprika/i,'🫑'],[/obst|beere|erdbeer|traube|kiwi|orange|zitrone/i,'🍓'],[/fleisch|hack|schnitzel|hähnchen|wurst|schinken|salami/i,'🥩'],[/fisch|lachs|thunfisch/i,'🐟'],[/nudel|spaghetti|reis/i,'🍝'],[/kaffee/i,'☕'],[/tee\b/i,'🍵'],[/wasser|saft|cola|sprudel|getränk|bier|wein/i,'🧃'],[/schoko|süß|keks|gummi|chips/i,'🍫'],[/katze|kater|katzenfutter|streu/i,'🐈'],[/klopapier|toilettenpapier|küchenrolle|taschentuch/i,'🧻'],[/spülmittel|tabs|waschmittel|putz|seife|shampoo|zahnpasta|duschgel/i,'🧴'],[/mehl|zucker|salz|öl\b|essig/i,'🧂'],[/tiefkühl|eis\b|pizza/i,'🧊'],[/batterie|glühbirne/i,'🔋'],[/geschenk|karte/i,'🎁'],[/medikament|apotheke|pflaster/i,'💊']];
const shopIcon=t=>(SHOPICON.find(([re])=>re.test(t))||[0,'🛒'])[1];
function parseItems(txt){
  return txt.replace(/\b(ich|wir) (brauche[n]?|benötige[n]?)\b|\bbitte\b|\bnoch\b|\bkaufen\b|\bbesorgen\b|\bwir haben kein(e|en)?\b/gi,' ')
    .split(/,|;|\n|\bund\b|\bsowie\b|\bplus\b|\bdann\b/i).map(s=>s.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'')).filter(s=>s.length>1)
    .map(s=>s.charAt(0).toUpperCase()+s.slice(1));
}
function addShop(txt){const items=parseItems(txt);if(!items.length)return 0;const open=Object.values(S.data.shop).filter(x=>!x.done).map(x=>x.t.toLowerCase());let n=0;items.forEach(t=>{if(open.includes(t.toLowerCase()))return;n++;put('shop',uid(),{t,done:false,by:ls.get('me',''),at:Date.now()},false)});return n}

/* ---------------- Spracheingabe ---------------- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
let rec=null;
function listen(onFinal,onInterim,onEnd){
  if(!SR){toast('Tipp: Nutze das Mikrofon auf der Tastatur');onEnd&&onEnd();return null}
  if(rec){try{rec.stop()}catch{}rec=null;return null}
  const r=new SR();r.lang='de-DE';r.interimResults=true;r.continuous=false;r.maxAlternatives=1;let fin='';
  r.onresult=e=>{let it='';for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal)fin+=t+' ';else it+=t}onInterim&&onInterim((fin+it).trim())};
  r.onerror=e=>{if(e.error==='not-allowed')toast('Mikrofon nicht erlaubt – bitte in den Browser-Einstellungen freigeben');else if(e.error!=='no-speech'&&e.error!=='aborted')toast('Spracheingabe: '+e.error)};
  r.onend=()=>{rec=null;if(fin.trim())onFinal(fin.trim());onEnd&&onEnd()};
  try{r.start();rec=r;vibe()}catch{toast('Spracheingabe nicht verfügbar')}
  return r;
}

/* ---------------- Wetter (Karlsruhe, Open-Meteo) ---------------- */
const WMO=c=>c===0?['☀️','Sonnig']:c<=2?['🌤️','Heiter']:c===3?['☁️','Bewölkt']:c<=48?['🌫️','Nebel']:c<=57?['🌦️','Niesel']:c<=67?['🌧️','Regen']:c<=77?['🌨️','Schnee']:c<=82?['🌧️','Schauer']:c<=86?['🌨️','Schneeschauer']:['⛈️','Gewitter'];
async function loadWeather(){
  try{const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude=49.01&longitude=8.40&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Europe%2FBerlin&forecast_days=7');const j=await r.json();S.weather=j;ls.set('weather',j);render()}catch{S.weather=ls.get('weather',null)}
}
function weatherFor(k){const w=S.weather;if(!w||!w.daily)return null;const i=w.daily.time.indexOf(k);if(i<0)return null;const isT=k===key(new Date());const code=isT&&w.current?w.current.weather_code:w.daily.weather_code[i];return {e:WMO(code)[0],l:WMO(code)[1],t:isT&&w.current?Math.round(w.current.temperature_2m):Math.round(w.daily.temperature_2m_max[i]),min:Math.round(w.daily.temperature_2m_min[i]),max:Math.round(w.daily.temperature_2m_max[i])}}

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
function evRow(e,showDate){const d=parse(e.occ||e.date);return `<button class="ev ${e.game?'game':''}" data-a="${e.game?'gameInfo':'editEvent'}" data-id="${esc(e.id)}" data-k="${e.occ||e.date}"><span class="when">${showDate?`<small>${WD[(d.getDay()+6)%7]}</small><b>${d.getDate()}.${d.getMonth()+1}.</b>`:`<b>${e.time||'–'}</b><small>${e.time?(e.game?'Treff':'Uhr'):'ganztags'}</small>`}</span><span class="what"><b>${esc(e.title)}</b><span>${[showDate&&e.time?(e.game?'Treffpunkt ':'')+e.time+' Uhr':'',e.who&&e.who!=='Alle'?e.who:'',e.place,e.repeat==='weekly'?'jede Woche':''].filter(Boolean).map(esc).join(' · ')}</span></span><span class="emo">${e.icon||'📌'}</span></button>`}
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
    <div class="kidswrap">${['Lukas','Emilia'].map(kid=>kidCard(d,kid)).join('')}</div>
  </div>`;
}
function kidCard(d,kid){
  const k=key(d),ts=tasksFor(d,kid),done=ts.filter(t=>isDone(k,kid,t.id)),open=ts.filter(t=>!isDone(k,kid,t.id));
  const pct=ts.length?Math.round(done.length/ts.length*100):0,C=2*Math.PI*24;
  const row=t=>{const dn=isDone(k,kid,t.id);return `<button class="task ${dn?'done':''}" ${t.custom?`data-lp="task" data-i="${t.custom}" `:''}data-a="tick" data-kid="${kid}" data-id="${t.id}" data-k="${k}"><span class="ti">${t.i}</span><span class="tw"><span>${esc(t.t)}</span>${t.sub?`<small>${esc(t.sub)}</small>`:''}</span><span class="ck">✓</span></button>`};
  return `<section class="kid ${kid==='Emilia'?'emi':''}"><div class="kid-head"><span class="ava">${kid==='Lukas'?'🦊':'🐱'}</span><div><h3>${kid}</h3><div class="stars">⭐ ${weekStars(kid)} ${weekStars(kid)===1?'Stern':'Sterne'} diese Woche</div></div><div class="ring"><svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="24" fill="none" stroke="var(--c2)" stroke-width="7"/><circle cx="28" cy="28" r="24" fill="none" stroke="var(--c)" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-pct/100)}" style="transition:stroke-dashoffset .5s"/></svg><span class="pct">${done.length}/${ts.length}</span></div></div>
  ${!open.length?`<div class="allgood">🎉 Alles geschafft, ${kid}!</div>`:''}${open.map(row).join('')}${done.length&&open.length?'<div class="donehead">Erledigt</div>':''}${done.map(row).join('')}<button class="addtask" data-a="taskNew" data-kid="${kid}">＋ Aufgabe hinzufügen</button></section>`;
}
function viewWeek(){
  const m=monday(S.sel),t=key(new Date());
  return `<div class="pagehead"><h1>Wochenübersicht</h1><button class="btn soft" data-a="weekShift" data-n="-7">‹ Vorwoche</button><button class="btn soft" data-a="weekShift" data-n="7">Nächste ›</button><button class="btn amber" data-a="weekMeals">🍲 Essen planen</button></div>
  <div class="muted" style="font-weight:800;margin:-8px 0 16px">${fmt(m,{day:'numeric',month:'long'})} – ${fmt(add(m,6),{day:'numeric',month:'long',year:'numeric'})} · 🔄 ${plan(m).swap?'Woche B':'Woche A'} – Dienste tauschen jeden Montag</div>
  <div class="week">${[0,1,2,3,4,5,6].map(j=>{const d=add(m,j),k=key(d),evs=eventsOn(k),me=meal(k),p=plan(d),w=weatherFor(k);
    const sp=p.tasks.find(x=>x.id==='spuel');const cnt=kid=>{const ts=tasksFor(d,kid);return ts.filter(x=>isDone(k,kid,x.id)).length+'/'+ts.length};
    return `<article class="wday ${k===t?'today':''}" style="animation-delay:${j*40}ms"><h3>${fmt(d,{weekday:'long'})}<small>${w?w.e+' '+w.max+'° · ':''}${d.getDate()}.${d.getMonth()+1}.</small></h3>
    ${evs.map(e=>`<div class="wrow"><span class="e">${e.icon||'📌'}</span><button data-a="${e.game?'gameInfo':'editEvent'}" data-id="${esc(e.id)}" data-k="${k}">${e.time?`<b>${e.time}</b> `:''}${esc(e.title)}</button></div>`).join('')}
    <div class="wrow"><span class="e">${me?mealIcon(me):'🍽️'}</span><button data-a="editMeal" data-k="${k}" class="${me?'':'m'}">${me?esc(me):'Essen eintragen'}</button></div>
    <div class="wrow"><span class="e">🍽️</span><span class="m">Tisch morgens <b style="color:var(--ink)">${p.first}</b>, abends <b style="color:var(--ink)">${p.first==='Lukas'?'Emilia':'Lukas'}</b></span></div>
    ${sp?`<div class="wrow"><span class="e">🫧</span><span class="m">Spülmaschine <b style="color:var(--ink)">${sp.w}</b></span></div>`:''}
    <div class="kidbar"><span class="l">🦊 ${cnt('Lukas')}</span><span class="m">🐱 ${cnt('Emilia')}</span></div>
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

/* ---------------- Sheets ---------------- */
let shHist=false,ignorePop=0;
function sheet(html){if($('sheet').classList.contains('hidden')&&!shHist){history.pushState({fpSheet:1},'');shHist=true}$('sheet').innerHTML='<div class="grab"></div>'+html;$('sheet').classList.remove('hidden');$('scrim').classList.remove('hidden');$('sheet').scrollTop=0}
function closeSheet(){closeSheet0();if(shHist){shHist=false;ignorePop++;history.back()}}
function closeSheet0(){$('sheet').classList.add('hidden');$('scrim').classList.add('hidden');$('sheet').innerHTML='';if(rec){try{rec.stop()}catch{}}}
const dayLabel=k=>{const d=parse(k),t=key(new Date());return k===t?'heute':k===key(add(new Date(),1))?'morgen':fmt(d,{weekday:'long',day:'numeric',month:'long'})};
const EMOS=['📌','🩺','🦷','🎂','🏫','⚽','🤾','🏊','🎵','🚗','✈️','🛍️','👪','🎉','💉','📞'];
function eventSheet(e={}){
  sheet(`<h3>${e.id?'Termin bearbeiten':'Neuer Termin'}</h3>
  <label class="field"><span>Was?</span><input id="eT" value="${esc(e.title||'')}" placeholder="z. B. Arzttermin Emilia"></label>
  <div class="two"><label class="field"><span>Datum</span><input id="eD" type="date" value="${e.date||key(S.sel)}"></label><label class="field"><span>Uhrzeit</span><input id="eZ" type="time" value="${e.time||''}"></label></div>
  <label class="field"><span>Wo? (optional)</span><input id="eP" value="${esc(e.place||'')}" placeholder="z. B. Praxis Dr. Müller"></label>
  <div class="field"><span>Für wen?</span><div class="seg" id="eW">${['Alle','Lukas','Emilia','Mama','Papa'].map(w=>`<button class="chipbtn ${(e.who||'Alle')===w?'on':''}" data-a="segPick" data-v="${w}">${w}</button>`).join('')}</div></div>
  <div class="field"><span>Symbol</span><div class="emopick" id="eI">${EMOS.map(x=>`<button class="${(e.icon||'📌')===x?'on':''}" data-a="emoPick" data-v="${x}">${x}</button>`).join('')}</div></div>
  <div class="field"><span>Wiederholen</span><div class="seg" id="eR">${[['none','Einmalig'],['weekly','Jede Woche']].map(([v,l])=>`<button class="chipbtn ${(e.repeat||'none')===v?'on':''}" data-a="segPick" data-v="${v}">${l}</button>`).join('')}</div></div>
  <div class="btnrow" style="margin-top:8px">${e.id?`<button class="btn danger" data-a="delEvent" data-id="${e.id}" data-k="${e.occ||''}">Löschen</button>`:''}<button class="btn ghost" data-a="closeSheet">Abbrechen</button><button class="btn vio" data-a="saveEvent" data-id="${e.id||''}">Speichern</button></div>`);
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
  sheet(`<h3>⭐ Lieblingsgerichte</h3><p class="hint" style="margin-bottom:12px">Tippen = für ${esc(dayLabel(k))} übernehmen · Gedrückt halten = umbenennen oder entfernen</p>
  ${f.length?`<div class="favs">${f.map((x,i)=>`<button class="fav" data-lp="fav" data-i="${i}" data-a="useFav" data-k="${k}" data-v="${esc(x)}">${mealIcon(x)} ${esc(x)}</button>`).join('')}</div>`:'<div class="empty">Noch keine Favoriten gespeichert.</div>'}
  <div class="voice" style="box-shadow:none;background:var(--bg);margin-top:8px"><input id="favIn" placeholder="Neues Lieblingsgericht…"><button class="btn amber" data-a="favAdd" data-k="${k}">＋</button></div>`);
}

const TEMOS=['⭐','📖','🧹','🧸','🐈','🐕','🌱','🗑️','👕','🛏️','🎹','✏️','📚','🥣','🪥','🚿','🧺','🎒','🚲','💧'];
const WDS=['Mo','Di','Mi','Do','Fr','Sa','So'];
function taskSheet(id,kid){
  const c=ctasks().find(x=>x.id===id)||{who:kid||'Beide',days:[0,1,2,3,4,5,6],i:'⭐'};
  sheet(`<h3>${id?'✏️ Aufgabe ändern':'＋ Neue Aufgabe'}</h3>
  <label class="field"><span>Was ist zu tun?</span><input id="tT" value="${esc(c.t||'')}" placeholder="z. B. Blumen gießen" autocomplete="off"></label>
  <div class="field"><span>Für wen?</span><div class="seg" id="tW">${['Lukas','Emilia','Beide'].map(w=>`<button class="chipbtn ${c.who===w?'on':''}" data-a="segPick" data-v="${w}">${w==='Lukas'?'🦊 ':w==='Emilia'?'🐱 ':'👫 '}${w}</button>`).join('')}</div></div>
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
  sheet(`<h3>🗓️ Essen der Woche</h3><p class="hint">${fmt(m,{day:'numeric',month:'long'})} – ${fmt(add(m,6),{day:'numeric',month:'long'})} · wird beim Tippen gespeichert</p>${[0,1,2,3,4,5,6].map(j=>{const k=key(add(m,j));return `<div class="wmeal"><b>${WD[j]} ${add(m,j).getDate()}.</b><input data-meal="${k}" value="${esc(meal(k))}" placeholder="—"><button class="btn sm" data-a="favs" data-k="${k}">⭐</button><button class="btn sm" data-a="idea" data-k="${k}">💡</button></div>`}).join('')}<button class="btn primary big" style="margin-top:14px" data-a="closeSheet">Fertig</button>`);
}
function moreSheet(){
  sheet(`<h3>⚙️ Einstellungen</h3><div class="menu">
  <div class="mi" style="cursor:default">👤 <span style="flex:1">Ich bin <input id="meIn" value="${esc(ls.get('me',''))}" placeholder="z. B. Papa" style="width:130px;padding:8px 10px;border-radius:11px;border:2px solid var(--line);font-weight:800"></span><button class="btn sm" data-a="saveMe">OK</button></div>
  <button class="mi" data-a="wake">💡 Bildschirm anlassen: <b style="margin-left:auto">${ls.get('wake',false)?'An':'Aus'}</b></button>
  <button class="mi" data-a="install">📲 Als App auf den Startbildschirm</button>
  <div class="mi" style="cursor:default;display:block">☁️ ${S.mode==='cloud'?`Familienkonto: <b>${esc(auth.currentUser?.email||'')}</b><div class="hint">Auf allen Geräten mit diesem Konto anmelden – dann ist alles synchron.</div>`:'Testmodus: Daten nur auf diesem Gerät.'}</div>
  ${S.mode==='cloud'?'<button class="mi" data-a="logout" style="color:var(--red)">🚪 Abmelden</button>':'<button class="mi" data-a="toLogin">☁️ Familienkonto verbinden</button>'}
  </div><p class="hint" style="text-align:center;margin-top:12px">Familienplaner ${VERSION}</p>`);
}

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

/* ---------------- Start, Tageswechsel, Uhr ---------------- */
function showApp(){$('login').classList.add('hidden');$('app').classList.remove('hidden');render()}
let lastDay=key(new Date());
setInterval(()=>{const now=new Date(),k=key(now);if(k!==lastDay){if(key(S.sel)===lastDay)S.sel=now;lastDay=k;loadWeather();render()}const c=$('clock');if(c)c.textContent=pad(now.getHours())+':'+pad(now.getMinutes())},15000);
setInterval(loadWeather,30*60*1000);
let idleT;['pointerdown','keydown'].forEach(t=>document.addEventListener(t,()=>{clearTimeout(idleT);idleT=setTimeout(()=>{if(S.view==='heute'&&!sameDay(S.sel,new Date())&&$('sheet').classList.contains('hidden')){S.sel=new Date();render()}},5*60*1000)}));
window.addEventListener('online',()=>{S.online=true;render()});window.addEventListener('offline',()=>{S.online=false;render()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){applyWake();const k=key(new Date());if(k!==lastDay){S.sel=new Date();lastDay=k}render()}});
S.weather=ls.get('weather',null);loadWeather();applyWake();
onAuthStateChanged(auth,u=>{if(u){ls.set('mode','cloud');startCloud(u.uid)}else if(ls.get('mode','')==='local'){startLocal()}else{S.unsubs.forEach(f=>f());S.unsubs=[];S.mode=null;$('app').classList.add('hidden');$('login').classList.remove('hidden')}});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

document.addEventListener('scroll',e=>{const g=e.target;if(!g||!g.classList||!g.classList.contains('gal'))return;const n=Math.min(g.children.length,Math.round(g.scrollLeft/(g.clientWidth+8))+1),c=g.parentElement.querySelector('.galn');if(c)c.textContent=n+' / '+g.children.length+' · wischen ↔'},true);

window.addEventListener('popstate',()=>{if(ignorePop>0){ignorePop--;return}if(shHist){shHist=false;closeSheet0()}});

/* ---------------- Benachrichtigung: manuell, Push über FCM ---------------- */
const VAPID='BFsZJGOGodNQiqOcx_2PjWQbgN5VGIZHFKhPC28DYVcmoi6jrry0mreMsU705yHQTEVyhpdsg1byf1Z1u6T8CPY';
const DEV=(()=>{let d=ls.get('dev','');if(!d){d=uid();ls.set('dev',d)}return d})();
function showNote(title,body){
  toast('🔔 '+title+': '+body);
  try{if(!('Notification' in window)||Notification.permission!=='granted')return;
    const o={body,icon:'icon-192.png',tag:'fp-ping',renotify:false,vibrate:[200,100,200]};
    if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration)navigator.serviceWorker.getRegistration().then(r=>r?r.showNotification(title,o):new Notification(title,o)).catch(()=>{try{new Notification(title,o)}catch(e){}});
    else new Notification(title,o)}catch(e){}
}
function checkPing(){
  const p=S.data.meta&&S.data.meta.ping;if(!p||!p.id)return;
  const seen=ls.get('pingSeen',null);
  if(seen===p.id)return;
  ls.set('pingSeen',p.id);
  if(seen===null)return;
  if(p.dev===DEV)return;
  if(Date.now()-(p.at||0)>15*60e3)return;
  showNote(p.title||'Einkaufsliste',p.text||'Es gibt etwas Neues.');
}
async function regPush(){
  if(S.mode!=='cloud'||!('Notification' in window)||Notification.permission!=='granted'||!('serviceWorker' in navigator))return;
  try{
    const {getMessaging,getToken,isSupported}=await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js');
    if(!(await isSupported()))return;
    const reg=await navigator.serviceWorker.ready;
    const t=await getToken(getMessaging(fb),{vapidKey:VAPID,serviceWorkerRegistration:reg});
    if(t&&((S.data.meta.tokens||{})[DEV])!==t)put('meta','tokens',{[DEV]:t},true);
  }catch(e){console.warn('push',e)}
}
async function askNotif(){
  if(!('Notification' in window))return;
  if(Notification.permission==='default'){try{await Notification.requestPermission()}catch(e){}}
  regPush();
}
function shopPing(){
  if(S.mode!=='cloud'){toast('Nur im Familienkonto möglich – bitte anmelden');return}
  const items=Object.values(S.data.shop).filter(x=>!x.done).sort((a,b)=>b.at-a.at).map(x=>x.t);
  if(!items.length){toast('Die Einkaufsliste ist leer');return}
  const by=ls.get('me','')||'',txt=items.slice(0,12).join(', ')+(items.length>12?' + '+(items.length-12)+' weitere':'')+(by?' (von '+by+')':'');
  if(!confirm('Alle Geräte benachrichtigen?\n\n'+txt))return;
  askNotif();
  const id=uid();ls.set('pingSeen',id);
  put('meta','ping',{id,at:Date.now(),dev:DEV,by,title:'🛒 Einkaufsliste',text:txt},false);
  const tk={...(S.data.meta.tokens||{})};delete tk[DEV];Object.keys(tk).forEach(k=>{if(!tk[k])delete tk[k]});
  if(!Object.keys(tk).length){toast('Gesendet – noch kein anderes Gerät für Push eingerichtet');return}
  let sec=(S.data.meta.push||{}).secret||'';
  if(!sec){sec=(prompt('Push-Passwort (PUSH_SECRET aus dem Google-Skript) – wird einmalig gespeichert:')||'').trim();if(!sec){toast('Ohne Passwort nur Meldung bei geöffneter App');return}put('meta','push',{secret:sec},false)}
  toast('Push wird gesendet …');
  fetch(GAS,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({secret:sec,tokens:tk,title:'🛒 Einkaufsliste',body:txt})})
    .then(r=>r.json()).then(j=>{
      if(!j.ok){if(/secret/.test(j.error||'')){put('meta','push',{secret:''},false);toast('Passwort falsch – beim nächsten Mal neu eingeben')}else toast('Push fehlgeschlagen: '+(j.error||'unbekannt'));return}
      toast(j.sent+' Gerät(e) per Push erreicht');(j.bad||[]).forEach(d=>put('meta','tokens',{[d]:''},true))})
    .catch(()=>toast('Push-Antwort nicht lesbar – bitte auf dem anderen Gerät prüfen'));
}
document.addEventListener('click',()=>{if(S.mode==='cloud'&&'Notification' in window&&Notification.permission==='default'&&!ls.get('askedNotif',false)){ls.set('askedNotif',true);askNotif()}});
