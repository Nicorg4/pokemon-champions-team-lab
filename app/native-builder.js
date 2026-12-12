'use strict';
// Separate workspace. No upstream execution, no session/ranking mutation.
let nativeKnowledge=null,nativeSlots=[],nativeLists=null,nativeCatalogPayload=null,nativeDraftBusy=false;
const nativeStats=['HP','Atk','Def','SpA','SpD','Spe'];
const nativeEmpty=()=>({name:'',item:'',ability:'',nature:'Hardy',megaForm:'',megaAbility:'',points:Object.fromEntries(nativeStats.map(k=>[k,0])),moves:['','','','']});
function nativeSelect(parent,label,id,values,selected=''){
 const wrapper=element('label',label),input=element('select');input.id=id;
 options(input,[{value:'',label:'Elegir…'},...values.map(x=>typeof x==='string'?{value:x,label:x}:x)]);
 if(selected&&!Array.from(input.options).some(x=>x.value===selected))input.append(new Option(selected+' · fuera del listado',selected));
 input.value=selected;wrapper.append(input);parent.append(wrapper);return input;
}
function syncNativeDraftOperations(){
 for(const id of ['native-name','native-legacy-team','native-saved-choice','native-import','native-save-draft','native-audit','native-profile','native-export','native-prepare','native-prepare-speed']){
  const control=$(id);if(control)control.disabled=nativeDraftBusy;
 }
 $('native-clone').disabled=nativeDraftBusy||!$('native-legacy-team').options.length;
 $('native-load-saved').disabled=nativeDraftBusy||!$('native-saved-choice').options.length;
 for(const control of $('native-members').querySelectorAll('input,select,button'))control.disabled=nativeDraftBusy;
 if(typeof syncTrialDraftControls==='function')syncTrialDraftControls();
 if(typeof syncNativeControls==='function')syncNativeControls();
}
function beginNativeDraftOperation(replace=false){
 if(nativeDraftBusy||nativeDecisionBusy||nativeSaving||document.querySelector('#trial-editor[open]'))return false;
 if(replace&&typeof confirmTrialDraftReplacement==='function'&&!confirmTrialDraftReplacement())return false;
 nativeDraftBusy=true;syncNativeDraftOperations();return true;
}
function endNativeDraftOperation(){nativeDraftBusy=false;syncNativeDraftOperations();}
function nativeDraw(draft){
 $('native-name').value=draft.name;$('native-members').replaceChildren();nativeSlots=[];
 draft.members.forEach((m,i)=>{
  const panel=element('details');panel.className='draft-build';panel.open=i===0;
  const heading=element('summary','Slot '+(i+1)+(m.name?' · '+m.name:''));panel.append(heading);
  const fields=element('div');fields.className='fields native-build-fields';panel.append(fields);
  const f={};const select=(key,label,values)=>f[key]=nativeSelect(fields,label,'native-'+i+'-'+key,values,m[key]);
  select('name','Especie',nativeLists.species.map(s=>s.name));select('item','Item',nativeLists.items.map(s=>s.name));
  select('nature','Nature',nativeLists.natures);
  select('ability','Ability',[]);select('megaForm','Forma Mega',[]);select('megaAbility','Mega Ability',[]);
  const moveFields=element('div');moveFields.className='fields native-build-moves';panel.append(element('strong','Moves'),moveFields);
  f.moves=m.moves.map((v,j)=>nativeSelect(moveFields,'Move '+(j+1),'native-'+i+'-move-'+j,[],v));
  const points=element('div');points.className='fields native-build-points';panel.append(element('strong','Stat Points'),points);
  f.points={};const budget=element('p');panel.append(budget);
  function updateBudget(){const values=nativeStats.map(k=>f.points[k].valueAsNumber),total=values.reduce((a,b)=>a+b,0);
   budget.textContent='Asignados: '+total+' / 66';budget.className=values.some(n=>!Number.isInteger(n)||n<0||n>32)||total>66?'invalid-budget':'muted';}
  for(const key of nativeStats){const label=element('label',key),input=element('input');input.type='number';input.min=0;input.max=32;input.step=1;input.id='native-'+i+'-'+key;input.value=m.points[key];f.points[key]=input;input.oninput=updateBudget;label.append(input);points.append(label);}
  function refill(input,values,preserve=true){const prev=preserve?input.value:'';
   options(input,[{value:'',label:'Elegir…'},...values.map(x=>({value:x,label:x}))]);
   if(prev&&!values.includes(prev))input.append(new Option(prev+' · fuera del listado',prev));input.value=prev;}
  function updateChoices(preserve=true){
   const info=nativeKnowledge.getOptions(f.name.value);
   refill(f.ability,info?.abilities.map(a=>a.name)||[],preserve);
   const mega=info?.megas.filter(x=>x.item.name===f.item.value)||[];
   refill(f.megaForm,mega.map(x=>x.form.name),preserve);
   refill(f.megaAbility,mega.find(x=>x.form.name===f.megaForm.value)?.abilities.map(x=>x.name)||[],preserve);
   for(const input of f.moves)refill(input,info?.moves.map(x=>x.name)||[],preserve);
   heading.textContent='Slot '+(i+1)+(f.name.value?' · '+f.name.value:'');
   refreshNativeMatchup();
  }
  f.name.onchange=()=>{updateChoices(false);for(const input of panel.querySelectorAll('input[type=search]')){input.value='';input.dispatchEvent(new Event('input'));}};
  f.item.onchange=()=>{f.megaForm.value='';f.megaAbility.value='';updateChoices();};
  f.megaForm.onchange=()=>{f.megaAbility.value='';updateChoices();};
  for(const input of f.moves)input.onchange=refreshNativeMatchup;
  // Restore a cancelled modal edit using the same catalog-backed selects.
  f.restore=value=>{
   const assign=(input,v)=>{if(v&&!Array.from(input.options).some(o=>o.value===v))input.append(new Option(v+' · fuera del listado',v));input.value=v;};
   for(const key of ['name','item','nature'])assign(f[key],value[key]);
   updateChoices(false);assign(f.ability,value.ability);assign(f.megaForm,value.megaForm);
   updateChoices(true);assign(f.megaAbility,value.megaAbility);
   f.moves.forEach((input,j)=>assign(input,value.moves[j]));
   for(const key of nativeStats)f.points[key].value=Number.isNaN(value.points[key])?'':value.points[key];
   updateBudget();refreshNativeMatchup();
  };
  nativeSlots.push(f);$('native-members').append(panel);updateBudget();updateChoices();
 });
 refreshNativeMatchup();invalidateNativeResults();
 if(typeof refreshTrialCards==='function')refreshTrialCards();
 if(nativeDraftBusy)syncNativeDraftOperations();
}
function nativeDraft(){
 return {name:$('native-name').value.trim(),members:nativeSlots.map(f=>({...Object.fromEntries(['name','item','nature','ability','megaForm','megaAbility'].map(k=>[k,f[k].value])),
  points:Object.fromEntries(nativeStats.map(k=>[k,f.points[k].valueAsNumber])),moves:f.moves.map(m=>m.value)}))};
}
function nativeImportShape(d){
 if(!d||typeof d.name!=='string'||!d.name.trim()||d.name.length>80||!Array.isArray(d.members)||d.members.length!==6)throw Error('Draft inválido');
 for(const m of d.members){
  if(!m||['name','item','nature','ability','megaForm','megaAbility'].some(k=>typeof m[k]!=='string'||m[k].length>100)||
   !m.points||nativeStats.some(k=>!Number.isInteger(m.points[k])||m.points[k]<0||m.points[k]>32)||
   !Array.isArray(m.moves)||m.moves.length!==4||m.moves.some(v=>typeof v!=='string'||v.length>100))throw Error('Build inválida en draft');
 }
 return {name:d.name,members:d.members.map(m=>({...Object.fromEntries(['name','item','nature','ability','megaForm','megaAbility'].map(k=>[k,m[k]])),
  points:Object.fromEntries(nativeStats.map(k=>[k,m.points[k]])),moves:[...m.moves]}))};
}
function refreshNativeMatchup(){
 if(!$('native-attacker'))return;
 for(const id of ['native-attacker','native-defender']){
  const field=$(id),previous=field.value;
  options(field,nativeSlots.map((f,i)=>({value:String(i),label:'Slot '+(i+1)+' · '+(f.name.value||'vacío')})));
  if(nativeSlots[Number(previous)]&&previous!=='')field.value=previous;
 }
 const f=nativeSlots[Number($('native-attacker').value)],move=$('native-move'),previous=move.value;
 options(move,(f?.moves||[]).filter(x=>x.value).map(x=>x.value));
 if(Array.from(move.options).some(o=>o.value===previous))move.value=previous;
}
async function initNativeBuilder({journal=false,trial=false,draftStore=false}={}){
 try{
  const [data,module,legacyTeams]=await Promise.all([api('native/catalog'),import('/src/knowledge/native-catalog.mjs'),api('native/teams')]);
  if(legacyTeams.length){options($('native-legacy-team'),legacyTeams.map(t=>({value:t.key,label:t.name})));$('native-clone-panel').hidden=false;}
  nativeKnowledge=module.createNativeCatalog(data.catalog);nativeLists=nativeKnowledge.lists();nativeCatalogPayload=data;
  initNativeDecisionUI({journal,trial});
  if(trial){$('native-workers').value=(navigator.hardwareConcurrency??1)>=2?'2':'0';$('native-engine-revision').value='native-decision-m23-v1';$('native-engine-revision').dispatchEvent(new Event('change'));}
  $('native-provenance').textContent='Fuente secundaria M-D · '+nativeKnowledge.revision.slice(0,12)+' · '+nativeLists.species.length+' identidades seleccionables · SHA-256 '+data.sha256;
  const match=$('native-matchup');nativeSelect(match,'Atacante','native-attacker',[]);nativeSelect(match,'Defensor','native-defender',[]);nativeSelect(match,'Move','native-move',[]);
  for(const [id,label] of [['native-atk-mega','Atacante Mega'],['native-def-mega','Defensor Mega']]){const wrap=element('label',label),input=element('input');input.type='checkbox';input.id=id;wrap.append(input);match.append(wrap);}
  $('native-attacker').onchange=refreshNativeMatchup;
  nativeDraw({name:'Nuevo equipo',members:Array.from({length:6},nativeEmpty)});$('native-defender').value='1';
  $('native-builder').hidden=false;
  if(draftStore){$('native-saved-drafts').hidden=false;await refreshSavedDrafts();}
 }catch(e){$('native-builder').hidden=false;$('native-result').textContent='Catálogo rechazado: '+e.message;for(const id of ['native-audit','native-profile','native-export','native-prepare','native-import'])$(id).disabled=true;throw e;}
}
$('native-import').onchange=async()=>{
 const file=$('native-import').files[0];if(!file)return;
 if(!beginNativeDraftOperation(true)){$('native-import').value='';return;}
 try{if(file.size>65536)throw Error('Draft demasiado grande');
  loadNativeDraft(JSON.parse(await file.text()),'Draft cargado en memoria; todavía no auditado.');
  if(typeof resetTrialDraftBaseline==='function')resetTrialDraftBaseline(false);
 }catch(e){$('native-result').textContent=e.message;}finally{$('native-import').value='';endNativeDraftOperation();}
};
$('native-audit').onclick=()=>{
 const root=$('native-result');
 try{const r=nativeKnowledge.auditTeam(nativeDraft());root.replaceChildren(element('strong','Auditoría proyectada: '+r.projectionCheck+' · legalidad oficial desconocida · validador upstream no ejecutado'));
  for(const e of r.errors)root.append(element('p','Error · '+e));for(const u of r.unknown)root.append(element('p','Sin confirmar · '+u));
  for(const {build:b} of r.rows)if(b){const p=element('div');p.className='build';p.append(element('strong',b.name+' · '+b.points+'/66 SP'),element('p',Object.entries(b.stats).map(([k,v])=>k+' '+v).join(' / ')));
   if(b.mega)p.append(element('p','Mega · '+Object.entries(b.mega.stats).map(([k,v])=>k+' '+v).join(' / ')));root.append(p);}
 }catch(e){root.textContent=e.message;}
};
$('native-export').onclick=()=>{try{const d=nativeImportShape(nativeDraft());downloadLocalJson(d,'team-lab-native-draft.json');$('native-result').textContent='Draft exportado; no certifica legalidad.';}catch(e){$('native-result').textContent=e.message;}};
$('native-prepare').onclick=()=>{
 const root=$('native-damage-status');
 try{const d=nativeDraft(),a=Number($('native-attacker').value),b=Number($('native-defender').value);
  if(a===b)throw Error('Elegí dos slots distintos');
  const r=nativeKnowledge.prepareDamage({attacker:d.members[a],defender:d.members[b],move:$('native-move').value,attackerMega:$('native-atk-mega').checked,defenderMega:$('native-def-mega').checked});
  $('damage-reset').click();
  for(const k of ['power','attack','defense','maxHP','currentHP','category','moveType'])damageNode(k).value=r.input[k];
  for(const [prefix,types] of [['attacker',r.input.attackerTypes],['defender',r.input.defenderTypes]]){damageNode(prefix+'1').value=types[0];damageNode(prefix+'2').value=types[1]||'';}
  loadBuildDamageContext(r);
  root.textContent=r.move+' · '+r.sourceTarget+' · '+r.warnings.join(' ')+' Revisá nature y presupuesto del benchmark antes de ejecutarlo.';
  if(typeof setTrialTool==='function'&&document.body.classList.contains('trial-shell'))setTrialTool('damage');
 $('damage-tool').scrollIntoView({block:'start'});
 }catch(e){root.textContent=e.message;}
};

function invalidateNativeResults(){
 if(typeof invalidateNativeDecision==='function')invalidateNativeDecision();
 $('native-result').replaceChildren();$('native-profile-result').replaceChildren();$('native-profile-result').hidden=true;
 $('native-damage-status').textContent='';
}
$('native-members').addEventListener('input',invalidateNativeResults);
$('native-members').addEventListener('change',invalidateNativeResults);
$('native-name').addEventListener('input',invalidateNativeResults);
$('native-profile').onclick=()=>{
 const root=$('native-profile-result');root.replaceChildren();root.hidden=false;
 try{
  const r=nativeKnowledge.profileTeam(nativeDraft());
  root.append(element('h3','Cobertura de tipos y Speed por modo Mega'),element('p',r.warnings.join(' ')));
  const select=nativeSelect(root,'Mega activa','native-profile-mode',r.profiles.map((p,i)=>({value:String(i),label:p.activeMega===null?'Sin Mega':p.members.find(m=>m.slot===p.activeMega).name})), '0');
  const view=element('div');root.append(view);
  const table=(headers,rows)=>{const wrap=element('div'),t=element('table'),head=element('thead'),h=element('tr'),body=element('tbody');
   wrap.className='table-scroll';headers.forEach(x=>h.append(element('th',x)));head.append(h);t.append(head,body);
   rows.forEach(row=>{const tr=element('tr');row.forEach(x=>tr.append(element('td',x)));body.append(tr);});wrap.append(t);view.append(wrap);};
  function show(){
   const p=r.profiles[Number(select.value)];if(!p)return;view.replaceChildren();
   const names=slots=>slots.map(s=>p.members.find(m=>m.slot===s).name).join(' / ')||'—';
   view.append(element('h3','Defensa y cobertura ofensiva contra monotipo'));
   table(['Tipo','Débiles','Resisten','Inmunes','Super efectivo','STAB SE'],p.defense.map((d,i)=>[d.type,names(d.weak),names(d.resist),names(d.immune),names(p.offense[i].superEffective),names(p.offense[i].stabSuperEffective)]));
   const mode=r.mechanisms.profiles.find(m=>m.activeMega===p.activeMega);
   view.append(element('h3','Modos y sinergias de la build'),element('p','Vínculos mecánicos condicionales · no modifican el ranking ni garantizan una jugada.'));
   if(mode?.modes.length)table(['Modo','Setters','Atacantes · Speed base'],mode.modes.map(m=>[m.kind,names(m.setters),m.attackers.map(a=>names([a.slot])+' '+a.speed).join(' / ')]));
   if(mode?.links.length)table(['Interacción','Fuente','Beneficiario','Condición'],mode.links.map(x=>[x.kind,names([x.sourceSlot])+' · '+x.source,names([x.consumerSlot])+' · '+x.consumer,x.condition]));
   else view.append(element('p','Sin vínculos modelados para esta forma.'));
   view.append(element('h3','Speed sin campo'));
   table(['Slot','Forma','Speed'],p.speedOrder.map(x=>[x.slot,x.name,x.speed]));
  }
  select.onchange=show;show();
  if(r.omitted.length)root.append(element('p','Movimientos dañinos excluidos del alcance ordinario: '+r.omitted.map(x=>'Slot '+x.slot+' '+x.move).join(' / ')));
 }catch(e){root.textContent=e.message;}
};

function loadNativeDraft(value,message){
 const r=nativeKnowledge.canonicalDraft(nativeImportShape(value));
 nativeDraw(r.draft);const root=$('native-result');root.replaceChildren(element('p',message));
 for(const x of r.changes)root.append(element('p','Identidad de fuente · Slot '+x.slot+' · '+x.field+': '+x.from+' → '+x.to));
}
$('native-clone').onclick=async()=>{
 const key=$('native-legacy-team').value;
 if(!key||!beginNativeDraftOperation(true))return;
 try{loadNativeDraft(await api('native/clone',{key}),'Copia de builds; no se copió historial, reglas ni Learning. Auditá antes de usar.');if(typeof setTrialSource==='function')setTrialSource('legacy',key);}
 catch(e){$('native-result').textContent=e.message;}finally{endNativeDraftOperation();}
};

async function refreshSavedDrafts(){
 const rows=await api('native/drafts');
 options($('native-saved-choice'),rows.map(r=>({value:r.id,label:r.name+' · '+r.created.slice(0,16)+(r.catalogMatches?'':' · catálogo anterior')})));
 $('native-load-saved').disabled=nativeDraftBusy||!rows.length;
}
$('native-save-draft').onclick=async()=>{
 if(!beginNativeDraftOperation())return;
 try{
  const draft=nativeImportShape(nativeDraft()),audit=nativeKnowledge.auditTeam(draft);
  if(audit.projectionCheck!=='pass')throw Error('Auditá y corregí el equipo antes de guardarlo.');
  const r=await api('native/drafts/save',{draft});
  if(typeof setTrialSource==='function')setTrialSource('saved',r.id,draft);
  try{await refreshSavedDrafts();$('native-saved-choice').value=r.id;
   $('native-saved-status').textContent='Revisión guardada localmente. No modifica el backup ni Learning.';
  }catch(e){$('native-saved-status').textContent='Revisión guardada, pero no se pudo actualizar la lista. Recargá para recuperarla.';}
 }catch(e){$('native-saved-status').textContent=e.message;}finally{endNativeDraftOperation();}
};
$('native-load-saved').onclick=async()=>{
 const id=$('native-saved-choice').value;
 if(!id||!beginNativeDraftOperation(true))return;
 try{
  const r=await api('native/drafts/get',{id});
  loadNativeDraft(r.draft,'Revisión local cargada; auditá antes de usar.');
  if(typeof setTrialSource==='function')setTrialSource('saved',r.id);
  $('native-saved-status').textContent=r.catalogMatches?'Revisión recuperada.':'Catálogo diferente: revisá y auditá las builds.';
 }catch(e){$('native-saved-status').textContent=e.message;}finally{endNativeDraftOperation();}
};
