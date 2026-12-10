"""Milestone 14: category and period controls, data integrity, language, mobile and offline."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.webmanifest': 'application/manifest+json',
                      '.js': 'application/javascript'}
    def log_message(self, *args): pass
    def do_GET(self):
        try: super().do_GET()
        except (BrokenPipeError, ConnectionResetError): pass

def quality_regressions(browser, url, width):
    context = browser.new_context(viewport={'width': width, 'height': 850}, is_mobile=width<760, has_touch=width<760)
    page = context.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.goto(url); page.wait_for_function('!!window.HybridAnalytics')
    # Construct schema-valid saved records, using the existing HYROX metadata
    # factory. Analytics must never modify these or today's unrelated draft.
    page.evaluate("""()=>{
      const date=iso(new Date()),prior=iso(addDays(new Date(),-7));
      const set=(value,qty)=>({done:true,skipped:false,value,qty});
      const rec=(id,type,exercises,day=date)=>({id,date:day,type,title:'M14 QA',notes:'Original',status:'complete',duration:null,rpe:null,exercises});
      const own='<img src=x onerror=alert(1)> Min benk';
      const strength=rec('qa-strength','upper',[{name:own,dose:'',target:'',unit:'kg',value:75,sets:[set(null,5),set(75,0),set(75,null)]}]);
      delete strength.status;
      const run=rec('qa-run','interval',[{name:'Løping',dose:'',target:'',kind:'interval',unit:'km',value:5,sets:[{...set(5,25),actual:{meters:5000,seconds:1500,speedKmh:12}}]}]);
      const round={id:hyroxId('round')},stations=['row','lunges','lunges','lunges','burpees'];
      const template={id:'qa-hyrox',title:'M14 QA HYROX',day:0,location:'',focus:'',description:'',mode:'hyrox_rounds',hyroxRounds:{rounds:[round],restSeconds:0},exercises:stations.map(s=>newHyroxPart(round.id,s))};
      template.exercises[0].name='Running';template.exercises[0].hyrox.customName=true;
      data.workouts.push(template);
      const actuals=[{meters:1000,seconds:300},{reps:20,kg:20,seconds:60},{reps:20,kg:20,seconds:50},{reps:30,kg:20,seconds:80},{reps:20,seconds:70}];
      const hyrox=rec('qa-stations',template.id,template.exercises.map((e,i)=>({...structuredClone(e),kind:'hyrox',value:null,sets:[{...set(null,null),hyroxActual:{meters:null,reps:null,kg:null,seconds:null,note:'',...actuals[i]}}]})));
      hyrox.hyroxRounds=structuredClone(template.hyroxRounds);
      const old=structuredClone(run);old.id='qa-prior';old.date=prior;
      const partial=structuredClone(run);partial.id='qa-partial';partial.status='partial';
      data.logs=[strength,run,hyrox,old,partial];
      validateBackup({...data,draftsV4:logDrafts});persist();nav('progress');
    }""")
    host = page.locator('#performanceAnalytics')
    original = page.evaluate('JSON.stringify(data)')
    stored = page.evaluate('localStorage.getItem(KEY)')
    drafts = page.evaluate('JSON.stringify(logDrafts)')
    logs = page.evaluate('JSON.stringify(data.logs)')
    for days in ['7', '30', '90', '365']:
        page.locator('#analyticsPeriod').select_option(days)
        assert page.locator('#analyticsPeriod').input_value()==days
    page.locator('#analyticsPeriod').select_option('7')
    def tile(label):
        return host.get_by_text(label, exact=True).locator('..').locator('.kpi-value').inner_text()
    assert tile('Fullførte økter')=='3'
    assert tile('Registrert økttid')=='–' and tile('Gjennomsnittlig RPE')=='–'
    page.locator('[data-analytics-tab=run]').click()
    assert tile('Registrert distanse')=='5 km' and tile('Gjennomsnittstempo')=='5:00 /km'
    assert '25:00' in host.inner_text()
    page.locator('[data-analytics-tab=strength]').click()
    assert tile('Registrerte repetisjoner')=='5' and tile('Registrert volum (kg)')=='0 kg'
    assert tile('Tyngste registrerte belastning')=='75 kg' and tile('Estimert 1RM')=='–'
    assert host.locator('img').count()==0 and '<img src=x' in page.locator('#analyticsExercise').inner_text()
    page.locator('[data-analytics-tab=hyrox]').click();page.locator('#analyticsStation').select_option('lunges')
    assert page.locator('#analyticsStationGroup option').count()==2
    assert '0:50' in host.inner_text() and '1:20' in host.inner_text()
    page.locator('#analyticsStationGroup').select_option(index=1)
    assert '1:20' in host.locator('.analytics-table').last.inner_text()
    page.locator('#analyticsStation').select_option('burpees')
    assert page.locator('#analyticsStationGroup option').count()==1 and '1:10' in host.inner_text()
    page.evaluate("setLanguage('en')")
    assert 'Comparable best times' in host.inner_text() and 'Sammenlignbare' not in host.inner_text()
    assert page.evaluate('JSON.stringify(data)')==original
    assert page.evaluate('localStorage.getItem(KEY)')==stored
    assert page.evaluate('JSON.stringify(logDrafts)')==drafts
    assert page.evaluate('document.documentElement.scrollWidth')<=width
    page.evaluate("nav('settings')")
    with page.expect_download() as downloaded:
        page.get_by_role('button',name='↓ Export all data (.json)',exact=True).click()
    payload=Path(downloaded.value.path()).read_bytes()
    assert json.dumps(json.loads(payload)['logs'],ensure_ascii=False,separators=(',',':'))==logs
    page.locator('#importFile').set_input_files({'name':'m14-qa.json','mimeType':'application/json','buffer':payload})
    page.wait_for_function('!importBusy&&document.getElementById("toast").textContent==="Data imported"')
    assert page.evaluate('JSON.stringify(data.logs)')==logs
    assert page.evaluate('JSON.stringify(logDrafts)')==drafts
    page.wait_for_function('navigator.serviceWorker.controller&&document.getElementById("pwaStatus").textContent.includes("Offline files ready")')
    assert page.evaluate('navigator.serviceWorker.controller.scriptURL').endswith('/Hybrid-Performance-Hub/sw.js')
    context.set_offline(True);page.reload();page.wait_for_function('!!window.HybridAnalytics')
    page.evaluate("nav('progress')")
    page.locator('#analyticsPeriod').select_option('7')
    page.locator('[data-analytics-tab=run]').click()
    assert tile('Recorded distance')=='5 km'
    assert page.evaluate('JSON.stringify(data.logs)')==logs
    assert not errors,errors
    context.close()
    print(f'PASS M14-001–004 {width}px: independent measurements/zero, station identities and rep groups; all periods, escaped text, read-only legacy data/drafts, JSON round-trip and scoped offline reload',flush=True)

def main():
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(ROOT.parent)))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
            for width in [320, 375, 393, 1280]:
                context = browser.new_context(viewport={'width': width, 'height': 850}, is_mobile=width<760, has_touch=width<760)
                page = context.new_page(); errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                url=f'http://127.0.0.1:{server.server_port}/Hybrid-Performance-Hub/'
                page.goto(url)
                page.wait_for_function('!!window.HybridAnalytics')
                page.evaluate("nav('progress')")
                host = page.locator('#performanceAnalytics')
                assert 'Fullførte økter' in host.inner_text()
                page.evaluate("""()=>{
                  const date=iso(new Date()),previous=iso(addDays(new Date(),-7));
                  const set=(value,qty,extra={})=>({done:true,skipped:false,value,qty,...extra});
                  const bench={name:'Benkpress',kind:'weight',unit:'kg',value:75,dose:'',target:'',sets:[set(75,5),set(999,5,{skipped:true,done:false})]};
                  const run={name:'Intervall',kind:'interval',unit:'km',value:5,dose:'',target:'',sets:[set(5,25,{actual:{meters:5000,seconds:1500,speedKmh:12}})]};
                  const wall={name:'Wall Balls',kind:'hyrox',unit:'',value:null,dose:'',target:'',hyrox:{station:'wall',plan:{loadBasis:'total'}},sets:[set(null,null,{hyroxActual:{reps:100,kg:6,seconds:240}})]};
                  const rec=(id,date,exercises,status='complete')=>({id,date,type:'upper',title:'Test M14',notes:'',status,duration:30,rpe:7,exercises});
                  data.logs=[rec('m14-current',date,[bench,run,wall]),rec('m14-prev',previous,[bench]),rec('m14-partial',date,[bench],'partial')];
                  persist();renderProgress();
                }""")
                original = page.evaluate('JSON.stringify(data)')
                stored = page.evaluate('localStorage.getItem(KEY)')
                page.locator('#analyticsPeriod').select_option('7')
                assert '30 min' in host.inner_text()
                page.locator('[data-analytics-tab=run]').click()
                assert '5:00 /km' in host.inner_text() and '25:00' in host.inner_text()
                page.locator('[data-analytics-tab=strength]').click()
                assert '375 kg' in host.inner_text() and '87,5 kg' in host.inner_text()
                page.locator('[data-analytics-tab=hyrox]').click()
                assert 'Wall Balls' in host.inner_text() and '4:00' in host.inner_text()
                assert page.evaluate('document.documentElement.scrollWidth') <= width
                page.evaluate("setLanguage('en')")
                assert 'Comparable best times' in host.inner_text()
                page.locator('[data-analytics-tab=strength]').click()
                assert '87.5 kg' in host.inner_text()
                assert page.evaluate('JSON.stringify(data)') == original
                assert page.evaluate('localStorage.getItem(KEY)') == stored
                page.locator('.analytics-legacy summary').click()
                assert page.locator('#weightChart').is_visible()
                assert page.locator('#sessionChart').is_visible()
                assert page.locator('#metricChart').is_visible()
                page.wait_for_function('navigator.serviceWorker.controller', timeout=20000)
                context.set_offline(True); page.reload()
                page.wait_for_function('!!window.HybridAnalytics')
                page.evaluate("nav('progress')")
                assert 'Performance analytics' in host.inner_text()
                assert not errors, errors
                context.close()
                print(f'PASS analytics {width}px')
                quality_regressions(browser,url,width)
            browser.close()
    finally:
        server.shutdown()
if __name__ == '__main__':
    main()
