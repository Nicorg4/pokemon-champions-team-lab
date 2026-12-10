"""In-memory candidate for trusted references; never overwrite the original HTML."""
from pathlib import Path
import hashlib
from generate_opponent_analysis import ALLOWED, replace_once
ROOT = Path(__file__).resolve().parents[1]

def patch(raw):
    if hashlib.sha256(raw).hexdigest() not in ALLOWED:
        raise ValueError('Unrecognized reference')
    html = raw.decode()
    module = (ROOT / 'src/engine/tailwind-projection.mjs').read_text().replace('export function ', 'function ')
    marker = 'function m51FieldProjection(actions=[],board=[],baseResult=null){'
    adapter = '''const rrTailwindProjection=createTailwindProjection({confidenceFor:(r,board)=>rr23ModeProfile(r,board).tailwind,identity:canonicalOpponentId,isActive:()=>!!state.speedSimulation?.rivalTailwind});\n'''
    html = replace_once(html, marker, module + '\n' + adapter + marker)
    start = ' if(!current.rivalTailwind&&ctl.tailwind){'
    if html.count(start)!=1: raise ValueError('Unexpected field boundary')
    line = html[html.index(start):].splitlines()[0]
    html = replace_once(html, line, ' next.rivalTailwindProbability=rrTailwindProjection.project(board,baseResult?.actionDenial);')
    old = "if(ctl.tailwind)cands.push({kind:'control',control:'tailwind',value:68,evidence:.68,label:'Tailwind'});"
    if html.count(old)!=2: raise ValueError('Unexpected response boundaries')
    return html.replace(old, "{const tw=rrTailwindProjection.response(rival,board);if(tw)cands.push(tw);}")
