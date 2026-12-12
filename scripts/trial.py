"""Launch the local competitive trial from an explicitly pinned catalog.

No automatic upstream downloads, code execution, catalog trust-on-first-use,
or legacy migration. Python standard library only.
"""
import argparse
import json
import os
import signal
import sqlite3
import subprocess
import webbrowser
from pathlib import Path
from backup_archive import manifest, MAX_BYTES
from native_catalog import load_catalog
from native_journal import NativeJournal,encode,now
from native_drafts import DraftStore,draft_shape
from native_legacy_bridge import legacy_team_choices,legacy_draft
from data_workspace import DataWorkspace
from local_app import Server
from trial_version import TRIAL_VERSION
from trial_sprites import LocalSprites
from trial_restore import restore_pack

ROOT=Path(__file__).resolve().parents[1]
CONFIG=ROOT/'private'/'trial.json'

def private_path(root,value,suffix):
    if not isinstance(value,str) or not value or Path(value).is_absolute():raise ValueError('Expected relative private path')
    p=(root/value).resolve()
    if not p.is_relative_to((root/'private').resolve()) or p.suffix!=suffix:raise ValueError('Path must be inside private/ with suffix '+suffix)
    return p

def load_trial(root,config):
    root=Path(root).resolve();config=Path(config).resolve()
    if not config.is_relative_to((root/'private').resolve()):raise ValueError('Config must be in private/')
    with config.open('rb') as f:raw=f.read(16385)
    if len(raw)>16384:raise ValueError('Config too large')
    def unique(pairs):
        obj={}
        for k,v in pairs:
            if k in obj:raise ValueError('Duplicate config key')
            obj[k]=v
        return obj
    c=json.loads(raw,object_pairs_hook=unique)
    if not isinstance(c,dict) or set(c)!={'format','catalog','catalogSha256','backup','journal','port'} or c['format']!='team-lab-trial-v1':raise ValueError('Invalid trial config')
    if type(c['port']) is not int or not 0<=c['port']<=65535:raise ValueError('Invalid port')
    catalog=load_catalog(private_path(root,c['catalog'],'.json'),c['catalogSha256'])
    journal=private_path(root,c['journal'],'.sqlite3')
    backup=None;meta=None
    if c['backup'] is not None:
        with private_path(root,c['backup'],'.json').open('rb') as f:backup=f.read(MAX_BYTES+1)
        meta=manifest(backup)
    return c,catalog,journal,backup,meta

def create_config(root,path,catalog,sha,backup,journal,port):
    root=Path(root).resolve();path=Path(path).resolve()
    if not path.is_relative_to((root/'private').resolve()) or path.suffix!='.json':raise ValueError('Use a private JSON config')
    c={'format':'team-lab-trial-v1','catalog':catalog,'catalogSha256':sha,'backup':backup,'journal':journal,'port':port}
    load_catalog(private_path(root,catalog,'.json'),sha)
    target=private_path(root,journal,'.sqlite3')
    if target==path:raise ValueError('Separate config and journal required')
    if backup is not None:
        with private_path(root,backup,'.json').open('rb') as f:manifest(f.read(MAX_BYTES+1))
    if type(port) is not int or not 0<=port<=65535:raise ValueError('Invalid port')
    path.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w',encoding='utf-8') as f:json.dump(c,f,indent=2);f.write('\n')
    return c

def export_trial(root,output,catalog,journal_path,meta):
    target=private_path(root,output,'.json')
    if target.exists():raise FileExistsError('Export requires a new file')
    if not journal_path.is_file():raise ValueError('No native journal to export')
    draft_path=journal_path.with_name(journal_path.stem+'-drafts.sqlite3')
    journal=NativeJournal(journal_path,catalog['sha256'])
    try:sessions=journal.export_sessions()
    finally:journal.close()
    revisions=[]
    if draft_path.is_file():
        drafts=DraftStore(draft_path,catalog['sha256'])
        try:revisions=drafts.export_revisions()
        finally:drafts.close()
    # Deliberately omit source backup bytes, legacy logs and local paths.
    pack={'format':'team-lab-trial-evidence-v1','exportedAt':now(),'currentCatalogSha256':catalog['sha256'],
          'sourceBackup':meta,'sessions':sessions,'draftRevisions':revisions,'learningActive':False}
    raw=encode(pack)+b'\n'
    if len(raw)>128*1024*1024:raise ValueError('Evidence pack exceeds byte limit')
    target.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    fd=os.open(target,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    try:
        with os.fdopen(fd,'wb') as f:f.write(raw)
    except BaseException:
        target.unlink(missing_ok=True);raise
    return {'status':'PASS','sessions':len(sessions),'draftRevisions':len(revisions),'bytes':len(raw)}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--config',type=Path,default=CONFIG)
    sub=p.add_subparsers(dest='command')
    init=sub.add_parser('init');init.add_argument('--catalog',default='private/catalog/showdown-md.json');init.add_argument('--sha256',required=True)
    init.add_argument('--backup');init.add_argument('--journal',default='private/native.sqlite3');init.add_argument('--port',type=int,default=8765)
    sub.add_parser('check')
    sub.add_parser('teams')
    audit=sub.add_parser('audit');which=audit.add_mutually_exclusive_group(required=True);which.add_argument('--team');which.add_argument('--draft',type=Path)
    exp=sub.add_parser('export');exp.add_argument('output')
    restore=sub.add_parser('restore');restore.add_argument('input')
    run=sub.add_parser('run');run.add_argument('--no-browser',action='store_true')
    a=p.parse_args()
    if a.command=='init':
        create_config(ROOT,a.config,a.catalog,a.sha256,a.backup,a.journal,a.port)
        print('Config creada. Ejecutá python scripts/trial.py');return
    c,catalog,path,raw,meta=load_trial(ROOT,a.config)
    if a.command=='check':
        print(json.dumps({'status':'PASS','trialVersion':TRIAL_VERSION,'catalogSha256':catalog['sha256'],'backup':meta,'journalExists':path.is_file(),'officialLegality':'unknown','learningActive':False}))
        return
    if a.command=='teams':
        print(json.dumps({'teams':legacy_team_choices(json.loads(raw)) if raw is not None else [],'sourceBackup':meta},ensure_ascii=False));return
    if a.command=='audit':
        if a.team is not None:
            if raw is None:raise ValueError('No source backup configured')
            draft=legacy_draft(json.loads(raw),{'key':a.team})
        else:
            with a.draft.open('rb') as f:body=f.read(65537)
            if len(body)>65536:raise ValueError('Draft too large')
            draft=json.loads(body)
        draft_shape(draft)
        result=subprocess.run(['node',str(ROOT/'scripts/trial_audit.mjs'),str(private_path(ROOT,c['catalog'],'.json')),catalog['sha256']],input=encode(draft),timeout=45)
        if result.returncode:raise SystemExit(result.returncode)
        return
    if os.name=='nt':raise RuntimeError('Native trial currently requires POSIX private file permissions; use Linux/macOS or WSL inside its Linux filesystem')
    if a.command=='export':
        print(json.dumps(export_trial(ROOT,a.output,catalog,path,meta)));return
    if a.command=='restore':
        print(json.dumps(restore_pack(private_path(ROOT,a.input,'.json'),path,catalog['sha256'],meta)));return
    def stop(*_):raise KeyboardInterrupt
    signal.signal(signal.SIGINT,stop);signal.signal(signal.SIGTERM,stop)
    journal=NativeJournal(path,catalog['sha256'])
    drafts=None
    try:
        draft_path=path.with_name(path.stem+'-drafts.sqlite3')
        drafts=DraftStore(draft_path,catalog['sha256'])
        app=DataWorkspace(raw,catalog,journal,trial=True,drafts=drafts,sprites=LocalSprites(ROOT/'private'/'sprites',catalog['catalog']))
        server=Server(app,c['port'])
    except BaseException:
        journal.close()
        if drafts:drafts.close()
        raise
    with server:
        print('Competitive Trial '+TRIAL_VERSION+' · M23 experimental · datos locales · '+server.origin,flush=True)
        if not getattr(a,'no_browser',False):
            try:webbrowser.open(server.origin)
            except Exception:pass
        try:server.serve_forever()
        except KeyboardInterrupt:pass

if __name__=='__main__':
    try:main()
    except (ValueError,OSError,RuntimeError,TypeError,KeyError,sqlite3.Error,subprocess.SubprocessError) as e:raise SystemExit('Trial: '+str(e))
