import io
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from package_trial import allowed,archive_bytes,verify_archive,committed_files,REQUIRED,MANIFEST
class PackageTrialTests(unittest.TestCase):
    def test_deterministic_and_safe_extraction(self):
        files={p:p.encode() for p in REQUIRED}
        files['scripts/helper.py']=b'pass\n'
        a=archive_bytes(files,'a'*40);b=archive_bytes(dict(reversed(list(files.items()))),'a'*40)
        self.assertEqual(a,b)
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'trial.zip';p.write_bytes(a)
            dest=Path(tmp)/'extracted';r=verify_archive(p,dest)
            self.assertEqual(r['files'],len(files));self.assertFalse(r['catalogIncluded']);self.assertFalse(r['signatureVerified'])
            for name,raw in files.items():self.assertEqual((dest/name).read_bytes(),raw)
            with self.assertRaises(FileExistsError):verify_archive(p,dest)
    def test_reject_private_paths_and_modified_archive(self):
        for p in ('private/draft.json','scripts/../private/data.py','app/other.html','src/backup.json','scripts/private/x.py','src/x\\y.mjs','docs/handoff.md','/app/app.js','scripts//a.py'):
            self.assertFalse(allowed(p),p)
        files={p:p.encode() for p in REQUIRED}
        with self.assertRaises(ValueError):archive_bytes({**files,'private/backup.json':b'{}'},'a'*40)
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'trial.zip'
            with zipfile.ZipFile(io.BytesIO(archive_bytes(files,'a'*40))) as a,zipfile.ZipFile(path,'w') as b:
                for entry in a.infolist():b.writestr(entry,b'tampered' if entry.filename=='app/app.js' else a.read(entry))
            with self.assertRaisesRegex(ValueError,'fingerprint'):verify_archive(path)
    def test_git_blobs_only_even_with_dirty_and_untracked_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            def git(*args):subprocess.run(['git','-C',tmp,*args],check=True,capture_output=True)
            git('init');git('config','user.email','fixture@example.invalid');git('config','user.name','Fixture')
            for name,raw in {'app/app.js':b'committed','private/hidden.py':b'private','src/backup.json':b'{}'}.items():
                p=root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(raw)
            git('add','.');git('commit','-m','fixture')
            (root/'app/app.js').write_bytes(b'dirty');(root/'app/index.html').write_bytes(b'untracked')
            commit,entries=committed_files(root,'HEAD')
            self.assertEqual(len(commit),40);self.assertEqual(entries,{'app/app.js':b'committed'})
if __name__=='__main__':unittest.main()
