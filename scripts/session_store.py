"""Private local append-only decision journal; no strategic weight changes."""
import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4
from decision_snapshot import digest, record_json, verify_record, verify_run

LABELS = {'worked', 'partial', 'failed', 'unknown'}
ADHERENCE = {'exact', 'partial', 'deviated', 'unknown'}


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec='microseconds')


def cutoff(value):
    d = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if d.tzinfo is None:
        raise ValueError('Explicit timestamp timezone required')
    return d.astimezone(timezone.utc).isoformat(timespec='microseconds')


class Journal:
    """Single local SQLite connection. Transactions serialize phase transitions."""
    def __init__(self, path):
        self.path = Path(path).resolve()
        if 'private' not in self.path.parts or self.path.suffix != '.sqlite3':
            raise ValueError('Journal must be a .sqlite3 file under private/')
        self.path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        fd = os.open(self.path, os.O_CREAT | os.O_RDWR, 0o600)
        os.close(fd)
        if self.path.stat().st_mode & 0o077:
            raise PermissionError('Journal permissions must be private (0600)')
        self.db = sqlite3.connect(self.path, timeout=5)
        self.db.execute('PRAGMA foreign_keys=ON')
        version = self.db.execute('PRAGMA user_version').fetchone()[0]
        tables={r[0] for r in self.db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if version not in (0, 1) or tables-{'events'}:
            self.close(); raise ValueError('Unsupported journal schema; use a separate file')
        with self.db:
            self.db.executescript('''
            CREATE TABLE IF NOT EXISTS events(
              session TEXT NOT NULL, phase TEXT NOT NULL CHECK(phase IN ('preview','complete','abandoned','feedback')),
              available_at TEXT NOT NULL, payload TEXT NOT NULL, sha256 TEXT NOT NULL,
              PRIMARY KEY(session,phase));
            CREATE TRIGGER IF NOT EXISTS no_event_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'append-only'); END;
            CREATE TRIGGER IF NOT EXISTS no_event_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT,'append-only'); END;
            PRAGMA user_version=1;
            ''')

    def __enter__(self): return self
    def __exit__(self, *_): self.close()
    def close(self): self.db.close()

    def _get(self, session, phase):
        row = self.db.execute('SELECT available_at,payload,sha256 FROM events WHERE session=? AND phase=?', (session,phase)).fetchone()
        if row is None: return None
        available, raw, sha = row
        value = json.loads(raw)
        if digest({'session':session,'phase':phase,'availableAt':available,'payload':value}) != sha:
            raise RuntimeError('Journal event integrity mismatch')
        return {'availableAt':available,'payload':value,'sha256':sha}

    def _add(self, session, phase, payload):
        available = timestamp()
        event = {'session':session,'phase':phase,'availableAt':available,'payload':payload}
        self.db.execute('INSERT INTO events VALUES(?,?,?,?,?)', (session,phase,available,record_json(payload),digest(event)))
        return available

    def begin(self, record, preview, regulation, purpose='decision'):
        if purpose not in ('decision','validation','replay') or not isinstance(regulation,str) or not regulation.strip() or not verify_record(record, preview) or record['body']['phase'] != 'preview':
            raise ValueError('Verified preview and explicit regulation label required')
        inputs = record['body']['inputs']; metadata = inputs['metadata']; effective = inputs['effective']
        if metadata['history'] != 0 or effective['historyCount'] != 0:
            raise ValueError('Only isolated no-history sessions supported')
        session = uuid4().hex
        with self.db:
            self._add(session,'preview',{'record':record,'preview':preview,'regulation':regulation.strip(),'purpose':purpose})
        return session

    def complete(self, session, result):
        if not verify_run(result): raise ValueError('Invalid decision record')
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            start = self._get(session,'preview')
            if not start or self._get(session,'complete') or self._get(session,'abandoned'):
                raise ValueError('Session not awaiting completion')
            if start['payload']['record'] != result['decisionRecords']['preview'] or start['payload']['preview'] != result['preview']:
                raise ValueError('Completed preview differs from journal')
            self._add(session,'complete',result)

    def abandon(self, session):
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            if not self._get(session,'preview') or self._get(session,'complete') or self._get(session,'abandoned'):
                raise ValueError('Session not awaiting completion')
            self._add(session,'abandoned',{'reason':'closed_without_completion'})

    def read(self, session):
        return {phase:self._get(session,phase) for phase in ('preview','complete','abandoned','feedback')}

    def feedback(self, session, *, actual_bring, actual_lead, selection, lead, turn, plan, adherence, turn_decision, result='unknown'):
        if any(x not in LABELS for x in (selection,lead,turn)) or adherence not in ADHERENCE or plan not in ('primary','alternative','own','unknown') or result not in ('win','loss','unknown') or turn_decision not in ('preview','live'):
            raise ValueError('Invalid feedback label')
        with self.db:
            self.db.execute('BEGIN IMMEDIATE')
            start, done = self._get(session,'preview'), self._get(session,'complete')
            if not start or not done or start['payload'].get('purpose')!='decision' or self._get(session,'feedback'):
                raise ValueError('Expected completed session with no feedback')
            payload = done['payload']; record = start['payload']['record']; inputs = record['body']['inputs']
            if not verify_run(payload): raise RuntimeError('Invalid stored decision')
            if turn_decision=='live' and payload['live'] is None: raise ValueError('No live decision recorded')
            roster = [m['name'] for m in inputs['effective']['team']['members']]
            if len(actual_bring)!=4 or len(set(actual_bring))!=4 or not set(actual_bring)<=set(roster) or len(actual_lead)!=2 or len(set(actual_lead))!=2 or not set(actual_lead)<=set(actual_bring):
                raise ValueError('Actual Bring/Lead must be distinct roster members')
            top = payload['preview']['rows'][0]
            selection_tested = set(actual_bring)==set(top['names'])
            lead_tested = selection_tested and set(actual_lead)==set(top['lead'])
            # Alternative / partial lines remain separate evidence, not full primary credit.
            turn_plan = (payload['live'].get('primary' if plan=='primary' else 'alternative') if turn_decision=='live' else top.get('turn' if plan=='primary' else 'turnAlternative')) if plan in ('primary','alternative') else None
            turn_tested = lead_tested and plan in ('primary','alternative') and adherence in ('exact','partial') and isinstance(turn_plan,str) and bool(turn_plan.strip())
            meta = inputs['metadata']
            value = {'previewSha256':record['sha256'], 'revealSha256':payload['decisionRecords']['reveal']['sha256'] if payload['decisionRecords']['reveal'] else None,
                     'context':{'teamBuildSha256':digest(inputs['effective']['team']), 'season':meta['season'], 'knowledge':meta['knowledge'], 'engine':meta['engine'], 'referenceSha256':payload['referenceSha256'], 'strategyRevision':digest(inputs['provenance']), 'regulation':start['payload']['regulation']},
                     'actualBring':actual_bring,'actualLead':actual_lead,'selectionWorked':selection,'leadWorked':lead,'turnWorked':turn,'plan':plan,'adherence':adherence,'result':result,
                     'selectionTested':selection_tested,'leadTested':lead_tested,'turnTested':turn_tested,'turnDecision':turn_decision,'turnPlan':turn_plan,
                     'opponentPreview':meta.get('rivals',[]),'opponentLead':payload['live']['revealed'] if turn_decision=='live' else None}
            self._add(session,'feedback',value)
        return value

    def evidence_before(self, context, decision_timestamp):
        boundary = cutoff(decision_timestamp)
        rows = self.db.execute("SELECT session FROM events WHERE phase='feedback' AND available_at<? ORDER BY available_at,session", (boundary,)).fetchall()
        return [v for (session,) in rows if (v:=self._get(session,'feedback'))['payload']['context']==context]

    def summary_before(self, context, decision_timestamp):
        rows = self.evidence_before(context,decision_timestamp)
        counts = {k:{'worked':0,'partial':0,'failed':0,'unknown':0,'not_tested':0} for k in ('selection','lead')}
        counts['turn'] = {f'{phase}:{plan}:{adherence}':{label:0 for label in sorted(LABELS)} for phase in ('preview','live') for plan in ('primary','alternative') for adherence in ('exact','partial')}
        counts['turn']['not_tested'] = 0
        for row in rows:
            p=row['payload']
            for k in ('selection','lead'):
                counts[k][p[k+'Worked'] if p[k+'Tested'] else 'not_tested']+=1
            if p['turnTested']: counts['turn'][p['turnDecision']+':'+p['plan']+':'+p['adherence']][p['turnWorked']]+=1
            else: counts['turn']['not_tested']+=1
        return {'records':len(rows),'dimensions':counts}

    def candidate_evidence_before(self, context, decision_timestamp):
        """Exact candidate buckets; no score, priors or inferred feedback."""
        buckets={k:{} for k in ('selection','lead','turn')}
        def add(kind,key,label):
            fingerprint=digest(key)
            entry=buckets[kind].setdefault(fingerprint,{'key':key,'feedback':{v:0 for v in sorted(LABELS)}})
            entry['feedback'][label]+=1
        for row in self.evidence_before(context,decision_timestamp):
            p=row['payload']
            if p['selectionTested']: add('selection',{'bring':sorted(p['actualBring'])},p['selectionWorked'])
            if p['leadTested']: add('lead',{'bring':sorted(p['actualBring']),'lead':sorted(p['actualLead'])},p['leadWorked'])
            if p['turnTested']:
                add('turn',{'bring':sorted(p['actualBring']),'lead':sorted(p['actualLead']),'decision':p['turnDecision'],'plan':p['plan'],'adherence':p['adherence'],'line':p['turnPlan'],'opponentPreview':sorted(p['opponentPreview']),'opponentLead':sorted(p['opponentLead']) if p['opponentLead'] else None},p['turnWorked'])
        return {kind:list(items.values()) for kind,items in buckets.items()}
