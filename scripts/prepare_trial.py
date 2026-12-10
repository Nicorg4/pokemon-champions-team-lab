"""One-time, local trial setup. No upstream code is run in daily usage.

Adopt a trusted, explicitly hash-pinned catalog, or deliberately build
one from a fresh pinned checkout in a temporary directory. The build is
NOT sandboxed. Prefer a disposable account/VM without private inputs.
"""
import argparse
import hashlib
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path
from backup_archive import manifest,MAX_BYTES
from native_catalog import load_catalog,REVISION,MAX_CATALOG_BYTES
from trial import ROOT,CONFIG,create_config,private_path

UPSTREAM='https://github.com/smogon/pokemon-showdown.git'
CATALOG='private/catalog/showdown-md.json'
BACKUP='private/backup.json'

def bounded(path,limit):
    with Path(path).open('rb') as f:raw=f.read(limit+1)
    if len(raw)>limit:raise ValueError('Input exceeds byte limit')
    return raw

def write_new(path,raw):
    """Accept an identical existing file, never replace a different one."""
    path=Path(path)
    if path.exists():
        if bounded(path,len(raw))!=raw:raise ValueError('Existing input differs: '+str(path.name))
        return False
    path.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    fd=os.open(path,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    try:
        with os.fdopen(fd,'wb') as f:f.write(raw)
    except BaseException:
        path.unlink(missing_ok=True);raise
    return True

def adopt(root,config,catalog,sha,backup=None,*,port=8765):
    root=Path(root).resolve();config=Path(config).resolve()
    if not config.is_relative_to((root/'private').resolve()) or config.suffix!='.json':raise ValueError('Private config required')
    if config.exists():raise FileExistsError('Existing config; use trial.py check/run instead')
    source=Path(catalog)
    load_catalog(source,sha)
    raw=bounded(source,MAX_CATALOG_BYTES)
    if hashlib.sha256(raw).hexdigest()!=sha:raise ValueError('Catalog changed during setup')
    legacy=bounded(backup,MAX_BYTES) if backup is not None else None
    if legacy is not None:manifest(legacy)
    targets=[(private_path(root,CATALOG,'.json'),raw)]
    if legacy is not None:targets.append((private_path(root,BACKUP,'.json'),legacy))
    if any(p==config for p,_ in targets):raise ValueError('Separate config and inputs required')
    created=[]
    try:
        for p,b in targets:
            if write_new(p,b):created.append(p)
        create_config(root,config,CATALOG,sha,BACKUP if legacy is not None else None,'private/native.sqlite3',port)
    except BaseException:
        for p in reversed(created):p.unlink(missing_ok=True)
        raise
    return {'status':'PASS','catalogSha256':sha,'backup':manifest(legacy) if legacy is not None else None,'officialLegality':'unknown','learningActive':False}

def build_catalog(root,temp,run=subprocess.run):
    root=Path(root).resolve();temp=Path(temp).resolve()
    def command(args,cwd,timeout,capture=False):
        return run(args,cwd=cwd,check=True,timeout=timeout,text=True,stdout=subprocess.PIPE if capture else None)
    version=command(['node','--version'],temp,10,True).stdout.strip()
    m=re.fullmatch(r'v(\d+)\.(\d+)\.(\d+)',version)
    if not m or tuple(map(int,m.groups()))<(22,18,0) or int(m[1])!=22:raise ValueError('Use Node 22.18+ (major 22)')
    upstream=temp/'source';upstream.mkdir()
    command(['git','init','--quiet'],upstream,30)
    command(['git','remote','add','origin',UPSTREAM],upstream,30)
    command(['git','fetch','--depth=1','origin',REVISION],upstream,300)
    command(['git','checkout','--detach','FETCH_HEAD'],upstream,60)
    actual=command(['git','rev-parse','HEAD'],upstream,10,True).stdout.strip()
    if actual!=REVISION:raise ValueError('Pinned checkout mismatch')
    command(['npm','ci','--omit=dev','--ignore-scripts'],upstream,600)
    command(['node','build'],upstream,600)
    command(['node',str(root/'scripts/check_showdown_catalog.mjs'),str(upstream)],root,180)
    out=temp/'private'/'catalog.json'
    result=command(['node',str(root/'scripts/showdown-source.mjs'),'catalog',str(upstream),str(out)],root,180,True)
    report=json.loads(result.stdout.strip().splitlines()[-1])
    if report.get('status')!='PASS' or report.get('revision')!=REVISION:raise ValueError('Catalog compiler did not pass')
    sha=report.get('sha256')
    load_catalog(out,sha)
    return out,sha

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--config',type=Path,default=CONFIG);p.add_argument('--backup',type=Path);p.add_argument('--port',type=int,default=8765)
    mode=p.add_mutually_exclusive_group(required=True);mode.add_argument('--catalog',type=Path);mode.add_argument('--build-catalog',action='store_true')
    p.add_argument('--sha256');p.add_argument('--accept-upstream-risk',action='store_true')
    p.add_argument('--catalog-only',action='store_true',help='Build only the inert catalog; do not create trial config')
    a=p.parse_args()
    if os.name=='nt':p.error('Use Linux/macOS or WSL in its Linux filesystem')
    if a.config.exists() and not a.catalog_only:p.error('Config already exists; use trial.py check/run')
    if a.catalog:
        if not a.sha256 or a.accept_upstream_risk or a.catalog_only:p.error('Existing catalog requires an explicit SHA-256')
        r=adopt(ROOT,a.config,a.catalog,a.sha256,a.backup,port=a.port)
    else:
        if a.sha256 or not a.accept_upstream_risk:p.error('Fresh build requires --accept-upstream-risk; read M15/M25 security notes')
        if a.backup:p.error('Build mode must not receive a private backup; prepare catalog in a disposable environment, then adopt it separately')
        # Build first, adopt only inert catalog JSON. No user data passed
        # to upstream. Temporary directories are not a security sandbox.
        with tempfile.TemporaryDirectory(prefix='team-lab-source-') as temp:
            path,sha=build_catalog(ROOT,temp)
            if a.catalog_only:
                write_new(private_path(ROOT,CATALOG,'.json'),bounded(path,MAX_CATALOG_BYTES))
                r={'status':'PASS','catalogSha256':sha,'catalog':CATALOG,'officialLegality':'unknown'}
            else:r=adopt(ROOT,a.config,path,sha,None,port=a.port)
    print(json.dumps(r));print('Catálogo preparado; adoptalo con su SHA-256 en el entorno de juego.' if a.catalog_only else 'Preparado. Ejecutá python3 scripts/trial.py')
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,RuntimeError,subprocess.SubprocessError) as e:raise SystemExit('Setup: '+str(e))
