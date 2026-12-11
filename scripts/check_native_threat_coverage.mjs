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
