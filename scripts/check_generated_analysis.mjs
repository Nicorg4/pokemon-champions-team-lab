// Run only a locally generated, SHA-verified bridge. Synthetic data: not a legal team.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { createKnowledge } from '../src/knowledge/knowledge.mjs';
import { createTeamAnalysis } from '../src/engine/team-analysis.mjs';

const path = process.argv[2];
assert.ok(path, 'Usage: node scripts/check_generated_analysis.mjs <generated bridge>');
assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), '3dd176a0405a6b38ffb71bb274fb465dc0ea74553bac2c9d8e5ae1a8debaa12f');
const { createCapabilityAnalyzer, createTeamModeAnalyzer } = await import(pathToFileURL(path).href);
const names = ['Fixture Setter','Fixture Striker','Fixture Slow','Fixture Room','Fixture Rain','Fixture Swift'];
const roster = names.map(name => ({name,id:name.toLowerCase().replaceAll(' ','-'),t1:'Water',t2:'None'}));
const baseStats = [[90,70,100,70,100,90],[85,150,80,70,80,130],[100,145,90,70,90,20],[100,70,95,80,95,35],[90,80,90,90,90,80],[80,150,80,80,80,100]];
const core = Object.fromEntries(roster.map((p,i)=>[p.name.toLowerCase(),{stats:baseStats[i],types:['Water'],abilities:[i===4?'Fixture Rain Ability':i===5?'Fixture Speed Ability':'Fixture Ability']} ]));
const moveCatalog = {
  Tailwind:{name:'Tailwind',type:'Flying',category:'status',power:0,tags:['tailwind']},
  'Trick Room':{name:'Trick Room',type:'Psychic',category:'status',power:0,tags:['trick-room']},
  Protect:{name:'Protect',type:'Normal',category:'status',power:0,tags:['protect']},
  'Fixture Attack':{name:'Fixture Attack',type:'Water',category:'physical',power:120,tags:[]},
  'Fixture Attack Two':{name:'Fixture Attack Two',type:'Water',category:'physical',power:90,tags:[]}
};
const abilities={'fixture ability':{tags:[]},'fixture rain ability':{tags:['rain-setter']},'fixture speed ability':{tags:['rain-speed']}};
const damageMoveMeta=({name})=>moveCatalog[name]||null;
const k=createKnowledge({roster,megaFallbacks:{},core,capabilities:{},learnsets:{},speciesAliases:{},ambiguousForms:new Set(),moveCatalog,items:{},abilities,itemAliases:{},abilityAliases:{},moveAliases:{},ownMoveMeta:{},damageMoveMeta,baseOverrides:{},previewNames:new Set(names),natureEffects:{Hardy:[null,null]}});
// Neutral type effect and grounded callback are deliberately synthetic ports.
const cap=createCapabilityAnalyzer({...k,damageMoveMeta},{eff:()=>1});
const analyze=createTeamAnalysis({buildCapabilityProfile:cap.buildCapabilityProfile,createModeAnalyzer:profileFor=>createTeamModeAnalyzer({profileFor,canonicalOpponentId:k.canonicalOpponentId,hydratedOwnMove:k.hydratedOwnMove,canonicalTypesForOwn:cap.canonicalTypesForOwn,damageGrounded:()=>true})});
const builds=names.map((name,i)=>({name,ability:core[name.toLowerCase()].abilities[0],nature:'Hardy',stats:'32 HP/32 Atk/2 Spe',moves:(i===0?['Tailwind','Protect']:i===3?['Trick Room','Protect']:['Fixture Attack','Fixture Attack Two']).map(name=>({name}))}));
const context={matchup:{speedPressure:5,threats:[],weather:''},opponentSpeed:{slow:0,fast:3}};
const first=analyze(builds,context);
const mode=(result,id)=>result.modes.modes.find(m=>m.id===id);
assert.equal(first.profiles.length,6);
assert.ok(first.profiles[0].profile.capabilities['tailwind-setter'].score>=60);
assert.ok(first.profiles[2].profile.capabilities['trick-room-abuser'].score>=58);
assert.ok(mode(first,'tailwind').eligible);
assert.ok(mode(first,'trick-room').eligible);
assert.ok(mode(first,'weather-rain').eligible);
const second=analyze(builds.map((m,i)=>i===0?{...m,moves:[{name:'Protect'}],tags:['new-tag'],capabilityProfile:first.profiles[0].profile}:m),context);
assert.equal(second.profiles[0].profile.capabilities['tailwind-setter'],undefined);
assert.ok(second.profiles[0].profile.legacyTags.includes('new-tag'));
assert.equal(mode(second,'tailwind').eligible,false);
assert.equal(mode(first,'tailwind').eligible,true);
const third=analyze(builds,{...context,matchup:{...context.matchup,threats:['Trick Room']}});
assert.ok(mode(third,'tailwind').score<mode(first,'tailwind').score);
console.log(JSON.stringify({status:'PASS',scope:'six synthetic builds; Tailwind, Trick Room, Rain, changed move, stale attachment and opponent context; no browser'}));
