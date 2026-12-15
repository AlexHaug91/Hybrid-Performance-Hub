"""M17 browser acceptance: responsive controls, goals, records, persistence and offline."""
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
    page.evaluate("window.__m17Storage=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){if(k===KEY)throw Error('test blocked');return window.__m17Storage.call(this,k,v)}")
    host.locator('#insightsGoalForm button[type=submit]').click();assert 'kunne ikke lagres' in host.inner_text();assert page.locator('#insightsGoalTarget').input_value()=='25:00';assert page.evaluate('data.performanceGoals===undefined')
    page.evaluate('Storage.prototype.setItem=window.__m17Storage');host.locator('#insightsGoalForm button[type=submit]').click();assert '5 km <mål>' in host.inner_text();assert '26:40' in host.inner_text();assert page.evaluate('data.performanceGoals.items.length')==1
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

def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT.parent)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
            for width in [320,375,393,430,1280]:scenario(browser,f'http://127.0.0.1:{server.server_port}/{ROOT.name}/',width)
            browser.close()
    finally:server.shutdown();server.server_close()
if __name__=='__main__':main()
