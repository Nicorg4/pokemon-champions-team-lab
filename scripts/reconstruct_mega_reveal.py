"""Structural reconstruction using an explicit Mega-to-base identity relationship.
Never treats a historical Mega name as proof of decision-time Mega activation.
"""
import argparse
import json
import re
from pathlib import Path
from md_catalog import compile_data, to_id
from build_node_bundle import verify_bundle
from session_store import Journal
from fast_session_runtime import FastDecisionSession
from decision_snapshot import verify_run


def resolve_reveal(preview, revealed, identity, mega):
    """identity maps exact normalized display names to source form IDs.
    No fuzzy names or National Dex-only fallback for alternate forms.
    """
    if len(preview)!=6 or len(set(preview))!=6 or len(revealed)!=2 or len(set(revealed))!=2:
        raise ValueError('Expected six distinct preview names and two explicit revealed names')
    slots=[];mappings=[]
    for raw in revealed:
        if raw in preview:
            matches=[raw]
        else:
            sid=identity.get(to_id(raw));relation=mega.get(sid)
            if not relation:raise ValueError('No exact Mega relationship for recorded reveal')
            matches=[n for n in preview if identity.get(to_id(n))==relation['base']]
        if len(matches)!=1:raise ValueError('Ambiguous or missing preview slot')
        slots.append(matches[0]);mappings.append({'recorded':raw,'previewSlot':matches[0],'megaActivationTime':'unverified' if raw!=matches[0] else None})
    if len(set(slots))!=2:raise ValueError('Reveal maps to duplicate preview slots')
    return slots,mappings


def source_identities(bundle,projection):
    bundle=verify_bundle(bundle);source=compile_data(bundle,projection)
    db=json.loads(re.search(r'const POKEMON_DB=(\[.*?\]);\n',bundle['kernel']).group(1))
    names={}
    for row in db:
        fact=source['identity'].get(row['id']);key=to_id(row['name'])
        if not fact:continue
        sid=fact['sourceId']
        if key in names and names[key]!=sid:raise ValueError('Ambiguous canonical display name')
        names[key]=sid
    return names,source['mega']


def fixture(data,prefix,identity,mega):
    if not re.fullmatch(r'[0-9a-f]{8,32}',prefix):raise ValueError('Use a unique local hexadecimal log prefix')
    matches=[l for l in data['state']['logs'] if isinstance(l.get('id'),str) and l['id'].startswith(prefix)]
    if len(matches)!=1:raise ValueError('Expected unique log')
    log=matches[0];rivals=[r.get('name') for r in log.get('previewRivals',[])];lead=log.get('rivalLead');team=log.get('team');season=log.get('season')
    if not isinstance(lead,list) or any(not isinstance(n,str) or not n.strip() for n in rivals+lead) or team not in data['teams'] or not isinstance(season,str) or not season.strip():raise ValueError('Incomplete historical record')
    reveal,mappings=resolve_reveal(rivals,lead,identity,mega)
    return {'team':team,'season':season,'rivals':rivals,'reveal':reveal,'mappings':mappings}


def compare(bundle,data,f,root,timeout=150):
    results=[];metrics=[]
    for audited in (True,False):
        label='audit' if audited else 'cached'
        with Journal(root/(label+'.sqlite3')) as j,FastDecisionSession(j,bundle,data,f['team'],f['rivals'],f['season'],'historical-unverified',audit=audited,timeout=timeout,purpose='validation') as s:
            s.analyze();r=s.complete(f['reveal'])
            if not verify_run(r):raise RuntimeError('Invalid snapshot')
            results.append(r);metrics.append({'seconds':round(r['analyzeSeconds'],3),'risk':r['cacheMetrics']['hits'],'names':r['generatedMechanics']['normalization']['hits']})
    a,b=results
    for k in ('metadata','preview','live'):
        if a[k]!=b[k]:raise RuntimeError('Cache parity mismatch: '+k)
    for k in ('forward','risk','joint'):
        if a['generatedMechanics'][k]!=b['generatedMechanics'][k]:raise RuntimeError('Mechanics counts mismatch')
    if a['decisionRecords']['preview']['body']['inputs']['effective']!=b['decisionRecords']['preview']['body']['inputs']['effective']:raise RuntimeError('Effective inputs mismatch')
    return {'status':'STRUCTURAL_PARITY','rows':len(a['preview']['rows']),'mappedMegaSlots':sum(x['recorded']!=x['previewSlot'] for x in f['mappings']),'audit':metrics[0],'cached':metrics[1],'exactHistoricalReplay':False,'megaActivationInjected':False}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    for key in ('bundle','projection','backup','root'):p.add_argument(key,type=Path)
    p.add_argument('--prefixes',nargs='+',required=True);p.add_argument('--timeout',type=float,default=150);a=p.parse_args()
    if a.root.exists() or 'private' not in a.root.resolve().parts:raise ValueError('Use a new private directory')
    if len(set(a.prefixes))!=len(a.prefixes):raise ValueError('Duplicate prefixes')
    a.root.mkdir(parents=True,mode=0o700);bundle=json.loads(a.bundle.read_text());data=json.loads(a.backup.read_text());identity,mega=source_identities(bundle,a.projection)
    passed=failed=0
    for prefix in a.prefixes:
        try:
            f=fixture(data,prefix,identity,mega);root=a.root/prefix;root.mkdir(mode=0o700)
            # Persist the mapping provenance privately; not part of engine input.
            with (root/'mapping.json').open('x') as fp:json.dump(f['mappings'],fp)
            result=compare(bundle,data,f,root,a.timeout);passed+=1
        except Exception as e:
            result={'status':'NOT_VERIFIED','reason':str(e)};failed+=1
        print(json.dumps({'prefix':prefix,**result}),flush=True)
    print(json.dumps({'completed':passed,'failed':failed,'exactHistoricalReplay':False}),flush=True)
    if failed:raise SystemExit(1)

if __name__=='__main__':main()
