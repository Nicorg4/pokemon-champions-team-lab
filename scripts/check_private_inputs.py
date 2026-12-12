"""Check private input readiness without exposing builds, logs, or source bytes."""
import argparse
import hashlib
import json
from pathlib import Path

from build_node_bundle import verify_bundle
from md_catalog import BASE_REF, HASHES, read_projection

I5B_REF='dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d'

def result(status,reason=None,**details):
    return {'status':status,**({'reason':reason} if reason else {}),**details}

def html_check(path,expected):
    try:
        digest=hashlib.sha256(Path(path).read_bytes()).hexdigest()
    except FileNotFoundError:return result('MISSING','artifact-not-found')
    except OSError:return result('FAIL','artifact-unreadable')
    return result('PASS') if digest==expected else result('FAIL','reference-hash-mismatch')

def bundle_check(path):
    try:
        data=json.loads(Path(path).read_text(encoding='utf-8'))
        verified=verify_bundle(data)
        if verified['referenceSha256']!=BASE_REF:return result('FAIL','not-gk01-reference')
    except FileNotFoundError:return result('MISSING','bundle-not-found')
    except (ValueError,TypeError,KeyError,AttributeError,UnicodeError,OSError):
        return result('FAIL','bundle-format-or-hash-invalid')
    return result('PASS')

def projection_check(path):
    path=Path(path)
    missing=[name for name in HASHES if not (path/name).is_file()]
    if missing:return result('MISSING','projection-files-missing',missing=missing)
    try:read_projection(path)
    except (ValueError,TypeError,KeyError,IndexError,UnicodeError,OSError):
        return result('FAIL','projection-format-or-hash-invalid')
    return result('PASS',files=len(HASHES))

def backup_check(path):
    try:data=json.loads(Path(path).read_text(encoding='utf-8'))
    except FileNotFoundError:return result('MISSING','backup-not-found')
    except (ValueError,UnicodeError,OSError):return result('FAIL','backup-unreadable-or-invalid-json')
    if not isinstance(data,dict):return result('FAIL','backup-not-object')
    state,teams=data.get('state'),data.get('teams')
    if not isinstance(state,dict) or not isinstance(teams,dict):
        return result('FAIL','backup-state-or-teams-missing')
    if state.get('engineVersion')!=52 or state.get('dataSchemaVersion')!=36:
        return result('FAIL','unexpected-engine-or-schema')
    logs=state.get('logs')
    if not isinstance(logs,list) or any(not isinstance(row,dict) for row in logs):
        return result('FAIL','invalid-log-container')
    if not teams or any(not isinstance(t,dict) or not isinstance(t.get('members'),list) or
                        len(t['members'])!=6 or any(not isinstance(m,dict) for m in t['members'])
                        for t in teams.values()):
        return result('FAIL','invalid-six-member-team-container')
    # Count is a diagnostic only: it cannot prove newest backup or metadata parity.
    return result('PASS',teams=len(teams),logs=len(logs),freshness='not-certified',
                  olderThanM12LogCount=len(logs)<336)

def report(*,bundle,projection,backup,i5b,gk01):
    checks={'bundle':bundle_check(bundle),'projection':projection_check(projection),
            'backup':backup_check(backup),'i5b':html_check(i5b,I5B_REF),'gk01':html_check(gk01,BASE_REF)}
    passed=lambda *keys:all(checks[key]['status']=='PASS' for key in keys)
    return {'scope':'input-preflight-only','checks':checks,
            'readiness':{'diagnostics':passed('bundle','projection'),
                         'session':passed('bundle','projection','backup'),
                         'legacy':passed('i5b','gk01','backup')},
            'gk01BundleCanBeBuilt':passed('gk01'),
            'runtimeVerified':False,'legalityVerified':False,'historicalRegressionVerified':False}

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--bundle',type=Path,default=Path('private/node-gk01-bundle.json'))
    p.add_argument('--projection',type=Path,default=Path('private/md'))
    p.add_argument('--backup',type=Path,default=Path('private/backup.json'))
    p.add_argument('--i5b',type=Path,default=Path('private/legacy/pokemon_champions_team_lab_engine52_rr25dev_i5b_aegis.html'))
    p.add_argument('--gk01',type=Path,default=Path('private/legacy/pokemon_champions_team_lab_engine52_i5b_gk01_partial.html'))
    p.add_argument('--require',choices=('diagnostics','session','legacy'),default='diagnostics')
    a=p.parse_args(argv)
    output=report(bundle=a.bundle,projection=a.projection,backup=a.backup,i5b=a.i5b,gk01=a.gk01)
    ready=output['readiness'][a.require]
    print(json.dumps({**output,'required':a.require,'status':'PASS' if ready else 'NOT_READY'}),flush=True)
    return 0 if ready else 2

if __name__=='__main__':
    raise SystemExit(main())
