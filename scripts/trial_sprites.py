"""Optional user-provided local PNGs. No downloads or asset redistribution.

Only exact projected catalog identities are eligible. Images remain private
local files and never become backup, journal, catalog or package content.
"""
import os
import re
import stat
import struct
from pathlib import Path

MAX_BYTES=512*1024
MAX_DIMENSION=1024
PNG_SIGNATURE=b'\x89PNG\r\n\x1a\n'
ID=re.compile(r'[a-z0-9]{1,100}')

class LocalSprites:
    def __init__(self,directory,catalog):
        self.directory=Path(directory)
        self.ids=frozenset(s['id'] for s in catalog.get('species',[]) if isinstance(s,dict) and isinstance(s.get('id'),str) and ID.fullmatch(s['id']))
    def _read(self,identity,header_only=False):
        if not isinstance(identity,str) or identity not in self.ids or self.directory.is_symlink():return None
        path=self.directory/(identity+'.png')
        if path.is_symlink():return None
        try:
            fd=os.open(path,os.O_RDONLY|getattr(os,'O_NOFOLLOW',0)|getattr(os,'O_NONBLOCK',0))
            with os.fdopen(fd,'rb') as file:
                st=os.fstat(file.fileno())
                if not stat.S_ISREG(st.st_mode) or not 33<=st.st_size<=MAX_BYTES:return None
                header=file.read(24)
                if len(header)!=24 or header[:8]!=PNG_SIGNATURE or header[8:16]!=b'\x00\x00\x00\x0dIHDR':return None
                width,height=struct.unpack('>II',header[16:24])
                if not 1<=width<=MAX_DIMENSION or not 1<=height<=MAX_DIMENSION:return None
                if header_only:return header
                body=header+file.read(MAX_BYTES-23)
                if len(body)!=st.st_size or len(body)>MAX_BYTES:return None
                return body
        except OSError:return None
    def list(self):
        if self.directory.is_symlink() or not self.directory.is_dir():return []
        return sorted(identity for identity in self.ids if self._read(identity,True) is not None)
    def read(self,identity):
        return self._read(identity)
