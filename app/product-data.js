'use strict';
// Explicit local user actions only; no history or export request at startup.
const legacyPageSize=25;
let legacyNext=null,legacyFilters=null,legacyOffset=0,legacySerial=0;
function syncLegacyNext(){if($('legacy-prev'))$('legacy-prev').disabled=legacyOffset===0;if($('legacy-next'))$('legacy-next').disabled=legacyNext===null;}
function legacyOptions(id,values){
 const old=$(id).value;
 options($(id),[{label:'Todos',value:''},...values.map(v=>({label:v,value:v}))]);
 $(id).value=values.includes(old)?old:'';
}
async function legacyLoad(offset){
 const filters={team:$('legacy-team').value,season:$('legacy-season').value,result:$('legacy-result').value,query:$('legacy-query').value};
 if(offset&&JSON.stringify(filters)!==legacyFilters)offset=0;
 const serial=++legacySerial;
 const result=await api('data/history',{offset,limit:legacyPageSize,...filters});
 if(serial!==legacySerial)return;
 for(const k of ['team','season','result'])legacyOptions('legacy-'+k,result.filters[k]);
 legacyFilters=JSON.stringify(filters);legacyNext=result.nextOffset;legacyOffset=result.offset;
 $('legacy-summary').textContent=result.matched+' de '+result.total+' partidas · '+(result.rows.length?(result.offset+1)+'–'+(result.offset+result.rows.length):'sin registros')+' · '+Object.entries(result.results).map(([k,v])=>k+': '+v).join(' · ');
 $('legacy-feedback').replaceChildren();
 for(const [key,counts] of Object.entries(result.feedback||{})){
  const box=element('div');box.className='build';box.append(element('strong',key),element('p',Object.entries(counts).map(([k,v])=>k+': '+v).join(' · ')));$('legacy-feedback').append(box);
 }
 $('legacy-rows').replaceChildren();
 for(const row of result.rows){
  const tr=element('tr');
  for(const text of [row.valid?[row.date,row.season].filter(Boolean).join(' / '):'Registro no estructurado',row.valid?[row.team,(row.bring||[]).join(' / ')].filter(Boolean).join(' · '):'—',row.result||'—',[row.selectionWorked,row.leadWorked,row.turnWorked].map(x=>x||'—').join(' / ')]){
   tr.append(element('td',text));
  }
  const cell=element('td'),button=element('button','Ver');button.className='secondary';
  button.onclick=()=>action(async()=>{const r=await api('data/detail',{index:row.index});$('legacy-record').textContent=JSON.stringify(r.record,null,2);$('legacy-detail').hidden=false;$('legacy-detail').open=true;renderLegacyTimeline(r.timeline);});
  cell.append(button);tr.append(cell);$('legacy-rows').append(tr);
 }
 $('legacy-detail').hidden=true;$('legacy-record').textContent='';$('legacy-timeline').hidden=true;$('legacy-timeline').replaceChildren();
}
function downloadLocalJson(value,name){
 downloadLocalBlob(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),name);
}
function downloadLocalBlob(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('legacy-search').onclick=()=>action(async()=>{await legacyLoad(0);$('data-status').textContent='Historial consultado.';}).finally(syncLegacyNext);
$('legacy-prev').onclick=()=>{if(legacyOffset>0)action(async()=>legacyLoad(Math.max(0,legacyOffset-legacyPageSize))).finally(syncLegacyNext);};
$('legacy-next').onclick=()=>{if(legacyNext!==null)action(async()=>legacyLoad(legacyNext)).finally(syncLegacyNext);};
let rawBackupExport=false;
function configureBackupExport(enabled){
 rawBackupExport=enabled;
 if(!enabled)return;
 $('export-original').textContent='Descargar backup original · bytes exactos';
 $('data-export').querySelector('p').textContent='Descarga los bytes originales cargados al iniciar esta sesión. No normaliza JSON, no redondea números, no modifica archivos ni incluye las revisiones o sesiones nativas. El journal nativo se exporta aparte con Trial.';
}
$('export-original').onclick=()=>action(async()=>{
 if(rawBackupExport){
  const response=await fetch('/api/data/backup/raw',{headers:{'X-Team-Lab-Token':token},cache:'no-store'});
  if(!response.ok)throw Error('No se pudo recuperar el backup original.');
  downloadLocalBlob(await response.blob(),'team-lab-backup-original.json');
  $('data-status').textContent='Descarga de los bytes originales solicitada al navegador.';
 }else{
  downloadLocalJson(await api('data/backup',{kind:'source'}),'team-lab-backup-original.json');
  $('data-status').textContent='Copia JSON de valores solicitada; no garantiza bytes originales.';
 }
});
$('export-working').onclick=()=>action(async()=>{downloadLocalJson(await api('data/backup',{kind:'working'}),'team-lab-backup-revisiones.json');$('data-status').textContent='Copia JSON con revisiones solicitada al navegador.';});
$('export-session').onclick=()=>action(async()=>{if(!current?.id)throw Error('Abrí o generá una sesión primero.');downloadLocalJson(await api('data/session',{id:current.id}),'team-lab-session.json');$('data-status').textContent='Exportación de sesión solicitada. No es un backup legacy.';});

function renderLegacyTimeline(timeline){
 const root=$('legacy-timeline');root.replaceChildren();root.hidden=false;
 root.append(element('h3','Battle timeline · evidencia registrada'));
 if(!timeline?.available){root.append(element('p','No hay timeline estructurado en este registro.'));return;}
 for(const turn of timeline.turns){
  const details=element('details'),title=element('summary','Turno '+(turn.turn??'sin número'));details.append(title);
  const field=turn.field&&typeof turn.field==='object'?Object.entries(turn.field).map(([k,v])=>k+': '+JSON.stringify(v)).join(' · '):'Sin campo registrado';
  details.append(element('p',field));
  for(const [label,actions] of [['Nuestro lado',turn.our],['Rival',turn.opp]]){
   details.append(element('strong',label));
   for(const a of actions){
    const parts=Object.entries(a).filter(([k,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>k+': '+(typeof v==='object'?JSON.stringify(v):String(v)));
    const box=element('div',parts.join(' · '));box.className='build';details.append(box);
   }
  }
  if(turn.comment)details.append(element('p',turn.comment));
  root.append(details);
 }
}
