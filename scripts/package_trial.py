"""Deterministic source-only trial candidate archive from committed Git blobs.

The ZIP intentionally excludes private data, generated catalogs, third-party
dependencies, legacy HTML, databases, backups, and untracked files. The
manifest detects corruption; it is not a signature or publisher identity.
"""
import argparse
import hashlib
import io
import json
import re
import subprocess
import zipfile
from pathlib import Path,PurePosixPath
from trial_version import TRIAL_VERSION

MANIFEST='TRIAL-MANIFEST.json'
MAX_FILE=8*1024*1024
MAX_TOTAL=32*1024*1024
APP={'index.html','style.css','app.js','builder.js','product-data.js','damage-tool.js','native-builder.js','speed-tool.js','native-decision.js','native-decision-worker.mjs','native-lead-worker.mjs','native-lead-pool.mjs','native-register.js','trial-sprite-resolver.js','trial-shell.js'}
DOCS={'m15-native-catalog.md','m23-unified-candidate.md','m24-competitive-trial.md','m25-performance-and-preparation.md','m26-trial-01.md','m27-product-restoration.md','legacy-ui-reference.md','baseline.md','roadmap.md','m30-battle-lifecycle.md','m31-tactical-parity.md','m33-learning-confidence.md','m34-product-ux.md','m35-competitive-qualification.md'}
REQUIRED={'app/'+p for p in APP}|{'README.md','scripts/trial.py','scripts/trial_version.py','scripts/prepare_trial.py','scripts/check_showdown_catalog.mjs','scripts/showdown-source.mjs','src/knowledge/native-catalog.mjs','src/engine/native-decision.mjs'}
def allowed(name):
    if not isinstance(name,str) or not re.fullmatch(r'[A-Za-z0-9_./-]+',name):return False
    p=PurePosixPath(name)
    if p.is_absolute() or p.as_posix()!=name or any(x in ('..','.','private','local-data','artifacts','node_modules','__pycache__') for x in p.parts):return False
    if name in ('README.md','.gitignore','LICENSE','NOTICE'):return True
    if len(p.parts)<2:return False
    if p.parts[0]=='app':return len(p.parts)==2 and p.name in APP
    if p.parts[0]=='docs':return len(p.parts)==2 and p.name in DOCS
    if p.parts[0]=='scripts':return len(p.parts)==2 and p.suffix in ('.py','.mjs')
    if p.parts[0]=='src':return p.suffix=='.mjs'
    return False
def sha(raw):return hashlib.sha256(raw).hexdigest()
def canonical(data):return (json.dumps(data,sort_keys=True,ensure_ascii=True,indent=2)+'\n').encode()
def git(root,*args):
    return subprocess.check_output(['git','-C',str(root),*args],timeout=30)
def committed_files(root,revision):
    commit=git(root,'rev-parse','--verify',revision+'^{commit}').decode().strip()
    if not re.fullmatch('[0-9a-f]{40}',commit):raise ValueError('Unexpected Git revision')
    entries={}
    for raw in git(root,'ls-tree','-r','-z',commit).split(b'\0'):
        if not raw:continue
        head,name=raw.split(b'\t',1);mode,kind,blob=head.decode().split()
        name=name.decode('utf-8')
        if not allowed(name):continue
        if kind!='blob' or mode not in ('100644','100755'):raise ValueError('Non-regular release source: '+name)
        if int(git(root,'cat-file','-s',blob))>MAX_FILE:raise ValueError('Release source too large')
        entries[name]=git(root,'cat-file','blob',blob)
    return commit,entries
def archive_bytes(entries,revision):
    if not re.fullmatch('[0-9a-f]{40}',revision):raise ValueError('Expected full commit revision')
    if not REQUIRED<=entries.keys() or any(not allowed(p) for p in entries):raise ValueError('Missing or disallowed release source')
    if any(not isinstance(raw,bytes) or len(raw)>MAX_FILE for raw in entries.values()) or sum(map(len,entries.values()))>MAX_TOTAL:raise ValueError('Release source size bound')
    manifest={'format':'team-lab-trial-source-package-v1','trialVersion':TRIAL_VERSION,'sourceCommit':revision,
              'catalogIncluded':False,'privateDataIncluded':False,'files':{p:{'sha256':sha(raw),'bytes':len(raw)} for p,raw in sorted(entries.items())}}
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_STORED) as z:
        for p,raw in sorted({**entries,MANIFEST:canonical(manifest)}.items()):
            info=zipfile.ZipInfo(p,date_time=(1980,1,1,0,0,0));info.create_system=3;info.external_attr=0o100644<<16
            z.writestr(info,raw)
    return out.getvalue()
def verify_archive(path,extract=None):
    path=Path(path)
    if path.stat().st_size>MAX_TOTAL+2*1024*1024:raise ValueError('Archive size bound')
    with zipfile.ZipFile(path) as z:
        infos=z.infolist()
        names=[i.filename for i in infos]
        if len(names)!=len(set(names)) or MANIFEST not in names or not REQUIRED<=set(names):raise ValueError('Invalid package entries')
        if any(i.is_dir() or i.compress_type!=zipfile.ZIP_STORED or i.flag_bits&1 or i.file_size>MAX_FILE or (i.external_attr>>16)&0o170000!=0o100000 or (i.filename!=MANIFEST and not allowed(i.filename)) for i in infos):raise ValueError('Unsafe package entry')
        if sum(i.file_size for i in infos)>MAX_TOTAL+MAX_FILE:raise ValueError('Expanded package size bound')
        manifest=json.loads(z.read(MANIFEST))
        if (not isinstance(manifest,dict) or manifest.get('format')!='team-lab-trial-source-package-v1' or manifest.get('trialVersion')!=TRIAL_VERSION or not re.fullmatch('[0-9a-f]{40}',str(manifest.get('sourceCommit'))) or manifest.get('catalogIncluded') is not False or manifest.get('privateDataIncluded') is not False or not isinstance(manifest.get('files'),dict) or set(manifest['files'])!=set(names)-{MANIFEST}):
            raise ValueError('Invalid package manifest')
        entries={}
        for p,expected in manifest['files'].items():
            raw=z.read(p)
            if expected!={'sha256':sha(raw),'bytes':len(raw)}:raise ValueError('Release file fingerprint mismatch: '+p)
            entries[p]=raw
        if extract is not None:
            root=Path(extract);root.mkdir(parents=True,exist_ok=False)
            for p,raw in {**entries,MANIFEST:z.read(MANIFEST)}.items():
                dest=root/p;dest.parent.mkdir(parents=True,exist_ok=True)
                with dest.open('xb') as f:f.write(raw)
    return {'status':'PASS','trialVersion':manifest['trialVersion'],'sourceCommit':manifest['sourceCommit'],'files':len(entries),'sha256':sha(path.read_bytes()),'catalogIncluded':False,'privateDataIncluded':False,'signatureVerified':False}
def main():
    p=argparse.ArgumentParser(description=__doc__);sub=p.add_subparsers(dest='command',required=True)
    build=sub.add_parser('build');build.add_argument('output',type=Path);build.add_argument('--revision',default='HEAD');build.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[1])
    verify=sub.add_parser('verify');verify.add_argument('archive',type=Path);verify.add_argument('--extract',type=Path)
    a=p.parse_args()
    if a.command=='build':
        commit,files=committed_files(a.root,a.revision);raw=archive_bytes(files,commit)
        a.output.parent.mkdir(parents=True,exist_ok=True)
        with a.output.open('xb') as f:f.write(raw)
        result=verify_archive(a.output)
        with a.output.with_suffix(a.output.suffix+'.sha256').open('x') as f:f.write(result['sha256']+'  '+a.output.name+'\n')
    else:result=verify_archive(a.archive,a.extract)
    print(json.dumps(result))
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,RuntimeError,subprocess.SubprocessError,zipfile.BadZipFile) as e:raise SystemExit('Package: '+str(e))
