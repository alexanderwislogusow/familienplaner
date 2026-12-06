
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
