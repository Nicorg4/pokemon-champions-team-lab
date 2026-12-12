import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBuildStats } from '../src/knowledge/build-stats.mjs';
import { createBuildAudit, vStatRead } from '../src/knowledge/build-audit.mjs';
const normalize = x => String(x || '').toLowerCase();
const base = {HP:100,Atk:100,Def:100,SpA:100,SpD:100,Spe:100};
const species = name => ['sample','mega sample'].includes(normalize(name)) ? {stats:[50,50,50,50,50,50],abilities:['Test Ability']} : null;
const build = {name:'Sample',nature:'Hardy',stats:'32 HP / 32 Atk / 2 Spe',ability:'Test Ability',item:'Test Item',moves:['A','B','C','D'].map(name=>({name}))};
const audit = createBuildAudit({baseSpeciesNameForMember:m=>m.name,inferMegaFormForMember:()=>'',speciesKnowledgeFor:species,CHAMPIONS_PREVIEW_NAMES:new Set(['Sample']),findPokemonByName:name=>({name}),normalizePokemonName:normalize,abilityKnowledge:()=>({}),NATURE_EFFECTS:{Hardy:[null,null]},canonicalItemName:()=>true,isMegaStone:()=>false,itemKnowledge:()=>null,legalMovesForSpecies:()=>({moves:['A','B','C','D']}),canonicalOrRawMoveName:x=>x,vMoveCoverage:()=>({level:'full'}),moveKnowledge:()=>({category:'physical'})});
test('own stats preserve override, exact form input and missing data',()=>{
  const calc=createBuildStats({normalize,species,baseOverrides:{sample:base}});
  assert.equal(calc(build).HP,207);
  assert.equal(calc(build,'Mega Sample').HP,157);
  assert.equal(calc(build,'Unknown'),null);
});
test('stat validation detects duplicates, per-stat and total limits',()=>{
  assert.deepEqual(vStatRead(build.stats),{points:{HP:32,Atk:32,Spe:2},total:66,errors:[]});
  assert.equal(vStatRead('1 HP/2 HP').total,3);
  assert.deepEqual(vStatRead('1 HP/2 HP').errors,['Repeated stat: HP']);
  assert.deepEqual(vStatRead('99 HP').errors,['HP: maximum 32 points','Maximum 66 total stat points']);
  assert.equal(vStatRead('bad').errors.length,1);
});
test('build audit distinguishes errors from incomplete learnset coverage',()=>{
  assert.equal(audit.vBuildAudit(build).ready,true);
  assert.equal(audit.vBuildAudit({...build,stats:'99 HP'}).ready,false);
  const r=audit.vBuildAudit({...build,moves:[{name:'Outside'}]});
  assert.equal(r.ready,true);
  assert.ok(r.issues.some(i=>i.severity==='warning'&&i.text.includes('learnset')));
});
test('team readiness preserves legacy duplicate-item warning and six-slot requirement',()=>{
  const team={members:Array.from({length:6},(_,i)=>({...build,nickname:'Slot '+i}))};
  const r=audit.vTeamAudit(team);
  assert.equal(r.ready,true);
  assert.equal(r.issues.length,5);
  assert.ok(r.issues.every(i=>i.severity==='warning'));
  assert.equal(audit.vTeamAudit({members:team.members.slice(0,5)}).ready,false);
});
