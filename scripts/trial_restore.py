"""Restore native evidence into NEW private databases. No merge, no rewrite.

A hash chain detects accidental corruption, not authenticity. Legacy backup
bytes are never part of the native evidence pack; matching manifest required
when the pack records a legacy source. No upstream code is executed.
"""
import json
import os
import sqlite3
import tempfile
from datetime import datetime
from pathlib import Path
from native_journal import NativeJournal,encode,digest,preview_body,reveal_body,feedback_body,HEX,SID,MAX_EVENT_BYTES
from native_drafts import DraftStore,draft_shape
from native_register import normalize_register,validate_feedback_context

MAX_PACK=128*1024*1024
EVENT_FIELDS={'session','phase','availableAt','previous','sha256','body'}
REGISTER_FIELDS={'session','revision','availableAt','previous','sha256','body'}
PACK_FIELDS={'format','exportedAt','currentCatalogSha256','sourceBackup','sessions','draftRevisions','learningActive'}

def unique(pairs):
    result={}
    for k,v in pairs:
        if k in result:raise ValueError('Duplicate JSON key')
        result[k]=v
    return result

def fail_constant(value):raise ValueError('Non-finite JSON value')

def timestamp(value):
    if not isinstance(value,str) or len(value)>40:raise ValueError('Invalid availability timestamp')
    parsed=datetime.fromisoformat(value)
    if parsed.utcoffset() is None or parsed.utcoffset().total_seconds()!=0 or parsed.isoformat(timespec='microseconds')!=value:
        raise ValueError('Expected canonical UTC timestamp')
    return value

def hexdigest(value):
    if not isinstance(value,str) or not HEX.fullmatch(value):raise ValueError('Invalid fingerprint')
    return value

def check_envelope(value,fields,session):
    if not isinstance(value,dict) or set(value)!=fields or value['session']!=session:raise ValueError('Invalid event envelope')
    timestamp(value['availableAt']);hexdigest(value['sha256'])
    if value['previous'] is not None:hexdigest(value['previous'])
    if digest({k:v for k,v in value.items() if k!='sha256'})!=value['sha256']:raise ValueError('Event hash mismatch')
    raw=encode(value['body'])
    if len(raw)>MAX_EVENT_BYTES:raise ValueError('Event exceeds byte bound')
    return raw.decode()

def restore_session(journal,record):
    if not isinstance(record,dict) or set(record)-{'format','events','clientReported','register'} or record.get('format')!='team-lab-native-journal-v1' or record.get('clientReported') is not True:
        raise ValueError('Invalid native session record')
    events=record.get('events')
    if not isinstance(events,dict) or set(events) not in ({'preview'},{'preview','reveal'},{'preview','reveal','feedback'}):raise ValueError('Invalid native phase sequence')
    pre=events['preview'];sid=pre.get('session') if isinstance(pre,dict) else None
    if not isinstance(sid,str) or not SID.fullmatch(sid):raise ValueError('Invalid session id')
    previous=None;at=None
    for phase in ('preview','reveal','feedback'):
        if phase not in events:break
        e=events[phase];raw=check_envelope(e,EVENT_FIELDS,sid)
        if e['phase']!=phase or e['previous']!=previous or at and e['availableAt']<at:raise ValueError('Broken phase chain')
        b=e['body']
        if phase=='preview':
            if not isinstance(b,dict) or not isinstance(b.get('input'),dict):raise ValueError('Invalid preview body')
            preview_body(b,hexdigest(b['input'].get('catalogSha256')))
        elif phase=='reveal':
            reveal_body({'id':sid,'live':b})
            if b['revision']!=pre['body']['preview']['revision']:raise ValueError('Reveal revision mismatch')
        else:feedback_body({'id':sid,**b},events['reveal']['body'])
        journal.db.execute('INSERT INTO native_events VALUES(?,?,?,?,?,?)',(sid,phase,e['availableAt'],e['previous'],e['sha256'],raw))
        previous=e['sha256'];at=e['availableAt']
    if 'register' in record:
        register=record['register']
        if not isinstance(register,dict) or set(register)!={'format','revisions'} or register['format']!='team-lab-native-register-v1' or not isinstance(register['revisions'],list) or not register['revisions'] or 'reveal' not in events:raise ValueError('Invalid register chain')
        for i,e in enumerate(register['revisions'],1):
            raw=check_envelope(e,REGISTER_FIELDS,sid)
            if type(e['revision']) is not int or e['revision']!=i:raise ValueError('Invalid register revision')
            b=e['body']
            if not isinstance(b,dict) or set(b)!={'kind','revealSha256','feedbackSha256','reason','draft'} or not isinstance(b['reason'],str) or len(b['reason'])>500 or (b['kind']=='correction')!=bool(b['reason'].strip()):raise ValueError('Invalid register body')
            draft=normalize_register(b['draft'],pre['body'],events['reveal']['body'])
            if b['kind']=='final':
                if 'feedback' not in events:raise ValueError('Final register requires feedback')
                validate_feedback_context(draft,events['reveal']['body'],events['feedback']['body'])
            journal.db.execute('INSERT INTO native_register VALUES(?,?,?,?,?,?)',(sid,i,e['availableAt'],e['previous'],e['sha256'],raw))
    # Re-read with the actual journal verifier, compare original envelopes.
    if journal.detail({'id':sid})!=record:raise ValueError('Restored session differs from source')

def restore_draft(store,value):
    fields={'id','created','catalogSha256','catalogMatches','draft'}
    if not isinstance(value,dict) or set(value)!=fields:raise ValueError('Invalid saved draft')
    key=hexdigest(value['id']);catalog=hexdigest(value['catalogSha256']);created=timestamp(value['created']);draft=draft_shape(value['draft'])
    if type(value['catalogMatches']) is not bool or value['catalogMatches']!=(catalog==store.catalog_sha) or digest({'catalog':catalog,'draft':draft})!=key:raise ValueError('Draft fingerprint mismatch')
    store.db.execute('INSERT INTO drafts VALUES(?,?,?,?)',(key,created,catalog,encode(draft).decode()))
    if store.get({'id':key})!=value:raise ValueError('Restored draft differs')

def restore_pack(source,target,catalog_sha,source_meta):
    source=Path(source);target=Path(target);hexdigest(catalog_sha)
    if os.name=='nt':raise RuntimeError('Restore requires private POSIX file permissions')
    if 'private' not in target.resolve().parts or target.suffix!='.sqlite3':raise ValueError('Expected new private journal path')
    draft_target=target.with_name(target.stem+'-drafts.sqlite3')
    if os.path.lexists(target) or os.path.lexists(draft_target):raise FileExistsError('Restore refuses existing journal or drafts')
    if not source.is_file():raise ValueError('Missing evidence pack')
    with source.open('rb') as file:raw=file.read(MAX_PACK+1)
    if len(raw)>MAX_PACK:raise ValueError('Evidence pack too large')
    pack=json.loads(raw,object_pairs_hook=unique,parse_constant=fail_constant)
    if not isinstance(pack,dict) or set(pack)!=PACK_FIELDS or pack['format']!='team-lab-trial-evidence-v1' or pack['learningActive'] is not False or pack['currentCatalogSha256']!=catalog_sha:
        raise ValueError('Evidence pack format/catalog mismatch')
    timestamp(pack['exportedAt'])
    if pack['sourceBackup']!=source_meta:raise ValueError('Source backup manifest mismatch; use the original source backup/config')
    if not isinstance(pack['sessions'],list) or not isinstance(pack['draftRevisions'],list):raise ValueError('Invalid evidence collections')
    target.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.restore-',dir=target.parent) as temp:
        staged=Path(temp)/'journal.sqlite3';staged_drafts=Path(temp)/'drafts.sqlite3'
        journal=NativeJournal(staged,catalog_sha);drafts=None
        try:
            drafts=DraftStore(staged_drafts,catalog_sha)
            with journal.db,drafts.db:
                journal.db.execute('BEGIN IMMEDIATE');drafts.db.execute('BEGIN IMMEDIATE')
                for record in pack['sessions']:restore_session(journal,record)
                for revision in pack['draftRevisions']:restore_draft(drafts,revision)
            if journal.export_sessions()!=sorted(pack['sessions'],key=lambda r:r['events']['preview']['session']):raise ValueError('Restored session collection mismatch')
            if drafts.export_revisions()!=sorted(pack['draftRevisions'],key=lambda d:(d['created'],d['id'])):raise ValueError('Restored draft collection mismatch')
            if journal.db.execute('PRAGMA integrity_check').fetchone()[0]!='ok' or drafts.db.execute('PRAGMA integrity_check').fetchone()[0]!='ok':raise ValueError('Database integrity check failed')
        finally:
            journal.close()
            if drafts:drafts.close()
        # Publish only after every record validates. No replace semantics.
        # Link drafts first; journal is the commit marker for a usable pair.
        created=[]
        try:
            for src,dst in ((staged_drafts,draft_target),(staged,target)):
                os.link(src,dst);created.append((src,dst))
        except BaseException:
            for src,dst in reversed(created):
                if os.path.samestat(src.stat(),dst.stat()):dst.unlink()
            raise
    return {'status':'PASS','sessions':len(pack['sessions']),'draftRevisions':len(pack['draftRevisions']),
            'registerRevisions':sum(len(r.get('register',{}).get('revisions',[])) for r in pack['sessions']),
            'hashChainsVerified':True,'sourceBackupMatched':True,'learningActive':False,'authenticityVerified':False}
