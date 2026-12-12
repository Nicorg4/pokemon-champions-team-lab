"""Bounded pure-string memo, preserving non-string coercion and exact output."""
import subprocess
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from probe_normalization_cache import NORMALIZATION_MEMO,kernel_with_memo

RAW=r'''function uncachedNormalizePokemonName(value){
  return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/♀/g,' f ').replace(/♂/g,' m ').replace(/[^a-z0-9]+/g,' ').trim()
    .replace(/\b(de|forma|form)\b/g,' ').replace(/\s+/g,' ');
}'''

class NormalizationCacheTests(unittest.TestCase):
    def test_exact_strings_nonstring_coercion_and_bounded_storage(self):
        checks='''const assert=x=>{if(!x)throw Error('memo assertion failed')};
        for(const v of ['', 'Nidoran♀','Nidoran♂','Flabébé','Mega Form - A','  A de B ','🦊', 'é'.repeat(257),null,undefined,0,false,NaN,Symbol('x')]){
          assert(normalizePokemonName(v)===uncachedNormalizePokemonName(v));assert(normalizePokemonName(v)===uncachedNormalizePokemonName(v));}
        let called=0;const mutable={toString(){called++;return 'x'+called;}};
        assert(normalizePokemonName(mutable)==='x1');assert(normalizePokemonName(mutable)==='x2');assert(called===2);
        for(let i=0;i<9000;i++)assert(normalizePokemonName('Fixture '+i)===uncachedNormalizePokemonName('Fixture '+i));
        assert(normalizedNameMemo.size===8192);assert(normalizationMetrics.calls===normalizationMetrics.hits+normalizationMetrics.misses+normalizationMetrics.bypassed);assert(normalizationMetrics.hits>0);'''
        subprocess.run(['node','--input-type=module','-e','const window={};'+RAW+NORMALIZATION_MEMO.replace('NORMALIZATION_AUDIT','true')+checks],check=True,timeout=5)
    def test_anchor_uniqueness(self):
        fake=RAW.replace('uncachedNormalizePokemonName','normalizePokemonName')+'\nconst OWN_NICKNAMES={};'
        result=kernel_with_memo(fake,False);self.assertIn('function uncachedNormalizePokemonName(value){',result);self.assertIn('function normalizePokemonName(value){',result)
        with self.assertRaises(ValueError):kernel_with_memo(fake+fake,False)

if __name__=='__main__':unittest.main()
