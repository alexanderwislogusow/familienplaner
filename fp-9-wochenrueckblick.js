/* ---------------- Wochenrückblick (nur lesend) ---------------- */
const weekViewWithoutRecap=viewWeek;
viewWeek=function(){
  const base=weekViewWithoutRecap(),mon=monday(S.sel),today=key(new Date()),start=rStart();
  if(key(mon)>today)return base;
  const days=Array.from({length:7},(_,i)=>add(mon,i)).filter(d=>key(d)>=start&&key(d)<=today);
  if(!days.length)return base;
  const kids=['Lukas','Emilia'];
  const cards=kids.map(kid=>{
    const rows=days.map(date=>{
      const k=key(date),tasks=tasksFor(date,kid),done=tasks.filter(t=>isDone(k,kid,t.id)).length,net=dayNet(k,kid);
      return {k,date,done,total:tasks.length,plus:net.d,minus:net.m};
    });
    const earned=rows.reduce((s,r)=>s+r.plus,0),doneSum=rows.reduce((s,r)=>s+r.done,0);
    const first=rows[0].k,last=rows[rows.length-1].k;
    const spent=rLog().filter(r=>r.kid===kid&&r.at>=first&&r.at<=last).reduce((s,r)=>s+r.n,0);
    const perfect=rows.find(r=>r.total>0&&r.done===r.total);
    return `<div style="margin:10px 0"><h3>${kid==='Lukas'?'🦊':'🐱'} ${kid}</h3><p>${doneSum} Aufgaben erledigt · +${earned} ⭐ verdient · ${spent} ⭐ eingelöst</p>${perfect?`<p>🎉 Am ${fmt(perfect.date,{weekday:'long'})} alles geschafft.</p>`:''}<details><summary>Tagesdetails</summary><ul>${rows.map(r=>`<li>${fmt(r.date,{weekday:'short',day:'numeric',month:'numeric'})}: ${r.done}/${r.total} erledigt · +${r.plus} ⭐ · ${r.k===today?'noch offen':'nicht erledigt'} −${r.minus} ⭐</li>`).join('')}</ul></details></div>`;
  }).join('');
  const goal=R().goal,current=key(add(mon,6))>=today;
  const goalInfo=goal&&current?`<p>${esc(goal.i||'🏆')} Gemeinsames Ziel „${esc(goal.t)}“: ${kids.reduce((s,k)=>s+balance(k),0)} von ${goal.n} ⭐</p>`:'';
  const next=add(mon,7),rot=plan(next),second=rot.first==='Lukas'?'Emilia':'Lukas';
  const evs=Array.from({length:7},(_,i)=>eventsOn(key(add(next,i)))).flat().slice(0,2);
  return `<section class="card" style="margin-bottom:16px"><h2>Wochenrückblick${current?' · Zwischenstand':''}</h2><p class="hint">Nach dem aktuellen Aufgabenplan berechnet, noch nicht festgeschrieben. Die Minus-Sterne zeigen den Ansatz, nicht den tatsächlichen Kontoabzug (das Konto fällt nie unter 0).</p>${cards}${goalInfo}<h3>Nächste Woche</h3><p>Tisch decken: morgens ${rot.first}, abends ${second}.</p>${evs.length?`<ul>${evs.map(e=>`<li>${esc(e.title)}</li>`).join('')}</ul>`:''}</section>`+base;
};
