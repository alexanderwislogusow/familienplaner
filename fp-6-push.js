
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
    const t=await getToken(getMessaging(FB.fb),{vapidKey:VAPID,serviceWorkerRegistration:reg});
    if(t&&((S.data.meta.tokens||{})[DEV])!==t)put('meta','tokens',{[DEV]:t},true);
  }catch(e){console.warn('push',e)}
}
async function askNotif(){
  if(!('Notification' in window))return;
  if(Notification.permission==='default'){try{await Notification.requestPermission()}catch(e){}}
  regPush();
}
function shopPing(){
  const items=Object.values(S.data.shop).filter(x=>!x.done).sort((a,b)=>b.at-a.at).map(x=>x.t);
  if(!items.length){toast('Die Einkaufsliste ist leer');return}
  const by=ls.get('me','')||'',txt=items.slice(0,12).join(', ')+(items.length>12?' + '+(items.length-12)+' weitere':'')+(by?' (von '+by+')':'');
  sendPing('🛒 Einkaufsliste',txt);
}
/* Familien-Benachrichtigung: Meldung in der App (meta/ping) +
   FCM-Push über das vorhandene Google-Apps-Skript an alle registrierten
   Geräte. Derselbe Push-Weg wird für „Familie erinnern“ am Termin und
   (nach einmaliger Trigger-Einrichtung im Apps Script) für automatische
   Termin-Erinnerungen bei geschlossener App genutzt. */
function sendPing(title,txt){
  if(S.mode!=='cloud'){toast('Nur im Familienkonto möglich – bitte anmelden');return}
  if(!confirm('Alle Geräte benachrichtigen?\n\n'+title+': '+txt))return;
  askNotif();
  const id=uid();ls.set('pingSeen',id);
  const by=ls.get('me','')||'';put('meta','ping',{id,at:Date.now(),dev:DEV,by,title,text:txt},false);
  const tk={...(S.data.meta.tokens||{})};delete tk[DEV];Object.keys(tk).forEach(k=>{if(!tk[k])delete tk[k]});
  if(!Object.keys(tk).length){toast('Gesendet – noch kein anderes Gerät für Push eingerichtet');return}
  let sec=(S.data.meta.push||{}).secret||'';
  if(!sec){sec=(prompt('Push-Passwort (PUSH_SECRET aus dem Google-Skript) – wird einmalig gespeichert:')||'').trim();if(!sec){toast('Ohne Passwort nur Meldung bei geöffneter App');return}put('meta','push',{secret:sec},false)}
  toast('Push wird gesendet …');
  fetch(GAS,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({secret:sec,tokens:tk,title,body:txt})})
    .then(r=>r.json()).then(j=>{
      if(!j.ok){if(/secret/.test(j.error||'')){put('meta','push',{secret:''},false);toast('Passwort falsch – beim nächsten Mal neu eingeben')}else toast('Push fehlgeschlagen: '+(j.error||'unbekannt'));return}
      toast(j.sent+' Gerät(e) per Push erreicht');(j.bad||[]).forEach(d=>put('meta','tokens',{[d]:''},true))})
    .catch(()=>toast('Push-Antwort nicht lesbar – bitte auf dem anderen Gerät prüfen'));
}
document.addEventListener('click',()=>{if(S.mode==='cloud'&&'Notification' in window&&Notification.permission==='default'&&!ls.get('askedNotif',false)){ls.set('askedNotif',true);askNotif()}});

/* ---------------- Termin-Erinnerungen ----------------
   Lokal: prüft bei geöffneter App jede Minute und exakt zum nächsten
   Erinnerungszeitpunkt. Push: „Familie erinnern“ nutzt den vorhandenen
   FCM-Weg über das Google-Apps-Skript. Automatisch bei geschlossener App
   geht über denselben Weg, sobald im Apps Script der Zeit-Trigger aus
   apps-script-erinnerungen.gs eingerichtet und hier aktiviert ist:
   Die App übergibt dann den Erinnerungs-Zeitplan ans Skript, der Trigger
   sendet zur fälligen Zeit per FCM. */

/* ----- Automatische Push-Erinnerungen über vorhandenes Apps Script -----
   Die App sendet den Zeitplan nur, wenn Alexander die Funktion in den
   Erinnerungs-Einstellungen ausdrücklich aktiviert hat (Snippet + Trigger
   müssen vorher im Google-Skript eingerichtet sein). So bekommt das alte
   Skript keine unbekannte Aktion geschickt. */
function reminderJobs(days=30){
  if(remindCfg().enabled===false)return [];
  const now=Date.now(),jobs=[];
  for(let i=0;i<days;i++){
    const d=add(new Date(),i),k=key(d);
    eventsOn(k).forEach(e=>{
      const mins=(e.remind!==undefined&&e.remind!=='')?+e.remind:(remindCfg().minutes??60);
      if(!mins)return;
      const at=(e.time?new Date(k+'T'+e.time+':00'):new Date(k+'T08:00:00')).getTime()-mins*6e4;
      if(at<=now)return;
      jobs.push({
        id:e.id+'@'+k+'@'+mins,
        at,
        title:'📅 '+(e.title||'Termin'),
        body:fmt(parse(k),{weekday:'short',day:'numeric',month:'numeric'})+
          (e.time?' · '+(e.game?'Treffpunkt ':'')+e.time+' Uhr':' · ganztägig')+
          (e.place?' · '+e.place:'')+(e.who&&e.who!=='Alle'?' · '+kidName(e.who):'')
      });
    });
  }
  return jobs.sort((a,b)=>a.at-b.at).slice(0,200);
}
let reminderSyncBusy=false;
async function syncReminderSchedule(force=false){
  const cfg=remindCfg();
  if(S.mode!=='cloud'||cfg.enabled===false||cfg.pushSchedule!==true)return {ok:false,reason:'aus'};
  const sec=(S.data.meta.push||{}).secret||'';
  const tokens={...(S.data.meta.tokens||{})};
  Object.keys(tokens).forEach(k=>{if(!tokens[k])delete tokens[k]});
  if(!sec)return {ok:false,reason:'kein Push-Passwort gespeichert'};
  if(!Object.keys(tokens).length)return {ok:false,reason:'kein Gerät für Push eingerichtet'};
  const jobs=reminderJobs(30);
  const hash=JSON.stringify({jobs,tokens});
  if(!force&&ls.get('reminderScheduleHash','')===hash)return ls.get('reminderScheduleStatus',{ok:true,scheduled:jobs.length});
  if(reminderSyncBusy)return {ok:false,reason:'läuft schon'};
  reminderSyncBusy=true;
  try{
    const r=await fetch(GAS,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({secret:sec,action:'scheduleReminders',jobs,tokens,sentAt:Date.now()})});
    const j=await r.json().catch(()=>null);
    if(j&&j.ok&&typeof j.scheduled==='number'){
      const status={ok:true,at:Date.now(),scheduled:j.scheduled};
      ls.set('reminderScheduleHash',hash);ls.set('reminderScheduleStatus',status);
      return status;
    }
    const status={ok:false,at:Date.now(),reason:(j&&j.error)||'Apps-Script-Snippet antwortet noch nicht mit einem Zeitplan'};
    ls.set('reminderScheduleStatus',status);
    return status;
  }catch(e){
    const status={ok:false,at:Date.now(),reason:'Google-Skript nicht erreichbar'};
    ls.set('reminderScheduleStatus',status);
    return status;
  }finally{reminderSyncBusy=false}
}
const remindCfg=()=>(S.data.meta&&S.data.meta.remind)||{enabled:true,minutes:60};
let remindTimer=null;
function reminderOccurrences(){
  const out=[],now=new Date();
  for(let i=0;i<15;i++){
    const d=add(now,i),k=key(d);
    eventsOn(k).forEach(e=>{
      const at=e.time?new Date(k+'T'+e.time+':00'):new Date(k+'T08:00:00');
      out.push({...e,occ:k,at,allDay:!e.time});
    });
  }
  return out.sort((a,b)=>a.at-b.at);
}
function checkReminders(){
  clearTimeout(remindTimer);
  if(!S.mode||remindCfg().enabled===false)return;
  const now=Date.now(),seen=ls.get('reminded',{});
  let changed=false,nextAt=Infinity;
  reminderOccurrences().forEach(e=>{
    const mins=(e.remind!==undefined&&e.remind!=='')?+e.remind:(remindCfg().minutes??60);
    if(!mins)return;
    const at=e.at.getTime(),remindAt=at-mins*6e4,id=e.id+'@'+e.occ+'@'+mins;
    if(remindAt>now)nextAt=Math.min(nextAt,remindAt);
    // Auch nachholen, wenn die App erst kurz nach dem Erinnerungszeitpunkt
    // geöffnet wird; nach Terminbeginn +15 Min. nicht mehr nerven.
    if(now>=remindAt&&now<at+15*6e4&&!seen[id]){
      seen[id]=now;changed=true;
      showNote('📅 '+(e.title||'Termin'),fmt(e.at,{weekday:'short',day:'numeric',month:'numeric'})+
        (e.allDay?' · ganztägig':' · '+(e.game?'Treffpunkt ':'')+e.time+' Uhr')+(e.place?' · '+e.place:''));
    }
  });
  Object.keys(seen).forEach(k=>{if(now-seen[k]>14*864e5){delete seen[k];changed=true}});
  if(changed)ls.set('reminded',seen);
  // Exakt zum nächsten Erinnerungszeitpunkt wieder prüfen (zusätzlich zum Minuten-Takt).
  if(nextAt!==Infinity)remindTimer=setTimeout(checkReminders,Math.min(nextAt-now+250,6*60*60*1000));
  syncReminderSchedule(false);
}
setInterval(checkReminders,60*1000);
