"""Structural reconstruction from a historical preview, NOT an exact historical replay."""
import argparse
import json
from pathlib import Path
from node_runtime import run
from local_runtime import write_private


def fixture(data, prefix):
    if not isinstance(prefix,str) or len(prefix)<8: raise ValueError('Provide at least eight characters of a unique log ID')
    matches=[l for l in data['state']['logs'] if isinstance(l.get('id'),str) and l['id'].startswith(prefix)]
    if len(matches)!=1: raise ValueError('Expected exactly one historical record')
    log=matches[0];rivals=[r.get('name') for r in log.get('previewRivals',[])]
    lead=log.get('rivalLead');team=log.get('team');season=log.get('season')
    if len(rivals)!=6 or any(not isinstance(n,str) or not n.strip() for n in rivals) or len(set(rivals))!=6:
        raise ValueError('Historical preview lacks six distinct names')
    if not isinstance(lead,list) or len(lead)!=2 or any(not isinstance(n,str) for n in lead) or len(set(lead))!=2 or not set(lead)<=set(rivals):
        raise ValueError('Need explicit reveal matching preview identities; no inferred/Mega fallback')
    if team not in data['teams'] or not isinstance(season,str) or not season.strip(): raise ValueError('Missing current roster or season label')
    return {'logId':log['id'],'team':team,'season':season,'rivals':rivals,'reveal':lead}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);p.add_argument('backup',type=Path);p.add_argument('--log-prefix',required=True);p.add_argument('--out',type=Path,required=True);p.add_argument('--timeout',type=float,default=150);a=p.parse_args()
    if a.out.exists() or 'private' not in a.out.resolve().parts or a.out.suffix!='.json': raise ValueError('Use a new private JSON output')
    data=json.loads(a.backup.read_text());f=fixture(data,a.log_prefix)
    result=run(json.loads(a.bundle.read_text()),data,f['team'],f['rivals'],f['season'],f['reveal'],timeout=a.timeout)
    result['validationOrigin']={'kind':'historical-preview-reconstruction-not-replay','logId':f['logId'],'usesCurrentBuilds':True,'executionHistory':0,'historicalAvailabilityVerified':False}
    write_private(a.out,result)
    print(json.dumps({'status':'STRUCTURAL_PASS','rows':len(result['preview']['rows']),'modes':result['preview']['modes'],'seconds':round(result['analyzeSeconds'],3),'exactHistoricalReplay':False}),flush=True)

if __name__=='__main__':main()
