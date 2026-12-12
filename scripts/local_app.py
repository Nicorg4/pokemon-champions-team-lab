"""Single-user loopback UI for trusted local bundles; not a public HTTP service."""
import argparse
import json
import secrets
import signal
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from build_node_bundle import verify_bundle
from session_runtime import DecisionSession
from fast_session_runtime import FastDecisionSession
from session_store import Journal
from learning_shadow import report
from product_data import history_page, history_detail, backup_export, session_export
from team_builder import Drafts, CATALOG, DETAILS, AUDIT, query, validate_request, from_member

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'app'
DOMAIN_ASSETS = frozenset(('/src/knowledge/native-catalog.mjs','/src/engine/native-capabilities.mjs','/src/engine/native-team-modes.mjs','/src/engine/native-threat-coverage.mjs','/src/engine/native-integrated.mjs','/src/engine/native-opponent.mjs','/src/engine/native-turn.mjs','/src/engine/native-decision.mjs','/src/domain/team-type-profile.mjs','/src/domain/decision-evidence.mjs','/src/domain/speed-benchmark.mjs','/src/domain/resolved-damage.mjs','/src/domain/damage-benchmarks.mjs','/src/domain/types.mjs','/src/domain/stats.mjs','/src/engine/entry-stat.mjs','/src/engine/entry-projection.mjs','/src/engine/entry-state.mjs'))


class Application:
    def __init__(self, bundle, data, journal, *, timeout=150, idle_timeout=300, purpose='decision', drafts=None):
        self.source_data = data
        self.bundle = verify_bundle(bundle); self.data = {**data, 'teams':dict(data['teams'])}; self.journal = journal
        self.drafts = drafts; self._catalog = None
        if drafts:
            for key, team in drafts.load(self.bundle['referenceSha256']).items():
                if key in self.data['teams']: raise ValueError('Draft key collides with backup')
                self.data['teams'][key]=team
        self.timeout = timeout; self.idle_timeout = idle_timeout; self.purpose = purpose
        self.active = None; self.current = None; self.expired = False

    def close(self):
        if self.active:
            session = self.active; self.active = None; session.__exit__(None,None,None)

    def expire(self):
        if self.active and time.monotonic() >= self.active.worker.deadline:
            self.close(); self.expired = True

    def teams(self):
        return [{'key':key,'name':team.get('name',key),'draft':key.startswith('draft-'),'members':[
            {k:m.get(k) for k in ('name','item','ability','nature','stats','megaForm')} | {'moves':[x.get('name') for x in m.get('moves',[]) if isinstance(x,dict)]}
            for m in team['members']]} for key,team in self.data['teams'].items() if len(team.get('members',[]))==6]

    def legacy_history(self,value):
        return history_page(self.source_data,value)

    def legacy_detail(self,value):
        return history_detail(self.source_data,value)

    def export_backup(self,value):
        return backup_export(self.source_data,self.data,value)

    def export_session(self,value):
        return session_export(self.journal,value)

    def catalog(self):
        if self._catalog is None:self._catalog=query(self.bundle,self.data,CATALOG,{})
        return self._catalog

    def builder_source(self,value):
        key=value.get('team')
        if not isinstance(key,str) or key not in self.data['teams']:raise ValueError('Unknown team')
        t=self.data['teams'][key]
        return {'name':t.get('name',key)+' — revisión','members':[from_member(m) for m in t['members']]}

    def builder_options(self,value):
        names=value.get('names')
        if not isinstance(names,list) or not 1<=len(names)<=6 or any(not isinstance(n,str) or len(n)>100 for n in names):raise ValueError('Expected up to six species names')
        return query(self.bundle,self.data,DETAILS,names)

    def builder_audit(self,value):
        result=query(self.bundle,self.data,AUDIT,validate_request(value))
        return {k:v for k,v in result.items() if k!='team'}

    def builder_save(self,value):
        self.expire()
        if self.active:raise ValueError('Finish active session before saving a team')
        if not self.drafts:raise ValueError('Draft storage not configured')
        result=query(self.bundle,self.data,AUDIT,validate_request(value))
        if not result['ready']:return {k:v for k,v in result.items() if k!='team'}
        key=self.drafts.add(result['team'],result['knowledge'],self.bundle['referenceSha256'])
        if key in self.data['teams']:raise RuntimeError('Draft key collision')
        self.data['teams'][key]=result['team']
        return {**{k:v for k,v in result.items() if k!='team'},'key':key,'teams':self.teams()}

    def view(self, sid):
        entry = self.journal.read(sid)
        if not entry['preview']: raise ValueError('Unknown session')
        first = entry['preview']['payload']; inputs = first['record']['body']['inputs']; done = entry['complete']
        rows = [{k:r.get(k) for k in ('rank','names','lead','turn','turnAlternative','score','trust','megaPlan','turnWarnings')} for r in first['preview']['rows']]
        return {'id':sid,'status':'complete' if done else 'abandoned' if entry['abandoned'] else 'preview',
                'canReveal':bool(self.active and self.active.session_id==sid),'metadata':inputs['metadata'],
                'roster':[m['name'] for m in inputs['effective']['team']['members']], 'regulation':first['regulation'],
                'cache':inputs['provenance'].get('cacheMode'),'rows':rows,'live':done['payload']['live'] if done else None,
                'seconds':done['payload']['analyzeSeconds'] if done else self.active.analyzed['analyzeSeconds'] if self.active and self.active.session_id==sid else None,
                'hasFeedback':bool(entry['feedback']),'canFeedback':bool(done and not entry['feedback'] and first['purpose']=='decision'),
                'evidence':report(self.journal,entry)}

    def history(self):
        rows=self.journal.db.execute("SELECT session FROM events WHERE phase='preview' ORDER BY available_at DESC,session LIMIT 20").fetchall()
        return [dict(id=sid, status='complete' if (entry:=self.journal.read(sid))['complete'] else 'abandoned' if entry['abandoned'] else 'preview', team=entry['preview']['payload']['record']['body']['inputs']['effective']['team'].get('name','Team')) for (sid,) in rows]

    def state(self):
        self.expire()
        return {'teams':self.teams(),'current':self.view(self.current) if self.current else None,'expired':self.expired,'history':self.history()}

    def select(self,value):
        self.expire()
        if self.active:raise ValueError('Complete active preview before opening history')
        sid=value.get('id')
        if not isinstance(sid,str):raise ValueError('Expected session ID')
        result=self.view(sid);self.current=sid;return result

    def analyze(self, value):
        self.expire()
        if self.active: raise ValueError('Complete or abandon the active preview first')
        team, rivals, season, regulation, mode = (value.get(k) for k in ('team','rivals','season','regulation','mode'))
        if team not in [t['key'] for t in self.teams()] or not isinstance(rivals,list) or len(rivals)!=6 or any(not isinstance(n,str) or not n.strip() or len(n)>100 for n in rivals) or len(set(n.strip().casefold() for n in rivals))!=6:
            raise ValueError('Select a team and six distinct rival names')
        if any(not isinstance(s,str) or not s.strip() or len(s)>100 for s in (season,regulation)) or mode not in ('off','combined-audit','combined-cached'):
            raise ValueError('Invalid context or runtime mode')
        options = dict(timeout=self.timeout,idle_timeout=self.idle_timeout,purpose=self.purpose)
        args = (self.journal,self.bundle,self.data,team,[n.strip() for n in rivals],season,regulation)
        session = DecisionSession(*args,**options) if mode=='off' else FastDecisionSession(*args,audit=mode=='combined-audit',**options)
        session.__enter__(); self.active = session
        try:
            result=session.analyze();self.current=result['sessionId'];self.expired=False
            return self.view(self.current)
        except BaseException:
            self.close();raise

    def complete(self, value):
        self.expire()
        if not self.active or value.get('id')!=self.active.session_id: raise ValueError('No matching active session')
        reveal=value.get('reveal')
        if reveal is not None and (not isinstance(reveal,list) or len(reveal)!=2 or any(not isinstance(n,str) for n in reveal) or len(set(reveal))!=2 or any(n not in self.active.metadata['rivals'] for n in reveal)):
            raise ValueError('Select two distinct preview rivals')
        try:self.active.complete(reveal)
        finally:self.close()
        return self.view(self.current)

    def abandon(self,value):
        if not self.active or value.get('id')!=self.active.session_id:raise ValueError('No matching active session')
        self.close();return self.view(self.current)

    def feedback(self,value):
        sid=value.get('id')
        if not isinstance(sid,str) or not self.view(sid)['canFeedback']:raise ValueError('Session cannot accept feedback')
        fields=('actual_bring','actual_lead','selection','lead','turn','plan','adherence','turn_decision','result')
        if set(value)!=set(fields)|{'id'} or any(not isinstance(value[k],list) or any(not isinstance(n,str) for n in value[k]) for k in fields[:2]) or any(not isinstance(value[k],str) for k in fields[2:]):raise ValueError('Invalid feedback fields')
        self.journal.feedback(sid,**{k:value[k] for k in fields});return self.view(sid)


class Server(HTTPServer):
    def __init__(self, app, port=0):
        self.app=app;self.token=secrets.token_urlsafe(32)
        super().__init__(('127.0.0.1',port),Handler)
        self.authority=f'127.0.0.1:{self.server_port}';self.origin='http://'+self.authority
    def service_actions(self): self.app.expire()
    def server_close(self):
        try:self.app.close()
        finally:super().server_close()


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup();self.connection.settimeout(10)
    def log_message(self,*args):pass  # do not log private session data
    def send(self,status,data,kind='application/json; charset=utf-8'):
        raw=data if isinstance(data,bytes) else json.dumps(data,ensure_ascii=False,allow_nan=False).encode() if isinstance(data,(dict,list)) else data.encode()
        try:
            self.send_response(status);self.send_header('Content-Type',kind);self.send_header('Content-Length',str(len(raw)))
            self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer');self.send_header('Cross-Origin-Resource-Policy','same-origin')
            self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; img-src 'self' https://play.pokemonshowdown.com https://img.gamewith.jp https://raw.githubusercontent.com; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
            self.end_headers();self.wfile.write(raw)
        except (BrokenPipeError,ConnectionResetError):
            # Browser closed/cancelled the request. Do not attempt to send
            # a second response or conceal an application-level exception.
            self.close_connection=True
    def authorized(self,post=False):
        if self.headers.get('Host')!=self.server.authority:return False
        if self.path.startswith('/api/'):
            token=self.headers.get('X-Team-Lab-Token','')
            if not token.isascii() or not secrets.compare_digest(token,self.server.token):return False
            if post and self.headers.get('Origin')!=self.server.origin:return False
        return True
    def do_GET(self):
        if not self.authorized():return self.send(403,{'error':'Forbidden'})
        assets={'/':('index.html','text/html; charset=utf-8'),'/app.js':('app.js','text/javascript; charset=utf-8'),'/style.css':('style.css','text/css; charset=utf-8'),'/builder.js':('builder.js','text/javascript; charset=utf-8'),'/product-data.js':('product-data.js','text/javascript; charset=utf-8'),'/damage-tool.js':('damage-tool.js','text/javascript; charset=utf-8'),'/native-builder.js':('native-builder.js','text/javascript; charset=utf-8'),'/speed-tool.js':('speed-tool.js','text/javascript; charset=utf-8'),'/native-decision.js':('native-decision.js','text/javascript; charset=utf-8'),'/native-decision-worker.mjs':('native-decision-worker.mjs','text/javascript; charset=utf-8'),'/native-lead-worker.mjs':('native-lead-worker.mjs','text/javascript; charset=utf-8'),'/native-lead-pool.mjs':('native-lead-pool.mjs','text/javascript; charset=utf-8'),'/native-register.js':('native-register.js','text/javascript; charset=utf-8'),'/trial-sprite-resolver.js':('trial-sprite-resolver.js','text/javascript; charset=utf-8'),'/trial-shell.js':('trial-shell.js','text/javascript; charset=utf-8')}
        try:
            if self.path=='/favicon.svg':
                return self.send(200,'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#34245b"/><path d="M6 16h20M16 6v20" stroke="#a78bfa" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="16" r="5" fill="#22d3ee"/></svg>','image/svg+xml')
            if self.path=='/favicon.ico':return self.send(204,b'','image/x-icon')
            if self.path in assets:
                name,kind=assets[self.path];data=(ASSETS/name).read_text(encoding='utf-8')
                return self.send(200,data.replace('__SESSION_TOKEN__',self.server.token) if name=='index.html' else data,kind)
            if self.path in DOMAIN_ASSETS:
                return self.send(200,(ROOT/self.path[1:]).read_text(encoding='utf-8'),'text/javascript; charset=utf-8')
            if self.path=='/api/state':return self.send(200,self.server.app.state())
            if self.path=='/api/data/backup/raw' and callable(getattr(self.server.app,'export_raw_backup',None)):
                return self.send(200,self.server.app.export_raw_backup(),'application/octet-stream')
            if self.path=='/api/native/journal' and callable(getattr(self.server.app,'native_journal_history',None)):return self.send(200,self.server.app.native_journal_history())
            if self.path=='/api/native/drafts' and callable(getattr(self.server.app,'native_draft_list',None)):return self.send(200,self.server.app.native_draft_list())
            if self.path=='/api/trial/sprites' and callable(getattr(self.server.app,'trial_sprite_list',None)):return self.send(200,self.server.app.trial_sprite_list())
            if self.path.startswith('/trial-sprite/') and self.path.endswith('.png') and callable(getattr(self.server.app,'trial_sprite_read',None)):
                raw=self.server.app.trial_sprite_read(self.path[len('/trial-sprite/'):-4])
                return self.send(200,raw,'image/png') if raw is not None else self.send(404,{'error':'Not found'})
            if self.path=='/api/trial/teams' and callable(getattr(self.server.app,'trial_team_overview',None)):return self.send(200,self.server.app.trial_team_overview())
            if self.path=='/api/native/teams' and callable(getattr(self.server.app,'native_teams',None)):return self.send(200,self.server.app.native_teams())
            if self.path=='/api/native/catalog' and callable(getattr(self.server.app,'native_catalog',None)):return self.send(200,self.server.app.native_catalog())
            if self.path=='/api/catalog' and callable(getattr(self.server.app,'catalog',None)):return self.send(200,self.server.app.catalog())
            return self.send(404,{'error':'Not found'})
        except Exception:return self.send(500,{'error':'Local operation failed'})
    def do_POST(self):
        if not self.authorized(True):return self.send(403,{'error':'Forbidden'})
        actions={'/api/trial/history':'trial_native_history','/api/native/drafts/save':'native_draft_save','/api/native/drafts/get':'native_draft_get','/api/native/journal/preview':'native_journal_preview','/api/native/journal/reveal':'native_journal_reveal','/api/native/journal/feedback':'native_journal_feedback','/api/native/register/get':'native_register_get','/api/native/register/save':'native_register_save','/api/native/journal/detail':'native_journal_detail','/api/native/journal/evidence':'native_journal_evidence','/api/native/journal/live-evidence':'native_journal_live_evidence','/api/native/journal/learning-shadow':'native_learning_shadow','/api/native/journal/opponent-observations':'native_opponent_observations','/api/native/clone':'native_clone','/api/analyze':'analyze','/api/complete':'complete','/api/abandon':'abandon','/api/feedback':'feedback','/api/select':'select','/api/builder/source':'builder_source','/api/builder/options':'builder_options','/api/builder/audit':'builder_audit','/api/builder/save':'builder_save','/api/data/history':'legacy_history','/api/data/detail':'legacy_detail','/api/data/backup':'export_backup','/api/data/session':'export_session'}
        if self.path not in actions:return self.send(404,{'error':'Not found'})
        operation=getattr(self.server.app,actions[self.path],None)
        if not callable(operation):return self.send(404,{'error':'Operation not available in this workspace'})
        try:
            n=int(self.headers.get('Content-Length','0'))
            maximum=4*1024*1024 if self.path in ('/api/native/journal/preview','/api/native/journal/reveal','/api/native/register/save','/api/native/journal/feedback') else 16384
            if not 0<n<=maximum or self.headers.get('Content-Type','').split(';')[0]!='application/json' or self.headers.get('Transfer-Encoding'):return self.send(400,{'error':'Invalid request body'})
            value=json.loads(self.rfile.read(n))
            if not isinstance(value,dict):raise ValueError('Expected object')
            result=operation(value)
        except (ValueError,TypeError,KeyError):return self.send(400,{'error':'Invalid input or session state. Check selections.'})
        except TimeoutError:return self.send(504,{'error':'Decision deadline exceeded; no successful recommendation recorded.'})
        except Exception:return self.send(500,{'error':'Local engine operation failed; check catalog identities and runtime.'})
        return self.send(200,result)


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('backup',type=Path);p.add_argument('journal',type=Path);p.add_argument('--port',type=int,default=8765);p.add_argument('--drafts',type=Path);a=p.parse_args()
    def stop(*_):raise KeyboardInterrupt
    signal.signal(signal.SIGINT,stop);signal.signal(signal.SIGTERM,stop)
    drafts=Drafts(a.drafts or a.journal.parent/'team-drafts')
    with Journal(a.journal) as journal, Server(Application(json.loads(a.bundle.read_text()),json.loads(a.backup.read_text()),journal,drafts=drafts),a.port) as server:
        print(server.origin,flush=True)
        try:server.serve_forever()
        except KeyboardInterrupt:pass

if __name__=='__main__':main()
