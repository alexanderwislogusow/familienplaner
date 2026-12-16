const C='fp-2.8.0';
const SHELL=['./','index.html','style.css','app.js','recipes.js','manifest.json','icon.svg',
 'fp-1-basis.js','fp-2-ansicht.js','fp-3-fenster.js','fp-4-rezeptsuche.js','fp-5-aktionen.js',
 'fp-6-push.js','fp-7-start.js','fp-8-sterne.js','fp-9-wochenrueckblick.js','fp-10-umbau.js','fp-11-features.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET')return;
  // Firebase-SDK + Schriften: einmal online geladen, danach aus dem Cache (Offline-Start)
  if(u.hostname==='www.gstatic.com'||u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com'){
    e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r})));
    return;
  }
  if(u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));
});
self.addEventListener('push',e=>{let j={};try{j=e.data.json()}catch(x){try{j={data:{title:'Familienplaner',body:e.data.text()}}}catch(y){}}
const n=j.notification||j.data||{};
e.waitUntil(self.registration.showNotification(n.title||'Familienplaner',{body:n.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:'fp-ping',vibrate:[200,100,200]}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{for(const c of l){if('focus' in c)return c.focus()}return self.clients.openWindow('./')}))});
