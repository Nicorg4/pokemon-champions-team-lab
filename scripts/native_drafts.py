"""Explicit local draft revisions; no legacy or learning writes."""
import json
import os
import re
import sqlite3
from pathlib import Path
from native_journal import encode,digest,now

STATS=('HP','Atk','Def','SpA','SpD','Spe')
TEXT=('name','item','ability','nature','megaForm','megaAbility')
def draft_shape(d):
    if not isinstance(d,dict) or set(d)!={'name','members'} or not isinstance(d['name'],str) or not d['name'].strip() or len(d['name'])>80 or not isinstance(d['members'],list) or len(d['members'])!=6:
        raise ValueError('Invalid draft')
    for m in d['members']:
        if not isinstance(m,dict) or set(m)!=set(TEXT)|{'points','moves'} or any(not isinstance(m[k],str) or len(m[k])>100 for k in TEXT):
            raise ValueError('Invalid build')
        p=m['points']
        if not isinstance(p,dict) or set(p)!=set(STATS) or any(type(v) is not int or not 0<=v<=32 for v in p.values()) or sum(p.values())>66:
            raise ValueError('Invalid points')
        if not isinstance(m['moves'],list) or len(m['moves'])!=4 or any(not isinstance(x,str) or len(x)>100 for x in m['moves']):
            raise ValueError('Invalid moves')
    return d

class DraftStore:
    def __init__(self,path,catalog_sha):
        self.path=Path(path).resolve();self.catalog_sha=catalog_sha
        if 'private' not in self.path.parts or self.path.suffix!='.sqlite3':raise ValueError('Private draft database required')
        self.path.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
        fd=os.open(self.path,os.O_CREAT|os.O_RDWR,0o600);os.close(fd)
        if os.name!='nt' and self.path.stat().st_mode&0o077:raise PermissionError('Draft database must be private')
        self.db=sqlite3.connect(self.path,timeout=5,check_same_thread=False)
        version=self.db.execute('PRAGMA user_version').fetchone()[0]
        tables={r[0] for r in self.db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if version not in (0,1) or tables-{'drafts'} or version==0 and tables:
            self.close();raise ValueError('Separate draft database required')
        with self.db:
            self.db.executescript("""CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY,created TEXT NOT NULL,catalog TEXT NOT NULL,body TEXT NOT NULL);
            CREATE TRIGGER IF NOT EXISTS drafts_no_update BEFORE UPDATE ON drafts BEGIN SELECT RAISE(ABORT,'append-only'); END;
            CREATE TRIGGER IF NOT EXISTS drafts_no_delete BEFORE DELETE ON drafts BEGIN SELECT RAISE(ABORT,'append-only'); END;
            PRAGMA user_version=1;""")
    def close(self):self.db.close()
    def save(self,value):
        if set(value)!={'draft'}:raise ValueError('Expected draft')
        d=draft_shape(value['draft']);key=digest({'catalog':self.catalog_sha,'draft':d})
        with self.db:
            self.db.execute('INSERT OR IGNORE INTO drafts VALUES(?,?,?,?)',(key,now(),self.catalog_sha,encode(d).decode()))
        return self.get({'id':key})
    def get(self,value):
        if set(value)!={'id'} or not isinstance(value['id'],str) or not re.fullmatch('[0-9a-f]{64}',value['id']):raise ValueError('Invalid draft id')
        row=self.db.execute('SELECT created,catalog,body FROM drafts WHERE id=?',(value['id'],)).fetchone()
        if not row:raise ValueError('Unknown draft')
        created,catalog,body=row;d=draft_shape(json.loads(body))
        if digest({'catalog':catalog,'draft':d})!=value['id']:raise RuntimeError('Draft integrity failure')
        return {'id':value['id'],'created':created,'catalogSha256':catalog,'catalogMatches':catalog==self.catalog_sha,'draft':d}
    def list(self):
        rows=self.db.execute('SELECT id FROM drafts ORDER BY created DESC,id LIMIT 100').fetchall()
        out=[]
        for (key,) in rows:
            r=self.get({'id':key});d=r.pop('draft');out.append({**r,'name':d['name']})
        return out

    def export_revisions(self,max_bytes=16*1024*1024):
        with self.db:
            self.db.execute('BEGIN')
            rows=self.db.execute('SELECT id FROM drafts ORDER BY created,id').fetchall()
            out=[];size=0
            for (key,) in rows:
                item=self.get({'id':key});size+=len(encode(item))
                if size>max_bytes:raise ValueError('Draft export exceeds byte limit')
                out.append(item)
            return out
