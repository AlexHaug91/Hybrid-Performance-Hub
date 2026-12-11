"""M16: Race Mode UI, data, Live, localization and responsive layouts."""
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

def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
            for width,height in [(320,640),(375,667),(393,852),(1280,900)]:
                scenario(browser,f'http://127.0.0.1:{server.server_port}/',width,height)
            browser.close()
        print('Race Mode browser regression passed')
    finally:
        server.shutdown()
if __name__=='__main__':main()
