"""Real kernel builder characterization; trusted local input only, no plans printed."""
import argparse
import copy
import json
from pathlib import Path
from build_node_bundle import verify_bundle
from team_builder import CATALOG, DETAILS, AUDIT, query, validate_request, from_member


def check(bundle,data,team):
    bundle=verify_bundle(bundle)
    src={'name':'Builder verification','members':[from_member(m) for m in data['teams'][team]['members']]}
    base=query(bundle,data,AUDIT,validate_request(src))
    if not base['ready']:raise RuntimeError('Expected locally supported test roster')
    assert base['legality']=='unknown' and all(x['points']<=66 for x in base['builds'])
    assert not base['team']['synergy'] and not base['team']['turns'] and not base['team']['ruleProfile']
    invalid=[]
    def reject(label,mutate):
        x=copy.deepcopy(src);mutate(x);r=query(bundle,data,AUDIT,validate_request(x));assert not r['ready'] and r['team'] is None and r['errors'],label;invalid.append(label)
    reject('duplicate canonical identity',lambda x:x['members'].__setitem__(1,x['members'][0]))
    reject('duplicate held item',lambda x:x['members'][1].update(item=x['members'][0]['item']))
    reject('unknown item',lambda x:x['members'][1].update(item='Fixture Unknown Item'))
    reject('unknown ability',lambda x:x['members'][0].update(ability='Fixture Unknown Ability'))
    reject('unknown nature',lambda x:x['members'][0].update(nature='Fixture Unknown Nature'))
    reject('unknown move',lambda x:x['members'][0]['moves'].__setitem__(0,'Fixture Unknown Move'))
    reject('duplicate move',lambda x:x['members'][0]['moves'].__setitem__(1,x['members'][0]['moves'][0]))
    reject('mismatched Mega form',lambda x:x['members'][0].update(megaForm='Mega Venusaur',megaAbility='Thick Fat'))
    reject('Mega without stone',lambda x:x['members'][0].update(item='Focus Sash',megaForm='Mega Venusaur',megaAbility='Thick Fat'))
    catalog=query(bundle,data,CATALOG,{});details=query(bundle,data,DETAILS,[m['name'] for m in src['members']]);assert all(x['found'] for x in details)
    return {'status':'PASS','knowledge':base['knowledge'],'builds':len(base['builds']),'localWarnings':len(base['warnings']),'rejected':invalid,'recognizedSpecies':len(catalog['species']),'localStatsAndAbilities':len(catalog['supported']),'moves':len(catalog['moves']),'legality':'unknown'}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('backup',type=Path);p.add_argument('--team',required=True);a=p.parse_args()
    print(json.dumps(check(json.loads(a.bundle.read_text()),json.loads(a.backup.read_text()),a.team)),flush=True)

if __name__=='__main__':main()
