'use strict';
// This tool only loads same-origin source modules. No private catalog or worker.
const damageTypeList=['Normal','Fire','Water','Electric','Grass','Ice','Fighting','Poison','Ground','Flying','Psychic','Bug','Rock','Ghost','Dragon','Dark','Steel','Fairy'];
const damageFields=[
 ['power','Potencia',80,1,1000],['attack','Atk / SpA',123,1,65535],['defense','Def / SpD',111,1,65535],
 ['maxHP','HP máximo rival',180,1,65535],['currentHP','HP actual rival',180,1,65535],
 ['category','Categoría','physical',['physical','special']],['moveType','Tipo efectivo','Water',damageTypeList],
 ['attacker1','Tipo atacante 1','Normal',damageTypeList],['attacker2','Tipo atacante 2','',['',...damageTypeList]],
 ['defender1','Tipo defensor 1','Normal',damageTypeList],['defender2','Tipo defensor 2','',['',...damageTypeList]],
 ['attackStage','Stage ofensivo',0,-6,6],['defenseStage','Stage defensivo',0,-6,6],
 ['spreadTargets','Objetivos alcanzados',1,1,3],['weather','Clima','neutral',['neutral','sun','rain']]
];
const damageMods=[['attackModifiers','Factores de ataque'],['defenseModifiers','Factores de defensa'],['powerModifiers','Factores de potencia'],['finalModifiers','Factores finales']];
const damageFlags=[['critical','Golpe crítico'],['ignoreAttackStage','Ignorar stage ofensivo (resuelto)'],['ignoreDefenseStage','Ignorar stage defensivo (resuelto)'],['burnPenalty','Penalización física de burn'],['abilityImmune','Inmunidad adicional resuelta'],['adaptability','Adaptability activo']];
const damageNode=id=>$('damage-'+id);
let damageBuildContext=null;
function buildDamageForm(){
 for(const [id,title,value,min,max] of damageFields){
  const label=element('label',title),input=element(Array.isArray(min)?'select':'input');input.id='damage-'+id;
  if(Array.isArray(min))options(input,min.map(x=>({value:x,label:x||'—'})));else{input.type='number';input.min=min;input.max=max;input.step=1;input.required=true;}
  input.value=value;label.append(input);$('damage-inputs').append(label);
 }
 for(const [id,title] of damageMods){const label=element('label',title),input=element('input');input.id='damage-'+id;input.placeholder='1.5,0.5';input.maxLength=160;label.append(input);$('damage-modifiers').append(label);}
 for(const [id,title] of damageFlags){const label=element('label'),input=element('input');input.type='checkbox';input.id='damage-'+id;label.append(input,element('span',title));$('damage-flags').append(label);}
}
function damageChain(raw){
 if(!raw.trim())return [];
 return raw.split(',').map(s=>{
  const t=s.trim();if(/^f\d+$/.test(t)){const n=Number(t.slice(1));if(n>=1&&n<=65535)return n;}
  if(/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(t)){const n=Math.round(Number(t)*4096);if(n>=1&&n<=65535)return n;}
  throw Error('Modificador inválido: '+t);
 });
}
function readDamageForm(){
 const value=id=>damageNode(id).value,integer=id=>{const v=value(id);if(!/^-?\d+$/.test(v))throw Error('Ingresá un entero para '+id);return Number(v);};
 const input=Object.fromEntries(['power','attack','defense','maxHP','currentHP','attackStage','defenseStage','spreadTargets'].map(id=>[id,integer(id)]));
 for(const id of ['category','moveType','weather'])input[id]=value(id);
 input.attackerTypes=[value('attacker1'),value('attacker2')].filter(Boolean);
 input.defenderTypes=[value('defender1'),value('defender2')].filter(Boolean);
 for(const [id] of damageMods)input[id]=damageChain(value(id));
 for(const [id] of damageFlags)input[id]=damageNode(id).checked;
 return input;
}
function renderDamage(r){
 const root=$('damage-output');root.replaceChildren();
 const top=element('div');top.className='top';top.append(element('strong',r.min+'–'+r.max+' HP · '+r.percent.min.toFixed(1)+'–'+r.percent.max.toFixed(1)+'% del HP máximo'),element('p',r.immune?'Inmunidad resuelta.':r.survivesGuaranteed?'Sobrevive garantizado al golpe bajo estos supuestos.':'El golpe puede causar KO.'));
 for(const k of r.ko)top.append(element('p','KO en hasta '+k.hits+' golpe(s) acertado(s): '+(k.probability*100).toFixed(2)+'%'));
 const range=element('div');range.className='damage-range';range.setAttribute('role','img');range.setAttribute('aria-label','Rango de daño: '+r.percent.min.toFixed(1)+' a '+r.percent.max.toFixed(1)+' por ciento de HP máximo; el rango visual se limita a 100%.');
 for(const [label,value] of [['Daño mínimo',r.percent.min],['Daño máximo',r.percent.max]]){const row=element('div');row.className='damage-range-row';const bar=element('progress');bar.max=100;bar.value=Math.max(0,Math.min(100,value));bar.setAttribute('aria-label',label+' '+value.toFixed(1)+'%');row.append(element('span',label),bar,element('strong',value.toFixed(1)+'%'));range.append(row);}
 top.append(range,element('p','Rolls (85–100): '+r.rolls.join(' / ')));root.append(top);
 const details=element('details');details.append(element('summary','Desglose de cálculo'));
 for(const [k,v] of Object.entries(r.trace))details.append(element('p',k+': '+v));
 details.append(element('p','Sin precisión, curación, Sash, multihit, cambios de estado ni habilidades inferidas. KO acumulado supone golpes acertados independientes con el mismo estado. '+r.revision));
 root.append(details);
}
buildDamageForm();
$('damage-calculate').onclick=async()=>{
 const button=$('damage-calculate');button.disabled=true;
 try{const module=await import('/src/domain/resolved-damage.mjs');renderDamage(module.calculateResolvedDamage(readDamageForm()));}
 catch(e){$('damage-output').textContent=e.message;}finally{button.disabled=false;}
};
$('damage-reset').onclick=()=>{
 for(const [id,,value] of damageFields)damageNode(id).value=value;
 for(const [id] of damageMods)damageNode(id).value='';
 for(const [id] of damageFlags)damageNode(id).checked=false;
 $('damage-output').replaceChildren();$('benchmark-output').replaceChildren();damageBuildContext=null;$('damage-context').textContent='';
};

const benchmarkFields=[
 ['kind','Objetivo','offense',['offense','bulk']],['nature','Naturaleza','Hardy',['Adamant','Bashful','Bold','Brave','Calm','Careful','Docile','Gentle','Hardy','Hasty','Impish','Jolly','Lax','Lonely','Mild','Modest','Naive','Naughty','Quiet','Quirky','Rash','Relaxed','Sassy','Serious','Timid']],
 ['hits','Golpes acertados',1,1,3],['targetPercent','Probabilidad objetivo (%)',100,0,100],
 ['attackBase','Base Atk / SpA',100,1,255],['maxPoints','Máximo SP ofensivos',32,0,32],
 ['hpBase','Base HP',100,1,255],['defenseBase','Base Def / SpD',100,1,255],
 ['budget','SP disponibles para HP + defensa',32,0,66],['chip','HP ya perdidos',0,0,65534]
];
for(const [id,title,value,min,max] of benchmarkFields){
 const label=element('label',title),input=element(Array.isArray(min)?'select':'input');input.id='benchmark-'+id;
 if(Array.isArray(min))options(input,min.map(x=>({value:x,label:x==='offense'?'Ofensivo · KO':x==='bulk'?'Defensivo · supervivencia':x})));else{input.type='number';input.min=min;input.max=max;input.step=1;input.required=true;}
 input.value=value;label.append(input);$('benchmark-inputs').append(label);
}
function updateBenchFields(){
 const bulk=$('benchmark-kind').value==='bulk';
 for(const id of ['attackBase','maxPoints'])$('benchmark-'+id).parentElement.hidden=bulk;
 for(const id of ['hpBase','defenseBase','budget','chip'])$('benchmark-'+id).parentElement.hidden=!bulk;
 $('benchmark-output').replaceChildren();
 if(damageBuildContext)$('benchmark-nature').value=bulk?damageBuildContext.defenderNature:damageBuildContext.attackerNature;
}
$('benchmark-kind').onchange=updateBenchFields;updateBenchFields();
function renderBenchmark(result){
 const root=$('benchmark-output');root.replaceChildren();
 const format=r=>result.kind==='offense'?r.points+' SP · '+result.stat+' '+r.attack+' · KO '+r.probability.toFixed(2)+'%':r.hpPoints+' HP + '+r.defensePoints+' '+result.stat+' SP ('+r.total+' total) · supervivencia '+r.probability.toFixed(2)+'% · '+r.currentHP+'/'+r.maxHP+' HP · '+result.stat+' '+r.defense;
 root.append(element('p',result.evaluated+' combinaciones evaluadas.'));
 if(!result.minimum){
  root.append(element('strong','No hay inversión que alcance el objetivo bajo estas condiciones.'));
  if(result.bestAvailable)root.append(element('p','Mejor disponible: '+format(result.bestAvailable)));
  return;
 }
 const top=element('div');top.className='top';top.append(element('strong','Inversión mínima'),element('p',format(result.minimum)),element('p','Daño: '+result.minimum.min+'–'+result.minimum.max+' HP'));root.append(top);
 if(result.kind==='bulk'&&result.frontier.length>1){
  root.append(element('h3','Alternativas no dominadas'));
  for(const row of result.frontier)root.append(element('p',format(row)));
 }
}
$('benchmark-run').onclick=async()=>{
 const button=$('benchmark-run');button.disabled=true;
 try{
  const module=await import('/src/domain/damage-benchmarks.mjs'),read=id=>$('benchmark-'+id).value,num=id=>{const x=read(id);if(!/^\d+$/.test(x))throw Error('Ingresá un entero para '+id);return Number(x);};
  const common={nature:read('nature'),hits:num('hits'),targetPercent:num('targetPercent')},input=readDamageForm();
  renderBenchmark(read('kind')==='offense'?module.offenseBenchmark(input,{...common,attackBase:num('attackBase'),maxPoints:num('maxPoints')}):module.bulkBenchmark(input,{...common,hpBase:num('hpBase'),defenseBase:num('defenseBase'),budget:num('budget'),chip:num('chip')}));
 }catch(e){$('benchmark-output').textContent=e.message;}finally{button.disabled=false;}
};

function loadBuildDamageContext(r){
 damageBuildContext=r;
 const physical=r.input.category==='physical';
 $('benchmark-attackBase').value=r.attackerBase[physical?'Atk':'SpA'];
 $('benchmark-hpBase').value=r.defenderBase.HP;
 $('benchmark-defenseBase').value=r.defenderBase[physical?'Def':'SpD'];
 $('benchmark-maxPoints').value=r.offensiveBudget;
 $('benchmark-budget').value=r.bulkBudget;
 $('benchmark-chip').value=0;
 updateBenchFields();
 $('damage-context').textContent='Snapshot de builds · '+r.move+' · SP disponibles: ofensivos '+r.offensiveBudget+', HP + defensa '+r.bulkBudget+'. Modificadores neutrales; revisá efectos antes de calcular.';
}
function invalidateDamageFromEdit(){
 $('damage-output').replaceChildren();$('benchmark-output').replaceChildren();
 if(damageBuildContext){damageBuildContext=null;$('damage-context').textContent='Escenario editado manualmente. Revisá las bases, nature y presupuestos del benchmark; ya no se sincronizan con las builds.';}
}
for(const id of ['damage-inputs','damage-modifiers','damage-flags']){
 $(id).addEventListener('input',invalidateDamageFromEdit);
 $(id).addEventListener('change',invalidateDamageFromEdit);
}
$('benchmark-inputs').addEventListener('input',()=>$('benchmark-output').replaceChildren());
$('benchmark-inputs').addEventListener('change',()=>$('benchmark-output').replaceChildren());
