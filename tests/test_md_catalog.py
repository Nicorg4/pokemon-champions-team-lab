"""Public synthetic checks; actual pinned data and trusted kernel remain local."""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from md_catalog import HASHES, INSTALL_DATA, OFFICIAL_ADDITIONS, read_projection, compile_data
from md_candidate import MDCandidateSession


class MDCatalogTests(unittest.TestCase):
    def test_modified_projection_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d)/next(iter(HASHES))).write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError,'Unrecognized M-D projection'):read_projection(d)

    def test_reference_and_purpose_gates(self):
        with patch('md_catalog.verify_bundle',return_value={'referenceSha256':'other'}):
            with self.assertRaisesRegex(ValueError,'exact GK-01'):compile_data({},'unused')
        for purpose,regulation in [('decision','M-D'),('validation','M-C')]:
            with self.assertRaisesRegex(ValueError,'validation/replay only'):
                MDCandidateSession(None,{},None,'x',[], 'M-9',regulation,projection='unused',purpose=purpose)

    def test_official_addition_count(self):
        pairs={(move,species) for move,names in OFFICIAL_ADDITIONS.items() for species in names}
        self.assertEqual(len(pairs),34)

    def test_identity_and_coverage_rules_are_separate(self):
        prefix=r'''const mdId=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
        const map={A:{num:1,sourceId:'a',secondaryPresent:true},B:{num:1,sourceId:'b',secondaryPresent:true},M:{num:1,sourceId:'mega',secondaryPresent:true,battleOnly:true},C:{num:2,sourceId:'c',secondaryPresent:false}};
        const mdIdentity=n=>map[n];const mdItems=new Set(['stone','berry']);const mdMegaStoneNames=new Set(['stone']);const mdCandidateData={mega:{mega:{base:'a',item:'Stone'}},unsupported:{abilities:['Unmodeled'],moves:['Conditional'],items:[]}};
        const assert=x=>{if(!x)throw Error('rule invariant')};'''
        rules=INSTALL_DATA[INSTALL_DATA.index('function mdRules('):]
        checks=r'''assert(!mdRules([{name:'A'},{name:'B'}]).rulesReady);
        assert(!mdRules([{name:'M'}]).rulesReady);
        assert(!mdRules([{name:'A',item:'Missing'}]).rulesReady);
        assert(!mdRules([{name:'B',item:'Stone',megaForm:'M'}]).rulesReady);
        assert(!mdRules([{name:'A',item:'Stone'}]).rulesReady);
        assert(mdRules([{name:'A',item:'Stone',megaForm:'M'}]).rulesReady);
        const c=mdRules([{name:'C',ability:'Unmodeled',moves:['Conditional']}]);assert(c.rulesReady&&c.unknown.length===1&&c.coverage.length===2&&c.officialLegality==='unknown');
        const u=mdRules([{name:'Unknown',item:'Stone',megaForm:'M'}]);assert(u.rulesReady&&u.unknown.length===2);'''
        subprocess.run(['node','--input-type=module','-e',prefix+rules+checks],check=True,timeout=5)

if __name__=='__main__':unittest.main()
