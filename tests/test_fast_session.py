"""Ensure combined candidate metrics fail closed before serializing a decision."""
import subprocess
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from fast_session_runtime import guarded_install

class FastSessionTests(unittest.TestCase):
    def test_normalization_accounting_guard(self):
        for audit in (True,False):
            script='const window={runtimeNormalizationMetrics:{calls:4,hits:2,misses:1,bypassed:1,recomputedHits:'+('2' if audit else '0')+'}};const counts={forward:1,risk:1,joint:1};'+guarded_install('window.runtimeMechanicsCounts=counts;',audit)+'''
            const a=JSON.parse(JSON.stringify(counts));if(a.normalization.hits!==2)throw Error('missing metrics');
            window.runtimeNormalizationMetrics.calls=5;let caught=false;try{JSON.stringify(counts)}catch(e){caught=e.message==='Normalization accounting mismatch'}if(!caught)throw Error('invalid metrics accepted');'''
            subprocess.run(['node','--input-type=module','-e',script],check=True,timeout=5)

if __name__=='__main__':unittest.main()
