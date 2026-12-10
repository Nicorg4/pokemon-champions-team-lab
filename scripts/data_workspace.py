"""Read-only backup workspace, no trusted HTML, Node runtime or journal required."""
import argparse
import json
import signal
from pathlib import Path
from backup_archive import manifest,MAX_BYTES
from local_app import Server
from product_data import history_page,history_detail,backup_export

class DataWorkspace:
    def __init__(self,raw):
        self.meta=manifest(raw)
        self.data=json.loads(raw)
    def expire(self):pass
    def close(self):pass
    def state(self):
        return {'dataOnly':True,'backup':self.meta,'teams':[],'history':[],'current':None,'expired':False}
    def legacy_history(self,value):return history_page(self.data,value)
    def legacy_detail(self,value):return history_detail(self.data,value)
    def export_backup(self,value):
        if value.get('kind')!='source':raise ValueError('Read-only workspace')
        return backup_export(self.data,self.data,value)

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('backup',type=Path);p.add_argument('--port',type=int,default=8765);a=p.parse_args()
    if a.backup.stat().st_size>MAX_BYTES:raise ValueError('Backup too large')
    def stop(*_):raise KeyboardInterrupt
    signal.signal(signal.SIGINT,stop);signal.signal(signal.SIGTERM,stop)
    with Server(DataWorkspace(a.backup.read_bytes()),a.port) as server:
        print(server.origin,flush=True)
        try:server.serve_forever()
        except KeyboardInterrupt:pass

if __name__=='__main__':main()
