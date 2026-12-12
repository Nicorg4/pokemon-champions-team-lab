// Authored source fixture, no personal data and no retroactive changes to preview.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {opponentThreatCoverage,auditThreatPlans,searchThreatCandidate} from '../src/engine/native-threat-coverage.mjs';
const [catalog,record]=process.argv.slice(2),k=createNativeCatalog(JSON.parse(readFileSync(catalog,'utf8'))),r=JSON.parse(readFileSync(record,'utf8')).events;
const input=r.preview.body.input,live=r.reveal.body,plans=[live.read.best?.plan,live.read.alternative?.plan].filter(Boolean);
assert.ok(plans.length);
const report=opponentThreatCoverage(k,input.rivals,{rivalDraft:input.rivalDraft});
const result=auditThreatPlans(k,input.draft,input.rivals,live.reveal,{bring:live.bring,lead:live.lead,mega:live.mega},plans,{rivalDraft:input.rivalDraft,responseCap:8});
assert.ok(result.baseline.covered>0);
const summary=g=>({hypotheses:g.hypotheses,covered:g.covered,responseCoverage:g.responseCoverage,plans:g.plans.map(({index,worst,mean,branches,unsupported,modes})=>({index,worst,mean,branches,unsupported,modes}))});
console.log(JSON.stringify({status:'PASS',scope:result.scope,missingAcrossPreview:report.missing,missingInReveal:result.rows.reduce((n,x)=>n+x.missing.length,0),remaining:result.rows.reduce((n,x)=>n+x.remaining.length,0),baseline:summary(result.baseline),additional:summary(result.additional),rankingActive:false,competitiveSuperiorityVerified:false}));

const shadow=searchThreatCandidate(k,input.draft,input.rivals,live.reveal,{bring:live.bring,lead:live.lead,mega:live.mega},plans[0],{rivalDraft:input.rivalDraft,responseCap:8});
assert.equal(shadow.rankingActive,false);assert.equal(shadow.selectionUsedHoldout,false);
console.log(JSON.stringify({status:'PASS',scope:shadow.scope,comparison:shadow.status,verdict:shadow.verdict,deltas:shadow.deltas,samePlan:shadow.samePlan,searchBranches:shadow.searchBranches,continuation:shadow.continuation&&{cases:shadow.continuation.cases.length,branches:shadow.continuation.branches,deltas:shadow.continuation.cases.map(c=>c.delta),selectionUsed:false},fitFamilies:shadow.partition?.fitFamilies.length,heldFamilies:shadow.partition?.heldFamilies.length,groups:shadow.groups&&Object.fromEntries(Object.entries(shadow.groups).map(([k,v])=>[k,summary(v)])),rankingActive:false,competitiveSuperiorityVerified:false}));

const selection={bring:live.bring,lead:live.lead,mega:live.mega};
const mixed=auditThreatPlans(k,input.draft,input.rivals,live.reveal,selection,plans,{rivalDraft:input.rivalDraft,responseCap:8,variantMode:'mixed'});
assert.equal(mixed.baseline.hypotheses,result.baseline.hypotheses);assert.ok(mixed.baseline.covered>0);
const axes=Object.fromEntries(['control','offense','ability','item'].map(axis=>[axis,mixed.rows.reduce((a,r)=>{const x=r.axes[axis];a.missing+=x.missing.length;a.remaining+=x.remaining.length;a.families+=x.addedFamilies;return a;},{missing:0,remaining:0,families:0})]));
console.log(JSON.stringify({status:'PASS',scope:mixed.scope,variantMode:'mixed',entryFeasibility:mixed.entryFeasibility,axes,baseline:summary(mixed.baseline),additional:summary(mixed.additional),rankingActive:false,competitiveSuperiorityVerified:false}));
const ms=searchThreatCandidate(k,input.draft,input.rivals,live.reveal,selection,plans[0],{rivalDraft:input.rivalDraft,responseCap:8,variantMode:'mixed'});
assert.equal(ms.automaticPromotion,false);assert.equal(ms.selectionUsedHoldout,false);
console.log(JSON.stringify({status:'PASS',scope:ms.scope,variantMode:ms.variantMode,comparison:ms.status,verdict:ms.verdict,proposal:ms.proposal,deltas:ms.deltas,samePlan:ms.samePlan,searchBranches:ms.searchBranches,continuation:ms.continuation&&{cases:ms.continuation.cases.length,branches:ms.continuation.branches,deltas:ms.continuation.cases.map(c=>c.delta),selectionUsed:false},fitFamilies:ms.partition?.fitFamilies.length,heldFamilies:ms.partition?.heldFamilies.length,groups:ms.groups&&Object.fromEntries(Object.entries(ms.groups).map(([k,v])=>[k,summary(v)])),rankingActive:false,competitiveSuperiorityVerified:false}));
