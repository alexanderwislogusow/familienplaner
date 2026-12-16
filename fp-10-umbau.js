/* ---------------- Familie, Eltern-Bereich, Backup (Umbau 2.7.0) ----------------
   Kinder, Aufgabenplan und Rotation stehen in den Daten (meta/family).
   Jedes Kind hat einen festen Schlüssel (key), der in Abhak-/Sterne-Daten
   steckt und sich nie ändert; der Anzeigename ist frei änderbar. */

/* ----- Kinder aus den Daten ----- */
const KID_ICONS=['🦊','🐱','🐰','🦁'];
function inferredKids(){
  const seen=[];
  const add=k=>{if(k&&k!=='Beide'&&k!=='Alle'&&!seen.includes(k))seen.push(k)};
  (R().log||[]).forEach(x=>add(x.kid));
  ctasks().forEach(c=>add(c.who));
  Object.keys(TC().hide||{}).forEach(k=>add(k.slice(k.lastIndexOf('-')+1)));
  Object.keys(S.data.done||{}).sort().forEach(d=>Object.keys(S.data.done[d]||{}).forEach(k=>add(k.slice(k.lastIndexOf('-')+1))));
  return seen.slice(0,4).map((k,x)=>({key:k,name:k,icon:KID_ICONS[x]||'⭐',cls:x%2?'emi':''}));
}
let _kidSig='',_kidList=null;
function kidList(){
  const f=fam();
  if(f.kids&&f.kids.length)return f.kids;
  const sig=[Object.keys(S.data.done||{}).length,(R().log||[]).length,ctasks().length,Object.keys(TC().hide||{}).length].join('|');
  if(sig!==_kidSig){_kidSig=sig;const inf=inferredKids();_kidList=inf.length?inf:[{key:'k1',name:'Kind 1',icon:'🦊',cls:''},{key:'k2',name:'Kind 2',icon:'🐱',cls:'emi'}]}
  return _kidList;
}
const kidKeys=()=>kidList().map(k=>k.key);
const kidObj=k=>kidList().find(x=>x.key===k);
const kidName=k=>{const o=kidObj(k);return o?o.name:String(k??'')};
const kidIcon=k=>{const o=kidObj(k);return o?(o.icon||'⭐'):'⭐'};
const kidCls=k=>{const o=kidObj(k);return o?(o.cls||''):''};

/* ----- Einmalige Migration / generischer Seed -----
   Nur wenn meta/family noch leer ist: bestehende Kindernamen werden aus
   den vorhandenen Daten übernommen (Abhak-Schlüssel, Sterne-Log …),
   sonst generisch „Kind 1/2“. Vorhandene Daten werden nie überschrieben.
   Spiele/Termine werden NICHT automatisch angelegt (keine Doppelungen);
   der alte Spielplan liegt als Import-Datei bei (ANLEITUNG-FIREBASE.md). */
function ensureFamily(){
  if(S.familyEnsured||!S.mode)return;
  const f=fam();
  if(f.kids&&f.kids.length){S.familyEnsured=true;migratePin();return}
  S.familyEnsured=true;
  let kids=inferredKids();const fromData=kids.length>0;
  if(!kids.length)kids=[{key:'k1',name:'Kind 1',icon:'🦊',cls:''},{key:'k2',name:'Kind 2',icon:'🐱',cls:'emi'}];
  if(kids.length===1)kids.push({key:kids[0].key==='k2'?'k2x':'k2',name:'Kind 2',icon:'🐱',cls:'emi'});
  put('meta','family',{...f,kids,plan:JSON.parse(JSON.stringify(DEFAULT_PLAN)),
    seed:fromData?'bestehende-daten':'neu',createdAt:Date.now()},false);
  migratePin();
  if(fromData)toast('Familie aus vorhandenen Daten übernommen 🏡');
}

/* ----- Eltern-PIN: nur als Hash (SHA-256 + Salz), nie im Klartext ----- */
async function hashPin(pin,salt){
  const txt=salt+':'+pin;
  try{
    if(crypto&&crypto.subtle){
      const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(txt));
      return 'sha256:'+[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
    }
  }catch(e){}
  let h=0x811c9dc5;for(let i=0;i<txt.length;i++){h^=txt.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}
  return 'fnv:'+h.toString(16); // nur Notfall, falls crypto.subtle fehlt (unsicherer Kontext)
}
const newSalt=()=>uid()+uid();
async function setPin(pin){
  const salt=newSalt();
  rSave({pinHash:await hashPin(pin,salt),pinSalt:salt,pin:undefined});
  S.parentUntil=Date.now()+3*60*1000;
}
function migratePin(){ // alte Klartext-PIN einmalig in Hash überführen und löschen
  if(S.pinMigrated)return;S.pinMigrated=true;
  const old=R().pin;
  if(old&&!R().pinHash)setPin(String(old)).then(()=>{S.parentUntil=0;toast('Eltern-PIN sicher übernommen 🔒')});
  else if(old&&R().pinHash)rSave({pin:undefined});
}
function pinGate(what){
  if(S.parentUntil&&S.parentUntil>Date.now())return Promise.resolve(true);
  if(!R().pinHash&&!R().pin)return pinSetupSheet(what,true);
  return new Promise(res=>{
    sheet(`<h3>🔒 ${esc(what)}</h3>
    <p class="hint" style="margin-bottom:12px">Das dürfen nur Mama oder Papa. Bitte Eltern-PIN eingeben:</p>
    <label class="field"><span>PIN</span><input id="pinIn" type="password" inputmode="numeric" autocomplete="off" placeholder="••••"></label>
    <div id="pinErr" class="err"></div>
    <div class="btnrow"><button class="btn ghost" id="pinCancel">Abbrechen</button><button class="btn vio" id="pinOk">Entsperren</button></div>`);
    setTimeout(()=>$('pinIn')&&$('pinIn').focus(),250);
    $('pinCancel').onclick=()=>{closeSheet();res(false)};
    const tryPin=async()=>{
      const v=$('pinIn').value.trim();if(!v)return;
      let ok=false;
      if(R().pinHash)ok=(await hashPin(v,R().pinSalt||''))===R().pinHash;
      else if(R().pin)ok=v===String(R().pin);
      if(ok){if(R().pin&&!R().pinHash)await setPin(v);S.parentUntil=Date.now()+3*60*1000;closeSheet0();res(true)}
      else{$('pinErr').textContent='PIN stimmt nicht.';$('pinIn').value='';$('pinIn').focus()}
    };
    $('pinOk').onclick=tryPin;
    $('pinIn').onkeydown=e=>{if(e.key==='Enter')tryPin()};
  });
}
function pinSetupSheet(what,first){
  return new Promise(res=>{
    sheet(`<h3>🔒 ${esc(what)}</h3>
    <p class="hint" style="margin-bottom:12px">${first
      ?(rewardsActive()
        ?'Für Belohnungen und den Eltern-Bereich braucht es eine Eltern-PIN, damit die Kinder nichts selbst einlösen oder ändern. Bitte einmal festlegen (4–12 Ziffern) – sie wird nur als Hash gespeichert, nie im Klartext.'
        :'Für den Eltern-Bereich braucht es eine Eltern-PIN. Bitte einmal festlegen (4–12 Ziffern) – sie wird nur als Hash gespeichert, nie im Klartext.')
      :'Neue PIN festlegen (4–12 Ziffern). Sie wird nur als Hash gespeichert.'}</p>
    <label class="field"><span>Neue PIN</span><input id="pinA" type="password" inputmode="numeric" autocomplete="new-password" placeholder="z. B. 4 Ziffern"></label>
    <label class="field"><span>Noch einmal</span><input id="pinB" type="password" inputmode="numeric" autocomplete="new-password"></label>
    <div id="pinErr" class="err"></div>
    <div class="btnrow"><button class="btn ghost" id="pinCancel">Abbrechen</button><button class="btn vio" id="pinOk">PIN speichern</button></div>
    <p class="hint" style="margin-top:10px">PIN vergessen? Siehe ANLEITUNG-FIREBASE.md (in der Firebase-Konsole <i>pinHash</i> löschen, dann neu festlegen).</p>`);
    setTimeout(()=>$('pinA')&&$('pinA').focus(),250);
    $('pinCancel').onclick=()=>{closeSheet();res(false)};
    $('pinOk').onclick=async()=>{
      const a=$('pinA').value.trim(),b=$('pinB').value.trim();
      if(!/^\d{4,12}$/.test(a)){$('pinErr').textContent='Bitte 4–12 Ziffern eingeben.';return}
      if(a!==b){$('pinErr').textContent='Die beiden PINs stimmen nicht überein.';return}
      await setPin(a);closeSheet0();res(true);
    };
  });
}

/* ----- Eltern-Bereich ----- */
async function parentAreaSheet(){
  if(!await pinGate('Eltern-Bereich'))return;
  const nh=Object.values(TC().hide||{}).filter(Boolean).length;
  sheet(`<h3>🔒 Eltern-Bereich</h3><div class="menu">
  <button class="mi" data-a="rwManage">🏆 <span style="flex:1">Belohnungen &amp; gemeinsames Ziel</span></button>
  <button class="mi" data-a="planEdit">🗓️ <span style="flex:1">Aufgabenplan &amp; Familie</span><small class="muted">Namen · Aufgaben · Rotation</small></button>
  <button class="mi" data-a="rwHidden">↩️ <span style="flex:1">Entfernte Aufgaben${nh?' ('+nh+')':''}</span></button>
  <button class="mi" data-a="rwPin">🔑 <span style="flex:1">Eltern-PIN ändern</span></button>
  <button class="mi" data-a="remindCfg">🔔 <span style="flex:1">Termin-Erinnerungen</span><b style="margin-left:auto">${remindCfg().enabled===false?'Aus':'An'}</b></button>
  <button class="mi" data-a="backupExport">💾 <span style="flex:1">Backup als Datei speichern</span></button>
  <button class="mi" data-a="backupImport">📂 <span style="flex:1">Backup / Termine aus Datei laden</span></button>
  <div class="mi" style="cursor:default;display:block">☁️ ${S.mode==='cloud'?`Familienkonto: <b>${esc((auth&&auth.currentUser&&auth.currentUser.email)||'')}</b>`:'Testmodus: Daten nur auf diesem Gerät.'}</div>
  ${S.mode==='cloud'?'<button class="mi" data-a="logout" style="color:var(--red)">🚪 Abmelden</button>':'<button class="mi" data-a="toLogin">☁️ Familienkonto verbinden</button>'}
  <button class="mi" data-a="pinLock">🔒 <span style="flex:1">Eltern-Bereich sperren</span></button>
  </div><button class="btn primary big" style="margin-top:10px" data-a="closeSheet">Fertig</button>`);
}

/* ----- Aufgabenplan & Familie pflegen ----- */
const WHO_OPTS=()=>[['both','Beide'],['dienst','Dienst (erster)'],['dienst2','Dienst (zweiter)'],
  ['rot1','Rotation: Woche A '+kidName(kidKeys()[0])],['rot2','Rotation: Woche A '+kidName(kidKeys()[1]||kidKeys()[0])],
  ...kidList().map(k=>[k.key,'Nur '+k.name])];
function planDraftInit(){
  S.pd={kids:JSON.parse(JSON.stringify(kidList())),plan:JSON.parse(JSON.stringify(famPlan()))};
}
function planCollectKids(){
  if(!S.pd)return;
  S.pd.kids.forEach((k,x)=>{
    const n=$('kidName'+x),i=$('kidIcon'+x);
    if(n)k.name=n.value.trim()||k.name;
    if(i)k.icon=i.value.trim()||k.icon;
  });
  const a=$('planAnchor');if(a&&a.value)S.pd.plan.anchor=a.value;
}
function planSheet(){
  const pd=S.pd,rot=pd.plan.rotation!==false;
  const todayPlan=plan(new Date());
  sheet(`<h3>🗓️ Aufgabenplan &amp; Familie</h3>
  <div class="field"><span>Kinder (Name &amp; Symbol)</span>
  ${pd.kids.map((k,x)=>`<div class="kidrow"><input id="kidIcon${x}" value="${esc(k.icon||'⭐')}" maxlength="4" aria-label="Symbol"><input id="kidName${x}" value="${esc(k.name)}" aria-label="Name"></div>`).join('')}
  <p class="hint">Umbenennen ist sicher: Abhaken und Sterne bleiben erhalten.</p>
  ${pd.kids.length>1?'<button class="btn sm" data-a="planSwapKids">⇅ Reihenfolge tauschen (Dienste/Farben)</button>':''}</div>
  <div class="field"><span>Wochenrotation (Woche A/B)</span>
  <div class="seg"><button class="chipbtn ${rot?'on':''}" data-a="planRot" data-v="1">An – Dienste tauschen montags</button><button class="chipbtn ${!rot?'on':''}" data-a="planRot" data-v="0">Aus</button></div>
  <div class="two" style="margin-top:8px"><label class="field"><span>Anker-Montag (Woche A)</span><input id="planAnchor" type="date" value="${esc(pd.plan.anchor||DEFAULT_PLAN.anchor)}"></label>
  <div class="field"><span>Gerade</span><div class="hint" style="font-size:.95rem">${todayPlan.swap?'Woche B':'Woche A'} · Dienst heute: ${esc(kidName(todayPlan.first))}</div><button class="btn sm" data-a="planSwapWeek">A/B tauschen</button></div></div></div>
  <div class="field"><span>Aufgaben</span><div class="menu">
  ${pd.plan.tasks.map((t,x)=>`<button class="mi" data-a="planTask" data-i="${x}"><span>${esc(t.i||'⭐')} ${esc(t.t)}${t.sub?' <small class="muted">'+esc(t.sub)+'</small>':''}</span><small class="muted" style="margin-left:auto">${esc((WHO_OPTS().find(o=>o[0]===(t.who||'both'))||[])[1]||t.who)} · ${(t.days||[]).map(d=>WD[d]).join(' ')}</small></button>`).join('')}
  <button class="mi" data-a="planTask" data-i="-1">＋ Neue Aufgabe</button></div>
  <p class="hint">Achtung: Planänderungen wirken auch rückwirkend auf die Sterne-Zählung (wie bisher). Abgehakte Aufgaben bleiben gespeichert.</p>
  <button class="btn sm" data-a="planReset">Standardplan wiederherstellen</button></div>
  <div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-a="parentArea">Abbrechen</button><button class="btn vio" data-a="planSave">Speichern</button></div>`);
}
function planTaskSheet(x){
  const t=x>=0?S.pd.plan.tasks[x]:{t:'',sub:'',i:'⭐',who:'both',days:[0,1,2,3,4,5,6],rank:false};
  S.ptIdx=x;
  sheet(`<h3>${x>=0?'✏️ Aufgabe ändern':'＋ Neue Aufgabe'}</h3>
  <label class="field"><span>Aufgabe</span><input id="ptT" value="${esc(t.t||'')}" placeholder="z. B. Blumen gießen"></label>
  <div class="two"><label class="field"><span>Zusatz (optional)</span><input id="ptSub" value="${esc(t.sub||'')}" placeholder="z. B. morgens"></label>
  <label class="field"><span>Symbol</span><input id="ptI" value="${esc(t.i||'⭐')}" maxlength="4"></label></div>
  <label class="field"><span>Für wen?</span><select id="ptWho">${WHO_OPTS().map(([v,l])=>`<option value="${esc(v)}" ${(t.who||'both')===v?'selected':''}>${esc(l)}</option>`).join('')}</select></label>
  <div class="field"><span>Wochentage</span><div class="seg" id="ptDays">${WD.map((d,j)=>`<button class="chipbtn ${(t.days||[]).includes(j)?'on':''}" data-a="dayTog" data-v="${j}">${d}</button>`).join('')}</div></div>
  <div class="field"><span>Reihenfolge anzeigen (1./2. dran)</span><div class="seg" id="ptRank"><button class="chipbtn ${t.rank?'on':''}" data-a="segPick" data-v="1">Ja</button><button class="chipbtn ${!t.rank?'on':''}" data-a="segPick" data-v="0">Nein</button></div></div>
  <div class="btnrow" style="margin-top:8px">${x>=0?'<button class="btn danger" data-a="planTaskDel">Löschen</button>':''}<button class="btn ghost" data-a="planBack">Abbrechen</button><button class="btn vio" data-a="planTaskSave">Übernehmen</button></div>`);
}

/* ----- Backup: Export / Import als Datei ----- */
const BACKUP_SKIP_META=['push','tokens','ping']; // Push-Geheimnis/Geräte-Tokens nie exportieren
function backupObject(){
  const data={};
  COLS.forEach(c=>{data[c]=JSON.parse(JSON.stringify(S.data[c]||{}))});
  BACKUP_SKIP_META.forEach(k=>delete data.meta[k]);
  return {app:'familienplaner',version:VERSION,exportedAt:new Date().toISOString(),mode:S.mode,data};
}
async function writeDocs(list){ // list: [col,id,obj,merge]
  if(S.mode==='local'){
    list.forEach(([c,id,obj,merge])=>{S.data[c][id]=merge?{...(S.data[c][id]||{}),...obj}:obj});
    COLS.forEach(c=>ls.set('local:'+c,S.data[c]));render();return;
  }
  for(let i=0;i<list.length;i+=400){
    const b=writeBatch(db);
    list.slice(i,i+400).forEach(([c,id,obj,merge])=>b.set(doc(db,'families',S.uid,c,id),obj,{merge:!!merge}));
    await b.commit();
  }
}
async function deleteDocs(list){ // list: [col,id]
  if(S.mode==='local'){
    list.forEach(([c,id])=>delete S.data[c][id]);
    COLS.forEach(c=>ls.set('local:'+c,S.data[c]));render();return;
  }
  for(let i=0;i<list.length;i+=400){
    const b=writeBatch(db);
    list.slice(i,i+400).forEach(([c,id])=>b.delete(doc(db,'families',S.uid,c,id)));
    await b.commit();
  }
}
function importSheet(parsed){
  const data=parsed.data||{};
  const counts=COLS.map(c=>[c,Object.keys(data[c]||{}).length]).filter(([,n])=>n);
  S.importData=data;
  const names={events:'Termine',meals:'Essen',done:'Abhak-Tage',shop:'Einkauf',meta:'Einstellungen'};
  sheet(`<h3>📂 Datei laden</h3>
  <p class="hint" style="margin-bottom:10px">In der Datei: ${counts.map(([c,n])=>n+'× '+names[c]).join(' · ')||'nichts'}${parsed.exportedAt?' · Stand '+esc(String(parsed.exportedAt).slice(0,10)):''}</p>
  <div class="menu">
  <button class="mi" data-a="importMerge">➕ <span style="flex:1">Zusammenführen</span><small class="muted">nichts löschen, Doppeltes überspringen</small></button>
  <button class="mi" data-a="importReplace" style="color:var(--red)">♻️ <span style="flex:1">Alles ersetzen</span><small>vorher Backup speichern!</small></button>
  <button class="mi" data-a="closeSheet">Abbrechen</button></div>`);
}
async function applyImport(replace){
  const data=S.importData;if(!data)return;
  if(replace&&!confirm('Wirklich ALLES durch die Datei ersetzen? Die jetzigen Daten werden gelöscht.'))return;
  try{
    const keepMeta={};BACKUP_SKIP_META.forEach(k=>{if(S.data.meta[k])keepMeta[k]=S.data.meta[k]});
    if(replace){
      const del=[];COLS.forEach(c=>Object.keys(S.data[c]||{}).forEach(id=>del.push([c,id])));
      await deleteDocs(del);
    }
    const list=[];let skipped=0;
    const evKey=e=>[e.date||'',(e.title||'').toLowerCase(),e.time||''].join('|');
    const existingEv=new Set(replace?[]:Object.entries(S.data.events||{}).map(([id,e])=>id+'#'+evKey(e)));
    const existingEvKey=new Set(replace?[]:Object.values(S.data.events||{}).map(evKey));
    COLS.forEach(c=>{
      Object.entries(data[c]||{}).forEach(([id,obj])=>{
        if(!obj||typeof obj!=='object'||Array.isArray(obj))return;
        if(c==='meta'&&BACKUP_SKIP_META.includes(id))return;
        if(c==='events'&&!replace&&existingEvKey.has(evKey(obj))&&!existingEv.has(id+'#'+evKey(obj))){skipped++;return}
        list.push([c,String(id),obj,!replace]);
      });
    });
    await writeDocs(list);
    const keep=Object.entries(keepMeta).map(([id,obj])=>['meta',id,obj,false]);
    if(keep.length)await writeDocs(keep);
    S.importData=null;S.familyEnsured=false;S.pinMigrated=false;
    if(S.mode==='local'){ensureFamily();render()}
    closeSheet();
    toast('Geladen: '+list.length+' Einträge'+(skipped?', '+skipped+' doppelte übersprungen':'')+' ✅');
  }catch(e){console.error(e);toast('Laden fehlgeschlagen – Daten unverändert? Bitte prüfen.')}
}

/* ----- Erinnerungen einstellen ----- */
function remindSheet(){
  const cfg=remindCfg(),perm=('Notification' in window)?Notification.permission:'nicht unterstützt';
  sheet(`<h3>🔔 Termin-Erinnerungen</h3>
  <p class="hint" style="margin-bottom:12px">Die App erinnert auf diesem Gerät, solange sie geöffnet ist. Push an alle Geräte geht bereits über das Google-Apps-Skript (wie bei Einkaufsliste und „Familie erinnern“ am Termin). Für automatische Erinnerungen bei geschlossener App einmal den Zeit-Trigger aus <i>apps-script-erinnerungen.gs</i> im Google-Skript einrichten und unten aktivieren – dann übergibt die App den Zeitplan ans Skript und der Trigger sendet per Push.</p>
  <div class="field"><span>Erinnerungen</span><div class="seg" id="remOn"><button class="chipbtn ${cfg.enabled!==false?'on':''}" data-a="segPick" data-v="1">An</button><button class="chipbtn ${cfg.enabled===false?'on':''}" data-a="segPick" data-v="0">Aus</button></div></div>
  <div class="field"><span>Standard: wie lange vorher?</span><div class="seg" id="remMin">${[[15,'15 Min.'],[60,'1 Std.'],[180,'3 Std.'],[1440,'1 Tag']].map(([v,l])=>`<button class="chipbtn ${(cfg.minutes??60)===v?'on':''}" data-a="segPick" data-v="${v}">${l}</button>`).join('')}</div>
  <p class="hint">Je Termin im Termin-Formular änderbar.</p></div>
  <div class="field"><span>Automatisch per Push (App geschlossen)</span>
  <div class="seg" id="remPush"><button class="chipbtn ${cfg.pushSchedule===true?'on':''}" data-a="segPick" data-v="1">An – Trigger ist eingerichtet</button><button class="chipbtn ${cfg.pushSchedule!==true?'on':''}" data-a="segPick" data-v="0">Aus</button></div>
  <p class="hint">${(()=>{const st=ls.get('reminderScheduleStatus',null);return st?(st.ok?'✅ Zeitplan ans Google-Skript übergeben: '+st.scheduled+' Erinnerungen.':'⚠️ Letzte Übergabe: '+esc(st.reason||'fehlgeschlagen')):'Noch kein Zeitplan übergeben. Erst Snippet + Trigger im Google-Skript einrichten, dann hier aktivieren und speichern.'})()}</p></div>
  <div class="menu"><div class="mi" style="cursor:default">📱 Mitteilungen auf diesem Gerät: <b style="margin-left:auto">${perm==='granted'?'erlaubt':perm==='denied'?'blockiert':'noch nicht gefragt'}</b></div>
  ${perm!=='granted'?'<button class="mi" data-a="remindPerm">🔔 Mitteilungen erlauben</button>':''}</div>
  <div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-a="closeSheet">Abbrechen</button><button class="btn vio" data-a="remindSave">Speichern</button></div>`);
}

/* ----- Was ist neu ----- */
function whatsNewSheet(){
  sheet(`<h3>✨ Neu in ${VERSION}</h3><div class="menu">
  <div class="mi" style="cursor:default">🏪 Einkaufsmodus im Laden: nach Kategorien sortiert, große Zeilen, Bildschirm bleibt an, Fortschritt „x von y im Wagen“.</div>
  <div class="mi" style="cursor:default">🛒 Essensplan füllt die Einkaufsliste: ein Knopf legt alle Zutaten der Woche ohne Dubletten auf „Besorgen“.</div>
  <div class="mi" style="cursor:default">🌅 Morgen-Routine für die Kinder bis 9 Uhr, mit Wetter-Hinweis für Jacke oder Schirm.</div>
  <div class="mi" style="cursor:default">📅 Kalender als .ics laden und speichern – für Google Kalender unter „Mehr“.</div>
  <div class="mi" style="cursor:default">🔔 Erinnerungen prüfen alle Termine der nächsten 14 Tage; automatische Push-Erinnerungen bei geschlossener App laufen über das vorhandene Google-Skript (Trigger einmal einrichten, siehe Erinnerungs-Einstellungen).</div>
  </div><button class="btn primary big" style="margin-top:10px" data-a="closeSheet">Alles klar</button>`);
}
function afterStart(){
  if(S.afterStarted)return;S.afterStarted=true;
  checkReminders();
  const seen=ls.get('seenVersion','');
  ls.set('seenVersion',VERSION);
  if(seen&&seen!==VERSION)setTimeout(()=>{if($('sheet').classList.contains('hidden'))whatsNewSheet()},700);
}

/* ----- Aktionen ----- */
Object.assign(A,{
  taskMenuBtn:el=>taskMenu(el.dataset.i),
  favMenuBtn:el=>favMenu(+el.dataset.i,el.dataset.k),
  parentArea:()=>parentAreaSheet(),
  pinLock:()=>{S.parentUntil=0;closeSheet();toast('Eltern-Bereich gesperrt 🔒')},
  whatsNew:()=>whatsNewSheet(),
  remindCfg:()=>remindSheet(),
  remindPerm:async()=>{await askNotif();remindSheet()},
  remindSave:async()=>{
    const pushSchedule=segVal('remPush')==='1';
    if(pushSchedule&&remindCfg().pushSchedule!==true&&!confirm('Ist das Snippet aus apps-script-erinnerungen.gs im Google-Skript eingefügt und der Zeit-Trigger eingerichtet?\n\nNur dann aktivieren – die App übergibt jetzt den Erinnerungs-Zeitplan ans Skript.'))return;
    put('meta','remind',{enabled:segVal('remOn')!=='0',minutes:+segVal('remMin')||60,pushSchedule},false);
    askNotif();
    if(pushSchedule){
      if(S.mode!=='cloud'){toast('Automatische Push-Erinnerungen brauchen das Familienkonto');return}
      if(!(S.data.meta.push||{}).secret){
        const sec=(prompt('Push-Passwort (PUSH_SECRET aus dem Google-Skript) – wird einmalig gespeichert:')||'').trim();
        if(!sec){toast('Ohne Passwort kein Zeitplan ans Google-Skript');return}
        put('meta','push',{secret:sec},false);
        await new Promise(r=>setTimeout(r,600));
      }
      ls.set('reminderScheduleHash','');
      const st=await syncReminderSchedule(true);
      if(st.ok){closeSheet();toast('✅ '+st.scheduled+' Erinnerungen ans Google-Skript übergeben')}
      else toast('⚠️ Zeitplan nicht übergeben: '+st.reason);
    }else{closeSheet();toast('Erinnerungen gespeichert 🔔')}
    setTimeout(checkReminders,400)},
  evPing:el=>{const e=S.data.events[el.dataset.id];if(!e)return;
    const k=el.dataset.k||e.date;
    sendPing('📅 '+(e.title||'Termin'),fmt(parse(k),{weekday:'long',day:'numeric',month:'long'})+(e.time?' · '+(e.game?'Treffpunkt ':'')+e.time+' Uhr':'')+(e.place?' · '+e.place:'')+(e.who&&e.who!=='Alle'?' · '+kidName(e.who):''))},
  planEdit:async()=>{if(!await pinGate('Aufgabenplan & Familie'))return;planDraftInit();planSheet()},
  planBack:()=>planSheet(),
  planRot:el=>{planCollectKids();S.pd.plan.rotation=el.dataset.v==='1';planSheet()},
  planSwapKids:()=>{planCollectKids();S.pd.kids.reverse();
    S.pd.kids.forEach((k,x)=>k.cls=x%2?'emi':'');planSheet();toast('Reihenfolge getauscht – erst mit „Speichern“ wirksam')},
  planSwapWeek:()=>{planCollectKids();const a=parse(S.pd.plan.anchor||DEFAULT_PLAN.anchor);
    S.pd.plan.anchor=key(add(a,7));planSheet();toast('Woche A/B getauscht – erst mit „Speichern“ wirksam')},
  planReset:()=>{if(!confirm('Aufgabenplan auf den Standard zurücksetzen? (Namen bleiben, erst mit „Speichern“ wirksam)'))return;
    planCollectKids();S.pd.plan=JSON.parse(JSON.stringify(DEFAULT_PLAN));planSheet()},
  planTask:el=>{planCollectKids();planTaskSheet(+el.dataset.i)},
  planTaskSave:()=>{
    const t=$('ptT').value.trim();if(!t){toast('Bitte eine Aufgabe eintragen');return}
    let days=[...$('ptDays').querySelectorAll('.on')].map(b=>+b.dataset.v);
    if(!days.length)days=[0,1,2,3,4,5,6];
    const old=S.ptIdx>=0?S.pd.plan.tasks[S.ptIdx]:null;
    const entry={id:old?old.id:'t'+uid(),t,sub:$('ptSub').value.trim(),i:$('ptI').value.trim()||'⭐',
      who:$('ptWho').value,days,rank:segVal('ptRank')==='1'};
    if(S.ptIdx>=0)S.pd.plan.tasks[S.ptIdx]=entry;else S.pd.plan.tasks.push(entry);
    planSheet();toast('Übernommen – mit „Speichern“ endgültig')},
  planTaskDel:()=>{if(S.ptIdx>=0&&confirm('Diese Aufgabe aus dem Plan löschen?')){S.pd.plan.tasks.splice(S.ptIdx,1);planSheet()}},
  planSave:()=>{
    planCollectKids();
    if(S.pd.kids.some(k=>!k.name)){toast('Bitte für jedes Kind einen Namen eintragen');return}
    put('meta','family',{...fam(),kids:S.pd.kids,plan:S.pd.plan},false);
    _kidSig='';render();toast('Aufgabenplan gespeichert ✅');parentAreaSheet()},
  backupExport:async()=>{
    if(!await pinGate('Backup speichern'))return;
    const blob=new Blob([JSON.stringify(backupObject(),null,2)],{type:'application/json'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);
    a.download='familienplaner-backup-'+key(new Date())+'.json';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    toast('Backup gespeichert 💾 (ohne Push-Passwort)')},
  backupImport:async()=>{
    if(!await pinGate('Backup laden'))return;
    const inp=document.createElement('input');inp.type='file';inp.accept='.json,application/json';
    inp.onchange=async()=>{
      const f=inp.files&&inp.files[0];if(!f)return;
      try{
        const parsed=JSON.parse(await f.text());
        if(!parsed||typeof parsed!=='object'||!parsed.data)throw new Error('format');
        importSheet(parsed);
      }catch(e){toast('Das ist keine gültige Backup-Datei.')}
    };
    inp.click()},
  importMerge:()=>applyImport(false),
  importReplace:()=>applyImport(true),
});
