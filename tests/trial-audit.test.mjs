import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {tacticalFixture} from './tactical-fixture.mjs';
import {auditDraft} from '../scripts/trial_audit.mjs';
test('preflight uses the exact pinned bytes and keeps input immutable',()=>{
 const {catalog,draft}=tacticalFixture(),raw=Buffer.from(JSON.stringify(catalog)),sha=createHash('sha256').update(raw).digest('hex'),before=JSON.stringify(draft);
 const r=auditDraft(raw,sha,draft);assert.equal(r.status,'PROJECTED_PASS');assert.equal(r.members.length,6);
 assert.ok(r.members.every(m=>Array.isArray(m.supported)&&Array.isArray(m.unsupported)));
 assert.equal(r.officialLegality,'unknown');assert.equal(r.learningActive,false);assert.equal(JSON.stringify(draft),before);
 assert.throws(()=>auditDraft(raw,'0'.repeat(64),draft),/fingerprint/);
});
test('preflight discloses incompatible builds and never invents a substitute',()=>{
 const {catalog,draft}=tacticalFixture(),raw=Buffer.from(JSON.stringify(catalog)),sha=createHash('sha256').update(raw).digest('hex');
 draft.members[0].moves[0]='Unknown move';
 const r=auditDraft(raw,sha,draft);assert.equal(r.status,'REVIEW_REQUIRED');assert.equal(r.members.length,0);assert.ok(r.unknown.length||r.errors.length);
 assert.equal(draft.members[0].moves[0],'Unknown move');
});
