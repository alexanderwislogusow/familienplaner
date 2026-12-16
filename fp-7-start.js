/* ---------------- Start, Tageswechsel, Uhr ---------------- */
function showApp(){$('login').classList.add('hidden');$('app').classList.remove('hidden');render()}
let lastDay=key(new Date());
setInterval(()=>{const now=new Date(),k=key(now);if(k!==lastDay){if(key(S.sel)===lastDay)S.sel=now;lastDay=k;loadWeather();render()}const c=$('clock');if(c)c.textContent=pad(now.getHours())+':'+pad(now.getMinutes())},15000);
setInterval(loadWeather,30*60*1000);
let idleT;['pointerdown','keydown'].forEach(t=>document.addEventListener(t,()=>{clearTimeout(idleT);idleT=setTimeout(()=>{if(S.view==='heute'&&!sameDay(S.sel,new Date())&&$('sheet').classList.contains('hidden')){S.sel=new Date();render()}},5*60*1000)}));
window.addEventListener('online',()=>{S.online=true;render()});window.addEventListener('offline',()=>{S.online=false;render()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){applyWake();checkReminders();const k=key(new Date());if(k!==lastDay){S.sel=new Date();lastDay=k}render()}});
S.weather=ls.get('weather',null);loadWeather();applyWake();
let authWired=false;
async function ensureFB(){
  if(!await loadFB())return false;
  if(!authWired){authWired=true;
    FB.onAuthStateChanged(auth,u=>{
      if(u){ls.set('mode','cloud');startCloud(u.uid)}
      else if(ls.get('mode','')==='local'&&S.mode!=='local'){startLocal()}
      else if(S.mode!=='local'){S.unsubs.forEach(f=>f());S.unsubs=[];S.mode=null;$('app').classList.add('hidden');$('login').classList.remove('hidden')}
    });
  }
  return true;
}
(async function boot(){
  if(ls.get('mode','')==='local'){startLocal();return}   // ohne Konto: kein CDN nötig, geht offline
  const ok=await ensureFB();
  if(!ok){ // SDK nicht ladbar (offline, noch nie online gewesen): Login zeigen, Testmodus geht trotzdem
    $('login').classList.remove('hidden');
    const e=$('lErr');if(e)e.textContent='Gerade keine Internetverbindung. Anmelden geht erst wieder online – „Ohne Konto testen“ funktioniert auch offline.';
  }
})();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

/* ---------------- Galerie-Zähler und Zurück-Taste ---------------- */
document.addEventListener('scroll',e=>{const g=e.target;if(!g||!g.classList||!g.classList.contains('gal'))return;const n=Math.min(g.children.length,Math.round(g.scrollLeft/(g.clientWidth+8))+1),c=g.parentElement.querySelector('.galn');if(c)c.textContent=n+' / '+g.children.length+' · wischen ↔'},true);
window.addEventListener('popstate',()=>{if(ignorePop>0){ignorePop--;return}if(shHist){shHist=false;closeSheet0()}});
