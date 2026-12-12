import unittest
import sys
from copy import deepcopy
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from native_legacy_bridge import legacy_team_choices,legacy_draft,convert_member

class NativeLegacyBridgeTests(unittest.TestCase):
    def member(self):
        return {'name':'Unit','item':'Stone','baseSpecies':'Unit','ability':'Mega Power','baseAbility':'Plain','nature':'Hardy','isMega':True,'megaForm':'Mega Unit','megaAbility':'Mega Power','stats':'2 HP / 32 Atk / 32 Spe','moves':[{'name':x,'extra':'do not copy'} for x in ['Hit','Guard','Pulse','Wave']],'note':'do not copy'}
    def test_clone_builds_only_and_no_mutation(self):
        source={'state':{'logs':[{'private':'not copied'}]},'teams':{'a':{'name':'Fixture','members':[self.member() for _ in range(6)],'rules':['not copied']}}}
        before=deepcopy(source)
        d=legacy_draft(source,{'key':'a'})
        self.assertEqual(set(d),{'name','members'})
        self.assertEqual(d['members'][0]['ability'],'Plain')
        self.assertEqual(d['members'][0]['megaForm'],'Mega Unit')
        self.assertEqual(sum(d['members'][0]['points'].values()),66)
        self.assertNotIn('note',d['members'][0]);self.assertEqual(source,before)
    def test_no_guessed_mega_or_invalid_points(self):
        for patch in ({'baseAbility':''},{'isMega':False},{'stats':'32 Atk / 1 atk'},{'stats':'33 Atk'},{'stats':'32 Atk / 32 Spe / 3 HP'},{'stats':''}):
            with self.assertRaises(ValueError):convert_member({**self.member(),**patch})
    def test_incomplete_team_not_selectable(self):
        source={'teams':{'a':{'name':'Fixture','members':[]}}}
        self.assertEqual(legacy_team_choices(source),[])
        with self.assertRaises(ValueError):legacy_draft(source,{'key':'a'})
if __name__=='__main__':unittest.main()
