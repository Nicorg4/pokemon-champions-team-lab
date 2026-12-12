import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path
from copy import deepcopy
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from native_journal import NativeJournal,encode,now,SOURCE_REVISION,REVISION
from native_drafts import DraftStore
from trial_restore import restore_pack

SHA='a'*64
def inputs():
    members=[{'name':str(i),'item':'','ability':'test','nature':'Hardy','megaForm':'','megaAbility':'','points':dict.fromkeys(('HP','Atk','Def','SpA','SpD','Spe'),0),'moves':['a','b','c','d']} for i in range(6)]
    draft={'name':'Synthetic','members':members}
    top={'bring':[1,2,3,4],'lead':[1,2],'mega':None}
    return draft,{'input':{'catalogSha256':SHA,'draft':draft,'rivals':['a','b','c','d','e','f'],'season':'M-9','regulation':'M-D'},
                  'preview':{'sourceRevision':SOURCE_REVISION,'revision':REVISION,'scope':{'probabilities':None},'status':'experimental-partial','top':top,'ranking':[top]}}

class RestoreTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)/'private';self.root.mkdir()
        j=NativeJournal(self.root/'original.sqlite3',SHA);d=DraftStore(self.root/'original-drafts.sqlite3',SHA)
        try:
            draft,p=inputs();d.save({'draft':draft})
            sid=j.preview(p)['session']
            j.reveal({'id':sid,'live':{'revision':REVISION,'status':'experimental-partial','bring':[1,2,3,4],'lead':[1,2],'mega':None,'reveal':[1,2],'read':{'best':{'actions':[]}}}})
            reg=j.register_get({'id':sid})['draft'];reg['turns']=[{'turn':1,'opp':[{'slot':1,'actionType':'move','move':'Observed'}]}]
            j.register_save({'id':sid,'expectedRevision':0,'draft':reg})
            j.feedback({'id':sid,**dict.fromkeys(('selection','lead','turn','plan','adherence','result'),'unknown'),'register':{'expectedRevision':1,'draft':reg}})
            reg['comment']='Later note'
            j.register_save({'id':sid,'expectedRevision':2,'draft':reg,'reason':'Review'})
            j.preview(p)
            self.pack={'format':'team-lab-trial-evidence-v1','exportedAt':now(),'currentCatalogSha256':SHA,'sourceBackup':None,'sessions':j.export_sessions(),'draftRevisions':d.export_revisions(),'learningActive':False}
        finally:j.close();d.close()
        self.source=self.root/'pack.json';self.target=self.root/'restore.sqlite3'
    def write(self,pack=None):
        self.source.write_bytes(encode(self.pack if pack is None else pack))
    def test_exact_roundtrip_and_no_overwrite(self):
        self.write();result=restore_pack(self.source,self.target,SHA,None)
        self.assertEqual((result['sessions'],result['draftRevisions'],result['registerRevisions']),(2,1,3))
        j=NativeJournal(self.target,SHA);d=DraftStore(self.root/'restore-drafts.sqlite3',SHA)
        try:
            self.assertEqual(j.export_sessions(),self.pack['sessions'])
            self.assertEqual(d.export_revisions(),self.pack['draftRevisions'])
        finally:j.close();d.close()
        before=self.target.read_bytes()
        with self.assertRaises(FileExistsError):restore_pack(self.source,self.target,SHA,None)
        self.assertEqual(self.target.read_bytes(),before)
    def test_corruption_and_source_mismatch_publish_nothing(self):
        bad=deepcopy(self.pack)
        record=next(x for x in bad['sessions'] if 'register' in x)
        record['register']['revisions'][0]['body']['draft']['comment']='tampered'
        self.write(bad)
        with self.assertRaises(ValueError):restore_pack(self.source,self.target,SHA,None)
        self.assertFalse(self.target.exists());self.assertFalse((self.root/'restore-drafts.sqlite3').exists())
        self.write()
        with self.assertRaises(ValueError):restore_pack(self.source,self.target,'b'*64,None)
        with self.assertRaises(ValueError):restore_pack(self.source,self.target,SHA,{'sha256':'different'})
        self.assertFalse(self.target.exists())
    def test_duplicate_draft_and_existing_companion_refused(self):
        bad=deepcopy(self.pack);bad['draftRevisions']+=bad['draftRevisions']
        self.write(bad)
        import sqlite3
        with self.assertRaises(sqlite3.IntegrityError):restore_pack(self.source,self.target,SHA,None)
        self.assertFalse(self.target.exists())
        self.write();companion=self.root/'restore-drafts.sqlite3';companion.write_bytes(b'preserve')
        with self.assertRaises(FileExistsError):restore_pack(self.source,self.target,SHA,None)
        self.assertEqual(companion.read_bytes(),b'preserve')
