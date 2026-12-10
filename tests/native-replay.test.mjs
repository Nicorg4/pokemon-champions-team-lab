import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createNativeCatalog} from '../src/knowledge/native-catalog.mjs';
import {createNativeDecision} from '../src/engine/native-decision.mjs';
import {replayNative} from '../scripts/replay_native.mjs';
import {tacticalFixture} from './tactical-fixture.mjs';

test('native replay checks full semantic preview and reveal, excludes cache metrics',()=>{
 const {catalog,draft}=tacticalFixture(),bytes=Buffer.from(JSON.stringify(catalog)),rivals=draft.members.map(m=>m.name);
 const d=createNativeDecision(createNativeCatalog(catalog),draft,rivals,{rivalDraft:draft,settings:{ownPlans:2,rivalPlans:2,groupPlans:3}});
 const input={catalogSha256:createHash('sha256').update(bytes).digest('hex'),draft,rivals,rivalDraft:draft};
 const preview=d.analyze();d.adapt([2,3]);const live=d.adapt([1,2]);
 const record=JSON.parse(JSON.stringify({format:'team-lab-native-analysis-v1',input,preview,live}));
 assert.equal(replayNative(bytes,record).status,'PASS');
 assert.equal(replayNative(bytes,{format:'team-lab-native-journal-v1',events:{preview:{body:{input,preview}},reveal:{body:live}}}).status,'PASS');
 assert.throws(()=>replayNative(Buffer.concat([bytes,Buffer.from(' ')]),record),/fingerprint/);
 record.preview.top.score+=1;
 assert.equal(replayNative(bytes,record).status,'FAIL');
});
