import http.client
import json
import sys
import threading
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from data_workspace import DataWorkspace
from local_app import Server

class DataWorkspaceTests(unittest.TestCase):
    def setUp(self):
        self.data={'version':'fixture','state':{'engineVersion':51,'dataSchemaVersion':36,'logs':[{'id':'fixture','result':'Victoria'}]},'teams':{}}
        self.app=DataWorkspace(json.dumps(self.data).encode())
        self.server=Server(self.app);self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start()
    def tearDown(self):self.server.shutdown();self.thread.join();self.server.server_close()
    def call(self,path,value=None):
        c=http.client.HTTPConnection('127.0.0.1',self.server.server_port,timeout=5)
        try:
            headers={'X-Team-Lab-Token':self.server.token,'Origin':self.server.origin,'Content-Type':'application/json'}
            c.request('GET' if value is None else 'POST','/api/'+path,None if value is None else json.dumps(value),headers)
            r=c.getresponse();return r.status,json.loads(r.read())
        finally:c.close()
    def test_read_only_api_without_engine_or_journal(self):
        status,s=self.call('state');self.assertEqual(status,200);self.assertTrue(s['dataOnly']);self.assertEqual(s['backup']['engine'],51)
        self.assertEqual(self.call('data/history',{})[1]['total'],1)
        self.assertEqual(self.call('data/detail',{'index':0})[1]['record'],self.data['state']['logs'][0])
        self.assertEqual(self.call('data/backup',{'kind':'source'}),(200,self.data))
        self.assertEqual(self.call('data/backup',{'kind':'working'})[0],400)
        for path in ('analyze','feedback','builder/save','data/session','complete'):
            self.assertEqual(self.call(path,{})[0],404)
        self.assertEqual(self.call('catalog')[0],404)
        self.assertEqual(self.app.data,self.data)

if __name__=='__main__':unittest.main()
