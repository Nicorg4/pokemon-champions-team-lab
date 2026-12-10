"""Synthetic structural validation and immutable draft storage."""
import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from team_builder import STATS, validate_request, Drafts, from_member


def fixture():
    return {'name':'Fixture','members':[{'name':str(i),'item':'','ability':'Ability','nature':'Timid','megaForm':'','megaAbility':'','points':dict(zip(STATS,[2,0,0,32,0,32])),'moves':['A','B','C','D']} for i in range(6)]}


class TeamBuilderTests(unittest.TestCase):
    def test_strict_numeric_budget_and_detached_input(self):
        base=fixture();out=validate_request(base);out['members'][0]['points']['HP']=0;self.assertEqual(base['members'][0]['points']['HP'],2)
        for points in ([3,0,0,32,0,32],[0,33,0,0,0,0],[True,0,0,0,0,0],[1.0,0,0,0,0,0],[-1,0,0,0,0,0]):
            v=fixture();v['members'][0]['points']=dict(zip(STATS,points))
            with self.assertRaises(ValueError):validate_request(v)
    def test_only_explicit_build_fields(self):
        for changes in ({'tags':['future']},{'moves':['A','B','C']},{'moves':['A','B','C','D','E']},{'megaForm':'Mega X'},{'nature':''}):
            v=fixture();v['members'][0].update(changes)
            with self.assertRaises(ValueError):validate_request(v)
        v=fixture();v['members'].pop()
        with self.assertRaises(ValueError):validate_request(v)
    def test_drafts_append_only_reopen_and_reference_bound(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'private'/'drafts';store=Drafts(path);team={'name':'Fixture','members':[]}
            one=store.add(team,'K','ref');team['name']='Revised';two=store.add(team,'K','ref')
            self.assertNotEqual(one,two);self.assertEqual(Drafts(path).load('ref')[one]['name'],'Fixture');self.assertEqual(Drafts(path).load('ref')[two]['name'],'Revised');self.assertEqual(store.load('other'),{})
            self.assertEqual((path/(one+'.json')).stat().st_mode&0o777,0o600)
            f=path/(one+'.json');v=json.loads(f.read_text());v['body']['team']['name']='tampered';f.write_text(json.dumps(v))
            with self.assertRaises(ValueError):store.load('ref')
            with self.assertRaises(ValueError):Drafts(Path(d)/'public')
    def test_clone_excludes_legacy_tags_and_malformed_allocations(self):
        raw={'name':'X','isMega':True,'baseSpecies':'X','ability':'A','baseAbility':'A','megaAbility':'B','megaForm':'Mega X','item':'Stone','nature':'Timid','stats':'2 HP / 32 SpA / 32 Spe','moves':[{'name':n} for n in 'ABCD'],'tags':['future'],'role':'old'}
        copy_=from_member(raw);self.assertNotIn('tags',copy_);self.assertEqual(copy_['megaForm'],'Mega X');self.assertEqual(sum(copy_['points'].values()),66);self.assertEqual(copy_['moves'],list('ABCD'))
        for stats in ('bad','2 HP / 2 HP'):
            with self.assertRaises(ValueError):from_member({**raw,'stats':stats})
        with self.assertRaises(ValueError):from_member({**raw,'moves':raw['moves']*2})

if __name__=='__main__':unittest.main()
