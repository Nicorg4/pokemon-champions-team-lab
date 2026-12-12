import subprocess
import sys
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from check_entry_slowstart import patch_offense,ANCHOR,INSTALL,setup

class EntrySlowStartTests(unittest.TestCase):
    def test_exact_anchor_and_fail_closed(self):
        source='function synthetic(){\n'+ANCHOR+'\n}'
        result=patch_offense(source)
        self.assertIn("mods.push(mdEntryFixed)",result)
        self.assertIn(INSTALL,result)
        for bad in ('',source+source):
            with self.assertRaises(ValueError):patch_offense(bad)

    def test_modifier_scope_executes_once_and_is_restored(self):
        check=r'''
const assert=x=>{if(!x)throw Error('invariant')};
const physical=()=>({fixed:mdResolvedOffenseFixed('Slow Start','physical')});
const fail=fn=>{let threw=false;try{fn()}catch(e){threw=true}assert(threw)};
assert(physical().fixed===null);
assert(mdWithResolvedOffense(2048,physical).fixed===2048);
assert(physical().fixed===null);
assert(mdWithResolvedOffense(4096,physical).fixed===null);
fail(()=>mdWithResolvedOffense(2048,()=>({fixed:mdResolvedOffenseFixed('Other','physical')})));
fail(()=>mdWithResolvedOffense(2048,()=>({fixed:mdResolvedOffenseFixed('Slow Start','special')})));
fail(()=>mdWithResolvedOffense(2048,()=>{physical();return physical()}));
fail(()=>mdWithResolvedOffense(2048,()=>({})));
fail(()=>mdWithResolvedOffense(2048,()=>mdWithResolvedOffense(4096,physical)));
fail(()=>mdWithResolvedOffense(2048,()=>{throw Error('fixture')}));
assert(physical().fixed===null);
assert(mdWithResolvedOffense(2048,()=>({immune:true})).immune);
assert(mdWithResolvedOffense(2048,physical).fixed===2048);
'''
        subprocess.run(['node','--input-type=module','-e',INSTALL+check],check=True,timeout=5)

    def test_generated_setup_syntax(self):
        generated=setup(ROOT)
        result=subprocess.run(['node','--check','-'],input='('+generated+');\n',text=True,capture_output=True)
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertIn('speedKernelVerified:false',generated)
        self.assertIn('rankingIntegrated:false',generated)

if __name__=='__main__':unittest.main()
