"""Test the exact memo probe with synthetic object identities and field epochs."""
import subprocess
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from probe_node_risk_cache import MEMO
from session_runtime import cache_adapter
from generate_forward_mechanics import RISK_PORTS


class SessionCacheTests(unittest.TestCase):
    def test_identity_scopes_and_audit_detects_same_object_mutation(self):
        # Synthetic calculation makes context/board/action mutation visible.
        fixture='''let context={field:1};const readOpeningContext=()=>context;
        const performance={now:()=>0};function uncachedEraseRisk(a,b){return (context?.field||0)+a.power+b[0].hp;}
        const assert=(x)=>{if(!x)throw Error('scope assertion failed')};'''
        checks='''const action={power:2},board=[{hp:3}];
        assert(rr24ActionEraseBeforeActRisk(action,board)===6);
        assert(rr24ActionEraseBeforeActRisk(action,board)===6);
        context={field:10};assert(rr24ActionEraseBeforeActRisk(action,board)===15);
        const board2=[{hp:4}];assert(rr24ActionEraseBeforeActRisk(action,board2)===16);
        const action2={power:5};assert(rr24ActionEraseBeforeActRisk(action2,board2)===19);
        assert(riskCacheMetrics.hits===1&&riskCacheMetrics.misses===4);
        context.field=20;let caught=false;try{rr24ActionEraseBeforeActRisk(action2,board2)}catch(e){caught=e.message==='Risk cache hit mismatch'}assert(caught);
        context=null;assert(rr24ActionEraseBeforeActRisk(action,board)===5);assert(rr24ActionEraseBeforeActRisk(action,board)===5);assert(riskCacheMetrics.bypassed===2);'''
        subprocess.run(['node','--input-type=module','-e',fixture+MEMO.replace('CACHE_AUDIT','true')+checks],check=True,timeout=5)
    def test_adapter_disables_cache_after_preview(self):
        # Exact extraction anchors only; does not need real generated catalogs.
        fake={'mechanics':'const {'+RISK_PORTS+'};\nfunction rr24ActionEraseBeforeActRisk(action,board=[]){return 0}\nfunction rr23ScenarioModeRisk(){}\nreturn {rr24ActionEraseBeforeActRisk,rr23ScenarioModeRisk,rr25JointTurnAdjustment};'}
        _,install,preview=cache_adapter(fake,'audit')
        self.assertIn('()=>window.runtimePreviewComplete?null:openingContext;',install)
        self.assertIn('window.runtimePreviewComplete=true',preview)
        with self.assertRaises(ValueError):cache_adapter(fake,'other')

if __name__=='__main__':unittest.main()
