"""Explicit build-only conversion from original schema-36 backups.
Never rewrites source, infers Mega identity, or imports history."""
from copy import deepcopy
import re

STATS=('HP','Atk','Def','SpA','SpD','Spe')

def legacy_team_choices(data):
    if not isinstance(data,dict) or not isinstance(data.get('teams'),dict):return []
    return [{'key':key,'name':t.get('name') or key} for key,t in data['teams'].items()
            if isinstance(key,str) and isinstance(t,dict) and isinstance(t.get('members'),list) and len(t['members'])==6
            and isinstance(t.get('name') or key,str)]

def convert_member(mon):
    if not isinstance(mon,dict):raise ValueError('Malformed build')
    points={s:0 for s in STATS};seen=set()
    stats=mon.get('stats')
    if not isinstance(stats,str) or not stats.strip():raise ValueError('Stat Points absent; review original build')
    for part in stats.split('/'):
        m=re.fullmatch(r'\s*(\d+)\s*(HP|Atk|Def|SpA|SpD|Spe)\s*',part,re.I)
        if not m:raise ValueError('Malformed Stat Points')
        stat=next(s for s in STATS if s.lower()==m[2].lower())
        if stat in seen or int(m[1])>32:raise ValueError('Duplicate or excessive Stat Points')
        seen.add(stat);points[stat]=int(m[1])
    if sum(points.values())>66:raise ValueError('Excessive Stat Point budget')
    raw_moves=mon.get('moves')
    if not isinstance(raw_moves,list) or len(raw_moves)>4 or any(not isinstance(x,dict) for x in raw_moves):raise ValueError('Malformed moves')
    if type(mon.get('isMega',False)) is not bool:raise ValueError('Ambiguous Mega flag')
    if not mon.get('isMega') and (mon.get('megaForm') or mon.get('megaAbility')):raise ValueError('Conflicting Mega metadata')
    if mon.get('isMega') and not (mon.get('baseSpecies') and mon.get('baseAbility') and mon.get('megaForm') and mon.get('megaAbility')):
        raise ValueError('Mega metadata incomplete; no inferred identity')
    out={'name':mon.get('baseSpecies') or mon.get('name',''),'item':mon.get('item') or '',
         'ability':mon.get('baseAbility') or mon.get('ability',''),'nature':mon.get('nature') or '',
         'megaForm':mon.get('megaForm') or '','megaAbility':mon.get('megaAbility') or '',
         'points':points,'moves':([x.get('name') or '' for x in raw_moves]+['']*4)[:4]}
    if any(not isinstance(out[k],str) or len(out[k])>100 for k in ('name','item','ability','nature','megaForm','megaAbility')) or any(not isinstance(x,str) or len(x)>100 for x in out['moves']):raise ValueError('Malformed build text')
    return out

def legacy_draft(data,request):
    if not isinstance(request,dict) or set(request)!={'key'} or not isinstance(request['key'],str):
        raise ValueError('Expected legacy team key')
    if request['key'] not in {x['key'] for x in legacy_team_choices(data)}:raise ValueError('Unknown or incomplete team')
    team=data['teams'][request['key']]
    name=(team.get('name') or request['key'])[:80]
    return {'name':name,'members':[convert_member(m) for m in team['members']]}
