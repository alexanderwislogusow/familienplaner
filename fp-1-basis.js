import {RECIPES} from './recipes.js';

const VERSION='2.8.0';
const firebaseConfig={apiKey:'AIzaSyA5mCYMz-g795FBTQIp4NKsxY8P26D3iFk',authDomain:'familienplaner-e763c.firebaseapp.com',projectId:'familienplaner-e763c',storageBucket:'familienplaner-e763c.firebasestorage.app',messagingSenderId:'575888813999',appId:'1:575888813999:web:96a7064ebcf36f5ae2c95a'};
/* Firebase wird erst bei Bedarf dynamisch geladen (gekapselt):
   Der lokale Modus und der Offline-Start funktionieren ganz ohne CDN.
   Nach dem ersten Online-Start liegt das SDK im Service-Worker-Cache. */
let FB=null,auth=null,db=null,fbLoading=null;
const FB_BASE='https://www.gstatic.com/firebasejs/10.14.1/';
async function loadFB(){
  if(FB)return true;
  if(fbLoading)return fbLoading;
  fbLoading=(async()=>{
    try{
      const [appM,authM,fsM]=await Promise.all([
        import(FB_BASE+'firebase-app.js'),
        import(FB_BASE+'firebase-auth.js'),
        import(FB_BASE+'firebase-firestore.js')]);
      const fb=appM.initializeApp(firebaseConfig);
      auth=authM.getAuth(fb);
      db=fsM.initializeFirestore(fb,{localCache:fsM.persistentLocalCache({tabManager:fsM.persistentMultipleTabManager()})});
      FB={fb,...authM,...fsM};
      FB.setPersistence(auth,FB.browserLocalPersistence).catch(()=>{});
      return true;
    }catch(e){console.warn('Firebase-SDK nicht ladbar (offline?)',e);fbLoading=null;return false}
  })();
  return fbLoading;
}
const doc=(...a)=>FB.doc(...a),collection=(...a)=>FB.collection(...a),
      onSnapshot=(...a)=>FB.onSnapshot(...a),setDoc=(...a)=>FB.setDoc(...a),
      deleteDoc=(...a)=>FB.deleteDoc(...a),writeBatch=(...a)=>FB.writeBatch(...a);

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
function startLocal(){S.mode='local';COLS.forEach(c=>S.data[c]=ls.get('local:'+c,{}));ensureFamily();showApp();afterStart()}
function startCloud(u){S.mode='cloud';S.uid=u;S.unsubs.forEach(f=>f());const loaded=new Set();
  S.unsubs=COLS.map(c=>onSnapshot(collection(db,'families',u,c),snap=>{const o={};snap.forEach(d=>o[d.id]=d.data());S.data[c]=o;if(c==='meta')checkPing();
    if(!loaded.has(c)){loaded.add(c);if(loaded.size===COLS.length){ensureFamily();afterStart()}}
    render()},err=>{console.error(err);if(err.code==='permission-denied')toast('Keine Berechtigung – bitte Firestore-Regeln prüfen')}));
  showApp();migrateLocal();setTimeout(regPush,2500)}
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

/* Termine (auch Spiele) stehen nur noch in den Daten (S.data.events),
   nicht mehr fest im Code. Einmaliger Import: siehe ANLEITUNG-FIREBASE.md. */
function eventsOn(k){
  const d=parse(k),wd=d.getDay();
  const own=Object.entries(S.data.events).map(([id,e])=>({id,...e})).filter(e=>e.date===k||(e.repeat==='weekly'&&e.date<=k&&parse(e.date).getDay()===wd&&!(e.skip||[]).includes(k)));
  return own.map(e=>({...e,occ:k})).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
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

/* ---------------- Aufgabenplan mit Wochenrotation ----------------
   Kinder, Aufgaben, Wochentage und Rotation stehen in den Daten
   (meta/family, pflegbar im Eltern-Bereich). Der Standardplan hier ist
   generisch (keine Namen) und entspricht dem bisherigen Plan, damit
   bestehende Abhak- und Sterne-Daten unverändert weiterzählen.
   who: 'both' | 'dienst' (erster Dienst) | 'dienst2' | 'rot1'/'rot2'
        (wochenweise rotierend) | fester Kinder-Schlüssel               */
const DEFAULT_PLAN={anchor:'2026-11-23',rotation:true,tasks:[
  {id:'lesen',t:'10 Min. lesen',i:'📖',who:'both',days:[0,1,2,3,4,5,6]},
  {id:'zaehne',t:'Zähne putzen',i:'🪥',who:'both',rank:true,days:[0,1,2,3,4,5,6]},
  {id:'duschen',t:'Duschen',i:'🚿',who:'both',rank:true,days:[0,1,2,3,4,5,6]},
  {id:'tischM',t:'Tisch decken',sub:'morgens',i:'🍽️',who:'dienst',days:[0,1,2,3,4,5,6]},
  {id:'tischA',t:'Tisch decken',sub:'abends',i:'🍽️',who:'dienst2',days:[0,1,2,3,4,5,6]},
  {id:'katerM',t:'Kater füttern',sub:'morgens',i:'🐈',who:'dienst',days:[0,1,2,3,4,5,6]},
  {id:'katerA',t:'Kater füttern',sub:'abends',i:'🐈',who:'dienst2',days:[0,1,2,3,4,5,6]},
  {id:'zimmer',t:'Zimmer aufräumen',i:'🧸',who:'both',days:[0,1,2,3,4,5,6]},
  {id:'staub',t:'Staub wischen',i:'🧹',who:'both',days:[0,1]},
  {id:'spuel',t:'Spülmaschine',i:'🫧',who:'rot1',days:[5]},
  {id:'spuel',t:'Spülmaschine',i:'🫧',who:'rot2',days:[6]},
  {id:'ranzen',t:'Schulranzen-Check',i:'🎒',who:'both',days:[6]},
  {id:'tischMi',t:'Tisch decken',sub:'mittags · gemeinsam',i:'🍽️',who:'both',days:[5,6]},
]};
const fam=()=>(S.data.meta&&S.data.meta.family)||{};
const famPlan=()=>{const p=fam().plan;return p&&Array.isArray(p.tasks)?p:DEFAULT_PLAN};
function plan(d){
  const cfg=famPlan(),keys=kidKeys(),k1=keys[0],k2=keys[1]||keys[0];
  const i=(d.getDay()+6)%7,mon=monday(d),anchor=parse(cfg.anchor||DEFAULT_PLAN.anchor);
  const weeks=Math.round((Date.UTC(mon.getFullYear(),mon.getMonth(),mon.getDate())-Date.UTC(anchor.getFullYear(),anchor.getMonth(),anchor.getDate()))/6048e5);
  const swap=cfg.rotation!==false&&((weeks%2)+2)%2===1;
  const a=i%2?k2:k1,first=swap?(a===k1?k2:k1):a,second=first===k1?k2:k1;
  const whoOf=w=>w==='both'||!w?undefined:w==='dienst'?first:w==='dienst2'?second:w==='rot1'?(swap?k2:k1):w==='rot2'?(swap?k1:k2):(keys.includes(w)?w:undefined);
  const tasks=cfg.tasks.filter(t=>(t.days||[0,1,2,3,4,5,6]).includes(i))
    .map(t=>({id:t.id,t:t.t,sub:t.sub||'',i:t.i||'⭐',rank:!!t.rank,w:whoOf(t.who)}));
  return {first,second,swap,tasks};
}
const ctasks=()=>((S.data.meta.ctasks||{}).list)||[];
const customFor=(d,kid)=>{const k=key(d),i=(d.getDay()+6)%7;return ctasks().filter(c=>(c.who==='Beide'||c.who===kid)&&(c.date?c.date===k:(c.days||[0,1,2,3,4,5,6]).includes(i))).map(c=>({id:'c_'+c.id,t:c.t,i:c.i||'⭐',sub:c.date?'einmalig':(c.who==='Beide'?'für beide':''),custom:c.id}))};
const tasksFor=(d,kid)=>{const p=plan(d);return tfx([...p.tasks.filter(t=>!t.w||t.w===kid).map(t=>({...t,sub:t.rank?(kid===p.first?'1. dran':'2. dran'):t.sub})),...customFor(d,kid)],kid)};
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

