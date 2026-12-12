'use strict';
const speedNatures=['Adamant','Bashful','Bold','Brave','Calm','Careful','Docile','Gentle','Hardy','Hasty','Impish','Jolly','Lax','Lonely','Mild','Modest','Naive','Naughty','Quiet','Quirky','Rash','Relaxed','Sassy','Serious','Timid'];
const speedFields=[['base','Base Speed',100,1,255],['nature','Nature','Hardy',speedNatures],['points','Stat Points',32,0,32],['stage','Stage',0,-6,6],['modifiers','Factores explícitos','','text'],['priority','Prioridad efectiva',0,-7,7]];
const speedNode=(side,k)=>$('speed-'+side+'-'+k);
for(const side of ['own','opp'])for(const [k,label,value,min,max] of speedFields){
 const wrap=element('label',label),n=element(Array.isArray(min)?'select':'input');n.id='speed-'+side+'-'+k;
 if(Array.isArray(min))options(n,min);else if(min==='text'){n.placeholder='2,1.5,0.5';n.maxLength=160;}
 else{n.type='number';n.min=min;n.max=max;n.step=1;}
 n.value=side==='opp'&&k==='points'?16:value;wrap.append(n);$('speed-'+side).append(wrap);
}
function speedNumber(node){if(!/^-?\d+$/.test(node.value))throw Error('Ingresá un entero');return Number(node.value);}
function readSpeedSide(side){
 return {base:speedNumber(speedNode(side,'base')),nature:speedNode(side,'nature').value,points:speedNumber(speedNode(side,'points')),
  stage:speedNumber(speedNode(side,'stage')),modifiers:damageChain(speedNode(side,'modifiers').value),priority:speedNumber(speedNode(side,'priority'))};
}
function loadSpeedScenario(r){
 for(const [side,data] of [['own',r.own],['opp',r.opponent]])for(const [k,v] of Object.entries(data))
  speedNode(side,k).value=k==='modifiers'?v.map(n=>'f'+n).join(','):v;
 $('speed-budget').value=r.maxPoints;$('speed-tr').checked=false;$('speed-output').replaceChildren();
}
$('speed-tool').addEventListener('input',()=>{$('speed-output').replaceChildren();});
$('speed-tool').addEventListener('change',()=>{$('speed-output').replaceChildren();});
$('speed-run').onclick=async()=>{
 const button=$('speed-run'),root=$('speed-output');button.disabled=true;
 try{
  const m=await import('/src/domain/speed-benchmark.mjs'),r=m.speedBenchmark(readSpeedSide('own'),readSpeedSide('opp'),{trickRoom:$('speed-tr').checked,maxPoints:speedNumber($('speed-budget'))});
  const description={first:'Actúa primero',second:'Actúa después',tie:'Empate de Speed'}[r.current.order];
  root.replaceChildren(element('strong',description+' · '+r.current.effective+' vs '+r.opponent.effective+' Speed · '+r.current.reason));
  root.append(element('p',r.minimum?'SP que garantizan actuar primero: '+r.minimum.points+'–'+r.maximum.points:'Ninguna inversión garantiza actuar primero con este presupuesto.'));
  if(r.canSave!==null)root.append(element('p','SP que podrían liberarse: '+r.canSave));
  if(r.ties.length)root.append(element('p','Inversiones con empate: '+r.ties.map(x=>x.points).join(', ')));
  const details=element('details');details.append(element('summary','Todas las inversiones evaluadas'));
  for(const x of r.rows)details.append(element('p',x.points+' SP · '+x.effective+' Speed · '+x.order));
  root.append(details,element('p','No infiere Tailwind, Choice Scarf, parálisis, prioridad de habilidades, Quick Claw ni cambios de Speed durante el turno. Aplicá solo factores realmente resueltos.'));
 }catch(e){root.textContent=e.message;}finally{button.disabled=false;}
};
$('native-prepare-speed').onclick=()=>{
 const root=$('native-damage-status');
 try{
  const d=nativeDraft(),a=Number($('native-attacker').value),b=Number($('native-defender').value);
  if(a===b)throw Error('Elegí dos slots distintos');
  const r=nativeKnowledge.prepareSpeed({attacker:d.members[a],defender:d.members[b],attackerMega:$('native-atk-mega').checked,defenderMega:$('native-def-mega').checked});
  loadSpeedScenario(r);root.textContent='Speed cargada desde las builds; modificadores y prioridad en estado neutral. El presupuesto descuenta los SP de las otras cinco estadísticas.';
  if(typeof setTrialTool==='function'&&document.body.classList.contains('trial-shell'))setTrialTool('speed');
  $('speed-tool').scrollIntoView({block:'start'});
 }catch(e){root.textContent=e.message;}
};
