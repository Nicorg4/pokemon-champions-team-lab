"""The narrower cache scope expires on every withField return, including errors."""
import subprocess
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from probe_scoped_risk_cache import SCOPED_FIELD,SCOPE_READER,adapter
from generate_forward_mechanics import RISK_PORTS

class ScopedCacheTests(unittest.TestCase):
    def test_reentry_nested_scope_exception_and_reveal_boundary(self):
        code='let openingContext=null;const window={};const readScope='+SCOPE_READER+';'+SCOPED_FIELD+'''
        const assert=x=>{if(!x)throw Error('scope assertion failed')};const field={terrain:'Psychic'};let first;
        assert(readScope()===null);
        withField(field,()=>{first=readScope();assert(first&&first.field===field);
          withField(field,()=>{assert(readScope()!==first);});assert(readScope()===first);
          const before=openingContext;openingContext={terrain:'Grassy'};assert(readScope()===null);openingContext=before;
          try{withField(field,()=>{throw Error('fixture')})}catch(e){assert(e.message==='fixture')};assert(readScope()===first);
        });assert(readScope()===null&&openingContext===null);
        withField(field,()=>{assert(readScope()!==first);window.runtimePreviewComplete=true;assert(readScope()===null)});
        assert(readScope()===null&&openingContext===null);'''
        subprocess.run(['node','--input-type=module','-e',code],check=True,timeout=5)
    def test_exact_adapter_anchors(self):
        fake={'mechanics':'const {'+RISK_PORTS+'};\nfunction rr24ActionEraseBeforeActRisk(action,board=[]){return 0}\nfunction rr23ScenarioModeRisk(){}\nreturn {rr24ActionEraseBeforeActRisk,rr23ScenarioModeRisk,rr25JointTurnAdjustment};'}
        _,install,preview,setup=adapter(fake,True)
        self.assertIn(SCOPE_READER,install);self.assertIn(SCOPED_FIELD,setup);self.assertIn('window.runtimePreviewComplete=true',preview)

if __name__=='__main__':unittest.main()
