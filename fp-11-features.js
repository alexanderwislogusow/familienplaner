/* ---------------- Features 2.8.0 ----------------
   Einkaufsmodus, Essensplan -> Einkaufsliste, Morgen-Routine,
   Kalender-Import/-Export als ICS-Datei.
   Alle neuen Abhak-Zustände nutzen die vorhandene done-Sammlung;
   bestehende Daten und Schlüssel bleiben unverändert. */

/* ----- Einkaufsmodus: Kategorien wie im Laden ----- */
const SHOP_CATS=[
  ['Obst & Gemüse','🍎',/apfel|äpfel|banane|birne|orange|zitrone|limette|kiwi|traube|beere|erdbeer|himbeer|blaubeer|melone|pfirsich|nektarine|pflaume|kirsche|mango|ananas|avocado|tomate|gurke|karotte|möhre|paprika|zucchini|aubergine|salat|spinat|brokkoli|blumenkohl|kohl|zwiebel|knoblauch|lauch|sellerie|fenchel|pilz|champignon|kartoffel|süßkartoffel|kürbis|mais(?!mehl)|erbse|bohne(?!nkaffee)|radies|rettich|ingwer|kräuter|petersilie|schnittlauch|basilikum|dill|minze|obst|gemüse/i],
  ['Kühlregal','🧀',/milch|sahne|joghurt|quark|schmand|butter|käse|gouda|mozzarella|feta|parmesan|frischkäse|ei(er)?\b|aufschnitt|schinken|salami|wurst|fleisch|hack|schnitzel|hähnchen|huhn|pute|rind|schwein|lamm|fisch|lachs|thunfisch|garnele|tofu|hummus|pizzateig|blätterteig|frische nudeln|gnocchi/i],
  ['Tiefkühl','🧊',/tiefkühl|tk[-\s]|gefroren|eis\b|eiscreme|pommes|fischstäbchen|pizza(?!sauce)/i],
  ['Getränke','🧃',/wasser|sprudel|saft|cola|limo|limonade|spezi|eistee|getränk|bier|wein|sekt|kaffee|espresso|tee\b|kakao(?!pulver)|smoothie/i],
  ['Haushalt & Drogerie','🧴',/klopapier|toilettenpapier|küchenrolle|taschentuch|serviette|spülmittel|spültabs|tabs|waschmittel|weichspüler|putz|reiniger|seife|shampoo|duschgel|zahnpasta|zahnbürste|deo|creme|windel|katze|kater|katzenfutter|hundefutter|streu|batterie|glühbirne|kerze|müllbeutel|backpapier|alufolie|frischhaltefolie|pflaster|medikament|apotheke/i],
  ['Sonstiges','🛒',null]
];
function shopCategory(t){
  const s=String(t||'');
  // Prüf-Reihenfolge getrennt von Anzeige: Tiefkühl, Getränke und
  // Haushalt vor Kühlregal/Obst („TK-Erbsen“, „Apfelsaft“, „Klopapier“).
  for(const i of [2,3,4,1,0])if(SHOP_CATS[i][2].test(s))return SHOP_CATS[i][0];
  return 'Sonstiges';
}
let shopWakeLock=null;
async function syncShopWake(){
  const want=!!ls.get('shopMode',false)&&S.view==='besorgen'&&document.visibilityState==='visible';
  try{
    if(want&&!shopWakeLock&&'wakeLock' in navigator){
      shopWakeLock=await navigator.wakeLock.request('screen');
      shopWakeLock.addEventListener('release',()=>{shopWakeLock=null});
    }else if(!want&&shopWakeLock){await shopWakeLock.release();shopWakeLock=null}
  }catch(e){shopWakeLock=null}
}
document.addEventListener('visibilitychange',()=>{syncShopWake()});
function shopRowHtml(x,big){
  return `<button class="si ${big?'store':''} ${x.done?'done':''}" data-a="shopTick" data-id="${esc(x.id)}" aria-pressed="${x.done?'true':'false'}"><span class="sic">${shopIcon(x.t)}</span><span class="st">${esc(x.t)}${x.by&&!x.done?`<small>von ${esc(x.by)}</small>`:''}</span><span class="ck">✓</span></button>`;
}
function viewShop(){
  const all=Object.entries(S.data.shop).map(([id,x])=>({id,...x}));
  const open=all.filter(x=>!x.done),done=all.filter(x=>x.done).sort((a,b)=>(b.doneAt||0)-(a.doneAt||0));
  const mode=!!ls.get('shopMode',false),total=open.length+done.length;
  setTimeout(syncShopWake,0);
  let listHtml='';
  if(mode){
    const groups=SHOP_CATS.map(([name,icon])=>[name,icon,open.filter(x=>shopCategory(x.t)===name)
      .sort((a,b)=>a.t.localeCompare(b.t,'de'))]).filter(g=>g[2].length);
    listHtml=groups.length?groups.map(([name,icon,items])=>`<section class="shopcat"><h2><span>${icon}</span>${name}<small>${items.length}</small></h2><div class="shoplist store">${items.map(x=>shopRowHtml(x,true)).join('')}</div></section>`).join('')
      :`<div class="card store-empty"><div>🧺</div><h2>Alles im Wagen!</h2><p class="muted">Die Liste ist leer.</p></div>`;
  }else{
    const sorted=[...open].sort((a,b)=>b.at-a.at);
    listHtml=sorted.length?`<div class="shoplist">${sorted.map(x=>shopRowHtml(x,false)).join('')}</div>`
      :`<div class="card" style="text-align:center;padding:34px"><div style="font-size:3rem">🧺</div><h2 style="justify-content:center">Alles da!</h2><p class="muted" style="font-weight:700">Tippe aufs Mikrofon und sag einfach, was fehlt.<br>Mehrere Sachen mit „und“ oder Komma trennen.</p></div>`;
  }
  return `<div class="pagehead"><h1>Besorgen</h1>${done.length?`<button class="btn soft" data-a="shopClear">🧹 ${done.length} Erledigte löschen</button>`:''}<button class="btn amber" data-a="shopPing">🔔 Familie benachrichtigen</button><button class="btn soft" data-a="shopShare">📤 Teilen</button></div>
  <div class="voice"><button class="mic ${rec&&S.recShop?'rec':''}" data-a="shopVoice" aria-label="Spracheingabe">🎤</button><input id="shopIn" placeholder="z. B. „Milch, Eier und Katzenfutter“" enterkeyhint="done" autocomplete="off"><button class="btn green" data-a="shopAdd">Hinzufügen</button></div>
  ${S.interim?`<div class="recinfo">🎙️ ${esc(S.interim)}</div>`:''}
  <section class="card shopmode-card">
    <div><h2><span class="ic green">🏪</span>Einkaufsmodus</h2><p class="muted">Nach Laden-Kategorien sortiert, große Zeilen, Bildschirm bleibt an.</p></div>
    <button class="btn ${mode?'primary':'green'} big" data-a="shopMode">${mode?'Einkaufsmodus beenden':'Im Laden starten'}</button>
    ${mode?`<div class="shop-progress" aria-label="${done.length} von ${total} im Wagen"><div><b>${done.length} von ${total}</b><span>im Wagen</span></div><div class="progress-track"><i style="width:${total?Math.round(done.length/total*100):100}%"></i></div></div>`:''}
  </section>
  ${listHtml}
  ${done.length?`<div class="donehead" style="margin-top:22px">Im Wagen (${done.length}) – tippen zum Zurückholen</div><div class="shoplist ${mode?'store':''}">${done.slice(0,60).map(x=>shopRowHtml(x,mode)).join('')}</div>`:''}`;
}

/* ----- Essensplan -> Einkaufsliste ----- */
const normTxt=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim();
function recipeForMeal(k){
  const m=S.data.meals[k]||{};
  return RECIPES.find(r=>r.id===m.rid)||RECIPES.find(r=>normTxt(r.name)===normTxt(m.t))||null;
}
const ING_SKIP=/^(salz|pfeffer|salz,?\s*pfeffer|wasser|öl|olivenöl|rapsöl|sonnenblumenöl|zucker|muskat|optional)\b/i;
function ingredientParts(raw){
  let t=String(raw||'').trim().replace(/\s+/g,' ');
  t=t.replace(/\s*\((optional|nach belieben)[^)]*\)\s*/gi,' ').trim();
  const m=t.match(/^([\d]+(?:[.,]\d+)?|½|¼|¾|1½|1¼|1¾)\s*(kg|g|ml|l|el|tl|stück|stk\.?|dose|dosen|packung|packungen|bund|zehe|zehen|scheibe|scheiben|becher|glas|gläser|rolle|rollen|stiele?|blätter|handvoll|prise|prisen)?\s+(.+)$/i);
  if(!m)return {qty:null,unit:'',rest:t,key:normTxt(t),text:t};
  const qty=parseFloat(m[1].replace('½','.5').replace('¼','.25').replace('¾','.75').replace(',','.'));
  let unit=(m[2]||'').toLowerCase();
  if(unit==='stk.')unit='stück';
  const rest=m[3].trim();
  return {qty,unit,displayUnit:m[2]||'',rest,key:normTxt(unit+' '+rest),text:t};
}
function fmtQty(n){
  if(Math.abs(n-Math.round(n))<.01)return String(Math.round(n));
  return String(Math.round(n*10)/10).replace('.',',');
}
function plannedWeekIngredients(){
  const m=monday(S.sel),byKey=new Map(),meals=[];
  let planned=0,withoutRecipe=0;
  for(let j=0;j<7;j++){
    const k=key(add(m,j)),title=meal(k);if(!title)continue;
    planned++;
    const r=recipeForMeal(k);
    if(!r){withoutRecipe++;continue}
    meals.push({k,title:r.name});
    r.ing.forEach(raw=>{
      const clean=String(raw||'').trim();
      if(!clean||/^—/.test(clean)||ING_SKIP.test(clean))return;
      const p=ingredientParts(clean);
      if(!p.rest||ING_SKIP.test(p.rest))return;
      const old=byKey.get(p.key);
      if(old&&old.qty!=null&&p.qty!=null)old.qty+=p.qty;
      else if(!old)byKey.set(p.key,{...p,from:[r.name]});
      if(old&&!old.from.includes(r.name))old.from.push(r.name);
    });
  }
  const items=[...byKey.values()].map(p=>p.qty==null?p.text:(fmtQty(p.qty)+((p.displayUnit||p.unit)?' '+(p.displayUnit||p.unit):'')+' '+p.rest));
  return {items,meals,planned,withoutRecipe,monday:m};
}
async function addWeekMealsToShop(){
  const plan=plannedWeekIngredients();
  if(!plan.planned){toast('Für diese Woche ist noch kein Essen geplant');return}
  if(!plan.items.length){toast('Keine Zutaten gefunden – stehen Rezepte im Plan?');return}
  const open=Object.values(S.data.shop).filter(x=>!x.done);
  const openByKey=new Map(),openText=new Set(open.map(x=>normTxt(x.t)));
  open.forEach(x=>{
    const p=ingredientParts(x.t),old=openByKey.get(p.key);
    if(old&&old.qty!=null&&p.qty!=null)old.qty+=p.qty;
    else if(!old)openByKey.set(p.key,{...p});
  });
  const fresh=[],skipped=[];
  plan.items.forEach(t=>{
    const p=ingredientParts(t),old=openByKey.get(p.key);
    if(old&&p.qty!=null&&old.qty!=null){
      if(old.qty>=p.qty)skipped.push(t);
      else{
        const diff=p.qty-old.qty;
        fresh.push(fmtQty(diff)+((p.displayUnit||p.unit)?' '+(p.displayUnit||p.unit):'')+' '+p.rest);
        old.qty=p.qty;
      }
    }else if(old||openText.has(normTxt(t)))skipped.push(t);
    else{fresh.push(t);openByKey.set(p.key,{...p});openText.add(normTxt(t))}
  });
  if(fresh.length){
    const list=fresh.map(t=>['shop',uid(),{t,done:false,by:ls.get('me',''),at:Date.now()},false]);
    await writeDocs(list);
    if(S.mode==='local')render();
  }
  sheet(`<h3>🛒 Zutaten auf der Liste</h3>
  <p class="hint" style="margin-bottom:12px">Aus ${plan.meals.length} geplanten Rezepten${plan.withoutRecipe?' · '+plan.withoutRecipe+' Essen ohne Rezept übersprungen':''}.</p>
  ${fresh.length?`<h4 class="minihead">Hinzugefügt (${fresh.length})</h4><div class="added-list">${fresh.map(t=>`<div>${shopIcon(t)} ${esc(t)}</div>`).join('')}</div>`:'<div class="empty">Alles war schon auf der Liste 🎉</div>'}
  ${skipped.length?`<h4 class="minihead">Schon vorhanden (${skipped.length})</h4><div class="added-list muted-list">${skipped.map(t=>`<div>✓ ${esc(t)}</div>`).join('')}</div>`:''}
  <div class="btnrow" style="margin-top:14px"><button class="btn ghost" data-a="closeSheet">Fertig</button><button class="btn green" data-a="gotoShop">Zur Einkaufsliste</button></div>`);
}

/* ----- Morgen-Routine ----- */
const MORNING=[
  ['anziehen','Anziehen','👕'],
  ['fruehstueck','Frühstück','🥣'],
  ['ranzen','Schulranzen','🎒'],
  ['zaehne','Zähne putzen','🪥']
];
function morningWeatherHint(w){
  if(!w)return 'Wetter wird geladen – Jacke nach Gefühl wählen.';
  const l=w.l||'';
  if(/gewitter|regen|schauer|niesel/i.test(l))return '🌧️ Regenjacke und Schirm nicht vergessen.';
  if(/schnee/i.test(l))return '❄️ Warm anziehen: dicke Jacke, Mütze und Handschuhe.';
  if(w.t<=5)return '🧥 Dicke Jacke und Mütze anziehen.';
  if(w.t<=12)return '🧥 Jacke anziehen, es ist frisch.';
  if(w.t>=25)return '☀️ T-Shirt reicht – Wasserflasche und Sonnencreme mitnehmen.';
  if(w.t>=20)return '🌤️ Leichte Kleidung reicht, dünne Jacke für später.';
  return '🧥 Leichte Jacke ist eine gute Idee.';
}
function morningCard(d,w){
  const now=new Date(),forced=new URLSearchParams(location.search).has('morgen');
  if(!sameDay(d,now)&&!forced)return '';
  const hour=now.getHours(),weekday=now.getDay()>=1&&now.getDay()<=5;
  const steps=MORNING.filter(([id])=>weekday||id!=='ranzen');
  const k=key(d);
  const allDone=kidKeys().every(kid=>steps.every(([id])=>isDone(k,kid,'morgen-'+id)));
  if(!forced&&(hour>=11||(hour>=9&&allDone)))return '';
  const collapsed=!forced&&hour>=9;
  const kidHtml=kid=>`<div class="morning-kid ${kidCls(kid)}"><h3>${kidIcon(kid)} ${esc(kidName(kid))}</h3><div class="morning-steps">${steps.map(([id,label,icon])=>{
    const dn=isDone(k,kid,'morgen-'+id);
    return `<button class="morning-step ${dn?'done':''}" data-a="morningTick" data-kid="${esc(kid)}" data-id="${id}" data-k="${k}" aria-pressed="${dn}"><span>${icon}</span><b>${label}</b><i>✓</i></button>`;
  }).join('')}</div></div>`;
  const body=`<div class="morning-weather">${esc(morningWeatherHint(w))}${w?' <span class="muted">('+w.e+' '+w.t+'°, '+esc(w.l)+')</span>':''}</div>
    <div class="morning-kids">${kidKeys().map(kidHtml).join('')}</div>
    ${allDone?'<div class="allgood" style="margin-top:12px">🎉 Morgen-Routine geschafft – guten Start!</div>':''}`;
  if(collapsed)return `<details class="card morning-card"><summary>🌅 Morgen-Routine <small>noch offen – antippen zum Aufklappen</small></summary>${body}</details>`;
  return `<section class="card morning-card"><h2><span class="ic amber">🌅</span>Morgen-Routine<small class="muted" style="margin-left:auto;font-family:var(--fb);font-size:.8rem">bis 9 Uhr</small></h2>${body}</section>`;
}

/* ----- Kalender: ICS-Import / -Export ----- */
const icsEsc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
const icsUnesc=s=>String(s||'').replace(/\\n/gi,'\n').replace(/\\([,;\\])/g,'$1');
function icsFold(line){
  const out=[];let s=line;
  while(s.length>72){out.push(s.slice(0,72));s=' '+s.slice(72)}
  out.push(s);return out.join('\r\n');
}
function icsDateTime(d){
  return d.getUTCFullYear()+pad(d.getUTCMonth()+1)+pad(d.getUTCDate())+'T'+pad(d.getUTCHours())+pad(d.getUTCMinutes())+pad(d.getUTCSeconds())+'Z';
}
function buildICS(){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Familienplaner//2.8.0//DE','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Familienplaner'];
  Object.entries(S.data.events||{}).sort((a,b)=>String(a[1].date).localeCompare(String(b[1].date))).forEach(([id,e])=>{
    if(!e||!e.date||!e.title)return;
    lines.push('BEGIN:VEVENT');
    lines.push('UID:'+(e.icsUid||id+'@familienplaner'));
    lines.push('DTSTAMP:'+icsDateTime(new Date()));
    if(e.time){
      const start=new Date(e.date+'T'+e.time+':00');
      const end=new Date(start.getTime()+60*60*1000);
      lines.push('DTSTART:'+icsDateTime(start));
      lines.push('DTEND:'+icsDateTime(end));
    }else{
      lines.push('DTSTART;VALUE=DATE:'+e.date.replace(/-/g,''));
      lines.push('DTEND;VALUE=DATE:'+key(add(parse(e.date),1)).replace(/-/g,''));
    }
    if(e.repeat==='weekly'){
      const day=['SU','MO','TU','WE','TH','FR','SA'][parse(e.date).getDay()];
      lines.push('RRULE:FREQ=WEEKLY;BYDAY='+day);
      (e.skip||[]).forEach(k=>lines.push(e.time?'EXDATE:'+icsDateTime(new Date(k+'T'+e.time+':00')):'EXDATE;VALUE=DATE:'+k.replace(/-/g,'')));
    }
    lines.push('SUMMARY:'+icsEsc(e.title));
    if(e.place)lines.push('LOCATION:'+icsEsc(e.place));
    const desc=[e.who&&e.who!=='Alle'?'Für: '+kidName(e.who):'',e.icon?'Symbol: '+e.icon:''].filter(Boolean).join('\n');
    if(desc)lines.push('DESCRIPTION:'+icsEsc(desc));
    const mins=(e.remind!==undefined&&e.remind!=='')?+e.remind:(remindCfg().minutes??60);
    if(mins>0)lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEsc(e.title),'TRIGGER:-PT'+mins+'M','END:VALARM');
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n')+'\r\n';
}
function parseICSDate(value,params){
  const v=String(value||'').trim();
  let m=v.match(/^(\d{4})(\d{2})(\d{2})$/);
  if(m)return {date:m[1]+'-'+m[2]+'-'+m[3],time:''};
  m=v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if(!m)return null;
  if(m[7]){
    const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0)));
    return {date:key(d),time:pad(d.getHours())+':'+pad(d.getMinutes())};
  }
  // TZID und schwebende Zeiten als Ortszeit übernehmen (Google exportiert
  // deutsche Termine meist mit TZID=Europe/Berlin).
  return {date:m[1]+'-'+m[2]+'-'+m[3],time:m[4]+':'+m[5]};
}
function parseICS(text){
  const raw=String(text||'').replace(/\r\n/g,'\n').replace(/\r/g,'\n').split('\n');
  const lines=[];
  raw.forEach(line=>{
    if(/^[ \t]/.test(line)&&lines.length)lines[lines.length-1]+=line.slice(1);
    else if(line.trim())lines.push(line.trim());
  });
  const events=[];let cur=null,alarm=false;
  lines.forEach(line=>{
    const idx=line.indexOf(':');if(idx<0)return;
    const left=line.slice(0,idx),value=line.slice(idx+1);
    const parts=left.split(';'),name=parts[0].toUpperCase();
    const params={};parts.slice(1).forEach(p=>{const [k,v]=p.split('=');params[k.toUpperCase()]=v});
    if(name==='BEGIN'&&value==='VEVENT'){cur={exdates:[],remind:''};alarm=false;return}
    if(name==='END'&&value==='VEVENT'){if(cur&&cur.title&&cur.date)events.push(cur);cur=null;return}
    if(!cur)return;
    if(name==='BEGIN'&&value==='VALARM'){alarm=true;return}
    if(name==='END'&&value==='VALARM'){alarm=false;return}
    if(alarm){
      if(name==='TRIGGER'){
        const m=value.match(/-?P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
        if(m)cur.remind=String((+m[1]||0)*1440+(+m[2]||0)*60+(+m[3]||0));
      }
      return;
    }
    if(name==='UID')cur.icsUid=value.trim();
    else if(name==='SUMMARY')cur.title=icsUnesc(value).trim();
    else if(name==='LOCATION')cur.place=icsUnesc(value).trim();
    else if(name==='DESCRIPTION')cur.description=icsUnesc(value).trim();
    else if(name==='DTSTART'){const d=parseICSDate(value,params);if(d){cur.date=d.date;cur.time=d.time}}
    else if(name==='DTEND'){const d=parseICSDate(value,params);if(d)cur.endDate=d.date}
    else if(name==='EXDATE')value.split(',').forEach(v=>{const d=parseICSDate(v,params);if(d)cur.exdates.push(d.date)});
    else if(name==='RRULE'){
      cur.rrule={};
      value.split(';').forEach(p=>{const [k,v]=p.split('=');cur.rrule[k.toUpperCase()]=v});
    }
  });
  return events;
}
function expandICSEvent(e){
  const base={
    title:e.title,date:e.date,time:e.time||'',place:e.place||'',who:'Alle',icon:'📅',
    repeat:'none',remind:e.remind||'',source:'ics',icsUid:e.icsUid||''
  };
  const whoMatch=String(e.description||'').match(/Für:\s*([^\n]+)/);
  if(whoMatch){
    const found=kidList().find(k=>normTxt(k.name)===normTxt(whoMatch[1]));
    if(found)base.who=found.key;
  }
  if(!e.rrule||!e.rrule.FREQ)return [base];
  const freq=e.rrule.FREQ.toUpperCase(),interval=Math.max(1,+e.rrule.INTERVAL||1);
  const count=e.rrule.COUNT?+e.rrule.COUNT:null;
  const until=e.rrule.UNTIL?parseICSDate(e.rrule.UNTIL,{}):null;
  const byday=(e.rrule.BYDAY||'').split(',').filter(Boolean);
  const dayMap={SU:0,MO:1,TU:2,WE:3,TH:4,FR:5,SA:6};
  if(freq==='WEEKLY'&&interval===1&&byday.length<=1&&!until&&!count){
    return [{...base,repeat:'weekly',skip:e.exdates||[]}];
  }
  const out=[],start=parse(e.date),limit=add(new Date(),730);
  let guard=0;
  const pushDate=d=>{
    const k=key(d);
    if((e.exdates||[]).includes(k))return true;
    if(until&&k>until.date)return false;
    if(d>limit)return false;
    out.push({...base,date:k,icsUid:(e.icsUid||base.title)+'@'+k});
    return !count||out.length<count;
  };
  if(freq==='WEEKLY'&&byday.length){
    let week=monday(start);
    while(guard++<260){
      for(const code of byday){
        const d=add(week,(dayMap[code]+6)%7);
        if(d<start)continue;
        if(!pushDate(d))return out;
      }
      week=add(week,7*interval);
      if(week>limit)break;
    }
    return out;
  }
  let d=new Date(start);
  while(guard++<1000){
    if(!pushDate(d))break;
    if(freq==='DAILY')d=add(d,interval);
    else if(freq==='WEEKLY')d=add(d,7*interval);
    else if(freq==='MONTHLY')d=new Date(d.getFullYear(),d.getMonth()+interval,d.getDate(),12);
    else if(freq==='YEARLY')d=new Date(d.getFullYear()+interval,d.getMonth(),d.getDate(),12);
    else break;
    if(d>limit&&!until)break;
  }
  return out.length?out:[base];
}
function calendarSheet(){
  sheet(`<h3>📅 Kalender &amp; Google Kalender</h3>
  <p class="hint" style="margin-bottom:12px">Termine lassen sich als ICS-Datei austauschen. Google Kalender kann ICS exportieren und importieren – so kommen Termine in die App und wieder zurück, ohne dass jemand ein Google-Cloud-Projekt einrichten muss.</p>
  <div class="menu">
  <button class="mi" data-a="icsImport">📥 <span style="flex:1">Kalender-Datei laden (.ics)</span><small class="muted">Doppelte werden übersprungen</small></button>
  <button class="mi" data-a="icsExport">📤 <span style="flex:1">Termine als .ics speichern</span><small class="muted">für Google Kalender</small></button>
  </div>
  <h4 class="minihead">So geht es mit Google Kalender</h4>
  <ol class="guide-list">
    <li><b>Von Google in die App:</b> Google Kalender am Computer öffnen → Zahnrad → Einstellungen → Importieren &amp; Exportieren → Exportieren. Die .ics-Datei hier über „Kalender-Datei laden“ einlesen.</li>
    <li><b>Von der App zu Google:</b> Hier „Termine als .ics speichern“, dann in Google Kalender unter Importieren &amp; Exportieren die Datei importieren.</li>
    <li>Eine automatische Live-Anbindung bräuchte ein eigenes Google-Cloud-Projekt mit OAuth – Anleitung steht in <i>ANLEITUNG-KALENDER.md</i> im Repo.</li>
  </ol>
  <button class="btn primary big" style="margin-top:12px" data-a="closeSheet">Fertig</button>`);
}
async function importICSFile(file){
  const text=await file.text();
  const parsed=parseICS(text);
  if(!parsed.length){toast('Keine Termine in dieser Datei gefunden');return}
  const expanded=parsed.flatMap(expandICSEvent);
  const existing=Object.values(S.data.events||{});
  const keyOf=e=>[e.icsUid||'',e.date||'',e.time||'',normTxt(e.title)].join('|');
  const plainKey=e=>[e.date||'',e.time||'',normTxt(e.title)].join('|');
  const seen=new Set(existing.map(keyOf)),seenPlain=new Set(existing.map(plainKey));
  const fresh=[],skipped=[];
  expanded.forEach(e=>{
    if(seen.has(keyOf(e))||seenPlain.has(plainKey(e)))skipped.push(e);
    else{fresh.push(e);seen.add(keyOf(e));seenPlain.add(plainKey(e))}
  });
  S.icsFresh=fresh;
  sheet(`<h3>📥 Kalender laden</h3>
  <p class="hint" style="margin-bottom:12px">${expanded.length} Termine in der Datei · ${fresh.length} neu · ${skipped.length} schon vorhanden.</p>
  ${fresh.length?`<div class="added-list">${fresh.slice(0,12).map(e=>`<div>📅 ${esc(fmt(parse(e.date),{day:'numeric',month:'short'}))}${e.time?' · '+esc(e.time)+' Uhr':''} · ${esc(e.title)}</div>`).join('')}${fresh.length>12?`<div class="muted">… und ${fresh.length-12} weitere</div>`:''}</div>`:'<div class="empty">Alles ist schon in der App 🎉</div>'}
  <div class="btnrow" style="margin-top:14px"><button class="btn ghost" data-a="closeSheet">Abbrechen</button>${fresh.length?'<button class="btn vio" data-a="icsImportApply">Termine übernehmen</button>':''}</div>`);
}

/* ----- Aktionen ----- */
Object.assign(A,{
  shopMode:()=>{
    const on=!ls.get('shopMode',false);
    ls.set('shopMode',on);render();syncShopWake();
    toast(on?'🏪 Einkaufsmodus an – Bildschirm bleibt an':'Einkaufsmodus aus');
  },
  gotoShop:()=>{closeSheet();S.view='besorgen';render()},
  weekMealShop:()=>addWeekMealsToShop(),
  morningTick:el=>{
    const {kid,id,k}=el.dataset,keyId='morgen-'+id,was=isDone(k,kid,keyId);
    vibe();put('done',k,{[keyId+'-'+kid]:!was});
    if(!was){
      const steps=MORNING.filter(([sid])=>sid!=='ranzen'||(parse(k).getDay()>=1&&parse(k).getDay()<=5));
      if(steps.every(([sid])=>sid===id||isDone(k,kid,'morgen-'+sid))){
        confetti();toast('🌅 Morgen-Routine geschafft, '+kidName(kid)+'!');
      }
    }
  },
  calendar:async()=>{if(await pinGate('Kalender'))calendarSheet()},
  icsExport:async()=>{
    if(!await pinGate('Kalender exportieren'))return;
    const blob=new Blob([buildICS()],{type:'text/calendar;charset=utf-8'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);
    a.download='familienplaner-termine-'+key(new Date())+'.ics';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    toast('Kalender-Datei gespeichert 📅');
  },
  icsImport:async()=>{
    if(!await pinGate('Kalender laden'))return;
    const inp=document.createElement('input');inp.type='file';inp.accept='.ics,text/calendar';
    inp.onchange=async()=>{
      const f=inp.files&&inp.files[0];if(!f)return;
      try{await importICSFile(f)}catch(e){console.error(e);toast('Kalender-Datei konnte nicht gelesen werden')}
    };
    inp.click();
  },
  icsImportApply:async()=>{
    const fresh=S.icsFresh||[];if(!fresh.length)return;
    try{
      await writeDocs(fresh.map(e=>['events',uid(),e,false]));
      S.icsFresh=[];closeSheet();render();
      toast(fresh.length+' Termine übernommen 📅');
      checkReminders();
    }catch(e){console.error(e);toast('Übernehmen fehlgeschlagen')}
  }
});
