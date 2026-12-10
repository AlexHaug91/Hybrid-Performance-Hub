"""Milestone 14: category and period controls, data integrity, language, mobile and offline."""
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

def main():
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
            for width in [320, 375, 393, 1280]:
                context = browser.new_context(viewport={'width': width, 'height': 850}, is_mobile=width<760, has_touch=width<760)
                page = context.new_page(); errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.goto(f'http://127.0.0.1:{server.server_port}/')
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
            browser.close()
    finally:
        server.shutdown()
if __name__ == '__main__':
    main()
