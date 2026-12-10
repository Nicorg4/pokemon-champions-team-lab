"""Full-backup migration diagnostic in the trusted Node bridge (no Analyze)."""
import argparse
from collections import Counter
import json
from pathlib import Path
from build_node_bundle import verify_bundle
from node_runtime import Worker, WORKER

FIELDS = ('engineVersion','engineLabel','engineVersionSource','tacticalEngine','knowledgeVersion','createdAt','selectionWorked','leadWorked','turnWorked','turnActionAdherence','candidateSnapshot','battleTimeline')
SETUP = '''cfg=>{window.runtimeGenerator=(function*(){})();return {engine:ENGINE_VERSION,schema:DATA_SCHEMA_VERSION,teams:Object.keys(teams),logs:state.logs.map(l=>Object.fromEntries(['id',...cfg.fields].filter(k=>Object.hasOwn(l,k)).map(k=>[k,l[k]])))};}'''


def restore(bundle,data,timeout=60):
    bundle=verify_bundle(bundle)
    initial={'phase':'init','kernel':bundle['kernel'],'projectedBackup':data,'mechanics':None,'install':'()=>{}','setup':SETUP,'preview':'()=>({migrationOnly:true})','effective':'()=>({})','revealCode':'()=>null','config':{'fields':FIELDS}}
    with Worker(['node',str(WORKER)],timeout) as worker:
        worker.send(initial);actual=worker.receive('input')['metadata']
        worker.send({'phase':'analyze'});worker.receive('preview');worker.send({'phase':'finish'});worker.receive('complete');worker.finish()
    return actual


def difference_paths(before,after,path='',out=None):
    out=Counter() if out is None else out
    if type(before)!=type(after):out['type:'+path]+=1
    elif isinstance(before,dict):
        for k in before.keys()-after.keys():out['removed:'+path+'.'+k]+=1
        for k in after.keys()-before.keys():out['added:'+path+'.'+k]+=1
        for k in before.keys()&after.keys():difference_paths(before[k],after[k],path+'.'+k,out)
    elif isinstance(before,list):
        if len(before)!=len(after):out['length:'+path]+=1
        for a,b in zip(before,after):difference_paths(a,b,path+'[]',out)
    elif before!=after:out['value:'+path]+=1
    return out


def summarize(data,actual):
    original=data['state']['logs'];restored=actual['logs'];a={l['id']:l for l in original};b={l['id']:l for l in restored}
    checks={field:{'checked':sum(field in l for l in original),'different':sum(field in l and (l['id'] not in b or field not in b[l['id']] or l[field]!=b[l['id']][field]) for l in original)} for field in FIELDS}
    status=(actual['engine']==52 and actual['schema']==36 and len(a)==len(original)==len(b)==len(restored) and set(a)==set(b) and set(actual['teams'])==set(data['teams']) and all(x['different']==0 for x in checks.values()))
    paths={};transitions=Counter()
    for field in ('turnActionAdherence','battleTimeline'):
        c=Counter()
        for id,l in a.items():
            if id in b and field in l and field in b[id] and l[field]!=b[id][field]:
                difference_paths(l[field],b[id][field],field,c)
                if field=='turnActionAdherence':
                    old=l[field].get('status','missing') if isinstance(l[field],dict) else 'missing'
                    new=b[id][field].get('status','missing') if isinstance(b[id][field],dict) else 'missing'
                    transitions[old+'->'+new]+=1
        paths[field]=dict(c.most_common())
    return {'changedPaths':paths,'adherenceStatusTransitions':dict(transitions),'status':'PASS' if status else 'DIFFERENCES','sourceLogs':len(original),'restoredLogs':len(restored),'missingIds':len(set(a)-set(b)),'extraIds':len(set(b)-set(a)),'teams':len(actual['teams']),'engine':actual['engine'],'schema':actual['schema'],'fields':checks}


def check(bundle,data,timeout=60):
    return summarize(data,restore(bundle,data,timeout))


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('backup',type=Path);p.add_argument('--timeout',type=float,default=60);a=p.parse_args()
    result=check(json.loads(a.bundle.read_text()),json.loads(a.backup.read_text()),a.timeout);print(json.dumps(result),flush=True)
    if result['status']!='PASS':raise SystemExit(1)

if __name__=='__main__':main()
