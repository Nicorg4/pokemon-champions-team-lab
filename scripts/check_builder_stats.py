"""Differential level-50 stat arithmetic against the Champions reference formula."""
import argparse
import json
from pathlib import Path
from team_builder import query

CHECK = '''()=>{let count=0,mismatches=0,examples=[];for(let base=1;base<=255;base++)for(let p=0;p<=32;p++)for(const [nature,[up,down]] of Object.entries(NATURE_EFFECTS))for(const stat of ['HP','Atk','Def','SpA','SpD','Spe']){const expected=stat==='HP'?base+p+75:Math.floor((base+p+20)*(stat===up?110:stat===down?90:100)/100);const got=calculateBattleStat(base,p,stat,nature);count++;if(got!==expected){mismatches++;if(examples.length<5)examples.push({base,p,nature,stat,expected,got})}}return {count,mismatches,examples}}'''


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('bundle',type=Path);a=p.parse_args()
    result=query(json.loads(a.bundle.read_text()),{},CHECK,{})
    print(json.dumps(result),flush=True)
    if result['count']!=1262250 or result['mismatches']:raise SystemExit(1)

if __name__=='__main__':main()
