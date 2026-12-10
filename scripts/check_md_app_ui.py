"""Offline Chromium validation UI smoke; synthetic replies, not browser-server E2E."""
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
            page.evaluate('''()=>{const roster=['A','B','C','D','E','F'],rivals=['U','V','W','X','Y','Z'],moves=['Hit','Protect','Control','Coverage'];const members=roster.map(name=>({name,item:name+' item',ability:'Ability',nature:'Timid',megaForm:'',megaAbility:'',points:{HP:2,Atk:0,Def:0,SpA:32,SpD:0,Spe:32},moves}));const teams=[{key:'fixture',name:'Fixture',members:members.map(m=>({...m,stats:'66 SP'}))}];const rows=Array.from({length:15},(_,i)=>({rank:i+1,names:roster.slice(0,4),lead:roster.slice(0,2),turn:'Fixture',turnAlternative:'Alternative',score:60-i}));let current=null;const response=x=>Promise.resolve({ok:true,json:()=>Promise.resolve(x)});window.mockCalls=[];
              window.fetch=(path,opts)=>{const data=opts.body?JSON.parse(opts.body):null;window.mockCalls.push({path,data});if(path==='/api/state')return response({teams,current,history:[],expired:false,validationOnly:true,catalogRevision:'candidate-fixture'});if(path==='/api/catalog')return response({species:roster,supported:roster,items:members.map(m=>m.item),natures:['Timid'],moves,knowledge:'fixture',legality:'unknown'});if(path==='/api/builder/source')return response({name:'Fixture copy',members});if(path==='/api/builder/options')return response(data.names.map(n=>({requested:n,found:true,name:n,exactStats:true,moves,abilities:['Ability'],megaForms:[]})));if(path==='/api/builder/audit')return response({ready:false,localReady:true,candidateReady:false,errors:[],warnings:[],rules:{errors:['duplicate species'],unknown:['unverified form'],coverage:['unmodeled ability']},builds:[]});
              if(path==='/api/analyze'){if(data.rivals[0]===data.rivals[1])return response({rejected:true,errors:['Duplicate National Dex species']});current={id:'test',status:'preview',canReveal:true,canFeedback:false,hasFeedback:false,metadata:{rivals,knowledge:'K',season:'M-9',buildAuditReady:true,mdCoverage:{unknown:['unverified form'],possibleUnmodeledAbilities:[{name:'U',abilities:['Commander']}]}},roster,rows,regulation:'M-D',cache:'combined-cached',seconds:1,evidence:{matchedFeedback:0,rows:[]}};return response(current)}
              if(path==='/api/complete'){current={...current,status:'complete',canReveal:false,live:{revealed:data.reveal,primary:'Live primary',alternative:'Live alternate'}};return response(current)}throw Error('Unexpected mock');};}''')
            for f in ('app.js','builder.js'):page.add_script_tag(content=(ASSETS/f).read_text())
            page.wait_for_function("document.getElementById('status').textContent.startsWith('Listo')")
            assert 'SOLO VALIDACIÓN' in page.locator('.notice').inner_text();assert page.locator('#mode option').count()==2 and page.locator('#mode').input_value()=='combined-audit'
            assert page.locator('#season').get_attribute('readonly') is not None and page.locator('#regulation').get_attribute('readonly') is not None
            page.click('#builder-clone');page.wait_for_function("document.getElementById('status').textContent.startsWith('Copia')");page.click('#builder-audit');page.wait_for_function("document.getElementById('status').textContent.startsWith('Validación')")
            text=page.locator('#builder-result').inner_text();assert all(x in text for x in ('duplicate species','unverified form','unmodeled ability'))
            for i,n in enumerate('U UWXYZ'.replace(' ','')):page.fill(f'#rival-{i}',n)
            page.click('#analyze');page.wait_for_function("document.getElementById('status').textContent.includes('Duplicate National Dex')");assert page.locator('#decision').is_hidden()
            for i,n in enumerate('UVWXYZ'):page.fill(f'#rival-{i}',n)
            page.click('#analyze');page.wait_for_function("document.getElementById('status').textContent.startsWith('Preview guardado')");assert 'Commander' in page.locator('#top').inner_text() and 'no reveladas ni predichas' in page.locator('#top').inner_text()
            page.select_option('#r1','U');page.select_option('#r2','V');page.click('#live');page.wait_for_function("document.getElementById('status').textContent==='Live T1 guardado.'");assert page.locator('#feedback').is_hidden();page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth');assert not errors,errors
            print(json.dumps({'status':'PASS','syntheticResponses':True,'validationBanner':True,'auditDefault':True,'ruleErrorsVisible':True,'duplicatePreviewErrorVisible':True,'possibleAbilityWarningsVisible':True,'feedbackHidden':True,'mobileNoHorizontalOverflow':True,'pageErrors':0}))
        finally:browser.close()

if __name__=='__main__':main()
