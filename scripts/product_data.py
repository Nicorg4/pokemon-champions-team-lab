"""Read-only legacy history and local JSON exports; no learning import."""
from collections import Counter, defaultdict
from copy import deepcopy

MAX_PAGE=50

def logs(data):
    rows=data.get('state',{}).get('logs',[])
    if not isinstance(rows,list):raise ValueError('Invalid legacy log container')
    return rows

def field(row,key):
    value=row.get(key)
    return value if isinstance(value,str) else ''

def summary(index,row):
    if not isinstance(row,dict):return {'index':index,'valid':False}
    keys=('id','date','team','season','rank','result','selectionWorked','leadWorked','turnWorked','turnPlanUsed','recommendationChoice','archetype')
    return {'index':index,'valid':True,**{k:field(row,k) for k in keys},
            'bring':[field(row,k) for k in ('p1','p2','p3','p4') if field(row,k)],
            'hasTimeline':bool(row.get('battleTimeline')),
            'hasSnapshot':bool(row.get('recommended') or row.get('candidateSnapshot'))}

def match_kind(row):
    if not isinstance(row,dict):return 'unknown'
    kind=field(row,'matchType').strip().casefold()
    rank=field(row,'rank').strip().casefold()
    if kind=='calibration' or rank in ('unranked','casual','calibration'):return 'calibration'
    if kind=='ranked' or rank.startswith(('champions','master','ultra','great','super','poke','poké')):return 'ranked'
    return 'unknown'

def legacy_breakdown(data,matched):
    """I5b raw fields only; do not run migrations or infer missing rivals."""
    def bucket():return {'count':0,'win':0,'loss':0,'unknown':0}
    teams=defaultdict(bucket);own=defaultdict(lambda:{**bucket(),'lead':0,'back':0,'mvp':0})
    leads=defaultdict(bucket);rivals=defaultdict(lambda:{**bucket(),'revealed':0})
    rank=defaultdict(bucket);archetypes=defaultdict(bucket)
    recent=[];kinds=Counter();preview_count=0;valid=0;lead_count=0;bring_count=0
    def outcome(row,result):
        row['count']+=1;row[result]+=1
    def name(value):
        if isinstance(value,dict):value=value.get('name')
        return value.strip() if isinstance(value,str) and value.strip() and len(value)<=100 else ''
    def names(values):
        return set(filter(None,(name(v) for v in values))) if isinstance(values,list) else set()
    for i in matched:
        row=logs(data)[i]
        kinds[match_kind(row)]+=1
        if not isinstance(row,dict):continue
        valid+=1
        result={'Victoria':'win','Derrota':'loss'}.get(field(row,'result'),'unknown')
        if len(recent)<30:recent.append(result)
        key=field(row,'team')
        if key:outcome(teams[key],result)
        if field(row,'rank'):outcome(rank[field(row,'rank')],result)
        if field(row,'archetype'):outcome(archetypes[field(row,'archetype')],result)
        # The original register explicitly orders p1/p2 as lead and p3/p4
        # as back. Partial rows are not fabricated into complete lineups.
        first=[name(row.get(k)) for k in ('p1','p2')]
        back=[name(row.get(k)) for k in ('p3','p4')]
        chosen=set(filter(None,first+back))
        if len(chosen)==4:bring_count+=1
        for n in chosen:outcome(own[n],result)
        for n in set(filter(None,first)):own[n]['lead']+=1
        for n in set(filter(None,back))-set(first):own[n]['back']+=1
        mvp=name(row.get('mvp'))
        if mvp in chosen:own[mvp]['mvp']+=1
        if all(first) and len(set(first))==2:lead_count+=1;outcome(leads[tuple(sorted(first))],result)
        observed=names(row.get('rivals'))
        explicit_lead=names(row.get('rivalLead'))
        # rivalLead is persisted by I5b (older migrations may have derived
        # it). Never derive it ourselves from a preview or recommendation.
        for n in observed|explicit_lead:outcome(rivals[n],result)
        for n in explicit_lead:rivals[n]['revealed']+=1
        if len(names(row.get('previewRivals')))==6:preview_count+=1
    def ranked(values):
        ordered=sorted(values.items(),key=lambda x:(-x[1]['count'],str(x[0])))
        return {'distinct':len(ordered),'rows':[{'name':list(k) if isinstance(k,tuple) else k,**v} for k,v in ordered[:50]]}
    stored_teams=data.get('teams',{})
    team_rows=ranked(teams)
    for row in team_rows['rows']:
        info=stored_teams.get(row['name']) if isinstance(stored_teams,dict) else None
        row['label']=field(info,'name') if isinstance(info,dict) else ''
    return {'scope':'legacy-raw-descriptive','valid':valid,'matched':len(matched),'fullBring':bring_count,
            'fullLead':lead_count,'fullPreview':preview_count,'matchKinds':dict(kinds),'teams':team_rows,
            'own':ranked(own),'leads':ranked(leads),'rivals':ranked(rivals),'rank':ranked(rank),
            'archetypes':ranked(archetypes),'recentStorageOrder':list(reversed(recent))}

def history_page(data,request):
    if not isinstance(request,dict) or set(request)-{'offset','limit','team','season','result','query','analytics','matchType'}:
        raise ValueError('Unexpected history filters')
    analytics=request.get('analytics',False);match_type=request.get('matchType','')
    if type(analytics) is not bool or match_type not in ('','ranked','calibration','unknown'):raise ValueError('Invalid history analytics filter')
    offset,limit=request.get('offset',0),request.get('limit',25)
    if type(offset) is not int or offset<0 or type(limit) is not int or not 1<=limit<=MAX_PAGE:
        raise ValueError('Invalid history pagination')
    filters={k:request.get(k,'') for k in ('team','season','result','query')}
    if any(not isinstance(v,str) or len(v)>100 for v in filters.values()):
        raise ValueError('Invalid history filter')
    rows=logs(data);matched=[];counts=Counter();feedback={k:Counter() for k in ('selectionWorked','leadWorked','turnWorked')};values={k:set() for k in ('team','season','result')}
    # Reverse storage order is not a chronology or evidence-availability claim.
    for i in range(len(rows)-1,-1,-1):
        row=summary(i,rows[i])
        if row['valid']:
            for key in values:
                if row[key]:values[key].add(row[key])
        if any(filters[k] and row.get(k)!=filters[k] for k in values):continue
        if match_type and match_kind(rows[i])!=match_type:continue
        q=filters['query'].strip().casefold()
        hay=' '.join([str(row.get(k,'')) for k in ('id','date','team','season','archetype','rank','result')]+row.get('bring',[])).casefold()
        if q and q not in hay:continue
        matched.append(row);counts[row.get('result') or '(sin registrar)']+=1
        for key in feedback:feedback[key][row.get(key) or '(sin registrar)']+=1
    end=min(offset+limit,len(matched))
    return {'source':'legacy-backup-read-only','total':len(rows),'matched':len(matched),
            'offset':offset,'nextOffset':end if end<len(matched) else None,
            'rows':matched[offset:end],'results':dict(counts),
            'feedback':{k:dict(v) for k,v in feedback.items()},
            'filters':{k:sorted(v) for k,v in values.items()},
            **({'analytics':legacy_breakdown(data,[r['index'] for r in matched])} if analytics else {})}

def history_detail(data,request):
    if not isinstance(request,dict) or set(request)!={'index'} or type(request['index']) is not int:
        raise ValueError('Expected source log index')
    i=request['index'];rows=logs(data)
    if not 0<=i<len(rows):raise ValueError('Unknown legacy log')
    return {'source':'legacy-backup-read-only','index':i,'record':deepcopy(rows[i]),'timeline':timeline_view(rows[i])}

def backup_export(source,working,request):
    if not isinstance(request,dict) or set(request)!={'kind'} or request['kind'] not in ('source','working'):
        raise ValueError('Expected source or working export')
    selected=source if request['kind']=='source' else working
    if not isinstance(selected.get('state'),dict) or not isinstance(selected.get('teams'),dict):
        raise ValueError('Invalid backup structure')
    # JSON values, not original bytes. The raw archive remains authoritative.
    return deepcopy(selected)

def session_export(journal,request):
    if not isinstance(request,dict) or set(request)!={'id'} or not isinstance(request['id'],str) or not 1<=len(request['id'])<=100:
        raise ValueError('Expected session ID')
    entry=journal.read(request['id'])
    if not entry['preview']:raise ValueError('Unknown session')
    return {'format':'team-lab-journal-session-v1','session':request['id'],'events':entry}

def timeline_view(row):
    """Presentation only: retain attempted vs resolved action and unknowns."""
    if not isinstance(row,dict) or not isinstance(row.get('battleTimeline'),dict):
        return {'available':False,'turns':[]}
    timeline=row['battleTimeline'];turns=timeline.get('turns')
    if not isinstance(turns,list):return {'available':False,'turns':[]}
    def actions(raw):
        if not isinstance(raw,list):return []
        keys=('name','actionType','move','attemptedMove','target','switchTo','mega','megaConfirmed',
              'megaForm','noActionReason','order','hp','status','fainted','ability','item','itemConsumed')
        return [{k:deepcopy(a[k]) for k in keys if k in a} for a in raw if isinstance(a,dict)]
    return {'available':True,'turns':[
        {'turn':deepcopy(t.get('turn')),'our':actions(t.get('our')),'opp':actions(t.get('opp')),
         'field':deepcopy(t.get('field')),'comment':field(t,'comment')}
        for t in turns if isinstance(t,dict)]}

def team_overview(data):
    """Legacy team counts by exact stable key; never attach old results to a new draft."""
    from native_legacy_bridge import legacy_team_choices
    if data is None:return []
    choices=legacy_team_choices(data)
    counts={t['key']:Counter() for t in choices}
    recent={t['key']:[] for t in choices}
    for row in reversed(logs(data)):
        if not isinstance(row,dict):continue
        key=field(row,'team')
        if key not in counts:continue
        outcome=field(row,'result')
        outcome=outcome if outcome in ('Victoria','Derrota') else 'unknown'
        counts[key][outcome]+=1
        if len(recent[key])<10:recent[key].append(outcome)
    out=[]
    for t in choices:
        key=t['key'];c=counts[key];w,l=c['Victoria'],c['Derrota']
        out.append({**t,'matches':sum(c.values()),'wins':w,'losses':l,'unknown':c['unknown'],
                    'winRate':w/(w+l) if w+l else None,'recentStorageOrder':recent[key]})
    return out
