"""Synthetic loopback HTTP authorization tests; no trusted bundle required."""
import http.client
import json
import sys
import threading
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from local_app import Server,Handler
from unittest.mock import Mock

class Fake:
    def __init__(self):self.calls=0
    def state(self):return {'ok':True}
    def expire(self):pass
    def close(self):pass
    def analyze(self,value):self.calls+=1;return {'accepted':value}
    complete=abandon=feedback=select=analyze
    legacy_history=legacy_detail=export_backup=export_session=analyze

class HttpTests(unittest.TestCase):
    def setUp(self):
        self.app=Fake();self.server=Server(self.app);self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start()
    def tearDown(self):self.server.shutdown();self.thread.join();self.server.server_close()
    def request(self,method,path,headers=None,body=None):
        c=http.client.HTTPConnection('127.0.0.1',self.server.server_port,timeout=5)
        try:c.request(method,path,body,headers or {});r=c.getresponse();return r.status,r.read(),dict(r.getheaders())
        finally:c.close()
    def test_host_token_origin_and_body_guards(self):
        t={'X-Team-Lab-Token':self.server.token,'Origin':self.server.origin,'Content-Type':'application/json'}
        self.assertEqual(self.request('GET','/api/state')[0],403)
        self.assertEqual(self.request('GET','/api/state',{'X-Team-Lab-Token':'é'})[0],403)
        self.assertEqual(self.request('GET','/api/state',{'X-Team-Lab-Token':self.server.token,'Host':'evil.test'})[0],403)
        self.assertEqual(self.request('POST','/api/analyze',{**t,'Origin':'http://evil.test'},'{}')[0],403)
        self.assertEqual(self.request('POST','/api/analyze',{**t,'Content-Type':'text/plain'},'{}')[0],400)
        self.assertEqual(self.request('POST','/api/analyze',t,'[]')[0],400)
        self.assertEqual(self.request('POST','/api/analyze',t,'x'*17000)[0],400)
        self.assertEqual(self.app.calls,0)
        status,body,headers=self.request('POST','/api/analyze',t,'{"test":1}');self.assertEqual(status,200);self.assertEqual(json.loads(body),{'accepted':{'test':1}});self.assertEqual(self.app.calls,1)
        self.assertEqual(headers['Cache-Control'],'no-store');self.assertIn("frame-ancestors 'none'",headers['Content-Security-Policy'])
    def test_private_data_routes_use_same_authorization(self):
        t={'X-Team-Lab-Token':self.server.token,'Origin':self.server.origin,'Content-Type':'application/json'}
        for path in ('history','detail','backup','session'):
            path='/api/data/'+path
            self.assertEqual(self.request('POST',path,{},'{}')[0],403)
            self.assertEqual(self.request('POST',path,{**t,'Origin':'http://evil.test'},'{}')[0],403)
            self.assertEqual(self.request('POST',path,t,'{}')[0],200)
        self.assertEqual(self.app.calls,4)
        self.assertEqual(self.request('GET','/product-data.js')[0],200)
    def test_disconnect_during_response_is_not_a_second_http_error(self):
        h=Handler.__new__(Handler);h.send_response=Mock();h.send_header=Mock();h.end_headers=Mock()
        h.wfile=Mock();h.wfile.write.side_effect=BrokenPipeError()
        h.send(200,{'ok':True})
        h.send_response.assert_called_once_with(200);self.assertTrue(h.close_connection)
        with self.assertRaises(ValueError):h.send(200,{'bad':float('nan')})
        h.end_headers.side_effect=ConnectionResetError()
        h.send(200,{'ok':True})
        self.assertEqual(h.send_response.call_count,2)
    def test_only_explicit_static_assets_served(self):
        status,body,_=self.request('GET','/');self.assertEqual(status,200);self.assertIn(self.server.token.encode(),body)
        self.assertEqual(self.request('GET','/../private/backup.json')[0],404)
        self.assertEqual(self.request('GET','/app.js')[0],200)
        self.assertEqual(self.request('GET','/style.css')[0],200)

if __name__=='__main__':unittest.main()
