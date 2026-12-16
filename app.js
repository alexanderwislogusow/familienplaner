const PARTS=['fp-1-basis.js','fp-2-ansicht.js','fp-3-fenster.js','fp-4-rezeptsuche.js','fp-5-aktionen.js','fp-6-push.js','fp-8-sterne.js','fp-9-wochenrueckblick.js','fp-10-umbau.js','fp-11-features.js','fp-7-start.js'];
(async()=>{
  try{
    const txt=await Promise.all(PARTS.map(p=>fetch(p,{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error(p+' ('+r.status+')');return r.text()})));
    const src=txt.join('\n').replace("from './recipes.js'","from '"+new URL('recipes.js',document.baseURI).href+"'");
    await import(URL.createObjectURL(new Blob([src],{type:'text/javascript'})));
  }catch(e){
    console.error(e);
    document.body.insertAdjacentHTML('afterbegin','<div style="padding:20px;font:16px sans-serif">Die App konnte nicht geladen werden: '+String(e.message||e)+'</div>');
  }
})();
