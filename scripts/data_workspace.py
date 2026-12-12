"""Read-only backup workspace, no trusted HTML, Node runtime or journal required."""
import argparse
import json
import signal
from pathlib import Path
from backup_archive import manifest,MAX_BYTES
from local_app import Server
from product_data import history_page,history_detail,backup_export,team_overview
from native_catalog import load_catalog
from native_legacy_bridge import legacy_team_choices,legacy_draft
from native_journal import NativeJournal
from trial_version import TRIAL_VERSION

class DataWorkspace:
    def __init__(self,raw,catalog=None,journal=None,*,trial=False,drafts=None,sprites=None):
        self.trial=bool(trial)
        self.drafts=drafts
        if drafts is not None:
            if catalog is None or drafts.catalog_sha!=catalog['sha256']:raise ValueError('Draft store requires matching catalog')
            self.native_draft_list=drafts.list
            self.native_draft_save=drafts.save
            self.native_draft_get=drafts.get
        if self.trial and (catalog is None or journal is None):raise ValueError('Trial requires catalog and journal')
        self.journal=journal
        if journal is not None:
            if catalog is None or journal.catalog_sha!=catalog['sha256']:raise ValueError('Journal requires the loaded catalog')
            self.native_journal_preview=journal.preview
            self.native_journal_reveal=journal.reveal
            self.native_journal_feedback=journal.feedback
            self.native_journal_history=journal.history
            self.native_journal_detail=journal.detail
            self.native_journal_evidence=journal.evidence
            self.native_journal_live_evidence=journal.live_evidence
            self.native_learning_shadow=journal.learning_shadow
            self.native_opponent_observations=journal.opponent_observations
            self.native_register_get=journal.register_get
            self.native_register_save=journal.register_save
        self.native=catalog
        if catalog is not None:
            self.native_catalog=lambda: self.native
            self.native_teams=lambda: legacy_team_choices(self.data)
            self.native_clone=lambda value: legacy_draft(self.data,value)
        self.meta=manifest(raw) if raw is not None else None
        self.raw=raw  # immutable original bytes, separate from JSON value views
        self.data=json.loads(raw) if raw is not None else None
        if raw is not None:self.export_raw_backup=lambda:self.raw
        if trial:
            self.trial_team_overview=lambda:team_overview(self.data)
            self.trial_native_history=journal.product_history
            self.trial_sprite_list=sprites.list if sprites is not None else lambda:[]
            self.trial_sprite_read=sprites.read if sprites is not None else lambda identity:None
    def expire(self):pass
    def close(self):
        try:
            if self.journal:self.journal.close()
        finally:
            if self.drafts:self.drafts.close()
    def state(self):
        return {'dataOnly':True,'nativeTrial':self.trial,'trialVersion':TRIAL_VERSION if self.trial else None,'nativeDraftStore':self.drafts is not None,'nativeCatalog':self.native is not None,'nativeJournal':self.journal is not None,'backup':self.meta,'rawBackupExport':self.raw is not None,'teams':[],'history':[],'current':None,'expired':False}
    def legacy_history(self,value):
        if self.data is None:raise ValueError('No backup loaded')
        return history_page(self.data,value)
    def legacy_detail(self,value):
        if self.data is None:raise ValueError('No backup loaded')
        return history_detail(self.data,value)
    def export_backup(self,value):
        if self.data is None or value.get('kind')!='source':raise ValueError('Read-only workspace')
        return backup_export(self.data,self.data,value)

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('backup',type=Path,nargs='?');p.add_argument('--port',type=int,default=8765);p.add_argument('--catalog',type=Path);p.add_argument('--catalog-sha256');p.add_argument('--native-journal',type=Path);a=p.parse_args()
    if bool(a.catalog)!=bool(a.catalog_sha256):p.error('Supply both --catalog and --catalog-sha256')
    catalog=load_catalog(a.catalog,a.catalog_sha256) if a.catalog else None
    if a.native_journal and catalog is None:p.error('Native journal requires --catalog')
    if a.backup is not None and a.backup.stat().st_size>MAX_BYTES:raise ValueError('Backup too large')
    def stop(*_):raise KeyboardInterrupt
    signal.signal(signal.SIGINT,stop);signal.signal(signal.SIGTERM,stop)
    raw=a.backup.read_bytes() if a.backup is not None else None
    journal=NativeJournal(a.native_journal,catalog['sha256']) if a.native_journal else None
    with Server(DataWorkspace(raw,catalog,journal),a.port) as server:
        print(server.origin,flush=True)
        try:server.serve_forever()
        except KeyboardInterrupt:pass

if __name__=='__main__':main()
