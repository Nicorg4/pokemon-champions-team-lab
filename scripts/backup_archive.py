"""Lossless private backup archive; never normalize or feed archived logs into learning."""
import argparse
import hashlib
import json
import os
import sqlite3
from pathlib import Path
from session_store import timestamp

MAX_BYTES=128*1024*1024


def manifest(raw):
    if not isinstance(raw,bytes) or len(raw)>MAX_BYTES:raise ValueError('Expected bounded raw backup bytes')
    data=json.loads(raw)
    state=data.get('state') if isinstance(data,dict) else None
    if not isinstance(state,dict) or not isinstance(data.get('teams'),dict) or not isinstance(state.get('logs'),list):raise ValueError('Expected backup state, teams and logs')
    if type(state.get('dataSchemaVersion')) is not int or type(state.get('engineVersion')) is not int:raise ValueError('Explicit engine/schema versions required')
    return {'sha256':hashlib.sha256(raw).hexdigest(),'bytes':len(raw),'engine':state['engineVersion'],'schema':state['dataSchemaVersion'],'logs':len(state['logs']),'teams':len(data['teams'])}


class BackupArchive:
    """Local SQLite raw-byte archive, separate from session/learning storage."""
    def __init__(self,path):
        self.path=Path(path).resolve()
        if 'private' not in self.path.parts or self.path.suffix!='.sqlite3':raise ValueError('Archive must be a .sqlite3 file under private/')
        self.path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
        fd=os.open(self.path,os.O_CREAT|os.O_RDWR,0o600);os.close(fd)
        if self.path.stat().st_mode & 0o077:raise PermissionError('Archive permissions must be private (0600)')
        self.db=sqlite3.connect(self.path,timeout=5)
        version=self.db.execute('PRAGMA user_version').fetchone()[0]
        tables={r[0] for r in self.db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if version not in (0,1) or tables-{'raw_backups'}:
            self.close();raise ValueError('Unexpected archive schema; use a separate file')
        with self.db:
            self.db.executescript('''CREATE TABLE IF NOT EXISTS raw_backups(sha256 TEXT PRIMARY KEY, imported_at TEXT NOT NULL, manifest TEXT NOT NULL, raw BLOB NOT NULL);
            CREATE TRIGGER IF NOT EXISTS raw_no_update BEFORE UPDATE ON raw_backups BEGIN SELECT RAISE(ABORT,'append-only'); END;
            CREATE TRIGGER IF NOT EXISTS raw_no_delete BEFORE DELETE ON raw_backups BEGIN SELECT RAISE(ABORT,'append-only'); END;
            PRAGMA user_version=1;''')
    def __enter__(self):return self
    def __exit__(self,*_):self.close()
    def close(self):self.db.close()
    def get(self,sha):
        row=self.db.execute('SELECT imported_at,manifest,raw FROM raw_backups WHERE sha256=?',(sha,)).fetchone()
        if row is None:raise ValueError('Unknown backup hash')
        at,stored,raw=row;actual=manifest(raw)
        if actual['sha256']!=sha or actual!=json.loads(stored):raise RuntimeError('Raw backup integrity mismatch')
        return {'importedAt':at,**actual},raw
    def add(self,raw):
        meta=manifest(raw);sha=meta['sha256']
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            exists=self.db.execute('SELECT 1 FROM raw_backups WHERE sha256=?',(sha,)).fetchone()
            if not exists:self.db.execute('INSERT INTO raw_backups VALUES(?,?,?,?)',(sha,timestamp(),json.dumps(meta),raw))
            result,verified=self.get(sha)
            if verified!=raw:raise RuntimeError('Backup digest collision or mismatch')
        return result
    def export(self,sha,path):
        meta,raw=self.get(sha);path=Path(path).resolve()
        if 'private' not in path.parts or path.suffix!='.json':raise ValueError('Export requires a new private JSON path')
        path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
        fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
        with os.fdopen(fd,'wb') as f:f.write(raw)
        return meta


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('archive',type=Path);sub=p.add_subparsers(dest='command',required=True)
    a=sub.add_parser('add');a.add_argument('backup',type=Path)
    v=sub.add_parser('verify');v.add_argument('sha256')
    e=sub.add_parser('export');e.add_argument('sha256');e.add_argument('output',type=Path)
    a=p.parse_args()
    if a.command!='add' and not a.archive.is_file():raise ValueError('Expected existing archive')
    with BackupArchive(a.archive) as store:
        report=store.add(a.backup.read_bytes()) if a.command=='add' else store.export(a.sha256,a.output) if a.command=='export' else store.get(a.sha256)[0]
    print(json.dumps(report),flush=True)

if __name__=='__main__':main()
