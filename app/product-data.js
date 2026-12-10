'use strict';
// Explicit local user actions only; no history or export request at startup.
let legacyNext=null,legacyFilters=null;
function syncLegacyNext(){if($('legacy-next'))$('legacy-next').disabled=legacyNext===null;}
function legacyOptions(id,values){
 const old=$(id).value;
 options($(id),[{label:'Todos',value:''},...values.map(v=>({label:v,value:v}))]);
 $(id).value=values.includes(old)?old:'';
}
async function legacyLoad(offset){
 const filters={team:$('legacy-team').value,season:$('legacy-season').value,result:$('legacy-result').value,query:$('legacy-query').value};
 if(offset&&JSON.stringify(filters)!==legacyFilters)offset=0;
 const result=await api('data/history',{offset,limit:25,...filters});
 for(const k of ['team','season','result'])legacyOptions('legacy-'+k,result.filters[k]);
 legacyFilters=JSON.stringify(filters);legacyNext=result.nextOffset;
 $('legacy-summary').textContent=result.matched+' de '+result.total+' partidas · '+Object.entries(result.results).map(([k,v])=>k+': '+v).join(' · ');
 $('legacy-rows').replaceChildren();
 for(const row of result.rows){
  const tr=element('tr');
  for(const text of [row.valid?[row.date,row.season].filter(Boolean).join(' / '):'Registro no estructurado',row.valid?[row.team,(row.bring||[]).join(' / ')].filter(Boolean).join(' · '):'—',row.result||'—',[row.selectionWorked,row.leadWorked,row.turnWorked].map(x=>x||'—').join(' / ')]){
   tr.append(element('td',text));
  }
  const cell=element('td'),button=element('button','Ver');button.className='secondary';
  button.onclick=()=>action(async()=>{const r=await api('data/detail',{index:row.index});$('legacy-record').textContent=JSON.stringify(r.record,null,2);$('legacy-detail').hidden=false;$('legacy-detail').open=true;});
  cell.append(button);tr.append(cell);$('legacy-rows').append(tr);
 }
 $('legacy-detail').hidden=true;$('legacy-record').textContent='';
}
function downloadLocalJson(value,name){
 const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('legacy-search').onclick=()=>action(async()=>{await legacyLoad(0);$('data-status').textContent='Historial consultado.';}).finally(syncLegacyNext);
$('legacy-next').onclick=()=>{if(legacyNext!==null)action(async()=>legacyLoad(legacyNext)).finally(syncLegacyNext);};
$('export-original').onclick=()=>action(async()=>{downloadLocalJson(await api('data/backup',{kind:'source'}),'team-lab-backup-original.json');$('data-status').textContent='Copia JSON original solicitada al navegador.';});
$('export-working').onclick=()=>action(async()=>{downloadLocalJson(await api('data/backup',{kind:'working'}),'team-lab-backup-revisiones.json');$('data-status').textContent='Copia JSON con revisiones solicitada al navegador.';});
$('export-session').onclick=()=>action(async()=>{if(!current?.id)throw Error('Abrí o generá una sesión primero.');downloadLocalJson(await api('data/session',{id:current.id}),'team-lab-session.json');$('data-status').textContent='Exportación de sesión solicitada. No es un backup legacy.';});
