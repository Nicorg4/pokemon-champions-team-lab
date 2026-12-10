"""Local M-D validation UI. Separate draft namespace and no learning evidence."""
import argparse
import json
import signal
from pathlib import Path
from build_node_bundle import sha
from local_app import Application, Server
from md_damage_candidate import REVISION, DamageCandidateSession, audit, query, transform
from team_builder import Drafts, CATALOG, DETAILS, from_member
from session_store import Journal

PRECHECK = r'''names=>{
 const rows=names.map(name=>findPokemonByName(name));
 const errors=rows.flatMap((p,i)=>p?[]:['Slot '+(i+1)+': especie no reconocida']);
 const resolved=rows.filter(Boolean).map(p=>({name:p.name}));
 if(new Set(resolved.map(r=>canonicalOpponentId(r.name))).size!==resolved.length)errors.push('Identidad repetida en preview');
 const rules=mdRules(resolved);
 return {errors:[...errors,...rules.errors],unknown:rules.unknown};
}'''


def validation_journal(journal):
    # Existing standard/learning journals must not be reused for candidate tests.
    if journal.db.execute("SELECT 1 FROM events WHERE phase='feedback' LIMIT 1").fetchone():raise ValueError('Use a separate M-D validation journal')
    for (sid,) in journal.db.execute("SELECT session FROM events WHERE phase='preview'"):
        p=journal.read(sid)['preview']['payload'];inputs=p['record']['body']['inputs']
        if p['purpose'] not in ('validation','replay') or inputs['provenance'].get('sessionVariant')!='md-damage-candidate' or inputs['metadata']['knowledge']!=REVISION:
            raise ValueError('Use a separate M-D validation journal')


def public_audit(result):
    return {**{k:v for k,v in result.items() if k!='team'},'localReady':result['ready'],'ready':result['candidateReady']}


class MDApplication(Application):
    def __init__(self,bundle,data,journal,*,projection,drafts,timeout=150,idle_timeout=300):
        validation_journal(journal)
        super().__init__(bundle,data,journal,timeout=timeout,idle_timeout=idle_timeout,purpose='validation')
        self.projection=Path(projection);self.drafts=drafts
        self.draft_reference=sha(transform(self.bundle,self.projection))
        if drafts:
            for key,team in drafts.load(self.draft_reference).items():
                if key in self.data['teams']:raise ValueError('Draft key collision')
                self.data['teams'][key]=team

    def state(self):
        return {**super().state(),'validationOnly':True,'catalogRevision':REVISION}

    def export_backup(self,value):
        if value.get('kind')!='source':raise ValueError('Validation builds are not ordinary legacy revisions')
        return super().export_backup(value)

    def catalog(self):
        if self._catalog is None:self._catalog=query(self.bundle,self.projection,CATALOG,{})
        return self._catalog

    def builder_options(self,value):
        names=value.get('names')
        if not isinstance(names,list) or not 1<=len(names)<=6 or any(not isinstance(n,str) or len(n)>100 for n in names):raise ValueError('Expected up to six species names')
        return query(self.bundle,self.projection,DETAILS,names)

    def builder_audit(self,value):
        return public_audit(audit(self.bundle,self.projection,value))

    def builder_save(self,value):
        self.expire()
        if self.active or not self.drafts:raise ValueError('Finish active session; separate draft storage required')
        checked=audit(self.bundle,self.projection,value);result=public_audit(checked)
        if not result['ready']:return result
        key=self.drafts.add(checked['team'],checked['knowledge'],self.draft_reference)
        if key in self.data['teams']:raise RuntimeError('Draft key collision')
        self.data['teams'][key]=checked['team']
        return {**result,'key':key,'teams':self.teams()}

    def analyze(self,value):
        self.expire()
        if self.active:raise ValueError('Finish active session')
        team,rivals,season,regulation,mode=(value.get(k) for k in ('team','rivals','season','regulation','mode'))
        if not isinstance(team,str) or team not in self.data['teams'] or not isinstance(rivals,list) or len(rivals)!=6 or any(not isinstance(n,str) or not n.strip() or len(n)>100 for n in rivals):raise ValueError('Select team and six rival names')
        if season!='M-9' or regulation!='M-D' or mode not in ('combined-audit','combined-cached'):raise ValueError('M-D/M-9 validation modes only')
        roster=self.data['teams'][team];checked=audit(self.bundle,self.projection,{'name':roster['name'],'members':[from_member(m) for m in roster['members']]})
        if not checked['candidateReady']:
            return {'rejected':True,'errors':checked['errors']+checked['rules']['errors']+checked['rules']['coverage'] or ['Build Audit no listo']}
        pre=query(self.bundle,self.projection,PRECHECK,[n.strip() for n in rivals])
        if pre['errors']:return {'rejected':True,'errors':pre['errors']}
        session=DamageCandidateSession(self.journal,self.bundle,self.data,team,[n.strip() for n in rivals],season,regulation,projection=self.projection,audit_cache=mode=='combined-audit',timeout=self.timeout,idle_timeout=self.idle_timeout,purpose='validation')
        session.__enter__();self.active=session
        try:
            result=session.analyze();self.current=result['sessionId'];self.expired=False
            return self.view(self.current)
        except BaseException:
            self.close();raise

    def feedback(self,value):
        raise ValueError('Validation sessions cannot submit feedback')


def main():
    p=argparse.ArgumentParser(description=__doc__)
    for key in ('bundle','projection','backup','journal'):p.add_argument(key,type=Path)
    p.add_argument('--drafts',type=Path);p.add_argument('--port',type=int,default=8765);a=p.parse_args()
    def stop(*_):raise KeyboardInterrupt
    signal.signal(signal.SIGINT,stop);signal.signal(signal.SIGTERM,stop)
    drafts=Drafts(a.drafts or a.journal.parent/'md-validation-drafts')
    with Journal(a.journal) as journal,Server(MDApplication(json.loads(a.bundle.read_text()),json.loads(a.backup.read_text()),journal,projection=a.projection,drafts=drafts),a.port) as server:
        print(server.origin,flush=True)
        try:server.serve_forever()
        except KeyboardInterrupt:pass

if __name__=='__main__':main()
