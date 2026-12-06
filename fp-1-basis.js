import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut,setPersistence,browserLocalPersistence} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,collection,doc,onSnapshot,setDoc,deleteDoc,writeBatch} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {RECIPES} from './recipes.js';

const VERSION='2.6.0';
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

