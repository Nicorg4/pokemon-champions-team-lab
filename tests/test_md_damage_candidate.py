"""Synthetic coverage, exact source boundaries and isolation of M11 validation sessions."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from md_damage_candidate import INSTALL,RULES,REVISION,transform,DamageCandidateSession
from md_catalog import VERSION
from md_local_app import validation_journal,public_audit
from session_store import Journal
from decision_snapshot import capture_input,complete_record

class DamageCandidateTests(unittest.TestCase):
    def test_typed_offense_and_official_type_item_activation(self):
        prefix=r'''const normalizePokemonName=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
        const mdId=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]/g,'');
        const OPPONENT_ABILITY_ALIASES={},ABILITY_KNOWLEDGE={},ITEM_KNOWLEDGE={Existing:{tags:['old']}},OPPONENT_ITEM_ALIASES={};
        const DAMAGE_TYPE_ITEMS={'Sharp Beak':'Flying','Existing':'Water','Unavailable':'Normal'};
        const mdItems=new Set(['sharpbeak','existing']);const itemKnowledge=x=>ITEM_KNOWLEDGE[x];
        const mdCandidateData={unsupported:{abilities:['Transistor',"Dragon's Maw",'Commander']}};const assert=x=>{if(!x)throw Error('invariant')};'''
        checks=r'''assert(mdOffenseModifier('Transistor','Electric').fixed===5325);assert(mdOffenseModifier("Dragon's Maw",'Dragon').fixed===6144);assert(mdOffenseModifier('Transistor','Dragon')===null);assert(mdOffenseModifier('Unknown','Electric')===null);assert(mdCandidateData.unsupported.abilities.join()==='Commander');assert(mdNewTypeItems.join()==='Sharp Beak');assert(ITEM_KNOWLEDGE.Existing.tags[0]==='old');assert(!ITEM_KNOWLEDGE.Unavailable);assert(OPPONENT_ITEM_ALIASES['sharp beak']==='Sharp Beak');'''
        subprocess.run(['node','--input-type=module','-e',prefix+INSTALL.replace('__RULES__',json.dumps(RULES))+checks],check=True,timeout=5)
    def test_transform_rejects_missing_and_duplicate_boundaries(self):
        anchor="  const moveType=damageMoveType(meta,attacker).type;\n  if(atkAbility!=='mold breaker'&&((["
        source='const GAME_KNOWLEDGE_VERSION='+json.dumps(VERSION)+';\n'+anchor
        with patch('md_damage_candidate.verify_bundle',return_value={}),patch('md_damage_candidate.patch_kernel',return_value=source):
            out=transform({},'unused');self.assertIn(json.dumps(REVISION),out);self.assertEqual(out.count('const mdBoost='),1)
        for bad in ('',source+anchor):
            with patch('md_damage_candidate.verify_bundle',return_value={}),patch('md_damage_candidate.patch_kernel',return_value=bad):
                with self.assertRaises(ValueError):transform({},'unused')
    def test_validation_only_and_separate_journal(self):
        with self.assertRaisesRegex(ValueError,'validation/replay only'):
            DamageCandidateSession(None,{},None,'x',[],'M-9','M-D',projection='unused',purpose='decision')
        with tempfile.TemporaryDirectory() as d:
            with Journal(Path(d)/'private'/'j.sqlite3') as journal:
                validation_journal(journal)
                preview={'rows':[]};record=complete_record(capture_input('preview',{'metadata':{'history':0,'knowledge':'legacy'},'effective':{'historyCount':0},'provenance':{}}),preview)
                journal.begin(record,preview,'M-D','decision')
                with self.assertRaisesRegex(ValueError,'separate M-D validation journal'):validation_journal(journal)
    def test_public_readiness_distinguishes_local_and_candidate(self):
        r=public_audit({'ready':True,'candidateReady':False,'team':{'private':'fixture'},'rules':{'errors':['duplicate']}})
        self.assertTrue(r['localReady']);self.assertFalse(r['ready']);self.assertNotIn('team',r);self.assertEqual(r['rules']['errors'],['duplicate'])

if __name__=='__main__':unittest.main()
