"""Offline actual editor UI smoke with synthetic replies, not browser-server E2E."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
ASSETS=Path(__file__).resolve().parents[1]/'app'


def main():
    errors=[]
    with sync_playwright() as w:
        browser=w.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            page=browser.new_page(viewport={'width':1100,'height':900});page.route('**/*',lambda r:r.abort());page.on('pageerror',lambda e:errors.append(str(e)))
            html=(ASSETS/'index.html').read_text().replace('<link rel="stylesheet" href="/style.css">','').replace('<script src="/app.js" defer></script>','').replace('<script src="/builder.js" defer></script>','')
            page.set_content(html);page.add_style_tag(content=(ASSETS/'style.css').read_text())
            page.evaluate('''()=>{const roster=['A','B','C','D','E','F'],moves=['Hit','Protect','Control','Coverage'];
            const members=roster.map(name=>({name,item:name+' Item',ability:'Ability',nature:'Timid',megaForm:'',megaAbility:'',points:{HP:2,Atk:0,Def:0,SpA:32,SpD:0,Spe:32},moves}));
            const teams=[{key:'old',name:'Original',members:members.map(m=>({...m,stats:'2 HP / 32 SpA / 32 Spe'}))}];const audit={ready:true,legality:'unknown',errors:[],warnings:[],builds:members.map(m=>({name:m.name,points:66,stats:{HP:150},megaStats:null,coverage:[]}))};
            const response=x=>Promise.resolve({ok:true,json:()=>Promise.resolve(x)});window.mockCalls=[];
            window.fetch=(path,opts)=>{const data=opts.body?JSON.parse(opts.body):null;window.mockCalls.push({path,data});
            if(path==='/api/state')return response({teams,current:null,history:[],expired:false});if(path==='/api/catalog')return response({species:roster,supported:roster,items:members.map(m=>m.item),natures:['Timid'],moves,knowledge:'fixture',legality:'unknown'});
            if(path==='/api/builder/source')return response({name:'New',members});if(path==='/api/builder/options')return response(data.names.map(n=>({requested:n,found:!!n,name:n,exactStats:true,moves,abilities:['Ability'],megaForms:[]})));
            if(path==='/api/builder/audit')return response(audit);if(path==='/api/builder/save'){teams.push({key:'draft-test',name:data.name,members:teams[0].members,draft:true});return response({...audit,key:'draft-test',teams});}throw Error('Unexpected mock');};}''')
            for f in ('app.js','builder.js'):page.add_script_tag(content=(ASSETS/f).read_text())
            page.wait_for_function("document.getElementById('status').textContent.startsWith('Listo')")
            page.click('#builder-new');page.wait_for_function("document.querySelectorAll('.draft-build').length===6")
            assert page.locator('.draft-build').count()==6
            page.click('#builder-clone');page.wait_for_function("document.getElementById('status').textContent.startsWith('Copia')")
            hp=page.locator('.draft-build').first.locator('input[type=number]').first;hp.fill('3');page.click('#builder-audit');page.wait_for_function("document.getElementById('status').textContent.includes('Stat Points')")
            assert page.evaluate("mockCalls.filter(c=>c.path==='/api/builder/audit').length")==0
            hp.fill('2');page.click('#builder-audit');page.wait_for_function("document.getElementById('status').textContent.startsWith('Validación')")
            assert 'sin verificar' in page.locator('#builder-result').inner_text()
            page.click('#builder-save');page.wait_for_function("document.getElementById('team').value==='draft-test'")
            assert page.evaluate("mockCalls.find(c=>c.path==='/api/builder/save').data.members.length")==6
            page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth');assert not errors,errors
            print(json.dumps({'status':'PASS','syntheticResponses':True,'sixEditableBuilds':True,'invalidBudgetBlocked':True,'savedRevisionSelected':True,'mobileNoHorizontalOverflow':True,'pageErrors':len(errors)}))
        finally:browser.close()

if __name__=='__main__':main()
