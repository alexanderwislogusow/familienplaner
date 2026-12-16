/* ---------------- Wochenrückblick: eine schlanke Karte unter der Woche ---------------- */
const weekViewWithoutRecap=viewWeek;
viewWeek=function(){
  const base=weekViewWithoutRecap(),mon=monday(S.sel),today=key(new Date()),start=rStart();
  if(key(mon)>today)return base;
  const days=Array.from({length:7},(_,i)=>add(mon,i)).filter(d=>key(d)>=start&&key(d)<=today);
  if(!days.length)return base;
  const kids=kidKeys();
  const cards=kids.map(kid=>{
    const rows=days.map(date=>{
      const k=key(date),tasks=tasksFor(date,kid),done=tasks.filter(t=>isDone(k,kid,t.id)).length,net=dayNet(k,kid);
      return {k,date,done,total:tasks.length,plus:net.d,minus:net.m};
    });
    const earned=rows.reduce((s,r)=>s+r.plus,0),doneSum=rows.reduce((s,r)=>s+r.done,0);
    const first=rows[0].k,last=rows[rows.length-1].k;
    const spent=rLog().filter(r=>r.kid===kid&&r.at>=first&&r.at<=last).reduce((s,r)=>s+r.n,0);
    const perfect=rows.find(r=>r.total>0&&r.done===r.total);
    return `<div class="recap-kid"><h3>${kidIcon(kid)} ${esc(kidName(kid))}</h3>
      <div class="recap-nums">
        <div><b>${doneSum}</b><small>Aufgaben erledigt</small></div>
        <div><b>+${earned} ⭐</b><small>verdient</small></div>
        <div><b>${spent} ⭐</b><small>eingelöst</small></div>
      </div>
      ${perfect?`<p class="hint">🎉 Am ${fmt(perfect.date,{weekday:'long'})} alles geschafft.</p>`:''}
      <details><summary>Tagesdetails</summary><ul>${rows.map(r=>`<li>${fmt(r.date,{weekday:'short',day:'numeric',month:'numeric'})}: ${r.done}/${r.total} erledigt · +${r.plus} ⭐ · ${r.k===today?'noch offen':'nicht erledigt'} −${r.minus} ⭐</li>`).join('')}</ul></details></div>`;
  }).join('');
  const goal=R().goal,current=key(add(mon,6))>=today;
  const goalInfo=goal&&current?`<p style="font-weight:800;margin-top:8px">${esc(goal.i||'🏆')} Gemeinsames Ziel „${esc(goal.t)}“: ${kids.reduce((s,k)=>s+balance(k),0)} von ${goal.n} ⭐</p>`:'';
  const next=add(mon,7),rot=plan(next);
  const evs=Array.from({length:7},(_,i)=>eventsOn(key(add(next,i)))).flat().slice(0,2);
  const recap=`<section class="card recap"><h2><span class="ic vio">🌟</span>Wochenrückblick${current?' · Zwischenstand':''}</h2>${cards}${goalInfo}
    <p class="hint" style="margin-top:10px">Nächste Woche: Tisch morgens ${esc(kidName(rot.first))}, abends ${esc(kidName(rot.second))}.${evs.length?' · '+evs.map(e=>esc(e.title)).join(' · '):''}</p></section>`;
  return base+recap;
};
