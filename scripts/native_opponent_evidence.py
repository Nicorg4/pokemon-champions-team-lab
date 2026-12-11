"""Descriptive prior opponent observations, not a fitted prior or legal set.

Only verified, finalized prior sessions and their latest final/correction
available strictly before the target preview. A draft or a later correction
must never become historical knowledge. Exact stored preview identities only.
"""
from collections import Counter
from native_register import opponent_facts

MAX_SESSIONS=2000
MAX_LABELS=50
FACT_KINDS=('moves','attemptedMoves','abilities','items','megaForms')

def bucket():
    return {'previews':0,'lead':0,'observedBack':0,'withRegister':0,
            **{k:Counter() for k in FACT_KINDS}}

def aggregate(target,records):
    i=target['body']['input'];names=i['rivals']
    groups={g:{name:bucket() for name in names} for g in ('sameSeason','otherSeason')}
    sessions={g:0 for g in groups}
    for events,history in records:
        pre=events['preview'];p=pre['body'];j=p['input'];reveal=events.get('reveal');feedback=events.get('feedback')
        if not reveal or not feedback or feedback['availableAt']>=target['availableAt'] or j['catalogSha256']!=i['catalogSha256'] or j['regulation']!=i['regulation']:continue
        relevant=set(names)&set(j['rivals'])
        if not relevant:continue
        group='sameSeason' if j['season']==i['season'] else 'otherSeason'
        sessions[group]+=1
        revisions=[r for r in history if r['availableAt']<target['availableAt'] and r['body']['kind'] in ('final','correction')]
        draft=revisions[-1]['body']['draft'] if revisions else None
        lead={j['rivals'][slot-1] for slot in reveal['body']['reveal']}
        back={j['rivals'][slot-1] for slot in draft.get('rivalBack',[])} if draft else set()
        # Deduplicate within a session, not by number of turns or revisions.
        facts=opponent_facts(draft,p) if draft else []
        for name in relevant:
            b=groups[group][name];b['previews']+=1;b['lead']+=int(name in lead);b['observedBack']+=int(name in back);b['withRegister']+=int(draft is not None)
            seen={k:set() for k in FACT_KINDS}
            for fact in facts:
                if fact['name']!=name:continue
                for key,value in [('moves',fact.get('move')),('attemptedMoves',fact.get('attemptedMove')),('abilities',fact.get('ability')),('items',fact.get('item')),('megaForms',fact.get('megaForm'))]:
                    if isinstance(value,str) and value.strip():seen[key].add(value.strip())
                if fact.get('source')=='manual':
                    seen['moves'].update(v.strip() for v in fact.get('moves',[]) if isinstance(v,str) and v.strip())
            for k,labels in seen.items():b[k].update(labels)
    def compact(b):
        result={k:v for k,v in b.items() if k not in FACT_KINDS}
        for k in FACT_KINDS:
            rows=sorted(b[k].items(),key=lambda x:(-x[1],x[0]))
            result[k]={'distinct':len(rows),'labels':[{'label':n,'sessions':c} for n,c in rows[:MAX_LABELS]]}
        return result
    return {'scope':'prior-finalized-opponent-observations-v1','cutoff':target['availableAt'],'season':i['season'],
            'catalogSha256':i['catalogSha256'],'regulation':i['regulation'],'sessions':sessions,'rankingActive':False,'probabilities':None,
            'rows':[{'name':n,**{g:compact(groups[g][n]) for g in groups}} for n in names],
            'limits':['Exact stored identity labels; no inferred form aliases or hidden sets.','Reported moves deduplicated per finalized session, attempted moves separate, no absence inference.','Other seasons never pooled into current season counts. No legacy import, no usage probability or Learning.']}
