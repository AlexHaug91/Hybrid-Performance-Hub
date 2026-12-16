"""M17 browser acceptance: responsive controls, goals, records, persistence and offline."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.webmanifest':'application/manifest+json','.js':'application/javascript','.css':'text/css'}
    def log_message(self,*args): pass
    def do_GET(self):
        try: super().do_GET()
        except (BrokenPipeError,ConnectionResetError): pass

def scenario(browser,url,width):
    context=browser.new_context(viewport={'width':width,'height':850},is_mobile=width<760,has_touch=width<760)
    page=context.new_page(); errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto(url);page.wait_for_function('!!window.HybridAnalytics && !!window.HybridRace')
    page.evaluate("""()=>{
      const date=iso(new Date()),prior=iso(addDays(new Date(),-40));
      const ex=(kg)=>({name:'Benkpress',kind:'weight',unit:'kg',value:kg,dose:'',target:'',sets:[{done:true,skipped:false,value:kg,qty:5}]});
      const run=sec=>({name:'Løping',kind:'interval',unit:'km',value:5,dose:'',target:'',sets:[{done:true,skipped:false,value:5,qty:sec/60,actual:{meters:5000,seconds:sec,speedKmh:18000/sec}}]});
      const rec=(id,day,exercises,extra={})=>({id,date:day,type:'upper',title:'M17 fixture',notes:'',status:'complete',duration:30,rpe:7,exercises,...extra});
      data.logs=[rec('m17-old',prior,[ex(75),run(1700)]),rec('m17-new',date,[ex(80),run(1600)]),rec('m17-partial',date,[ex(999)],{status:'partial'})];
      const race=HybridRace.makePlan('m17-plan','Test race',date,'men-open'),r={id:'m17-result',planId:race.id,date,snapshot:HybridRace.snapshot(race),runs:Array(8).fill(380),stations:Array(8).fill(300),rox:300,penalty:0,total:5740,note:''};
      data.raceMode={version:1,plans:[race],results:[r],simulations:[]};persist();nav('progress');
    }""")
    host=page.locator('#performanceAnalytics')
    original=page.evaluate('JSON.stringify(data.logs)');drafts=page.evaluate('JSON.stringify(logDrafts)')
    assert 'Ukentlig treningsbelastning' in host.inner_text()
    page.locator('#analyticsPeriod').select_option('7');assert 'Datadekning: 1/1' in host.inner_text()
    page.locator('[data-analytics-tab=records]').click();page.locator('#analyticsRecordFilter').select_option('run');assert '26:40' in host.inner_text();host.locator('.insights-record summary').first.click();assert '28:20' in host.inner_text()
    page.locator('[data-analytics-tab=hyrox]').click();assert 'HYROX Race Performance' in host.inner_text() and '1:35:40' in host.inner_text()
    page.locator('[data-analytics-tab=goals]').click();page.locator('[data-insights-goal-new]').click()
    page.locator('#insightsGoalTitle').fill('5 km <mål>');page.locator('#insightsGoalKey').select_option('5000');page.locator('#insightsGoalTarget').fill('25:00')
    assert page.evaluate('prepareDataForPwaUpdate().ok') is False
    page.evaluate("()=>{window.__m17Storage=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){if(k===KEY)throw Error('test blocked');return window.__m17Storage.call(this,k,v)}}")
    host.locator('#insightsGoalForm button[type=submit]').click();assert 'kunne ikke lagres' in host.inner_text();assert page.locator('#insightsGoalTarget').input_value()=='25:00';assert page.evaluate('data.performanceGoals===undefined')
    page.evaluate('()=>{Storage.prototype.setItem=window.__m17Storage}');host.locator('#insightsGoalForm button[type=submit]').click();assert '5 km <mål>' in host.inner_text();assert '26:40' in host.inner_text();assert page.evaluate('data.performanceGoals.items.length')==1
    assert page.evaluate('JSON.stringify(data.logs)')==original;assert page.evaluate('JSON.stringify(logDrafts)')==drafts
    assert page.evaluate('validateBackup(JSON.parse(JSON.stringify({...data,draftsV4:logDrafts}))).performanceGoals.items[0].target')==1500
    page.reload();page.wait_for_function('!!window.HybridAnalytics && !!window.HybridRace');page.evaluate("nav('progress')");page.locator('[data-analytics-tab=goals]').click();assert '5 km <mål>' in host.inner_text()
    host.locator('[data-insights-goal-edit]').click();page.locator('#insightsGoalTarget').fill('24:30');host.locator('#insightsGoalForm button[type=submit]').click();assert page.evaluate('data.performanceGoals.items[0].target')==1470
    page.evaluate("setLanguage('en')");assert 'Performance goals' in host.inner_text();assert '5 km <mål>' in host.inner_text()
    assert page.evaluate('document.documentElement.scrollWidth')<=width
    host.locator('[data-insights-goal-delete]').click();assert page.evaluate('data.performanceGoals.items.length')==0;assert page.evaluate('JSON.stringify(data.logs)')==original
    page.wait_for_function("navigator.serviceWorker.controller && /Offline-filer klare|Offline files ready/.test(document.getElementById('pwaStatus')?.textContent)",timeout=20000)
    context.set_offline(True);page.reload();page.wait_for_function('!!window.HybridAnalytics && !!window.HybridRace');page.evaluate("nav('progress')");page.locator('[data-analytics-tab=records]').click();assert 'Personal records' in host.inner_text()
    assert not errors,errors;assert page.evaluate('document.documentElement.scrollWidth')<=width
    context.close();print(f'PASS M17 Insights {width}px',flush=True)

def independent_qa(browser,url,width):
    context=browser.new_context(viewport={'width':width,'height':850},is_mobile=width<760,has_touch=width<760)
    page=context.new_page();errors=[];messages=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def answer(d):
        messages.append(d.message)
        if 'Discard unsaved goal changes' in d.message:d.dismiss()
        else:d.accept()
    page.on('dialog',answer);page.goto(url);page.wait_for_function('!!window.HybridAnalytics && !!window.HybridRace')
    page.evaluate("""()=>{
      const date=iso(new Date()),old=iso(addDays(new Date(),-40));
      const ex=(kg,reps)=>({name:'Benkpress',kind:'weight',unit:'kg',value:kg,dose:'',target:'',sets:[{done:true,skipped:false,value:kg,qty:reps}]});
      const run=sec=>({name:'Løping',kind:'interval',unit:'km',value:5,dose:'',target:'',sets:[{done:true,skipped:false,value:5,qty:sec/60,actual:{meters:5000,seconds:sec,speedKmh:18000/sec}}]});
      const rec=(id,day,exercises)=>({id,date:day,type:'upper',title:'QA M17',notes:'Bevar',status:'complete',duration:30,rpe:7,exercises});
      data.logs=[rec('qa-old',old,[ex(80,5),run(1700)]),rec('qa-now',date,[ex(80,5),run(1600)]),rec('qa-attempt',date,[ex(200,0)])];
      const p=HybridRace.makePlan('qa-plan','Min konkurranse',date,'men-open');
      data.raceMode={version:1,plans:[p],simulations:[],results:[{id:'qa-result',planId:p.id,date,snapshot:HybridRace.snapshot(p),runs:Array(8).fill(380),stations:Array(8).fill(300),rox:300,penalty:0,total:5740,note:'Bevar offisielt resultat'}]};
      validateBackup({...data,draftsV4:logDrafts});persist();nav('progress');
    }""")
    host=page.locator('#performanceAnalytics')
    source=page.evaluate('JSON.stringify({logs:data.logs,workouts:data.workouts,race:data.raceMode,drafts:logDrafts})')
    page.locator('[data-analytics-tab=records]').click();page.locator('#analyticsRecordFilter').select_option('load')
    assert '80 kg' in host.inner_text() and '200 kg' not in host.inner_text()
    page.locator('[data-analytics-tab=goals]').click()
    for kind,key,target,title in [('run','5000','25:00','Løp <mål> med et langt egendefinert navn for fem kilometer og trygg progresjon'),('load','name:benkpress|kg','100','Benkpress'),('weekly',None,'2','Ukesmål'),('race',json.dumps(['men-open','HYROX Singles 2026/27'],separators=(',',':')),'1:30:00','Race mål')]:
        host.locator('[data-insights-goal-new]').click();page.locator('#insightsGoalKind').select_option(kind)
        page.locator('#insightsGoalTitle').fill(title)
        if key is not None:page.locator('#insightsGoalKey').select_option(key)
        page.locator('#insightsGoalTarget').fill(target);host.locator('#insightsGoalForm button[type=submit]').click()
    assert page.evaluate('data.performanceGoals.items.length')==4
    def check_goal_layout():
        layout=host.locator('.insights-split > b').evaluate_all('''nodes=>nodes.map(el=>{const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return {text:el.textContent,height:r.height,line:parseFloat(getComputedStyle(el).lineHeight),inside:r.left>=p.left&&r.right<=p.right+1}})''')
        assert len(layout)==4 and all(x['height']<=x['line']+1 and x['inside'] for x in layout),layout
    check_goal_layout()
    goals=page.evaluate('HybridAnalytics.performance(data,30,iso(new Date()),HybridRace).goals.map(x=>({kind:x.goal.kind,actual:x.actual,achieved:x.achieved}))')
    expected={'run':(1600,False),'load':(80,False),'weekly':(2,True),'race':(5740,False)}
    for g in goals:assert (g['actual'],g['achieved'])==expected[g['kind']],g
    load_id=page.evaluate('data.performanceGoals.items.find(g=>g.kind==="load").id')
    host.locator('[data-insights-goal-edit="'+load_id+'"]').click()
    page.locator('#insightsGoalTitle').fill('Bevar <script>');page.locator('#insightsGoalTarget').fill('12.')
    page.evaluate("setLanguage('en')");page.locator('#analyticsPeriod').select_option('7');check_goal_layout()
    assert page.locator('#insightsGoalTarget').input_value()=='12.' and page.locator('#insightsGoalTitle').input_value()=='Bevar <script>'
    assert page.evaluate("nav('home')") is False and page.evaluate('prepareDataForPwaUpdate().reason')=='forms'
    before=page.evaluate('JSON.stringify(data.performanceGoals)')
    host.locator('#insightsGoalForm button[type=submit]').click()
    assert 'Check goal name' in host.inner_text() and page.evaluate('JSON.stringify(data.performanceGoals)')==before
    guarded=page.evaluate('JSON.stringify({...data,draftsV4:logDrafts})').encode()
    page.locator('#importFile').set_input_files({'name':'guarded.json','mimeType':'application/json','buffer':guarded})
    assert any('Save or cancel the goal before importing' in m for m in messages)
    assert page.locator('#insightsGoalTarget').input_value()=='12.'
    page.locator('#insightsGoalTarget').fill('100')
    page.evaluate("()=>{window.qaGoalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY)throw new DOMException('quota','QuotaExceededError');return qaGoalSet.call(this,k,v)}}")
    host.locator('#insightsGoalForm button[type=submit]').click()
    assert 'could not be saved' in host.inner_text() and page.evaluate('JSON.stringify(data.performanceGoals)')==before
    assert page.locator('#insightsGoalTitle').input_value()=='Bevar <script>'
    page.evaluate('()=>{Storage.prototype.setItem=qaGoalSet}');host.locator('#insightsGoalForm button[type=submit]').click()
    assert not page.evaluate('HybridAnalytics.goalDirty()') and host.locator('script').count()==0
    assert page.evaluate('data.performanceGoals.items.find(g=>g.kind==="load").target')==100
    assert page.evaluate('JSON.stringify({logs:data.logs,workouts:data.workouts,race:data.raceMode,drafts:logDrafts})')==source
    goals_before=page.evaluate('JSON.stringify(data.performanceGoals)')
    page.evaluate("setLanguage('nb');nav('settings')")
    with page.expect_download() as downloaded:page.get_by_role('button',name='↓ Eksporter alle data (.json)',exact=True).click()
    payload=Path(downloaded.value.path()).read_bytes();backup=json.loads(payload)
    assert backup['version']==1 and len(backup['performanceGoals']['items'])==4
    invalid=json.loads(payload);invalid['performanceGoals']['items'][0]['target']=0
    stored=page.evaluate('JSON.stringify([KEY,DRAFT_KEY,IMPORT_BACKUP_KEY,IMPORT_PENDING_KEY].map(k=>localStorage.getItem(k)))')
    for language,prefix in [('nb','Ugyldig verdi eller manglende felt: performanceGoals'),('en','Invalid value or missing field: performanceGoals')]:
        page.evaluate('(language)=>setLanguage(language)',language)
        count=len(messages)
        page.locator('#importFile').set_input_files({'name':'invalid-goal.json','mimeType':'application/json','buffer':json.dumps(invalid).encode()})
        page.wait_for_function('!importBusy&&document.getElementById("importFile").value===""')
        assert len(messages)==count+1 and prefix in messages[-1],messages[count:]
        assert 'Invalid performance goal' not in messages[-1]
        assert page.evaluate('JSON.stringify([KEY,DRAFT_KEY,IMPORT_BACKUP_KEY,IMPORT_PENDING_KEY].map(k=>localStorage.getItem(k)))')==stored
        assert page.evaluate('JSON.stringify(data.performanceGoals)')==goals_before
        assert page.evaluate('JSON.stringify({logs:data.logs,workouts:data.workouts,race:data.raceMode,drafts:logDrafts})')==source
    page.evaluate("setLanguage('nb')")
    page.locator('#importFile').set_input_files({'name':'m17-qa.json','mimeType':'application/json','buffer':payload})
    page.wait_for_function('!importBusy&&document.getElementById("toast").textContent==="Data importert"')
    assert page.evaluate('JSON.stringify(data.performanceGoals)')==goals_before
    assert page.evaluate('JSON.stringify({logs:data.logs,workouts:data.workouts,race:data.raceMode,drafts:logDrafts})')==source
    assert page.evaluate('(()=>{const v=structuredClone(data);delete v.performanceGoals;return validateBackup(v).version})()')==1
    page.wait_for_function('navigator.serviceWorker.controller&&document.getElementById("pwaStatus").textContent.includes("Offline-filer klare")')
    context.set_offline(True);page.reload();page.wait_for_function('!!window.HybridAnalytics && !!window.HybridRace');page.evaluate("nav('progress')")
    page.locator('[data-analytics-tab=goals]').click();assert 'Bevar <script>' in host.inner_text()
    projected=page.evaluate('HybridAnalytics.performance(data,30,iso(new Date()),HybridRace).goals.find(g=>g.goal.kind==="load")')
    assert projected['actual']==80 and not projected['achieved']
    assert page.evaluate('JSON.stringify({logs:data.logs,workouts:data.workouts,race:data.raceMode,drafts:logDrafts})')==source
    assert page.evaluate('document.documentElement.scrollWidth')<=width and not errors,errors
    context.close();print(f'PASS M17 independent QA {width}px: zero-rep record rejection, all goal types, raw fields/navigation/import/update guards, quota retry, unchanged training/Race/drafts, JSON and offline',flush=True)

def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT.parent)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
            for width in [320,375,393,430,1280]:
                url=f'http://127.0.0.1:{server.server_port}/{ROOT.name}/'
                scenario(browser,url,width);independent_qa(browser,url,width)
            browser.close()
    finally:server.shutdown();server.server_close()
if __name__=='__main__':main()
