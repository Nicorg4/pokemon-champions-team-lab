"""Read-only legacy history and local JSON exports; no learning import."""
from collections import Counter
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

def history_page(data,request):
    if not isinstance(request,dict) or set(request)-{'offset','limit','team','season','result','query'}:
        raise ValueError('Unexpected history filters')
    offset,limit=request.get('offset',0),request.get('limit',25)
    if type(offset) is not int or offset<0 or type(limit) is not int or not 1<=limit<=MAX_PAGE:
        raise ValueError('Invalid history pagination')
    filters={k:request.get(k,'') for k in ('team','season','result','query')}
    if any(not isinstance(v,str) or len(v)>100 for v in filters.values()):
        raise ValueError('Invalid history filter')
    rows=logs(data);matched=[];counts=Counter();values={k:set() for k in ('team','season','result')}
    # Reverse storage order is not a chronology or evidence-availability claim.
    for i in range(len(rows)-1,-1,-1):
        row=summary(i,rows[i])
        if row['valid']:
            for key in values:
                if row[key]:values[key].add(row[key])
        if any(filters[k] and row.get(k)!=filters[k] for k in values):continue
        q=filters['query'].strip().casefold()
        hay=' '.join([str(row.get(k,'')) for k in ('id','date','team','season','archetype','rank','result')]+row.get('bring',[])).casefold()
        if q and q not in hay:continue
        matched.append(row);counts[row.get('result') or '(sin registrar)']+=1
    end=min(offset+limit,len(matched))
    return {'source':'legacy-backup-read-only','total':len(rows),'matched':len(matched),
            'offset':offset,'nextOffset':end if end<len(matched) else None,
            'rows':matched[offset:end],'results':dict(counts),
            'filters':{k:sorted(v) for k,v in values.items()}}

def history_detail(data,request):
    if not isinstance(request,dict) or set(request)!={'index'} or type(request['index']) is not int:
        raise ValueError('Expected source log index')
    i=request['index'];rows=logs(data)
    if not 0<=i<len(rows):raise ValueError('Unknown legacy log')
    return {'source':'legacy-backup-read-only','index':i,'record':deepcopy(rows[i])}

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
