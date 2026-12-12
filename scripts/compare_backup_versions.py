"""Compare two explicit backup snapshots without normalizing or merging logs."""
import argparse
import json
from collections import Counter
from pathlib import Path
from backup_archive import manifest,MAX_BYTES
from native_legacy_bridge import convert_member

def index(data):
    rows=data['state']['logs'];out={}
    for r in rows:
        key=r.get('id') if isinstance(r,dict) else None
        if not isinstance(key,str) or not key or key in out:raise ValueError('Missing or duplicate stable log ID')
        out[key]=r
    return out

def compare(old,new):
    a,b=index(old),index(new);common=set(a)&set(b);changes=Counter();identical=0
    for key in common:
        x,y=a[key],b[key]
        if x==y:identical+=1
        for k in set(x)|set(y):
            if (k in x)!=(k in y) or x.get(k)!=y.get(k):changes[k]+=1
    teams=old['teams'];next_teams=new['teams'];changed=0;matched=0;team_changes=0
    compared=0;combat_changes=0;unresolved=0;cosmetic_only=0;member_fields=Counter()
    for key in set(teams)&set(next_teams):
        x,y=teams[key].get('members'),next_teams[key].get('members')
        if not isinstance(x,list) or not isinstance(y,list):continue
        matched+=min(len(x),len(y));changed+=sum(m!=n for m,n in zip(x,y))+abs(len(x)-len(y))
        team_changes+=x!=y
        for m,n in zip(x,y):
            if isinstance(m,dict) and isinstance(n,dict):
                fields={k for k in set(m)|set(n) if (k in m)!=(k in n) or m.get(k)!=n.get(k)}
                member_fields.update(fields)
                if fields and fields<={'nickname','shiny'}:cosmetic_only+=1
            try:
                before,after=convert_member(m),convert_member(n)
                if any(not z['name'] or not z['ability'] or not z['nature'] or any(not move for move in z['moves']) for z in (before,after)):raise ValueError('Incomplete projection')
            except (ValueError,TypeError,KeyError):unresolved+=1;continue
            compared+=1;combat_changes+=before!=after
    return {'older':len(a),'newer':len(b),'shared':len(common),'newIds':len(set(b)-set(a)),'removedIds':len(set(a)-set(b)),
      'identicalSharedRecords':identical,'changedSharedRecords':len(common)-identical,'changedFields':dict(sorted(changes.items())),
      'sharedTeamKeys':len(set(teams)&set(next_teams)),'newTeamKeys':len(set(next_teams)-set(teams)),'matchedMemberPositions':matched,
      'changedMemberPositionsOrCount':changed,'teamsWithChangedMemberArrays':team_changes,'changedMemberFields':dict(sorted(member_fields.items())),
      'combatProjectionCompared':compared,'combatProjectionChanged':combat_changes,'combatProjectionUnresolved':unresolved,'cosmeticOnlyPositions':cosmetic_only,
      'historicalBuildsVerified':False,'mergePerformed':False,'learningActive':False,
      'warning':'Position-level differences include metadata/order changes; no automatic reconstruction or correction.'}
def read(path):
    with path.open('rb') as f:raw=f.read(MAX_BYTES+1)
    return manifest(raw),json.loads(raw)
def main():
    p=argparse.ArgumentParser();p.add_argument('older',type=Path);p.add_argument('newer',type=Path);a=p.parse_args()
    ma,x=read(a.older);mb,y=read(a.newer)
    print(json.dumps({'olderManifest':ma,'newerManifest':mb,**compare(x,y)},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
