'use strict';
// I5b Register + Quick T1 + Timeline, bound to the recorded reveal.
// Never copies plan actions or hypothetical field state into observations.
const registerCache=new Map(),registerLoads=new Map();
const registerMounts=new Map(),registerFeedbackBindings=new Map();
const registerClone=x=>JSON.parse(JSON.stringify(x));
const registerFields=['move','attemptedMove','target','megaForm','hp','status','ability','item'];
const registerFlags=['mega','fainted','itemConsumed'];
const registerFieldFlags=['ourTailwind','rivalTailwind','trickRoom','ourReflect','ourLightScreen','rivalReflect','rivalLightScreen'];
const registerActor=slot=>({slot,actionType:'unknown',switchTo:null,targetRef:null,noActionReason:'unknown',order:null,
 ...Object.fromEntries(registerFields.map(k=>[k,''])),...Object.fromEntries(registerFlags.map(k=>[k,null]))});
const registerObs=slot=>({slot,moves:[],ability:'',item:'',mega:null,megaForm:'',notes:''});
const registerField=()=>({weather:'',terrain:'',...Object.fromEntries(registerFieldFlags.map(k=>[k,null]))});
function registerNode(tag,cls,text){const n=element(tag,text);if(cls)n.className=cls;return n;}
function registerButton(label,fn,cls='secondary'){const n=registerNode('button',cls,label);n.type='button';n.onclick=fn;return n;}
function registerSelect(parent,label,values,value,change){
 const wrap=element('label',label),n=element('select');options(n,values.map(v=>typeof v==='string'?{value:v,label:v}:v));
 n.value=value==null?'':String(value);n.onchange=()=>change(n.value);wrap.append(n);parent.append(wrap);return n;
}
function registerText(parent,label,value,change,{max=100,type='text',rows=0,list=[]}={}){
 const wrap=element('label',label),n=element(rows?'textarea':'input');if(rows)n.rows=rows;else n.type=type;
 n.maxLength=max;n.value=value??'';n.oninput=()=>change(n.value);
 if(list.length&&!rows){const dl=element('datalist');dl.id='register-moves-'+(++registerListSerial);for(const v of list)dl.append(new Option(v,v));n.setAttribute('list',dl.id);wrap.append(dl);}
 wrap.append(n);parent.append(wrap);return n;
}
let registerListSerial=0;
function registerNames(s,side){return side==='our'?s.record.events.preview.body.input.draft.members.map(m=>m.name):s.record.events.preview.body.input.rivals;}
function registerChoices(s,side,allowed=Array.from({length:6},(_,i)=>i+1)){
 const names=registerNames(s,side);return [{value:'',label:'Sin registrar'},...allowed.map(slot=>({value:String(slot),label:names[slot-1]}))];
}
function registerBool(parent,label,value,change){return registerSelect(parent,label,[{value:'',label:'Desconocido'},{value:'yes',label:'Sí'},{value:'no',label:'No'}],value==null?'':value?'yes':'no',v=>change(v===''?null:v==='yes'));}
function registerCompact(d){
 const x=registerClone(d);for(const t of x.turns)for(const side of ['our','opp'])t[side]=t[side].filter(a=>a?.slot);
 x.rivalBack=(x.rivalBack??[]).filter(Boolean);x.rivalObservations=(x.rivalObservations??[]).map(o=>({...o,moves:o.moves.filter(v=>v.trim())}));
 return x;
}
function registerDirty(s){return JSON.stringify(registerCompact(s.draft))!==s.clean;}
function registerStatus(s,message){
 for(const [root,state] of registerMounts)if(state===s&&root.isConnected){
  const n=root.querySelector('.register-status');if(n)n.textContent=message??(s.busy?'Guardando…':registerDirty(s)?'Cambios sin guardar · guardá el borrador antes de cerrar.':s.revision?'Revisión '+s.revision+' guardada · '+(s.finalized?'feedback inmutable':'borrador recuperable'):'Sin observaciones guardadas.');
 }
}
function registerChange(s,structural=false){if(structural)registerRenderAll(s);else registerStatus(s);}
function registerFromServer(s,data){
 s.revision=data.revision;s.draft=registerClone(data.draft);s.clean=JSON.stringify(registerCompact(s.draft));s.finalized=data.finalized;s.facts=data.facts;s.history=data.history;s.adherence=data.adherence;s.reason='';
 s.turnIndex=Math.min(s.turnIndex??0,Math.max(0,s.draft.turns.length-1));return s;
}
async function registerLoad(id){
 if(registerCache.has(id))return registerCache.get(id);
 if(!registerLoads.has(id))registerLoads.set(id,Promise.all([api('native/journal/detail',{id}),api('native/register/get',{id})]).then(([record,data])=>{
  const s=registerFromServer({id,record,busy:false,turnIndex:0},data);registerCache.set(id,s);return s;
 }).finally(()=>registerLoads.delete(id)));
 return registerLoads.get(id);
}
async function registerMount(root,id){
 if(!root)return;const token=String(Number(root.dataset.registerToken||0)+1);root.dataset.registerToken=token;
 root.replaceChildren(element('p','Recuperando Register de esta sesión…'));registerMounts.delete(root);
 try{
  const s=await registerLoad(id);if(root.dataset.registerToken!==token||!root.isConnected)return;
  registerMounts.set(root,s);registerRender(root,s);
 }catch(e){if(root.dataset.registerToken===token&&root.isConnected)root.textContent=e.message;}
}
function registerUnmount(root){if(!root)return;delete root.dataset.registerMode;root.dataset.registerToken=String(Number(root.dataset.registerToken||0)+1);registerMounts.delete(root);root.replaceChildren();}
function registerRenderAll(s){
 registerSyncFeedback(s);
 for(const [root,state] of registerMounts){if(!root.isConnected){registerMounts.delete(root);continue;}if(state===s)registerRender(root,s);}
}
function registerNewTurn(s){
 if(s.draft.turns.length>=30)return;
 const prev=s.draft.turns.at(-1),live=s.record.events.reveal.body;
 const t={turn:s.draft.turns.length+1,our:[],opp:[],field:registerField(),comment:''};
 if(!prev){t.our=s.draft.actualLead.map(registerActor);t.opp=live.reveal.map(registerActor);}
 // No automatic carry of field, HP, status or action; a switch target is
 // an observed candidate, not proof it remained active the following turn.
 s.draft.turns.push(t);s.turnIndex=s.draft.turns.length-1;registerChange(s,true);
}
function registerSelection(s,root){
 const d=s.draft,live=s.record.events.reveal.body,box=registerNode('div','register-selection');
 const name=slots=>slots.map(i=>registerNames(s,'our')[i-1]).join(' / ');
 box.append(element('p','Selección enviada a Live (no prueba ejecución): '+name(live.bring)+' · Lead '+name(live.lead)));
 const confirm=registerButton('Confirmar Bring y Lead usados',()=>{
  if(d.turns[0]?.our.some(a=>a?.slot&&!live.lead.includes(a.slot))&&!window.confirm('El T1 tiene actores distintos. ¿Cambiar la selección confirmada? Revisá los actores después.'))return;
  d.actualBring=[...live.bring];d.actualLead=[...live.lead];
  if(!d.turns.length)registerNewTurn(s);else{if(!d.turns[0].our.filter(Boolean).length)d.turns[0].our=d.actualLead.map(registerActor);registerChange(s,true);}
 });
 box.append(confirm,registerButton('Dejar selección sin confirmar',()=>{d.actualBring=[];d.actualLead=[];registerChange(s,true);}));
 box.append(element('p',d.actualBring.filter(Boolean).length===4&&d.actualLead.filter(Boolean).length===2?'Confirmado por el usuario: '+name(d.actualBring)+' · Lead '+name(d.actualLead):'Selección real todavía no confirmada.'));
 const manual=element('details');manual.dataset.registerDisclosure='selection';manual.append(element('summary','Editar Bring y Lead manualmente'));
 const controls=registerNode('div','fields');manual.append(controls);box.append(manual);
 for(const [key,label,count] of [['actualBring','Bring real',4],['actualLead','Lead real',2]]){
  for(let i=0;i<count;i++){
   registerSelect(controls,label+' '+(i+1),registerChoices(s,'our'),d[key][i],v=>{
    const values=Array.from({length:count},(_,j)=>d[key][j]??null);values[i]=v?Number(v):null;d[key]=values;registerChange(s,true);
   });
  }
 }
 const warning=(d.actualBring.filter(Boolean).length===4&&d.actualBring.every(x=>x!=null)&&[...d.actualBring].sort().join()!==[...live.bring].sort().join())||(d.actualLead.filter(Boolean).length===2&&[...d.actualLead].sort().join()!==[...live.lead].sort().join());
 if(warning)box.append(element('p','La selección confirmada difiere de Live. No atribuyas feedback al plan que no se ejecutó; dejá las etiquetas incompatibles sin evaluar.'));
 root.append(box);
}
function registerActorCard(s,t,side,index,root){
 const rows=t[side],a=rows[index],own=side==='our',names=registerNames(s,side),card=registerNode('article','register-actor');
 const allowed=own?(t.turn===1&&s.draft.actualLead.filter(Boolean).length===2?s.draft.actualLead:s.draft.actualBring.filter(Boolean).length===4?s.draft.actualBring:[1,2,3,4,5,6]):t.turn===1?s.record.events.reveal.body.reveal:[1,2,3,4,5,6];
 card.append(element('h4',(own?'Propio':'Rival')+' '+(index+1)+(a?.slot?' · '+names[a.slot-1]:'')));
 if(a?.slot&&typeof trialSprite==='function')card.append(trialSprite(names[a.slot-1],'register-actor-art'));
 registerSelect(card,'Pokémon activo',registerChoices(s,side,allowed),a?.slot,v=>{
  if(a&&Object.entries(a).some(([k,x])=>k!=='slot'&&x!==null&&x!==''&&x!=='unknown')&&!window.confirm('Cambiar el actor elimina las observaciones de este slot. ¿Continuar?')){registerRenderAll(s);return;}
  rows[index]=v?registerActor(Number(v)):null;registerChange(s,true);
 });
 if(!a?.slot){root.append(card);return;}
 const change=(k,v,structural=false)=>{a[k]=v;registerChange(s,structural);};
 registerSelect(card,'Acción observada',[{value:'unknown',label:'Sin registrar'},{value:'move',label:'Movimiento'},{value:'switch',label:'Cambio'},{value:'none',label:'No actuó'}],a.actionType,v=>{
  a.actionType=v;if(v!=='move'){a.move='';a.target='';a.targetRef=null;}if(v!=='switch')a.switchTo=null;if(v!=='none')a.noActionReason='unknown';registerChange(s,true);
 });
 let moves=[];
 if(own)moves=s.record.events.preview.body.input.draft.members[a.slot-1]?.moves??[];
 else if(nativeCatalogPayload?.sha256===s.record.events.preview.body.input.catalogSha256)moves=nativeKnowledge?.getOptions(names[a.slot-1])?.moves.map(m=>m.name)??[];
 if(a.actionType==='move'){
  registerText(card,'Movimiento ejecutado',a.move,v=>change('move',v),{list:moves});
  const targets=[{value:'',label:'Sin objetivo exacto registrado'}];
  for(const [which,prefix,label] of [['our','o','Propio'],['opp','r','Rival']]){
   const allowed=which==='our'&&s.draft.actualBring.filter(Boolean).length===4?s.draft.actualBring:[1,2,3,4,5,6];
   const n=registerNames(s,which);
   for(const slot of allowed)targets.push({value:prefix+slot,label:label+' · '+n[slot-1]});
  }
  registerSelect(card,'Objetivo por lado / slot',targets,a.targetRef,v=>change('targetRef',v||null));
  const note=element('details');note.dataset.registerDisclosure='target-'+t.turn+'-'+side+'-'+index;note.append(element('summary','Objetivo observado en texto (opcional)'));
  registerText(note,'Objetivo observado',a.target,v=>change('target',v));card.append(note);
 }
 if(a.actionType==='switch')registerSelect(card,'Entró',registerChoices(s,side,own&&s.draft.actualBring.filter(Boolean).length===4?s.draft.actualBring:[1,2,3,4,5,6]),a.switchTo,v=>change('switchTo',v?Number(v):null));
 if(a.actionType==='none')registerSelect(card,'Motivo',[{value:'unknown',label:'Desconocido'},...['ko','flinch','sleep','paralysis','freeze','other'].map(v=>({value:v,label:v}))],a.noActionReason,v=>change('noActionReason',v));
 const extra=element('details');extra.dataset.registerDisclosure='actor-'+t.turn+'-'+side+'-'+index;extra.append(element('summary','Detalles observados · intento, HP, estado, Mega, item'));
 registerText(extra,'Movimiento intentado (no implica ejecutado)',a.attemptedMove,v=>change('attemptedMove',v),{list:moves});
 registerText(extra,'HP observado',a.hp,v=>change('hp',v));registerText(extra,'Estado',a.status,v=>change('status',v));
 registerSelect(extra,'Orden observado',[{value:'',label:'Desconocido'},...Array.from({length:12},(_,i)=>String(i+1))],a.order,v=>change('order',v?Number(v):null));
 registerBool(extra,'Mega confirmada',a.mega,v=>{a.mega=v;if(v!==true)a.megaForm='';registerChange(s,true);});
 if(a.mega===true)registerText(extra,'Forma Mega observada',a.megaForm,v=>change('megaForm',v));
 registerBool(extra,'KO observado',a.fainted,v=>change('fainted',v));registerText(extra,'Habilidad observada',a.ability,v=>change('ability',v));registerText(extra,'Item observado',a.item,v=>change('item',v));registerBool(extra,'Item consumido',a.itemConsumed,v=>change('itemConsumed',v));
 card.append(extra);root.append(card);
}
function registerTurn(s,root){
 const t=s.draft.turns[s.turnIndex];if(!t)return;
 const bar=registerNode('div','register-turn-bar');
 for(const [i,turn] of s.draft.turns.entries()){const b=registerButton('T'+turn.turn,()=>{s.turnIndex=i;registerRenderAll(s);});b.setAttribute('aria-pressed',String(i===s.turnIndex));bar.append(b);}
 bar.append(registerButton('+ Turno',()=>registerNewTurn(s)));root.append(bar);
 if(s.turnIndex>0&&!t.our.filter(Boolean).length&&!t.opp.filter(Boolean).length){
  root.append(registerButton('Confirmar activos sugeridos del turno anterior',()=>{
   const prev=s.draft.turns[s.turnIndex-1];
   for(const side of ['our','opp'])t[side]=prev[side].filter(a=>a?.slot).flatMap(a=>a.actionType==='switch'&&a.switchTo?[registerActor(a.switchTo)]:a.fainted===true?[]:[registerActor(a.slot)]);
   registerChange(s,true);
  }));
 }
 const grid=registerNode('div','register-actors register-timeline-actors');
 for(const side of ['our','opp'])for(let i=0;i<2;i++)registerActorCard(s,t,side,i,grid);
 root.append(grid);
 const field=element('details');field.dataset.registerDisclosure='field-'+t.turn;field.append(element('summary','Campo observado al cierre del turno · opcional'));
 const controls=registerNode('div','fields');field.append(controls);
 for(const k of ['weather','terrain'])registerText(controls,k,t.field[k],v=>{t.field[k]=v;registerChange(s);});
 for(const k of registerFieldFlags)registerBool(controls,k,t.field[k],v=>{t.field[k]=v;registerChange(s);});
 registerText(field,'Comentario del turno',t.comment,v=>{t.comment=v;registerChange(s);},{max:1000,rows:2});root.append(field);
 if(s.turnIndex===s.draft.turns.length-1)root.append(registerButton('Quitar último turno',()=>{if(window.confirm('¿Quitar este turno del borrador?')){s.draft.turns.pop();s.turnIndex=Math.max(0,s.turnIndex-1);registerChange(s,true);}}));
}
function registerRivalObservations(root,s){
 const d=s.draft,live=s.record.events.reveal.body,details=element('details');
 details.className='register-rival-observations';details.dataset.registerDisclosure='rivals';details.append(element('summary','Rivales observados · reservas, moves, ability e item (sin timeline obligatorio)'));
 details.append(element('p','Lead revelado guardado: '+live.reveal.map(i=>registerNames(s,'opp')[i-1]).join(' + ')+'. Las reservas y movimientos se agregan solo si los observaste.'));
 const back=registerNode('div','fields');details.append(back);
 for(let i=0;i<2;i++)registerSelect(back,'Reserva rival observada '+(i+1),registerChoices(s,'opp',[1,2,3,4,5,6].filter(x=>!live.reveal.includes(x))),d.rivalBack[i],v=>{
  const rows=[d.rivalBack[0]??null,d.rivalBack[1]??null];rows[i]=v?Number(v):null;d.rivalBack=rows;registerChange(s,true);
 });
 const grid=registerNode('div','register-actors');
 for(const slot of [1,2,3,4,5,6]){
  const known=d.rivalObservations.find(o=>o.slot===slot),a=known??registerObs(slot);
  const card=registerNode('article','register-actor');card.append(element('h4',registerNames(s,'opp')[slot-1]));
  if(typeof trialSprite==='function')card.append(trialSprite(registerNames(s,'opp')[slot-1],'trial-bring-art'));
  if(!known){card.append(registerButton('Agregar observación',()=>{d.rivalObservations.push(a);registerChange(s,true);}));grid.append(card);continue;}
  const change=(k,v,structural=false)=>{a[k]=v;registerChange(s,structural);};
  const names=registerNames(s,'opp');const moves=nativeCatalogPayload?.sha256===s.record.events.preview.body.input.catalogSha256?nativeKnowledge?.getOptions(names[slot-1])?.moves.map(m=>m.name)??[]:[];
  for(let i=0;i<4;i++)registerText(card,'Move observado '+(i+1),a.moves[i]??'',v=>{const values=Array.from({length:4},(_,j)=>a.moves[j]??'');values[i]=v;change('moves',values);},{list:moves});
  registerText(card,'Ability observada',a.ability,v=>change('ability',v));registerText(card,'Item observado',a.item,v=>change('item',v));
  registerBool(card,'Mega confirmada',a.mega,v=>{a.mega=v;if(v!==true)a.megaForm='';registerChange(s,true);});
  if(a.mega===true)registerText(card,'Forma Mega observada',a.megaForm,v=>change('megaForm',v));
  registerText(card,'Notas de observación',a.notes,v=>change('notes',v),{max:500,rows:2});
  card.append(registerButton('Quitar observación',()=>{if(window.confirm('¿Quitar observación manual del borrador?')){d.rivalObservations=d.rivalObservations.filter(o=>o.slot!==slot);registerChange(s,true);}}));grid.append(card);
 }
 details.append(grid);root.append(details);
}
// I5b quick logger is a separate, compact projection of the SAME draft.
function registerOpenMode(root,s,mode){
 root.dataset.registerMode=mode;registerRender(root,s);
}
function registerQuickSlots(s,side){
 const d=s.draft,live=s.record.events.reveal.body,t=d.turns[0],rows=t?.[side]??[];
 const defaults=side==='our'?(d.actualLead.filter(Boolean).length===2?d.actualLead:live.lead):live.reveal;
 return [...new Set([...rows.filter(a=>a?.slot).map(a=>a.slot),...defaults])].slice(0,2);
}
function registerQuickEnsure(s,side,slot){
 if(!s.draft.turns.length)s.draft.turns.push({turn:1,our:[],opp:[],field:registerField(),comment:''});
 const rows=s.draft.turns[0][side];let a=rows.find(a=>a?.slot===slot);
 if(!a){a=registerActor(slot);rows.push(a);}
 return a;
}
function registerQuickAction(s,side,slot,kind){
 const a=registerQuickEnsure(s,side,slot);a.actionType=kind;
 if(kind!=='move'){a.move='';a.target='';a.targetRef=null;}
 if(kind!=='switch')a.switchTo=null;
 if(kind!=='none')a.noActionReason='unknown';
 return a;
}
function registerQuickTargetChoices(s,side){
 const t=s.draft.turns[0],choices=[{value:'',label:'Objetivo opcional'}];
 for(const [which,prefix,label] of [['opp','r','Rival'],['our','o','Propio']]){
  for(const slot of registerQuickSlots(s,which))choices.push({value:prefix+slot,label:label+' · '+registerNames(s,which)[slot-1]});
 }
 return choices;
}
function registerQuickActor(s,side,slot,root){
 const own=side==='our',t=s.draft.turns[0],a=t?.[side]?.find(x=>x?.slot===slot)??registerActor(slot);
 const name=registerNames(s,side)[slot-1],row=registerNode('article','register-quick-actor');
 row.dataset.side=side;row.dataset.slot=String(slot);
 if(typeof trialSprite==='function')row.append(trialSprite(a.mega===true&&a.megaForm?a.megaForm:name,'register-quick-art'));
 else row.append(element('span',''));
 const identity=registerNode('div','register-quick-identity');identity.append(element('strong',name));row.append(identity);
 const controls=registerNode('div','register-quick-controls');row.append(controls);
 const kind=registerSelect(controls,'Acción observada',[{value:'unknown',label:'Sin registrar'},{value:'move',label:'Move'},{value:'switch',label:'Switch'},{value:'none',label:'No actuó'}],a.actionType,v=>{registerQuickAction(s,side,slot,v);registerChange(s,true);});
 kind.setAttribute('aria-label','Acción observada');
 const snapshot=s.record.events.preview.body.input;
 const ownMoves=snapshot.draft.members[slot-1]?.moves??[];
 const info=nativeCatalogPayload?.sha256===snapshot.catalogSha256?nativeKnowledge?.getOptions(name):null;
 const moveOptions=info?.moves??[];
 if(a.actionType==='switch'){
  const allowed=(own&&s.draft.actualBring.filter(Boolean).length===4?s.draft.actualBring:own?snapshot.draft.members.map((_,i)=>i+1):[1,2,3,4,5,6]).filter(x=>!registerQuickSlots(s,side).includes(x));
  registerSelect(controls,'Entró',registerChoices(s,side,allowed),a.switchTo,v=>{registerQuickEnsure(s,side,slot).switchTo=v?Number(v):null;registerChange(s);});
 }else if(a.actionType==='none'){
  registerSelect(controls,'Motivo',[{value:'unknown',label:'Motivo opcional'},...['ko','flinch','sleep','paralysis','freeze','other'].map(v=>({value:v,label:v}))],a.noActionReason,v=>{registerQuickEnsure(s,side,slot).noActionReason=v;registerChange(s);});
 }else if(own){
  const names=[...new Set([...ownMoves,...(a.move?[a.move]:[])])].filter(Boolean);
  registerSelect(controls,'Movimiento ejecutado',[{value:'',label:'Move usado…'},...names.map(v=>({value:v,label:v}))],a.move,v=>{const x=registerQuickAction(s,side,slot,v?'move':'unknown');x.move=v;x.targetRef=null;x.target='';registerChange(s,true);});
 }else{
  const input=registerText(controls,'Movimiento ejecutado',a.move,v=>{
   const x=registerQuickAction(s,side,slot,v?'move':'unknown');
   if(x.move!==v){x.targetRef=null;x.target='';}
   x.move=v;kind.value=x.actionType;
   const targetControl=controls.querySelector('[data-quick-target]');
   if(targetControl){targetControl.value=x.targetRef??'';targetControl.disabled=x.actionType!=='move';}
   registerChange(s);
  },{list:moveOptions.map(m=>m.name)});
  input.placeholder='Move rival…';
 }
 const fixed={self:'Self',allAdjacentFoes:'Ambos rivales',allAdjacent:'Spread',all:'Campo',allySide:'Campo propio',foeSide:'Campo rival',allyTeam:'Equipo propio'};
 const target=moveOptions.find(m=>m.name===a.move)?.target;
 if(a.actionType==='switch'||a.actionType==='none')controls.append(registerNode('span','register-quick-target-static','—'));
 else if(fixed[target]&&!a.targetRef)controls.append(registerNode('span','register-quick-target-static',fixed[target]));
 else {
  const choices=registerQuickTargetChoices(s,side);
  if(a.targetRef&&!choices.some(x=>x.value===a.targetRef))choices.push({value:a.targetRef,label:a.targetRef+' · guardado'});
  const select=registerSelect(controls,'Objetivo por lado / slot',choices,a.targetRef,v=>{registerQuickEnsure(s,side,slot).targetRef=v||null;registerChange(s);});
  select.dataset.quickTarget='1';select.disabled=a.actionType!=='move';
 }
 root.append(row);
}
function registerQuick(root,s){
 const d=s.draft,live=s.record.events.reveal.body;
 root.replaceChildren();root.className='native-register register-quick';root.dataset.registerMode='quick';
 const header=registerNode('div','register-quick-head');
 const title=registerNode('div','register-quick-title');title.append(element('h3','Quick T1 · registro de acciones'),element('small','Solo tus acciones son necesarias; rival opcional.'));
 const status=registerNode('p','register-status');status.setAttribute('role','status');header.append(title,status);root.append(header);
 const selection=registerNode('div','register-quick-selection');
 const confirmed=d.actualBring.filter(Boolean).length===4&&d.actualLead.filter(Boolean).length===2;
 const matches=confirmed&&[...d.actualBring].sort().join()===[...live.bring].sort().join()&&[...d.actualLead].sort().join()===[...live.lead].sort().join();
 selection.append(element('small',confirmed?(matches?'Bring y Lead confirmados':'Selección real distinta de Live'):'Lead sugerido desde Live · sin confirmar'));
 if(!confirmed)selection.append(registerButton('Confirmar Bring y Lead usados',()=>{
  if(d.turns[0]?.our.some(a=>a?.slot&&!live.lead.includes(a.slot))){registerStatus(s,'El T1 registrado difiere de Live. Corregí en Full logger.');return;}
  d.actualBring=[...live.bring];d.actualLead=[...live.lead];registerChange(s,true);
 }));
 selection.append(registerButton('Editar selección',()=>registerOpenMode(root,s,'full')));
 root.append(selection);
 const grid=registerNode('div','register-quick-grid');
 for(const side of ['our','opp']){
  const block=registerNode('section','register-quick-side');
  block.dataset.side=side;block.append(registerNode('h4','register-quick-side-title',side==='our'?'Tus acciones':'Rival · opcional'));
  for(const slot of registerQuickSlots(s,side))registerQuickActor(s,side,slot,block);
  grid.append(block);
 }
 root.append(grid);
 const actions=registerNode('div','register-quick-actions');
 const progress=element('small');const complete=(d.turns[0]?.our??[]).filter(a=>a?.move||a?.switchTo||a?.actionType==='none').length;
 progress.textContent=complete+'/2 acciones propias registradas';
 const buttons=registerNode('div','register-quick-buttons');
 buttons.append(registerButton('Full logger',()=>registerOpenMode(root,s,'full')),registerButton('Save Turn 1',()=>registerSave(s)),registerButton('Log match →',async()=>{
  if(await registerSave(s)){showTrialView('log');const select=$('native-history');if(!Array.from(select.options).some(o=>o.value===s.id))select.append(new Option(s.record.events.preview.body.input.draft.name,s.id));select.value=s.id;$('native-review-session').click();}
 },'trial-primary'));
 actions.append(progress,buttons);root.append(actions);registerStatus(s);
 if(s.busy||s.finalized)for(const n of root.querySelectorAll('input,select,button'))if(n.textContent!=='Full logger')n.disabled=true;
}
function registerRender(root,s){
 if(root.id==='native-register-live'&&root.dataset.registerMode!=='full'&&!s.finalized){registerQuick(root,s);return;}
 root.dataset.registerMode='full';
 const d=s.draft,open=new Set([...root.querySelectorAll('details[open][data-register-disclosure]')].map(n=>n.dataset.registerDisclosure));root.replaceChildren();root.className='native-register';
 if(root.id==='native-register-live'&&!s.finalized)root.append(registerButton('← Quick T1',()=>registerOpenMode(root,s,'quick')));
 root.append(element('h3','Register · '+s.record.events.preview.body.input.draft.name),element('p','Quick T1 / Battle Timeline · registrá solo lo observado. El rival es opcional; los campos vacíos son desconocidos. Nunca se copian movimientos desde la recomendación.'));
 const status=registerNode('p','register-status');status.setAttribute('role','status');root.append(status);
 registerSelection(s,root);
 if(!d.turns.length)root.append(registerButton('Iniciar Quick T1',()=>registerNewTurn(s),'trial-primary'));
 else registerTurn(s,root);
 registerRivalObservations(root,s);
 const details=element('details');details.dataset.registerDisclosure='metadata';details.append(element('summary','Datos de partida · fecha, rank, MVP, arquetipo y comentarios'));
 const metadata=registerNode('div','fields');details.append(metadata);
 registerText(metadata,'Fecha',d.date,v=>{d.date=v;registerChange(s);},{type:'date'});
 registerText(metadata,'Rank',d.rank,v=>{d.rank=v;registerChange(s);});
 registerSelect(metadata,'Tipo de partida',['unknown','ranked','calibration'],d.matchType,v=>{d.matchType=v;registerChange(s);});
 registerSelect(metadata,'MVP',registerChoices(s,'our'),d.mvp,v=>{d.mvp=v?Number(v):null;registerChange(s);});
 registerText(metadata,'Arquetipo registrado',d.archetype,v=>{d.archetype=v;registerChange(s);});
 const causes=[{value:'',label:'Sin evaluar'},...['Recomendación','Matchup / equipo','Ejecución propia','Error propio','Error rival','Ejecución rival','RNG','AFK / timeout'].map(v=>({value:v,label:v}))];
 for(const [k,label] of [['outcomeCause','Causa principal'],['outcomeCause2','Causa secundaria']])registerSelect(metadata,label,causes,d[k],v=>{d[k]=v;registerChange(s);});
 registerText(details,'Comentario',d.comment,v=>{d.comment=v;registerChange(s);},{max:2000,rows:3});root.append(details);
 if(s.facts?.length){const facts=element('details');facts.append(element('summary','Observaciones rivales guardadas · '+s.facts.length));for(const x of s.facts)facts.append(element('p',(x.source==='manual'?'Manual':'T'+x.turn)+' · '+x.name+' · '+Object.entries(x).filter(([k])=>!['source','turn','slot','name'].includes(k)).map(([k,v])=>k+': '+v).join(' · ')));root.append(facts);}
 if(s.history?.length){const history=element('details');history.append(element('summary','Revisiones · '+s.history.length));for(const x of s.history)history.append(element('p','#'+x.revision+' · '+x.kind+' · '+x.availableAt+(x.reason?' · '+x.reason:'')));root.append(history);}
 if(s.adherence){const diag=element('details');diag.append(element('summary','Comparación T1 guardado vs planes · no modifica feedback'));
  for(const [key,v] of Object.entries(s.adherence)){diag.append(element('strong',key==='primary'?'Principal':'Alternativa'),element('p',v.matched+' coincidencias · '+v.mismatch+' discrepancias · '+v.unknown+' sin verificar'));for(const a of v.actions)diag.append(element('p',a.actor+' · '+a.status+' · '+a.reason));}
  root.append(diag);
 }
 if(s.finalized)registerText(root,'Motivo de corrección (obligatorio)',s.reason,v=>{s.reason=v;},{max:500});
 const actions=registerNode('div','register-actions');root.append(actions);
 actions.append(registerButton(s.finalized?'Guardar corrección':'Guardar borrador / Turno 1',()=>registerSave(s),'trial-primary'),registerButton('Recargar guardado',()=>registerReload(s)));
 if(!s.finalized&&trialShell?.view==='battle')actions.append(registerButton('Log match →',async()=>{if(await registerSave(s)){showTrialView('log');const select=$('native-history');if(!Array.from(select.options).some(o=>o.value===s.id))select.append(new Option(s.record.events.preview.body.input.draft.name,s.id));select.value=s.id;$('native-review-session').click();}}));
 for(const n of root.querySelectorAll('[data-register-disclosure]'))n.open=open.has(n.dataset.registerDisclosure);
 registerStatus(s);
 if(s.busy)for(const n of root.querySelectorAll('button,input,select,textarea'))n.disabled=true;
}
function registerPayloadFor(s){
 const draft=registerCompact(s.draft);
 for(const [key,n] of [['actualBring',4],['actualLead',2]]){
  if(draft[key].length&&draft[key].every(x=>x===null))draft[key]=[];
  if(draft[key].length&&(draft[key].length!==n||draft[key].some(x=>x===null)||new Set(draft[key]).size!==n))throw Error('Completá '+key+' o dejalo sin confirmar.');
 }
 return {expectedRevision:s.revision,draft};
}
async function registerSave(s){
 if(s.busy||nativeSaving){registerStatus(s,'Hay un guardado en curso.');return false;}
 s.busy=true;registerRenderAll(s);
 try{
  const payload={id:s.id,...registerPayloadFor(s)};
  if(s.finalized)payload.reason=s.reason;
  registerFromServer(s,await api('native/register/save',payload));s.busy=false;registerRenderAll(s);if(typeof refreshTrialLogAfterJournal==='function')refreshTrialLogAfterJournal();return true;
 }catch(e){s.busy=false;registerRenderAll(s);registerStatus(s,e.message+' · El borrador local se conserva.');return false;}
}
async function registerReload(s){
 if(s.busy||nativeSaving)return;
 if(registerDirty(s)&&!window.confirm('¿Descartar cambios sin guardar de esta sesión?'))return;
 s.busy=true;registerRenderAll(s);
 try{registerFromServer(s,await api('native/register/get',{id:s.id}));s.busy=false;registerRenderAll(s);}
 catch(e){s.busy=false;registerRenderAll(s);registerStatus(s,e.message);}
}
function registerUnbindFeedback(root){
 const binding=registerFeedbackBindings.get(root);if(!binding)return;binding.abort.abort();binding.save?.remove();registerFeedbackBindings.delete(root);
}
function registerSyncFeedback(s){
 for(const [root,b] of registerFeedbackBindings){
  if(!root.isConnected){registerUnbindFeedback(root);continue;}
  if(b.state!==s)continue;
  for(const [key,control] of Object.entries(b.controls)){control.value=s.draft.feedbackDraft[key]??'unknown';control.disabled=s.busy||s.finalized;}
  b.notes.value=s.draft.feedbackDraft.notes??'';b.notes.disabled=s.busy||s.finalized;b.save.disabled=s.busy||s.finalized;
 }
}
async function registerBindFeedback(root,id,controls,notes,before){
 registerUnbindFeedback(root);const abort=new AbortController(),b={id,controls,notes,abort,state:null,save:null};registerFeedbackBindings.set(root,b);
 for(const control of [...Object.values(controls),notes])control.disabled=true;
 try{
  const s=await registerLoad(id);if(registerFeedbackBindings.get(root)!==b||!root.isConnected)return;
  b.state=s;const save=registerButton('Guardar feedback como borrador',()=>registerSave(s));b.save=save;before.before(save);
  const update=(key,value)=>{s.draft.feedbackDraft[key]=value;registerStatus(s);for(const [other,x] of registerFeedbackBindings)if(other!==root&&x.state===s){if(key==='notes')x.notes.value=value;else x.controls[key].value=value;}};
  for(const [key,control] of Object.entries(controls))control.addEventListener('change',()=>update(key,control.value),{signal:abort.signal});
  notes.addEventListener('input',()=>update('notes',notes.value),{signal:abort.signal});registerSyncFeedback(s);
 }catch(e){if(registerFeedbackBindings.get(root)===b){registerUnbindFeedback(root);for(const control of [...Object.values(controls),notes])control.disabled=false;}}
}
async function registerFinalPayload(id,feedback){
 const s=await registerLoad(id);if(s.busy)throw Error('Esperá a que termine el guardado del Register.');
 const payload=registerPayloadFor(s),d=payload.draft,live=s.record.events.reveal.body;
 d.feedbackDraft={...Object.fromEntries(['selection','lead','turn','plan','adherence','result'].map(k=>[k,feedback[k]])),notes:feedback.notes??''};
 const diff=(a,b)=>a.length&&[...a].sort().join()!==[...b].sort().join(),bring=diff(d.actualBring,live.bring),lead=diff(d.actualLead,live.lead);
 if(bring&&feedback.selection!=='unknown'||(bring||lead)&&(feedback.lead!=='unknown'||feedback.turn!=='unknown'||!['own','unknown'].includes(feedback.plan)||feedback.adherence==='yes'))throw Error('La selección confirmada difiere de Live: dejá las etiquetas incompatibles sin evaluar.');
 s.busy=true;s.finalizing=true;registerRenderAll(s);return payload;
}
function registerReleaseFinal(id){const s=registerCache.get(id);if(s?.finalizing){s.finalizing=false;s.busy=false;registerRenderAll(s);}}
function registerCanLeave(id){const s=registerCache.get(id);return !s||!s.busy&&(!registerDirty(s)||window.confirm('Hay observaciones sin guardar. Permanecen en esta pestaña, pero no sobrevivirán al cierre. ¿Continuar?'));}
async function registerAfterFeedback(id){
 const s=registerCache.get(id);if(!s)return;
 s.finalized=true;if(nativeRecordedId===id){nativeFeedbackRecorded=true;syncNativeControls();}
 try{registerFromServer(s,await api('native/register/get',{id}));}catch(e){registerStatus(s,'Feedback guardado. Recargá Register para obtener la revisión final.');return;}
 registerReleaseFinal(id);registerRenderAll(s);
}
window.addEventListener('beforeunload',e=>{if([...registerCache.values()].some(registerDirty)){e.preventDefault();e.returnValue='';}});
