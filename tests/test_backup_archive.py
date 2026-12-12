"""Lossless storage: preserve whitespace, Unicode, order and historical fields."""
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from backup_archive import BackupArchive,manifest
from session_store import Journal

RAW=' { "state": {"engineVersion":52,"dataSchemaVersion":36,"logs":[{"id":"fixture","turnActionAdherence":{"status":"own","targetMismatches":1}}]},"teams":{"é":{}} }\n'.encode()

class BackupArchiveTests(unittest.TestCase):
    def test_roundtrip_reopen_idempotency_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'private'/'archive.sqlite3';out=path.with_name('restored.json')
            with BackupArchive(path) as archive:
                one=archive.add(RAW);self.assertEqual(one,archive.add(RAW));self.assertEqual(one['logs'],1)
                with self.assertRaises(sqlite3.IntegrityError):archive.db.execute('UPDATE raw_backups SET raw=?',(b'bad',))
                archive.db.rollback()
            with BackupArchive(path) as archive:
                self.assertEqual(archive.get(one['sha256'])[1],RAW);self.assertEqual(archive.export(one['sha256'],out),one)
                with self.assertRaises(FileExistsError):archive.export(one['sha256'],out)
                self.assertEqual(out.read_bytes(),RAW);self.assertEqual(out.stat().st_mode&0o777,0o600)
    def test_archive_separate_from_session_journal(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'private'/'sessions.sqlite3'
            with Journal(path):pass
            with self.assertRaises(ValueError):BackupArchive(path)
            rawpath=path.with_name('archive.sqlite3')
            with BackupArchive(rawpath):pass
            with self.assertRaises(ValueError):Journal(rawpath)
        with self.assertRaises(ValueError):manifest(b'{}')
        self.assertNotEqual(manifest(RAW)['sha256'],manifest(RAW.strip())['sha256'])

if __name__=='__main__':unittest.main()
