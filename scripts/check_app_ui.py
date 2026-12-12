"""Offline Chromium UI test with synthetic API replies; not a browser-server E2E."""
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
            html=(ASSETS/'index.html').read_text().replace('<link rel="stylesheet" href="/style.css">','').replace('<script src="/app.js" defer></script>','')
            page.set_content(html);page.add_style_tag(content=(ASSETS/'style.css').read_text())
            page.evaluate('''()=>{const roster=['A','B','C','D','E','F'],rivals=['U','V','W','X','Y','Z'];
              const teams=[{key:'fixture',name:'Fixture',members:roster.map(name=>({name,moves:['Protect'],item:'Fixture item',stats:'2 HP'}))}];
              const rows=[];for(let i=0;i<15;i++)rows.push({rank:i+1,names:roster.slice(0,4),lead:['A','B'],turn:'A: Protect · B: attack',turnAlternative:'Alternative',score:60-i,trust:{label:'Low'}});
              let current=null;const response=x=>Promise.resolve({ok:true,json:()=>Promise.resolve(x)});
              window.mockCalls=[];window.fetch=(path,opts)=>{const data=opts.body?JSON.parse(opts.body):null;window.mockCalls.push({path,data});
                if(path==='/api/state')return response({teams,current,history:current?[{id:'test',team:'Fixture',status:current.status}]:[],expired:false});
                if(path==='/api/analyze'){current={id:'test',status:'preview',canReveal:true,canFeedback:false,hasFeedback:false,metadata:{rivals,knowledge:'K',season:'S',buildAuditReady:true},roster,rows,regulation:'R',cache:'off',seconds:1,evidence:{matchedFeedback:0,rows:[]}};return response(current)}
                if(path==='/api/complete'){current={...current,status:'complete',canReveal:false,canFeedback:true,live:{revealed:data.reveal,primary:'Live primary',alternative:'Live alternate'}};return response(current)}
                if(path==='/api/feedback'){current={...current,canFeedback:false,hasFeedback:true};return response(current)}
                throw Error('Unexpected mock request')};}''')
            page.add_script_tag(content=(ASSETS/'app.js').read_text());page.wait_for_function("document.getElementById('status').textContent.startsWith('Listo')")
            for i,n in enumerate('UVWXYZ'):page.fill(f'#rival-{i}',n)
            page.click('#analyze');page.wait_for_function("document.getElementById('status').textContent.startsWith('Preview guardado')");assert page.locator('#ranking tr').count()==15
            page.select_option('#r1','U');page.select_option('#r2','U');page.click('#live');page.wait_for_function("document.getElementById('status').textContent.includes('dos rivales distintos')")
            assert page.evaluate("mockCalls.filter(c=>c.path==='/api/complete').length")==0
            page.select_option('#r1','U');page.select_option('#r2','V');page.click('#live');page.wait_for_function("document.getElementById('status').textContent==='Live T1 guardado.'");assert 'Live primary' in page.locator('#live-plan').inner_text()
            for name in 'ABCD':page.locator('#actual-bring').get_by_label(name,exact=True).check()
            for name in 'AB':page.locator('#actual-lead').get_by_label(name,exact=True).check()
            page.click('#save-feedback');page.wait_for_function("document.getElementById('status').textContent.startsWith('Feedback guardado')");assert page.locator('#feedback').is_hidden()
            payload=page.evaluate("mockCalls.find(c=>c.path==='/api/feedback').data");assert payload['actual_bring']==list('ABCD') and payload['selection']=='unknown' and payload['adherence']=='unknown'
            page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
            assert not errors,errors
            print(json.dumps({'status':'PASS','syntheticResponses':True,'renderedRows':15,'duplicateRevealRejected':True,'feedbackDefaultsUnknown':True,'mobileNoHorizontalOverflow':True,'pageErrors':len(errors)}))
        finally:browser.close()

if __name__=='__main__':main()
