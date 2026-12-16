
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
/* Manuelle Familien-Benachrichtigung: Meldung in der App (meta/ping) +
   FCM-Push über das Google-Skript an alle registrierten Geräte.
   Automatische Termin-Erinnerungen bei geschlossener App bräuchten einen
   Server mit Zeitsteuerung – dafür gibt es die lokale Erinnerung unten. */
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

/* ---------------- Termin-Erinnerungen (lokal) ----------------
   Prüft bei geöffneter App jede Minute, ob ein Termin in die
   Erinnerungs-Zeit kommt (Standard 60 Min. vorher, je Termin änderbar).
   Einstellung steht in den Daten (meta/remind), „schon erinnert“ nur
   auf diesem Gerät. Bei komplett geschlossener App kann ohne Server
   keine Erinnerung kommen – dafür „Familie erinnern“ am Termin (FCM). */
const remindCfg=()=>(S.data.meta&&S.data.meta.remind)||{enabled:true,minutes:60};
function checkReminders(){
  if(!S.mode||remindCfg().enabled===false)return;
  const now=Date.now(),seen=ls.get('reminded',{});
  let changed=false;
  upcoming(30).forEach(e=>{
    if(!e.time)return;
    const mins=(e.remind!==undefined&&e.remind!=='')?+e.remind:(remindCfg().minutes??60);
    if(!mins)return;
    const at=e.at.getTime(),id=e.id+'@'+e.occ;
    if(now>=at-mins*6e4&&now<at+15*6e4&&!seen[id]){
      seen[id]=now;changed=true;
      showNote('📅 '+(e.title||'Termin'),fmt(e.at,{weekday:'short',day:'numeric',month:'numeric'})+' · '+(e.game?'Treffpunkt ':'')+e.time+' Uhr'+(e.place?' · '+e.place:''));
    }
  });
  // alte Einträge aufräumen
  Object.keys(seen).forEach(k=>{if(now-seen[k]>7*864e5){delete seen[k];changed=true}});
  if(changed)ls.set('reminded',seen);
}
setInterval(checkReminders,60*1000);
