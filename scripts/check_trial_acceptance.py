"""Local aggregate acceptance preflight. No original HTML execution, network,
private data publication, journal writes or historical decision reconstruction.
A ready input set is not a stability, legality or competitive certificate.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import subprocess
import sqlite3
import tempfile

from backup_archive import BackupArchive, MAX_BYTES, manifest
from data_workspace import DataWorkspace
from native_drafts import draft_shape
from native_legacy_bridge import legacy_team_choices, legacy_draft
from native_catalog import load_catalog

ROOT=Path(__file__).resolve().parents[1]
I5B_SHA='dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d'
MAX_RECORDS=5000
MAX_TEAMS=100
MAX_HTML=8*1024*1024

def bounded(path,limit):
    with Path(path).open('rb') as f:raw=f.read(limit+1)
    if len(raw)>limit:raise ValueError('Input exceeds bound')
    return raw

def unique(pairs):
    out={}
    for k,v in pairs:
        if k in out:raise ValueError('Ambiguous duplicate JSON key')
        out[k]=v
    return out

def reject_constant(value):
    raise ValueError('Non-finite JSON number')

def canonical(value):
    return json.dumps(value,sort_keys=True,ensure_ascii=True,allow_nan=False,separators=(',',':'))

def require(condition):
    if not condition:raise ValueError('Acceptance invariant failed')

def original_check(path):
    if path is None:return {'status':'NOT_VERIFIED','reason':'no-original-supplied'}
    try:raw=bounded(path,MAX_HTML)
    except FileNotFoundError:return {'status':'NOT_VERIFIED','reason':'original-missing'}
    except (OSError,ValueError):return {'status':'FAIL','reason':'original-unreadable-or-too-large'}
    match=hashlib.sha256(raw).hexdigest()==I5B_SHA
    return {'status':'PASS' if match else 'FAIL','referenceHashMatches':match,'executed':False}

def backup_audit(raw):
    # Keep an independent parsed reference; do not make a mutated workspace
    # its own oracle. Unknown fields and noncanonical bytes are preserved.
    data=json.loads(raw,object_pairs_hook=unique,parse_constant=reject_constant)
    meta=manifest(raw);rows=data['state']['logs']
    if len(rows)>MAX_RECORDS or meta['teams']>MAX_TEAMS:
        return {'status':'NOT_VERIFIED','reason':'bounded-full-scan-limit','logs':meta['logs'],'teams':meta['teams']},[]
    checks=Counter();drafts=[]
    app=DataWorkspace(raw)
    try:
        offset=0;seen=[]
        expected_counts=Counter()
        expected_feedback={k:Counter() for k in ('selectionWorked','leadWorked','turnWorked')}
        def text(row,key):
            value=row.get(key) if isinstance(row,dict) else None
            return value if isinstance(value,str) and value else '(sin registrar)'
        for row in rows:
            expected_counts[text(row,'result')]+=1
            for key in expected_feedback:expected_feedback[key][text(row,key)]+=1
        while True:
            page=app.legacy_history({'offset':offset,'limit':25,'analytics':offset==0})
            require(page['total']==len(rows) and page['matched']==len(rows) and page['offset']==offset)
            require(page['results']==dict(expected_counts) and page['feedback']=={k:dict(v) for k,v in expected_feedback.items()})
            checks['pages']+=1
            if offset==0:
                a=page['analytics']
                require(a['matched']==len(rows) and a['valid']==sum(isinstance(x,dict) for x in rows) and sum(a['matchKinds'].values())==len(rows))
            for row in page['rows']:
                index=row['index'];require(index==len(rows)-1-len(seen))
                seen.append(index);detail=app.legacy_detail({'index':index})
                require(detail['index']==index and canonical(detail['record'])==canonical(rows[index]))
                checks['recordDetails']+=1
                checks['timelines']+=int(detail['timeline']['available'])
            if page['nextOffset'] is None:break
            require(page['rows'] and page['nextOffset']==offset+len(page['rows']))
            offset=page['nextOffset']
        require(len(seen)==len(rows))
        # Exercise the actual filter implementation with independent
        # expected source indices; never infer chronology from storage order.
        for key in ('team','season','result'):
            values={r[key] for r in rows if isinstance(r,dict) and isinstance(r.get(key),str) and 0<len(r[key])<=100}
            for value in sorted(values)[:100]:
                selected=[i for i in range(len(rows)-1,-1,-1) if isinstance(rows[i],dict) and rows[i].get(key)==value]
                filtered=app.legacy_history({key:value,'limit':25})
                require(filtered['matched']==len(selected) and [r['index'] for r in filtered['rows']]==selected[:25])
                checks['filterCases']+=1
        choices=legacy_team_choices(data)
        checks['selectableTeams']=len(choices)
        if meta['schema']==36:
            for team in choices:
                try:d=draft_shape(legacy_draft(app.data,{'key':team['key']}))
                except (ValueError,TypeError,KeyError,AttributeError):
                    checks['conversionRejected']+=1;continue
                drafts.append(d);checks['convertedTeams']+=1
                checks['convertedMembers']+=len(d['members'])
                checks['megaCandidates']+=sum(bool(m['megaForm']) for m in d['members'])
        require(canonical(app.export_backup({'kind':'source'}))==canonical(data))
        require(app.export_raw_backup()==raw and canonical(app.data)==canonical(data))
        with tempfile.TemporaryDirectory(prefix='team-lab-acceptance-') as tmp:
            with BackupArchive(Path(tmp)/'private'/'acceptance.sqlite3') as archive:
                archive.add(raw);verified,restored=archive.get(meta['sha256'])
                require(restored==raw and all(verified[k]==v for k,v in meta.items()))
                require(archive.db.execute('PRAGMA integrity_check').fetchone()==('ok',))
    finally:app.close()
    invalid=sum(not isinstance(row,dict) for row in rows)
    complete=meta['schema']==36 and not invalid and len(drafts)==meta['teams'] and bool(drafts)
    return {'status':'PASS' if complete else 'REVIEW_REQUIRED','engine':meta['engine'],'schema':meta['schema'],
            'logs':meta['logs'],'teams':meta['teams'],'invalidRecords':invalid,
            'pages':checks['pages'],'recordDetails':checks['recordDetails'],'timelines':checks['timelines'],
            'filterCases':checks['filterCases'],'selectableTeams':checks['selectableTeams'],
            'convertedTeams':checks['convertedTeams'],'convertedMembers':checks['convertedMembers'],
            'conversionRejected':checks['conversionRejected'],'megaCandidates':checks['megaCandidates'],
            'exactArchiveRoundtrip':True,'exactRawExport':True,'jsonValuesPreserved':True,'inMemorySourceUnchanged':True,
            'currentEngineSchema':(meta['engine'],meta['schema'])==(52,36),'freshness':'not-certified'},drafts

def catalog_audit(path,sha,drafts):
    if path is None:return {'status':'NOT_VERIFIED','reason':'no-pinned-catalog-supplied'}
    try:load_catalog(Path(path),sha)
    except (ValueError,OSError,TypeError,KeyError):
        return {'status':'FAIL','reason':'catalog-validation-failed'}
    counts=Counter()
    for draft in drafts:
        try:
            r=subprocess.run(['node',str(ROOT/'scripts/trial_audit.mjs'),str(path),sha],
                input=canonical(draft).encode(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=45)
            result=json.loads(r.stdout)
            if result.get('catalogSha256')!=sha or result.get('learningActive') is not False:
                counts['failed']+=1
            elif r.returncode==0 and result.get('status')=='PROJECTED_PASS':
                counts['projected']+=1
                counts['canonicalChanges']+=len(result.get('canonicalChanges',[]))
            elif r.returncode==2 and result.get('status')=='REVIEW_REQUIRED':
                counts['rejected']+=1
            else:counts['failed']+=1
        except subprocess.TimeoutExpired:counts['timeouts']+=1
        except (OSError,ValueError,TypeError,AttributeError):counts['failed']+=1
    return {'status':'PASS' if drafts and counts['projected']==len(drafts) else 'REVIEW_REQUIRED',
            'drafts':len(drafts),'projected':counts['projected'],'rejected':counts['rejected'],'failed':counts['failed'],
            'timeouts':counts['timeouts'],'canonicalChanges':counts['canonicalChanges'],'officialLegality':'unknown'}

def audit_inputs(backup,*,i5b=None,catalog=None,sha=None):
    original=original_check(i5b);drafts=[]
    try:
        raw=bounded(backup,MAX_BYTES)
        result,drafts=backup_audit(raw)
        require(bounded(backup,MAX_BYTES)==raw)
        result['sourceFileUnchanged']=True
    except FileNotFoundError:result={'status':'NOT_VERIFIED','reason':'backup-missing'}
    except (ValueError,TypeError,KeyError,AttributeError,OSError,RuntimeError,sqlite3.Error,OverflowError):
        result={'status':'FAIL','reason':'backup-validation-or-invariant-failed'}
    projection=catalog_audit(catalog,sha,drafts)
    ready=result.get('status')=='PASS' and result.get('currentEngineSchema') and original['status']==projection['status']=='PASS'
    return {'scope':'local-acceptance-inputs-v1','status':'READY_FOR_MANUAL_REVIEW' if ready else 'NOT_READY',
            'backup':result,'original':original,'catalog':projection,
            'visualParityVerified':False,'browserVerified':False,'historicalReplayVerified':False,
            'actualAegisVerified':False,'competitiveValidity':'not-verified','learningActive':False}

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--backup',type=Path,required=True);p.add_argument('--i5b',type=Path)
    p.add_argument('--catalog',type=Path);p.add_argument('--sha256')
    p.add_argument('--structural-only',action='store_true',help='Exit zero for a complete structural backup pass only')
    a=p.parse_args(argv)
    if bool(a.catalog)!=bool(a.sha256):p.error('Supply catalog and SHA-256 together')
    report=audit_inputs(a.backup,i5b=a.i5b,catalog=a.catalog,sha=a.sha256)
    print(json.dumps(report))
    return 0 if report['status']=='READY_FOR_MANUAL_REVIEW' or a.structural_only and report['backup']['status']=='PASS' else 2

if __name__=='__main__':raise SystemExit(main())
