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
 top.append(element('p','Rolls (85–100): '+r.rolls.join(' / ')));root.append(top);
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
 $('damage-output').replaceChildren();
};
