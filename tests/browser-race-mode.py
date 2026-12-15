"""M16: Race Mode UI, data, Live, localization and responsive layouts."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.webmanifest':'application/manifest+json',
                      '.js':'application/javascript','.css':'text/css'}
    def log_message(self,*args): pass
    def do_GET(self):
        try:super().do_GET()
        except (BrokenPipeError,ConnectionResetError):pass

def scenario(browser,url,width,height):
    context=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<760,has_touch=width<760)
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto(url)
    page.wait_for_function('!!window.HybridRace')
    controller=page.locator('#raceMode')
    def action(name): return controller.locator('[data-race-action="'+name+'"]')
    def field(name): return controller.locator('[data-race-field="'+name+'"]')
    page.locator('#page-home button:has-text("HYROX Race Mode")').click()
    action('new').click()
    field('title').fill('Oslo race <2027>')
    field('date').fill('2027-01-19')
    field('division').select_option('women-pro')
    field('B-r0').fill('5:50')
    assert controller.locator('[data-race-budget]').inner_text().startswith('1:29:50')
    action('save').click()
    assert page.evaluate('data.raceMode.plans.length')==1
    assert controller.get_by_text('Oslo race <2027>',exact=True).count()>0
    assert page.evaluate('document.documentElement.scrollWidth')<=width
    controller.get_by_text('Konkurransedagen',exact=True).click()
    controller.locator('[data-race-check="shoes"]').check()
    assert page.evaluate('data.raceMode.plans[0].checklist')==['shoes']
    action('result').click()
    field('total').fill('1:32:00')
    field('r0').fill('5:45')
    action('save').click()
    assert page.evaluate('data.raceMode.results[0].runs[1]') is None
    assert page.evaluate('data.logs.length')==0
    action('simulation').filter(has_text='Half HYROX').click()
    action('save').click()
    dialog=page.locator('#liveWorkoutDialog')
    dialog.wait_for(state='visible')
    assert 'RACE SIMULATION' in dialog.inner_text()
    assert page.evaluate('logState.items.length')==16
    assert page.evaluate('countLog().done')==0
    assert page.evaluate('data.raceMode.simulations.length')==1
    assert page.evaluate('data.workouts.find(w=>w.id===logState.type).programOnly')
    dialog.locator('[data-live-action="pause"]').click()
    page.wait_for_timeout(1200)
    dialog.locator('[data-live-action="done"]').click()
    dialog.locator('[data-live-action="review"]').click()
    dialog.locator('[data-live-action="partial"]').click()
    assert not dialog.is_visible()
    assert page.evaluate('data.logs.length')==1
    assert page.evaluate('data.raceMode.results.length')==1
    assert page.evaluate('validateBackup({...data,draftsV4:logDrafts}).version')==1
    page.evaluate("nav('race')")
    assert controller.get_by_text('Treningssimuleringer',exact=True).is_visible()
    page.evaluate("setLanguage('en')")
    assert controller.get_by_text('Training simulations',exact=True).is_visible()
    page.reload()
    page.wait_for_function('!!window.HybridRace')
    page.evaluate("nav('race')")
    assert page.evaluate('data.raceMode.plans.length')==1
    assert page.evaluate('data.logs.length')==1
    assert controller.locator('[data-race-check="shoes"]').is_checked()
    assert page.evaluate('document.documentElement.scrollWidth')<=width
    assert not errors,errors
    context.close()

def independent_qa(browser,url,width,height):
    context=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<760,has_touch=width<760)
    page=context.new_page();errors=[];messages=[];allow_discard=False
    page.on('pageerror',lambda e:errors.append(str(e)))
    def answer(d):
        messages.append(d.message)
        if 'Forkaste ulagrede Race-endringer' in d.message and not allow_discard:d.dismiss()
        else:d.accept()
    page.on('dialog',answer);page.goto(url);page.wait_for_function('!!window.HybridRace')
    page.evaluate("nav('race')")
    host=page.locator('#raceMode')
    def action(name):return host.locator('[data-race-action="'+name+'"]')
    def field(name):return host.locator('[data-race-field="'+name+'"]')
    original=page.evaluate('JSON.stringify(data)');templates=page.evaluate('JSON.stringify(data.workouts)')
    action('new').click();field('title').fill('Min Race <img src=x onerror=alert(1)>');field('date').fill('2027-01-19')
    field('B-r0').fill('5:');action('save').click()
    assert page.evaluate('JSON.stringify(data)')==original and field('B-r0').input_value()=='5:'
    page.evaluate("setLanguage('en')");assert field('B-r0').input_value()=='5:'
    page.evaluate("setLanguage('nb')");assert page.evaluate("nav('progress')") is False
    assert host.is_visible() and field('title').input_value().startswith('Min Race')
    assert page.evaluate('prepareDataForPwaUpdate().reason')=='forms'
    field('B-r0').fill('6:00')
    stored=page.evaluate('localStorage.getItem(KEY)')
    page.evaluate("""()=>{window.qaRaceSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY)throw new DOMException('quota','QuotaExceededError');return qaRaceSet.call(this,k,v)}}""")
    action('save').click();assert page.evaluate('HybridRace.dirty()')
    assert page.evaluate('JSON.stringify(data)')==original and page.evaluate('localStorage.getItem(KEY)')==stored
    assert field('title').input_value().startswith('Min Race')
    page.evaluate('()=>{Storage.prototype.setItem=qaRaceSet}');action('save').click()
    assert page.evaluate('data.raceMode.plans.length')==1 and not page.evaluate('HybridRace.dirty()')
    assert host.locator('img').count()==0
    strategies=page.evaluate('JSON.stringify(data.raceMode.plans[0].strategies)')
    for key in ['A','C','B']:action('strategy').locator('xpath=self::*[@data-key="'+key+'"]').click()
    assert page.evaluate('JSON.stringify(data.raceMode.plans[0].strategies)')==strategies
    action('result').click();field('total').fill('1:32:00');field('r0').fill('5:45');action('save').click()
    official=page.evaluate('structuredClone(data.raceMode.results[0])')
    assert official['runs'][1] is None and official['penalty'] is None and page.evaluate('data.logs.length')==0
    before_custom=page.evaluate('JSON.stringify(data)')
    action('simulation').locator('xpath=self::*[@data-key="custom"]').click()
    field('include1').uncheck();field('runMeters0').fill('750');field('kg5').fill('22.5');field('runSeconds0').fill('4:')
    action('save').click();assert page.evaluate('JSON.stringify(data)')==before_custom
    page.evaluate("setLanguage('en')")
    assert not field('include1').is_checked() and field('runMeters0').input_value()=='750'
    assert field('kg5').input_value()=='22.5' and field('runSeconds0').input_value()=='4:'
    page.evaluate("setLanguage('nb')");field('runSeconds0').fill('4:00')
    allow_discard=True;action('cancel').click();allow_discard=False
    assert page.evaluate('JSON.stringify(data)')==before_custom
    action('simulation').locator('xpath=self::*[@data-key="full"]').click();action('save').click()
    dialog=page.locator('#liveWorkoutDialog');assert dialog.is_visible()
    sim_id=page.evaluate('data.raceMode.simulations[0].id')
    assert page.evaluate('weekOccurrences(startWeek(new Date()),true).some(o=>o.workoutId===logState.type)') is False
    page.evaluate('window.qaNow=Date.now();Date.now=()=>qaNow')
    dialog.locator('[data-live-action="pause"]').click()
    dialog.locator('[data-live-field="hyrox-meters"]').fill('100')
    page.evaluate("""()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));qaNow+=300000;Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'))}""")
    dialog.locator('[data-live-action="done"]').click()
    assert dialog.locator('[data-race-live-estimate]').inner_text()=='–'
    assert page.evaluate('logState.liveWorkout.elapsedMs')==300000 and page.evaluate('countLog().done')==1
    # Correct only the actual recorded distance. Measured time and plan stay intact.
    dialog.locator('[data-live-action="review"]').click();dialog.locator('[data-live-action="review-edit"][data-live-index="0"]').click()
    dialog.locator('[data-live-field="hyrox-meters"]').fill('1000');dialog.locator('[data-live-action="done"]').click()
    assert dialog.locator('[data-race-live-estimate]').inner_text()=='1:29:00'
    page.evaluate("logState.items[11].hyrox.plan.loadBasis='total';setLanguage('en')")
    assert dialog.locator('.race-live').count()==0
    page.evaluate("logState.items[11].hyrox.plan.loadBasis='per_hand';setLanguage('nb')")
    assert dialog.locator('[data-race-live-estimate]').inner_text()=='1:29:00'
    assert dialog.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    dialog.locator('[data-live-action="review"]').click();dialog.locator('[data-live-action="partial"]').click()
    saved=page.evaluate('structuredClone(data.logs[0])')
    assert saved['exercises'][0]['sets'][0]['hyroxActual']['meters']==1000
    assert saved['exercises'][0]['sets'][0]['hyroxActual']['seconds']==300
    assert saved['liveTiming']['elapsedMs']==300000
    page.evaluate("nav('race')");action('resume-sim').click()
    assert page.evaluate('logEditingId')==saved['id']
    dialog.locator('[data-live-action="review"]').click();dialog.locator('[data-live-action="partial"]').click()
    assert page.evaluate('data.logs.length')==1 and page.evaluate('data.logs[0].id')==saved['id']
    assert page.evaluate('data.logs[0].exercises')==saved['exercises']
    assert page.evaluate('data.raceMode.results[0]')==official
    assert page.evaluate('JSON.stringify(data.workouts.slice(0,4))')==templates
    assert page.evaluate('validateBackup({...data,draftsV4:logDrafts}).version')==1
    logs=page.evaluate('JSON.stringify(data.logs)');race=page.evaluate('JSON.stringify(data.raceMode)')
    page.evaluate("nav('settings')")
    with page.expect_download() as downloaded:page.get_by_role('button',name='↓ Eksporter alle data (.json)',exact=True).click()
    payload=Path(downloaded.value.path()).read_bytes();backup=json.loads(payload)
    assert backup['version']==1 and backup['raceMode']['simulations'][0]['id']==sim_id
    page.locator('#importFile').set_input_files({'name':'m16-qa.json','mimeType':'application/json','buffer':payload})
    page.wait_for_function('!importBusy&&document.getElementById("toast").textContent==="Data importert"')
    assert page.evaluate('JSON.stringify(data.logs)')==logs and page.evaluate('JSON.stringify(data.raceMode)')==race
    assert page.evaluate('(()=>{const legacy=structuredClone(data);delete legacy.raceMode;return validateBackup(legacy).version})()')==1
    page.wait_for_function('navigator.serviceWorker.controller&&document.getElementById("pwaStatus").textContent.includes("Offline-filer klare")')
    assert page.evaluate('navigator.serviceWorker.controller.scriptURL').endswith('/'+ROOT.name+'/sw.js')
    context.set_offline(True);page.reload();page.wait_for_function('!!window.HybridRace');page.evaluate("nav('race')")
    assert page.evaluate('JSON.stringify(data.logs)')==logs and page.evaluate('JSON.stringify(data.raceMode)')==race
    page.evaluate("setLanguage('en')");assert host.get_by_text('Training simulations',exact=True).is_visible()
    assert page.evaluate('document.documentElement.scrollWidth')<=width and not errors,errors
    context.close()
    print(f'PASS M16 independent QA {width}px: invalid text/guards/quota retry, separate official results, quantity/basis projection, exact same-ID Live, legacy/JSON and scoped offline reload',flush=True)

def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT.parent)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
            for width,height in [(320,640),(375,667),(393,852),(1280,900)]:
                url=f'http://127.0.0.1:{server.server_port}/{ROOT.name}/'
                scenario(browser,url,width,height)
                independent_qa(browser,url,width,height)
            browser.close()
        print('Race Mode browser regression passed')
    finally:
        server.shutdown()
if __name__=='__main__':main()
