"""Append-only native decision journal, separate from legacy data and ranking.

Client-reported decisions, not a signed or independently recomputed engine
record. Availability comes from the local server, not client timestamps.
"""
from collections import defaultdict
from native_opponent_evidence import aggregate as aggregate_opponent_observations,MAX_SESSIONS
from native_register import normalize_register,blank_register,opponent_facts,selection_conflicts,validate_feedback_context,action_comparison,normalize_feedback_draft,feedback_observation_quality
import hashlib
import json
import os
import re
import sqlite3
import threading
import uuid
from datetime import datetime,timezone
from pathlib import Path

MAX_EVENT_BYTES=4*1024*1024
REVISION='native-decision-m16-v1'
UNIFIED_REVISION='native-decision-m23-v1'
INTEGRATED_REVISION='native-decision-m31-v1'
REVISIONS=(REVISION,UNIFIED_REVISION,INTEGRATED_REVISION)
SOURCE_REVISION='dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24'
HEX=re.compile(r'[0-9a-f]{64}')
SID=re.compile(r'[0-9a-f]{32}')

def encode(value):
    return json.dumps(value,sort_keys=True,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode('utf-8')

def digest(value):return hashlib.sha256(encode(value)).hexdigest()
def now():return datetime.now(timezone.utc).isoformat(timespec='microseconds')
def slots(value,n):
    return isinstance(value,list) and len(value)==n and all(type(x) is int and 1<=x<=6 for x in value) and len(set(value))==n

def selection(value):
    return (isinstance(value,dict) and slots(value.get('bring'),4) and slots(value.get('lead'),2)
            and set(value['lead'])<=set(value['bring']) and
            (value.get('mega') is None or type(value.get('mega')) is int and value['mega'] in value['lead']))

def integrated_policy(value,phase):
    if value.get('revision')!=INTEGRATED_REVISION:return
    p=value.get('candidatePolicy')
    if not isinstance(p,dict) or p.get('controlRevision')!=UNIFIED_REVISION or any(p.get(k) is not False for k in ('learningActive','historyUsed','automaticPromotion','selectionUsedHoldout','independentGameEvidence')) or 'probabilities' not in p or p['probabilities'] is not None:
        raise ValueError('Invalid M31 policy provenance')
    if phase=='preview':
        rank=p.get('selectedControlRank')
        if type(rank) is not int or not 1<=rank<=15 or not selection(p.get('controlTop')) or p.get('previewPlanSource') not in ('mixed-training','M23'):
            raise ValueError('Invalid M31 preview policy')
        if value['top'].get('controlRank',1)!=rank:raise ValueError('M31 selected rank mismatch')
    else:
        if not selection(p.get('lockedSelection')) or any(p['lockedSelection'][k]!=value[k] for k in ('bring','lead','mega')) or type(p.get('selectionOverride')) is not bool or p.get('livePlanSource') not in ('mixed-training','M23-same-selection'):
            raise ValueError('Invalid M31 live policy')

def validate_reveal_context(preview,live):
    if preview['revision']!=live['revision']:raise ValueError('Reveal revision differs from preview')
    if preview['revision']==INTEGRATED_REVISION:
        p=live['candidatePolicy'];top=preview['top']
        override=set(top['bring'])!=set(live['bring']) or set(top['lead'])!=set(live['lead']) or top['mega']!=live['mega']
        if p.get('previewControlRank')!=preview['candidatePolicy']['selectedControlRank'] or p['selectionOverride']!=override:
            raise ValueError('M31 reveal differs from recorded policy context')

def preview_body(value,catalog_sha):
    if not isinstance(value,dict) or set(value)!={'input','preview'}:raise ValueError('Expected preview-only body')
    i,p=value['input'],value['preview']
    if not isinstance(i,dict) or not isinstance(p,dict) or i.get('catalogSha256')!=catalog_sha or p.get('revision') not in REVISIONS or p.get('sourceRevision')!=SOURCE_REVISION:
        raise ValueError('Catalog or revision mismatch')
    if i.get('engineRevision',REVISION)!=p['revision']:raise ValueError('Input engine revision mismatch')
    draft=i.get('draft')
    if not isinstance(draft,dict) or not isinstance(draft.get('name'),str) or not isinstance(draft.get('members'),list) or len(draft['members'])!=6 or any(not isinstance(m,dict) for m in draft['members']):
        raise ValueError('Invalid draft')
    if not isinstance(i.get('rivals'),list) or len(i['rivals'])!=6 or any(not isinstance(x,str) or not x or len(x)>100 for x in i['rivals']) or len(set(i['rivals']))!=6:
        raise ValueError('Invalid rivals')
    if not isinstance(i.get('season'),str) or not i['season'].strip() or len(i['season'])>40 or i.get('regulation')!='M-D':
        raise ValueError('Explicit season and regulation required')
    if not isinstance(p.get('scope'),dict) or p['scope'].get('probabilities','missing') is not None or p.get('status')!='experimental-partial' or not selection(p.get('top')):
        raise ValueError('Expected successful experimental preview')
    rows=p.get('ranking')
    if not isinstance(rows,list) or not 1<=len(rows)<=15 or any(not selection(r) for r in rows):
        raise ValueError('Invalid ranking')
    if any(p['top'][k]!=rows[0][k] for k in ('bring','lead','mega')):raise ValueError('Top selection differs from ranking')
    integrated_policy(p,'preview')
    return value

def reveal_body(value):
    if not isinstance(value,dict) or set(value)!={'id','live'} or not isinstance(value['live'],dict):raise ValueError('Expected reveal body')
    r=value['live']
    if r.get('revision') not in REVISIONS or not selection(r) or not slots(r.get('reveal'),2) or not isinstance(r.get('read'),dict) or r.get('status') not in ('experimental-partial','no-supported-plan'):
        raise ValueError('Invalid live snapshot')
    if r['status']=='experimental-partial' and not isinstance(r['read'].get('best'),dict):raise ValueError('Missing principal plan')
    integrated_policy(r,'reveal')
    return r

def feedback_body(value,reveal):
    fields={'id','selection','lead','turn','plan','adherence','result'}
    if not isinstance(value,dict) or set(value) not in (fields,fields|{'notes'}):raise ValueError('Expected explicit feedback fields')
    if 'notes' in value and (not isinstance(value['notes'],str) or len(value['notes'])>2000):raise ValueError('Invalid feedback notes')
    for k in ('selection','lead','turn'):
        if value[k] not in ('yes','partial','no','unknown'):raise ValueError('Invalid worked label')
    if value['plan'] not in ('primary','alternative','own','unknown') or value['adherence'] not in ('yes','partial','no','unknown') or value['result'] not in ('win','loss','unknown'):
        raise ValueError('Invalid execution evidence')
    if value['plan'] in ('primary','alternative'):
        plan_key='best' if value['plan']=='primary' else 'alternative'
        if not isinstance(reveal['read'].get(plan_key),dict):raise ValueError('Selected plan was not present')
    return {k:value[k] for k in set(value)-{'id'}}

def product_breakdown(records,total):
    """Descriptive, bounded response; no attribution, no ranking changes."""
    def bucket():
        return {'count':0,'win':0,'loss':0,'unknown':0,'pending':0}
    teams=defaultdict(bucket);own=defaultdict(lambda:{**bucket(),'available':0,'lead':0})
    leads=defaultdict(bucket);rivals=defaultdict(lambda:{**bucket(),'revealed':0})
    recent=[];reveals=0
    def outcome(row,result):
        row['count']+=1
        row[result if result in ('win','loss','unknown','pending') else 'unknown']+=1
    def valid_name(x):
        return isinstance(x,str) and bool(x.strip()) and len(x)<=100
    for r in records:
        result=r['result'];team=r['team']
        if valid_name(team):outcome(teams[team],result)
        if len(recent)<30:recent.append(result)
        members=json.loads(r['members']);names=[m.get('name') if isinstance(m,dict) else None for m in members]
        enemy=json.loads(r['rivals'])
        for name in set(n for n in names if valid_name(n)):own[name]['available']+=1
        for name in set(n for n in enemy if valid_name(n)):outcome(rivals[name],result)
        if r['bring'] is None:continue
        bring,lead,reveal=(json.loads(r[k]) for k in ('bring','lead','reveal'))
        if not slots(bring,4) or not slots(lead,2) or not slots(reveal,2) or not set(lead)<=set(bring):continue
        reveals+=1
        chosen=[names[s-1] for s in bring];opening=[names[s-1] for s in lead]
        for name in set(n for n in chosen if valid_name(n)):outcome(own[name],result)
        for name in set(n for n in opening if valid_name(n)):own[name]['lead']+=1
        if all(valid_name(n) for n in opening):outcome(leads[tuple(sorted(opening))],result)
        for name in set(enemy[s-1] for s in reveal if valid_name(enemy[s-1])):rivals[name]['revealed']+=1
    def ranked(values,primary='count'):
        ordered=sorted(values.items(),key=lambda x:(-x[1][primary],str(x[0])))
        return {'distinct':len(ordered),'rows':[{'name':list(k) if isinstance(k,tuple) else k,**v} for k,v in ordered[:50]]}
    return {'scope':'recorded-selection-descriptive','sessions':total,'reveals':reveals,
            'teams':ranked(teams),'own':ranked(own,'available'),'leads':ranked(leads),'rivals':ranked(rivals),
            'recent':list(reversed(recent)),'allRecordsIntegrityVerified':False,'rankingActive':False}


class NativeJournal:
    def __init__(self,path,catalog_sha):
        if not isinstance(catalog_sha,str) or not HEX.fullmatch(catalog_sha):raise ValueError('Expected catalog fingerprint')
        self.catalog_sha=catalog_sha
        self.path=Path(path).resolve()
        if 'private' not in self.path.parts or self.path.suffix!='.sqlite3':raise ValueError('Use a private .sqlite3 journal')
        self.path.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
        fd=os.open(self.path,os.O_CREAT|os.O_RDWR,0o600);os.close(fd)
        if self.path.stat().st_mode & 0o077:raise PermissionError('Native journal must be private')
        self.lock=threading.RLock()
        self.db=sqlite3.connect(self.path,timeout=5,check_same_thread=False)
        self.db.row_factory=sqlite3.Row
        version=self.db.execute('PRAGMA user_version').fetchone()[0]
        tables={r[0] for r in self.db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if version not in (0,1,2) or tables-{'native_events','native_register'} or version==0 and tables or version==1 and 'native_register' in tables or version==2 and tables!={'native_events','native_register'}:
            self.close();raise ValueError('Use a separate native journal')
        with self.db:
            self.db.executescript("""
            CREATE TABLE IF NOT EXISTS native_events(session TEXT NOT NULL, phase TEXT NOT NULL, available_at TEXT NOT NULL,
                previous TEXT, sha256 TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(session,phase),
                CHECK(phase IN ('preview','reveal','feedback')));
            CREATE TRIGGER IF NOT EXISTS native_no_update BEFORE UPDATE ON native_events BEGIN SELECT RAISE(ABORT,'append-only'); END;
            CREATE TRIGGER IF NOT EXISTS native_no_delete BEFORE DELETE ON native_events BEGIN SELECT RAISE(ABORT,'append-only'); END;
            CREATE TABLE IF NOT EXISTS native_register(session TEXT NOT NULL, revision INTEGER NOT NULL,
                available_at TEXT NOT NULL, previous TEXT, sha256 TEXT NOT NULL, body TEXT NOT NULL,
                PRIMARY KEY(session,revision));
            CREATE TRIGGER IF NOT EXISTS register_no_update BEFORE UPDATE ON native_register BEGIN SELECT RAISE(ABORT,'append-only register'); END;
            CREATE TRIGGER IF NOT EXISTS register_no_delete BEFORE DELETE ON native_register BEGIN SELECT RAISE(ABORT,'append-only register'); END;
            PRAGMA user_version=2;
            """)
    def close(self):
        with self.lock:self.db.close()
    def _read(self,sid):
        if not isinstance(sid,str) or not SID.fullmatch(sid):raise ValueError('Invalid native session')
        records=self.db.execute("SELECT * FROM native_events WHERE session=? ORDER BY CASE phase WHEN 'preview' THEN 0 WHEN 'reveal' THEN 1 ELSE 2 END",(sid,)).fetchall()
        events={};previous=None;at=None
        for row in records:
            body=json.loads(row['body'])
            envelope={'session':sid,'phase':row['phase'],'availableAt':row['available_at'],'previous':row['previous'],'body':body}
            if row['previous']!=previous or digest(envelope)!=row['sha256'] or at is not None and row['available_at']<at:
                raise RuntimeError('Native journal integrity failure')
            if row['phase']!='preview' and 'preview' not in events or row['phase']=='feedback' and 'reveal' not in events:
                raise RuntimeError('Native journal phase sequence failure')
            events[row['phase']]={**envelope,'sha256':row['sha256']}
            previous=row['sha256'];at=row['available_at']
        return events
    def read(self,sid):
        with self.lock:return self._read(sid)
    def _append(self,sid,phase,body,previous):
        raw=encode(body)
        if len(raw)>MAX_EVENT_BYTES:raise ValueError('Native event too large')
        stamp=now()
        if previous and stamp<previous['availableAt']:raise ValueError('Server clock moved backwards')
        env={'session':sid,'phase':phase,'availableAt':stamp,'previous':previous['sha256'] if previous else None,'body':body}
        sha=digest(env)
        self.db.execute('INSERT INTO native_events VALUES(?,?,?,?,?,?)',(sid,phase,stamp,env['previous'],sha,raw.decode('utf-8')))
        return {**env,'sha256':sha}
    def preview(self,value):
        body=preview_body(value,self.catalog_sha)
        with self.lock,self.db:
            self.db.execute('BEGIN IMMEDIATE')
            return self._append(uuid.uuid4().hex,'preview',body,None)
    def reveal(self,value):
        body=reveal_body(value);sid=value['id']
        with self.lock,self.db:
            self.db.execute('BEGIN IMMEDIATE')
            events=self._read(sid)
            if 'preview' not in events or 'reveal' in events:raise ValueError('Reveal requires one earlier preview')
            if events['preview']['body']['input']['catalogSha256']!=self.catalog_sha:raise ValueError('Catalog changed')
            validate_reveal_context(events['preview']['body']['preview'],body)
            return self._append(sid,'reveal',body,events['preview'])
    def _register_read(self,sid,events):
        rows=self.db.execute('SELECT * FROM native_register WHERE session=? ORDER BY revision',(sid,)).fetchall()
        result=[];prev=None
        for row in rows:
            body=json.loads(row['body'])
            envelope={'session':sid,'revision':row['revision'],'availableAt':row['available_at'],'previous':row['previous'],'body':body}
            anchor=events.get('reveal')
            if not anchor or body.get('revealSha256')!=anchor['sha256'] or row['revision']!=len(result)+1 or row['previous']!=(prev['sha256'] if prev else None) or digest(envelope)!=row['sha256'] or row['available_at']<(prev or anchor)['availableAt']:
                raise RuntimeError('Register integrity failure')
            kind=body.get('kind');feedback=events.get('feedback')
            if kind not in ('draft','final','correction') or kind=='draft' and (body.get('feedbackSha256') is not None or prev and prev['body']['kind']!='draft' or feedback and row['available_at']>feedback['availableAt']) or kind!='draft' and (not feedback or body.get('feedbackSha256')!=feedback['sha256'] or row['available_at']<feedback['availableAt']) or kind=='final' and prev and prev['body']['kind']!='draft':
                raise RuntimeError('Register phase integrity failure')
            prev={**envelope,'sha256':row['sha256']};result.append(prev)
        return result

    def _register_append(self,sid,events,previous,draft,kind,reason=''):
        anchor=events['reveal'];feedback=events.get('feedback')
        body={'kind':kind,'revealSha256':anchor['sha256'],'feedbackSha256':feedback['sha256'] if feedback else None,'reason':reason,'draft':draft}
        stamp=now()
        if stamp<max(e['availableAt'] for e in (anchor,previous,feedback) if e):raise ValueError('Server clock moved backwards')
        env={'session':sid,'revision':previous['revision']+1 if previous else 1,'availableAt':stamp,'previous':previous['sha256'] if previous else None,'body':body}
        sha=digest(env)
        self.db.execute('INSERT INTO native_register VALUES(?,?,?,?,?,?)',(sid,env['revision'],stamp,env['previous'],sha,encode(body).decode()))
        return {**env,'sha256':sha}

    def _register_context(self,sid):
        events=self._read(sid)
        if 'reveal' not in events:raise ValueError('Recorded reveal required for Register')
        history=self._register_read(sid,events)
        return events,history

    def _register_value(self,value,events,history):
        if not isinstance(value,dict) or set(value)-{'expectedRevision','draft','reason'} or 'draft' not in value:raise ValueError('Invalid register request')
        expected=value.get('expectedRevision')
        if type(expected) is not int or expected!=len(history):raise ValueError('Register revision changed; reload before saving')
        return normalize_register(value['draft'],events['preview']['body'],events['reveal']['body'])

    def register_get(self,value):
        if not isinstance(value,dict) or set(value)!={'id'}:raise ValueError('Expected session id')
        with self.lock:
            events,history=self._register_context(value['id'])
            latest=history[-1] if history else None
            draft={**blank_register(),**latest['body']['draft']} if latest else blank_register()
            if 'feedback' in events:draft={**draft,'feedbackDraft':normalize_feedback_draft(events['feedback']['body'])}
            return {'id':value['id'],'revision':len(history),'draft':draft,'kind':latest['body']['kind'] if latest else 'empty',
                    'finalized':'feedback' in events,'availableAt':latest['availableAt'] if latest else None,
                    'facts':opponent_facts(draft,events['preview']['body']),
                    'adherence':action_comparison(draft,events['reveal']['body']),
                    'selectionConflicts':selection_conflicts(draft,events['reveal']['body']),
                    'history':[{'revision':e['revision'],'kind':e['body']['kind'],'availableAt':e['availableAt'],'reason':e['body']['reason']} for e in history]}

    def register_save(self,value):
        if not isinstance(value,dict) or set(value)-{'id','expectedRevision','draft','reason'}:raise ValueError('Invalid register request')
        sid=value.get('id')
        with self.lock,self.db:
            self.db.execute('BEGIN IMMEDIATE')
            events,history=self._register_context(sid)
            draft=self._register_value({k:v for k,v in value.items() if k!='id'},events,history)
            kind='correction' if 'feedback' in events else 'draft'
            if kind=='correction':draft['feedbackDraft']=normalize_feedback_draft(events['feedback']['body'])
            reason=value.get('reason','')
            if not isinstance(reason,str) or len(reason)>500 or kind=='correction' and not reason.strip() or kind=='draft' and reason:raise ValueError('Correction reason required after feedback')
            self._register_append(sid,events,history[-1] if history else None,draft,kind,reason.strip())
            return self.register_get({'id':sid})

    def feedback(self,value):
        sid=value.get('id')
        with self.lock,self.db:
            self.db.execute('BEGIN IMMEDIATE')
            events,history=self._register_context(sid)
            if 'feedback' in events:raise ValueError('Feedback requires one recorded reveal')
            body=feedback_body({k:v for k,v in value.items() if k!='register'},events['reveal']['body'])
            register=value.get('register')
            draft=None
            if 'register' in value:
                if not isinstance(register,dict) or 'reason' in register:raise ValueError('Invalid final register')
                draft=self._register_value(register,events,history)
                validate_feedback_context(draft,events['reveal']['body'],body)
                draft['feedbackDraft']=normalize_feedback_draft(body)
            elif history:
                raise ValueError('Register draft exists; finalize with its revision')
            event=self._append(sid,'feedback',body,events['reveal'])
            if draft is not None:
                events['feedback']=event
                self._register_append(sid,events,history[-1] if history else None,draft,'final')
            return event
    def history(self):
        with self.lock:
            ids=self.db.execute("SELECT session FROM native_events WHERE phase='preview' ORDER BY available_at DESC,session LIMIT 50").fetchall()
            out=[]
            for (sid,) in ids:
                e=self._read(sid);p=e['preview']
                out.append({'id':sid,'availableAt':p['availableAt'],'team':p['body']['input']['draft']['name'],
                            'season':p['body']['input']['season'],'revision':p['body']['preview']['revision'],'phase':'feedback' if 'feedback' in e else 'reveal' if 'reveal' in e else 'preview'})
            return out
    def product_history(self,value):
        """Descriptive product view, independent of attributed learning.

        Aggregate recorded labels across all matching stored previews.
        Only returned rows undergo full hash-chain verification, never
        certify all records from this count. No snapshots sent in the list.
        """
        if not isinstance(value,dict) or set(value)-{'offset','limit','team','season','revision','phase','result','analytics','registerState'}:
            raise ValueError('Unexpected native history filters')
        analytics=value.get('analytics',False)
        if type(analytics) is not bool:raise ValueError('Invalid analytics option')
        offset,limit=value.get('offset',0),value.get('limit',25)
        if type(offset) is not int or offset<0 or type(limit) is not int or not 1<=limit<=50:raise ValueError('Invalid pagination')
        filters={k:value.get(k,'') for k in ('team','season','revision','phase','result','registerState')}
        if any(not isinstance(v,str) or len(v)>100 for v in filters.values()) or filters['phase'] not in ('','preview','reveal','feedback') or filters['result'] not in ('','win','loss','unknown','pending') or filters['revision'] not in ('',*REVISIONS) or filters['registerState'] not in ('','none','draft','final','correction'):
            raise ValueError('Invalid native history filter')
        # Exact comparison of displayed labels, not an assertion of equal
        # builds, catalog, context or eligibility for learning.
        base="""WITH records AS (
          SELECT p.session AS id,p.available_at AS availableAt,
            json_extract(p.body,'$.input.draft.name') AS team,
            json_extract(p.body,'$.input.season') AS season,
            json_extract(p.body,'$.preview.revision') AS revision,
            CASE WHEN f.session IS NOT NULL THEN 'feedback'
                 WHEN r.session IS NOT NULL THEN 'reveal' ELSE 'preview' END AS phase,
            COALESCE(json_extract(f.body,'$.result'),'pending') AS result,
            json_extract(f.body,'$.selection') AS selection,
            json_extract(f.body,'$.lead') AS lead,
            json_extract(f.body,'$.turn') AS turn,
            json_extract(f.body,'$.adherence') AS adherence,
            json_extract(f.body,'$.plan') AS plan,
            COALESCE(json_extract(g.body,'$.kind'),'none') AS registerState,
            g.revision AS registerRevision,
            json_array_length(g.body,'$.draft.turns') AS registerTurns,
            json_array_length(g.body,'$.draft.actualBring') AS confirmedBring,
            json_array_length(g.body,'$.draft.actualLead') AS confirmedLead,
            json_array_length(g.body,'$.draft.rivalObservations') AS manualObservations
          FROM native_events p
          LEFT JOIN native_events r ON r.session=p.session AND r.phase='reveal'
          LEFT JOIN native_events f ON f.session=p.session AND f.phase='feedback'
          LEFT JOIN native_register g ON g.session=p.session AND g.revision=(SELECT MAX(revision) FROM native_register WHERE session=p.session)
          WHERE p.phase='preview'
        ) """
        where=' WHERE '+' AND '.join(k+'=?' for k,v in filters.items() if v) if any(filters.values()) else ''
        args=[v for v in filters.values() if v]
        with self.lock:
            total=self.db.execute("SELECT COUNT(*) FROM native_events WHERE phase='preview'").fetchone()[0]
            count=self.db.execute(base+'SELECT COUNT(*) FROM records'+where,args).fetchone()[0]
            choices={k:[r[0] for r in self.db.execute(base+'SELECT DISTINCT '+k+' FROM records ORDER BY '+k)] for k in ('team','season','revision')}
            def counts(k):
                return {r[0]:r[1] for r in self.db.execute(base+'SELECT '+k+',COUNT(*) FROM records'+where+' GROUP BY '+k,args) if r[0] is not None}
            phases=counts('phase');results=counts('result');register_states=counts('registerState')
            feedback={k:counts(k) for k in ('selection','lead','turn','adherence','plan')}
            page=self.db.execute(base+'SELECT id FROM records'+where+' ORDER BY availableAt DESC,id LIMIT ? OFFSET ?',args+[limit,offset]).fetchall()
            rows=[]
            for (sid,) in page:
                e=self._read(sid);p=e['preview'];i=p['body']['input'];f=e.get('feedback',{}).get('body',{})
                rh=self._register_read(sid,e);latest=rh[-1]['body'] if rh else {};d=latest.get('draft',{})
                rows.append({'id':sid,'availableAt':p['availableAt'],'team':i['draft']['name'],'season':i['season'],'revision':p['body']['preview']['revision'],
                  'phase':'feedback' if 'feedback' in e else 'reveal' if 'reveal' in e else 'preview','result':f.get('result','pending'),
                  'rivals':i['rivals'],'selection':f.get('selection'),'lead':f.get('lead'),'turn':f.get('turn'),'adherence':f.get('adherence'),'plan':f.get('plan'),
                  'registerState':latest.get('kind','none'),'registerRevision':len(rh),'registerTurns':len(d.get('turns',[])),
                  'actualSelectionConfirmed':len(d.get('actualBring',[]))==4 and len(d.get('actualLead',[]))==2})
            breakdown=None
            if analytics:
                # Use the same filtered session set, not just the visible page.
                # Selected slots come from the recorded reveal (client report),
                # never from the recommendation or feedback W/L.
                records=self.db.execute(base+"""SELECT selected.team,selected.result,
                    json_extract(p.body,'$.input.draft.members') AS members,
                    json_extract(p.body,'$.input.rivals') AS rivals,
                    json_extract(r.body,'$.bring') AS bring,
                    json_extract(r.body,'$.lead') AS lead,
                    json_extract(r.body,'$.reveal') AS reveal
                    FROM (SELECT * FROM records"""+where+""") selected
                    JOIN native_events p ON p.session=selected.id AND p.phase='preview'
                    LEFT JOIN native_events r ON r.session=selected.id AND r.phase='reveal'
                    ORDER BY selected.availableAt DESC,selected.id""",args)
                breakdown=product_breakdown(records,count)
                quality=self.db.execute(base+'''SELECT COALESCE(SUM(CASE WHEN registerTurns>0 THEN 1 ELSE 0 END),0),
                    COALESCE(SUM(CASE WHEN confirmedBring=4 AND confirmedLead=2 THEN 1 ELSE 0 END),0),
                    COALESCE(SUM(CASE WHEN manualObservations>0 THEN 1 ELSE 0 END),0) FROM records'''+where,args).fetchone()
                breakdown['registerQuality']={'withTimeline':quality[0],'confirmedSelection':quality[1],'withManualObservations':quality[2],'states':register_states}
        return {'source':'native-journal-descriptive','total':total,'matched':count,'offset':offset,'nextOffset':offset+len(rows) if offset+len(rows)<count and rows else None,
                'filters':choices,'rows':rows,'phases':phases,'results':results,'feedback':feedback,'registerStates':register_states,'visiblePageIntegrityVerified':True,'allRecordsIntegrityVerified':False,'rankingActive':False,
                **({'analytics':breakdown} if analytics else {})}
    def detail(self,value):
        if not isinstance(value,dict) or set(value)!={'id'}:raise ValueError('Expected session id')
        with self.lock:
            events=self._read(value['id'])
            if not events:raise ValueError('Unknown native session')
            history=self._register_read(value['id'],events)
            return {'format':'team-lab-native-journal-v1','events':events,'clientReported':True,
                    **({'register':{'format':'team-lab-native-register-v1','revisions':history}} if history else {})}
    def _prior_register_draft(self,sid,events,cutoff):
        # Historical final/correction only; latest revision today is not
        # necessarily what was available at the target preview.
        history=self._register_read(sid,events)
        revisions=[r for r in history if r['availableAt']<cutoff and r['body']['kind'] in ('final','correction')]
        return {**blank_register(),**revisions[-1]['body']['draft']} if revisions else None

    def evidence(self,value):
        # A preview is the trusted server-time cutoff and exact team/catalog
        # context. No outcome from that preview or a later event can leak in.
        if not isinstance(value,dict) or set(value)!={'id'}:raise ValueError('Expected preview id')
        with self.lock:
            target=self._read(value['id'])
            if not target:raise ValueError('Unknown preview')
            context=target['preview'];i=context['body']['input'];fingerprint=digest(i['draft']['members'])
            def bucket():return {'yes':0,'partial':0,'no':0,'unknown':0,'notAttributed':0}
            counts={k:bucket() for k in ('selection','lead','turn')}
            quality={k:dict.fromkeys(('confirmed','unconfirmed','contradicted','notAttributed'),0) for k in counts}
            turn_by_plan={k:bucket() for k in ('primary','alternative')}
            exact_preview={k:bucket() for k in ('selection','lead')}
            exact_sample=0
            results={k:0 for k in ('win','loss','unknown')}
            considered=0
            ids=self.db.execute("SELECT session FROM native_events WHERE phase='feedback' AND available_at<?",(context['availableAt'],)).fetchall()
            for (sid,) in ids:
                events=self._read(sid);p=events['preview']['body'];j=p['input']
                if j['catalogSha256']!=i['catalogSha256'] or j['season']!=i['season'] or j['regulation']!=i['regulation'] or digest(j['draft']['members'])!=fingerprint:continue
                if p['preview']['revision']!=context['body']['preview']['revision'] or p['preview']['scope'].get('settings')!=context['body']['preview']['scope'].get('settings'):continue
                f=events['feedback']['body'];r=events['reveal']['body'];top=p['preview']['top'];considered+=1;results[f['result']]+=1
                eligible={'selection':set(r['bring'])==set(top['bring']),
                          'lead':set(r['bring'])==set(top['bring']) and set(r['lead'])==set(top['lead']) and r.get('mega')==top.get('mega'),
                          'turn':f['plan'] in ('primary','alternative') and f['adherence']=='yes'}
                corroboration=feedback_observation_quality(self._prior_register_draft(sid,events,context['availableAt']),r,f)
                for k in counts:
                    counts[k][f[k] if eligible[k] else 'notAttributed']+=1
                    quality[k][corroboration[k] if eligible[k] and f[k]!='unknown' else 'notAttributed']+=1
                if f['plan'] in turn_by_plan:turn_by_plan[f['plan']][f['turn'] if eligible['turn'] else 'notAttributed']+=1
                # Strict full-preview subset for inspection, not a trained
                # decision model. Only the same selected quartet/lead is
                # comparable to the target preview; no future live plan.
                if j['rivals']==i['rivals'] and digest(j.get('rivalDraft'))==digest(i.get('rivalDraft')):
                    exact_sample+=1;target_top=context['body']['preview']['top']
                    exact_preview['selection'][f['selection'] if eligible['selection'] and set(r['bring'])==set(target_top['bring']) else 'notAttributed']+=1
                    exact_preview['lead'][f['lead'] if eligible['lead'] and set(r['bring'])==set(target_top['bring']) and set(r['lead'])==set(target_top['lead']) and r.get('mega')==target_top.get('mega') else 'notAttributed']+=1
            return {'scope':'exact-build-prior-feedback-only','cutoff':context['availableAt'],'sample':considered,
                    'revision':context['body']['preview']['revision'],'feedback':counts,'observationQuality':quality,'turnByPlan':turn_by_plan,'exactPreview':{'sample':exact_sample,'feedback':exact_preview},'resultSecondary':results,'rankingActive':False,'clientReported':True}

    def learning_shadow(self,value):
        """Strict evidence report at original preview boundary, no writes."""
        from native_learning import boundary,report,MAX_SESSIONS as LEARNING_LIMIT
        if not isinstance(value,dict) or set(value)!={'id','phase'} or value['phase'] not in ('preview','live'):
            raise ValueError('Expected learning session id and phase')
        with self.lock:
            target=self._read(value['id'])
            if 'preview' not in target or value['phase']=='live' and 'reveal' not in target:
                raise ValueError('Recorded decision required')
            pre=target['preview'];i=pre['body']['input'];cutoff,_=boundary(pre)
            query="""FROM native_events f JOIN native_events p ON p.session=f.session AND p.phase='preview'
                     WHERE f.phase='feedback' AND f.available_at<? AND f.session!=?
                     AND json_extract(p.body,'$.input.catalogSha256')=?
                     AND json_extract(p.body,'$.input.regulation')=?
                     AND json_extract(p.body,'$.input.season')=?"""
            args=(cutoff,value['id'],i['catalogSha256'],i['regulation'],i['season'])
            total=self.db.execute('SELECT COUNT(*) '+query,args).fetchone()[0]
            ids=self.db.execute('SELECT f.session '+query+' ORDER BY f.available_at DESC,f.session LIMIT ?',(*args,LEARNING_LIMIT)).fetchall()
            def records():
                for (sid,) in ids:
                    events=self._read(sid)
                    yield events,self._prior_register_draft(sid,events,cutoff)
            scoped={'preview':pre}
            if value['phase']=='live':scoped['reveal']=target['reveal']
            return report(scoped,records(),value['phase'],available_count=total)

    def opponent_observations(self,value):
        if not isinstance(value,dict) or set(value)!={'id'}:raise ValueError('Expected preview id')
        with self.lock:
            target=self._read(value['id'])
            if not target:raise ValueError('Unknown preview')
            pre=target['preview'];i=pre['body']['input']
            query="""FROM native_events f JOIN native_events p ON p.session=f.session AND p.phase='preview'
                     WHERE f.phase='feedback' AND f.available_at<? AND json_extract(p.body,'$.input.catalogSha256')=?
                       AND json_extract(p.body,'$.input.regulation')=?"""
            args=(pre['availableAt'],i['catalogSha256'],i['regulation'])
            total=self.db.execute('SELECT COUNT(*) '+query,args).fetchone()[0]
            ids=self.db.execute('SELECT f.session '+query+' ORDER BY f.available_at DESC,f.session LIMIT ?',(*args,MAX_SESSIONS)).fetchall()
            def records():
                for (sid,) in ids:
                    events=self._read(sid)
                    yield events,self._register_read(sid,events)
            report=aggregate_opponent_observations(pre,records())
            return {**report,'previewId':pre['session'],'previewSha256':pre['sha256'],'eligibleBeforeBound':total,'examined':len(ids),'truncated':total>len(ids),'clientReported':True}

    def live_evidence(self,value):
        """Exact, prior, same-revision live-plan evidence.

        Never match on plan label alone. Ordered slot identities, builds,
        policy settings and actual selection must agree. A prior alternate
        can support today's principal only if its recorded actions match.
        The cutoff is the original preview, not the reveal/feedback date.
        """
        if not isinstance(value,dict) or set(value)!={'id'}:raise ValueError('Expected session id')
        with self.lock:
            target=self._read(value['id'])
            if 'reveal' not in target:raise ValueError('Recorded reveal required')
            context=target['preview'];p=context['body']['preview'];i=context['body']['input'];r=target['reveal']['body']
            def identity(plan):
                if not isinstance(plan,dict) or not isinstance(plan.get('key'),str) or not plan['key']:return None
                actions=plan.get('actions')
                if not isinstance(actions,list) or len(actions)!=2 or any(not isinstance(a,dict) for a in actions):return None
                return digest({'key':plan['key'],'actions':actions})
            def exact_context(body,live):
                j=body['input'];q=body['preview']
                return (q['revision']==p['revision'] and q['scope'].get('settings')==p['scope'].get('settings')
                    and all(j.get(k)==i.get(k) for k in ('catalogSha256','season','regulation','rivals','rivalDraft'))
                    and digest(j['draft']['members'])==digest(i['draft']['members'])
                    and all(live.get(k)==r.get(k) for k in ('bring','lead','mega','reveal')))
            counts={}
            for label,key in (('primary','best'),('alternative','alternative')):
                plan=r['read'].get(key);fingerprint=identity(plan)
                if fingerprint:counts[label]={'identity':fingerprint,'yes':0,'partial':0,'no':0,'unknown':0,'notAttributed':0,'observationQuality':dict.fromkeys(('confirmed','unconfirmed','contradicted','notAttributed'),0)}
            matched=0
            for (sid,) in self.db.execute("SELECT session FROM native_events WHERE phase='feedback' AND available_at<?",(context['availableAt'],)).fetchall():
                events=self._read(sid);q=events['preview']['body'];live=events['reveal']['body'];f=events['feedback']['body']
                if not exact_context(q,live):continue
                matched+=1
                used=identity(live['read'].get('best' if f['plan']=='primary' else 'alternative')) if f['plan'] in ('primary','alternative') else None
                corroboration=feedback_observation_quality(self._prior_register_draft(sid,events,context['availableAt']),live,f)
                for c in counts.values():
                    if used!=c['identity'] or f['adherence']!='yes':
                        c['notAttributed']+=1;c['observationQuality']['notAttributed']+=1
                    else:
                        c[f['turn']]+=1;c['observationQuality'][corroboration['turn'] if f['turn']!='unknown' else 'notAttributed']+=1
            # A descriptive Wilson interval for binary yes/no only, not
            # a fitted success probability. Partial/unknown kept separate.
            from math import sqrt
            for c in counts.values():
                n=c['yes']+c['no'];c['binarySample']=n;c['workedInterval95']=None
                if n>=5:
                    z=1.959963984540054;rate=c['yes']/n;den=1+z*z/n
                    center=(rate+z*z/(2*n))/den;radius=z*sqrt(rate*(1-rate)/n+z*z/(4*n*n))/den
                    c['workedInterval95']=[max(0,center-radius),min(1,center+radius)]
            return {'scope':'exact-prior-live-context-and-actions','cutoff':context['availableAt'],'revision':p['revision'],
                    'matchedSessions':matched,'plans':counts,'rankingActive':False,'clientReported':True,
                    'intervalScope':'descriptive binary worked labels only; not win probability or calibrated confidence'}

    def export_sessions(self,max_bytes=128*1024*1024):
        """Snapshot of all complete/incomplete sessions, not just recent 50.
        Validate each hash chain; never truncate a pack silently.
        """
        with self.lock,self.db:
            self.db.execute('BEGIN')
            ids=self.db.execute('SELECT DISTINCT session FROM native_events ORDER BY session').fetchall()
            sessions=[];size=0
            for (sid,) in ids:
                item=self.detail({'id':sid});size+=len(encode(item))
                if size>max_bytes:raise ValueError('Journal export exceeds byte limit')
                sessions.append(item)
            return sessions
