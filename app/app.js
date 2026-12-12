'use strict';
const $=id=>document.getElementById(id), token=document.querySelector('meta[name=team-lab-token]').content;
let teams=[], current=null, busy=false;
function element(tag,text){const n=document.createElement(tag);n.textContent=text??'';return n;}
function options(select,values,blank=false){select.replaceChildren();if(blank)select.append(new Option('Elegir…',''));for(const v of values)select.append(new Option(v.label??v,v.value??v));}
function status(text){$('status').textContent=text;}
async function api(path,data){const r=await fetch('/api/'+path,{method:data===undefined?'GET':'POST',headers:{'X-Team-Lab-Token':token,'Content-Type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});const result=await r.json();if(!r.ok)throw Error(result.error||'Operación fallida');return result;}
async function action(fn){if(busy)return;busy=true;const previousButtons=new Map(Array.from(document.querySelectorAll('button'),b=>[b,b.disabled]));for(const b of previousButtons.keys())b.disabled=true;try{await fn();}catch(e){status(e.message);try{const s=await api('state');render(s.current);}catch{}}finally{busy=false;for(const [b,disabled] of previousButtons)if(b.isConnected)b.disabled=disabled;$('analyze').disabled=!!current?.canReveal;$('open-history').disabled=!!current?.canReveal;if(typeof syncLegacyNext==='function')syncLegacyNext();if(typeof syncNativeControls==='function')syncNativeControls();if(typeof syncTrialSteps==='function')syncTrialSteps();try{await refreshHistory();}catch{}}}
function builds(){const t=teams.find(x=>x.key===$('team').value);$('builds').replaceChildren();for(const m of t?.members||[]){const box=element('div');box.className='build';box.append(element('strong',m.name),element('p',[m.item,m.ability,m.nature].filter(Boolean).join(' · ')),element('p',m.stats),element('p',m.moves.join(' / ')));$('builds').append(box);}}
function line(parent,label,value){if(value===null||value===undefined||value==='')return;parent.append(element('strong',label),element('p',value));}
function checks(id,names){$(id).replaceChildren();for(const name of names){const label=element('label'),input=element('input');input.type='checkbox';input.value=name;label.append(input,element('span',name));$(id).append(label);}}
function checked(id){return [...$(id).querySelectorAll('input:checked')].map(i=>i.value);}
function render(v){const newSession=current?.id!==v?.id;current=v;$('decision').hidden=!v;$('feedback').hidden=!v?.canFeedback;$('evidence').hidden=!v;$('analyze').disabled=!!v?.canReveal;if(!v)return;
 const top=v.rows[0];$('context').textContent=[v.status,v.metadata.knowledge,v.metadata.season,v.regulation,v.cache,v.seconds==null?'':v.seconds.toFixed(2)+' s',v.metadata.buildAuditReady?'Build Audit ready (no certifica legalidad)':'Build Audit no listo'].filter(Boolean).join(' · ');
 $('top').replaceChildren();line($('top'),'Bring 4',top.names.join(' / '));line($('top'),'Lead',top.lead.join(' + '));line($('top'),'Mega',top.megaPlan?.active);line($('top'),'T1 principal',top.turn);line($('top'),'Alternativa',top.turnAlternative);line($('top'),'Confianza heurística',top.trust?.label);line($('top'),'Advertencias',(top.turnWarnings||[]).join(' · '));
 if(v.metadata.mdCoverage){const c=v.metadata.mdCoverage;line($('top'),'M-D · validación, no certificación', 'La simulación puede ser incompleta. No utilizar como garantía de legalidad ni de resultado.');line($('top'),'Elegibilidad no verificada',(c.unknown||[]).join(' · '));line($('top'),'Posibles habilidades sin modelar (no reveladas ni predichas)',(c.possibleUnmodeledAbilities||[]).map(x=>x.name+': '+x.abilities.join(', ')).join(' · '));}
 $('ranking').replaceChildren();for(const r of v.rows){const tr=element('tr');for(const x of [r.rank,r.names.join(' / '),r.lead.join(' + '),r.score.toFixed(2)])tr.append(element('td',x));$('ranking').append(tr);}
 $('reveal').hidden=!v.canReveal;options($('r1'),v.metadata.rivals,true);options($('r2'),v.metadata.rivals,true);$('live-result').hidden=!v.live;$('live-plan').replaceChildren();if(v.live){line($('live-plan'),'Rivales revelados',v.live.revealed.join(' + '));line($('live-plan'),'Principal',v.live.primary);line($('live-plan'),'Alternativa',v.live.alternative);line($('live-plan'),'Advertencias',(v.live.warnings||[]).join(' · '));}
 if(v.canFeedback){if(newSession){for(const k of ['selection','lead','turn','plan','adherence','result'])$(k).value='unknown';}checks('actual-bring',v.roster);checks('actual-lead',v.roster);options($('turn_decision'),v.live?['preview','live']:['preview']);}
 $('evidence-summary').textContent=`${v.evidence.matchedFeedback} registros previos del mismo contexto y preview. No modifica puntuaciones. ${v.hasFeedback?'Feedback de esta sesión guardado; no entra en su propia decisión.':''}`;
 $('evidence-rows').replaceChildren();for(const r of v.evidence.rows){const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);if(sum(r.selection)||sum(r.lead)||Object.keys(r.turn).length){$('evidence-rows').append(element('p',`#${r.rank} · Selection ${JSON.stringify(r.selection)} · Lead ${JSON.stringify(r.lead)} · Turn ${JSON.stringify(r.turn)}`));}}
}
for(let i=0;i<6;i++){const label=element('label',`Rival ${i+1}`),input=element('input');input.id='rival-'+i;input.maxLength=100;label.append(input);$('rivals').append(label);}
for(const [key,title,values] of [['selection','Selection worked',['unknown','worked','partial','failed']],['lead','Lead worked',['unknown','worked','partial','failed']],['turn','Turn worked',['unknown','worked','partial','failed']],['plan','Plan',['unknown','primary','alternative','own']],['adherence','Adherencia',['unknown','exact','partial','deviated']],['turn_decision','Decisión',['preview','live']],['result','Resultado',['unknown','win','loss']]]){const label=element('label',title),select=element('select');select.id=key;options(select,values);label.append(select);$('feedback-fields').append(label);}
$('team').onchange=builds;
$('analyze').onclick=()=>action(async()=>{status('Analizando… El motor conserva el contexto hasta terminar.');const v=await api('analyze',{team:$('team').value,season:$('season').value,regulation:$('regulation').value,mode:$('mode').value,rivals:Array.from({length:6},(_,i)=>$('rival-'+i).value)});if(v.rejected)throw Error(v.errors.join(' · '));render(v);status('Preview guardado. Revelá el lead cuando lo conozcas.');});
$('live').onclick=()=>action(async()=>{if(!$('r1').value||!$('r2').value||$('r1').value===$('r2').value)throw Error('Seleccioná dos rivales distintos.');status('Adaptando T1…');render(await api('complete',{id:current.id,reveal:[$('r1').value,$('r2').value]}));status('Live T1 guardado.');});
$('finish').onclick=()=>action(async()=>{render(await api('complete',{id:current.id,reveal:null}));status('Sesión finalizada sin revelación.');});
$('abandon').onclick=()=>action(async()=>{render(await api('abandon',{id:current.id}));status('Sesión abandonada.');});
$('save-feedback').onclick=()=>action(async()=>{const actual_bring=checked('actual-bring'),actual_lead=checked('actual-lead');if(actual_bring.length!==4||actual_lead.length!==2||actual_lead.some(n=>!actual_bring.includes(n)))throw Error('Elegí el Bring real de cuatro y su lead de dos.');const value={id:current.id,actual_bring,actual_lead};for(const k of ['selection','lead','turn','plan','adherence','turn_decision','result'])value[k]=$(k).value;render(await api('feedback',value));status('Feedback guardado. Solo disponible para decisiones posteriores.');});
async function refreshHistory(){const s=await api('state');options($('history'),s.history.map(h=>({label:h.team+' · '+h.status+' · '+h.id.slice(0,8),value:h.id})),true);}
$('open-history').onclick=()=>action(async()=>{if(!$('history').value)throw Error('Elegí una sesión guardada.');render(await api('select',{id:$('history').value}));status('Sesión recuperada. Un preview sin proceso activo no se puede reanudar.');});
// Deferred scripts execute in document order, but an async fetch started
// by the first script can resume before later deferred scripts execute.
// Wait for the complete script set before calling any other UI module.
window.teamLabReady=false;
window.nativeTrialReady=false;
async function bootTeamLab(){
 try{
  const s=await api('state');teams=s.teams;
  if(s.nativeTrial){
   $('product-version').textContent='Competitive Trial '+s.trialVersion+' · motor nativo M23 · datos locales';
   $('product-status').textContent='Candidato 0.1';
   document.title='Team Lab · Competitive Trial '+s.trialVersion;
  }
  if(typeof configureBackupExport==='function')configureBackupExport(s.rawBackupExport===true);
  if(s.dataOnly){
   // Hide incompatible legacy controls even when native boot fails.
   for(const id of ['setup','builder','session-history','export-working','export-session'])$(id).hidden=true;
   if(!s.backup){$('legacy-data').hidden=true;$('data-export').hidden=true;}
   document.querySelector('.notice').textContent=s.backup?'Herramientas independientes · backup de solo lectura. Engine '+s.backup.engine+' / Schema '+s.backup.schema+' · '+s.backup.logs+' partidas. '+(s.nativeCatalog?'Motor nativo experimental; aprendizaje no activo.':'Sin motor de recomendaciones.'):s.nativeCatalog?'Motor nativo experimental · catálogo local secundario. Aprendizaje no activo.':'Herramientas independientes · sin backup, catálogo ni motor de recomendaciones. Calculadora de aritmética con entradas resueltas.';
   if(s.nativeCatalog){
    if(typeof initNativeBuilder!=='function'||typeof initNativeDecisionUI!=='function')throw Error('Falta un módulo de la interfaz nativa. Recargá la página.');
    await initNativeBuilder({journal:s.nativeJournal,trial:s.nativeTrial,draftStore:s.nativeDraftStore});
   }
  }
  if(s.validationOnly){
   $('export-working').hidden=true;
   document.querySelector('.notice').textContent='M-D · SOLO VALIDACIÓN. Catálogo '+s.catalogRevision+'. Legalidad oficial incompleta; efectos sin modelar se advierten. No registra evidencia para Learning.';
   options($('mode'),[{label:'Auditoría M-D (experimental)',value:'combined-audit'},{label:'Rápido M-D (experimental)',value:'combined-cached'}]);
   $('season').value='M-9';$('regulation').value='M-D';$('season').readOnly=true;$('regulation').readOnly=true;
  }
  options($('team'),teams.map(t=>({label:t.name,value:t.key})));builds();render(s.current);
  await refreshHistory();$('open-history').disabled=!!current?.canReveal;
  if(s.nativeTrial){if(typeof initTrialShell!=='function')throw Error('Falta la navegación de Trial.');initTrialShell(s);}
  window.teamLabReady=true;
  if(s.nativeTrial)window.nativeTrialReady=true;
  status(s.dataOnly?'Listo. Herramientas independientes disponibles.':s.expired?'La sesión anterior venció.':'Listo. Seleccioná el equipo y los rivales.');
 }catch(e){
  window.teamLabReady=false;window.nativeTrialReady=false;
  $('analyze').disabled=true;$('native-analyze').disabled=true;
  $('native-decision').hidden=true;
  status('No se pudo iniciar Team Lab: '+(e.message||String(e)));
 }
}
document.addEventListener('DOMContentLoaded',bootTeamLab,{once:true});
