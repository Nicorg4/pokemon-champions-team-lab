"""Read-only backup workspace, no trusted HTML, Node runtime or journal required."""
import argparse
import json
import signal
from pathlib import Path
from backup_archive import manifest,MAX_BYTES
from local_app import Server
from product_data import history_page,history_detail,backup_export
from native_catalog import load_catalog
from native_legacy_bridge import legacy_team_choices,legacy_draft

class DataWorkspace:
    def __init__(self,raw,catalog=None):
        self.native=catalog
        if catalog is not None:
            self.native_catalog=lambda: self.native
            self.native_teams=lambda: legacy_team_choices(self.data)
            self.native_clone=lambda value: legacy_draft(self.data,value)
        self.meta=manifest(raw) if raw is not None else None
        self.data=json.loads(raw) if raw is not None else None
    def expire(self):pass
    def close(self):pass
    def state(self):
        return {'dataOnly':True,'nativeCatalog':self.native is not None,'backup':self.meta,'teams':[],'history':[],'current':None,'expired':False}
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
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('backup',type=Path,nargs='?');p.add_argument('--port',type=int,default=8765);p.add_argument('--catalog',type=Path);p.add_argument('--catalog-sha256');a=p.parse_args()
    if bool(a.catalog)!=bool(a.catalog_sha256):p.error('Supply both --catalog and --catalog-sha256')
    catalog=load_catalog(a.catalog,a.catalog_sha256) if a.catalog else None
    if a.backup is not None and a.backup.stat().st_size>MAX_BYTES:raise ValueError('Backup too large')
    def stop(*_):raise KeyboardInterrupt
    signal.signal(signal.SIGINT,stop);signal.signal(signal.SIGTERM,stop)
    with Server(DataWorkspace(a.backup.read_bytes() if a.backup is not None else None,catalog),a.port) as server:
        print(server.origin,flush=True)
        try:server.serve_forever()
        except KeyboardInterrupt:pass

if __name__=='__main__':main()
