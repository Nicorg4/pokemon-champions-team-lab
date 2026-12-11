import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {opponentThreatCoverage,expandedThreatHypotheses,auditThreatPlans,searchThreatCandidate} from '../src/engine/native-threat-coverage.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';
function setup(){
 const {catalog,draft}=tacticalFixture(),sample=catalog.moves.find(m=>m.id==='protect');
 for(const id of ['reflect','lightscreen','wideguard','quickguard','ragepowder','followme','raindance','grassyterrain']){
  catalog.moves.push({...sample,id,name:id});for(const s of catalog.species)s.learnset.push(id);
 }
 const k=createNativeCatalog(catalog),names=draft.members.map(m=>m.name);return {k,draft,names};
}
test('possible control omitted by old profiles becomes explicit one-move stress, without dropping baseline',()=>{
 const {k,names}=setup(),coverage=opponentThreatCoverage(k,names),h=expandedThreatHypotheses(k,names,[1,2]);
 assert.ok(coverage.missing>0);assert.ok(h.added.length>0);assert.equal(h.added.length%6,0);
 assert.ok(h.added.length+h.baseline.length<=96);assert.ok(h.rows.some(r=>r.remaining.length<r.missing.length));
 assert.equal(h.probabilities,null);assert.ok(h.added.every(s=>s.pair.every(m=>m.moves.length===4)));
 for(const x of h.added){const a=x.assumptions[0];assert.equal(x.pair.find(m=>m.slot===a.slot).moves.filter(m=>m.id===a.addedMove).length,1);}
});
test('supplied builds are never expanded with possible moves; strict board bound',()=>{
 const {k,names,draft}=setup(),h=expandedThreatHypotheses(k,names,[1,2],{rivalDraft:draft});
 assert.equal(h.added.length,0);assert.equal(h.rows.reduce((n,r)=>n+r.missing.length,0),0);
 assert.throws(()=>expandedThreatHypotheses(k,names,[1,2],{maxBoards:6}),/Baseline exceeds/);
});
test('fixed plans compared on common stress hypotheses; no selection or input mutation',()=>{
 const {k,draft,names}=setup(),p=[{actor:'o1',kind:'damage',move:'hit',target:'r3'},{actor:'o2',kind:'damage',move:'hit',target:'r3'}];
 // Reveal slots 3/4, targets stable regardless of field position.
 const args=[k,draft,names,[3,4],{bring:[1,2,3,4],lead:[1,2],mega:null},[p]];
 const before=JSON.stringify([draft,names,p]),r=auditThreatPlans(...args,{maxBoards:24,responseCap:4});
 assert.ok(r.baseline.plans[0].branches>0);assert.ok(r.additional.plans[0].branches>0);assert.equal(r.rankingActive,false);
 assert.equal(JSON.stringify([draft,names,p]),before);
});

test('shadow candidate withholds complete variant families before selection',()=>{
 const {k,draft,names}=setup(),p=[{actor:'o1',kind:'damage',move:'hit',target:'r3'},{actor:'o2',kind:'damage',move:'hit',target:'r3'}];
 const selection={bring:[1,2,3,4],lead:[1,2],mega:null},before=JSON.stringify({draft,names,p,selection});
 const r=searchThreatCandidate(k,draft,names,[3,4],selection,p,{maxBoards:36,responseCap:4});
 assert.equal(r.status,'conditional-comparison');
 assert.equal(r.rankingActive,false);assert.equal(r.selectionUsedHoldout,false);
 assert.ok(r.partition.heldFamilies.length&&r.partition.fitFamilies.length);
 assert.ok(r.partition.heldFamilies.every(x=>!r.partition.fitFamilies.includes(x)));
 assert.equal(r.partition.held.length,6*r.partition.heldFamilies.length);
 assert.equal(r.partition.fit.length,6*r.partition.fitFamilies.length);
 assert.ok(r.groups.held.plans.every(p=>p.branches>0));
 assert.equal(JSON.stringify({draft,names,p,selection}),before);
 const known=searchThreatCandidate(k,draft,names,[3,4],selection,p,{rivalDraft:draft});
 assert.equal(known.status,'insufficient-variant-families');assert.equal(known.candidate,null);
});
