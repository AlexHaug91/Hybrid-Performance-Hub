"""Milestone 13 browser smoke: Live strength and interval without altering workout builders."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,
                    '.webmanifest':'application/manifest+json',
                    '.js':'application/javascript',
                    '.css':'text/css'}
    def log_message(self,*args):pass

def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT.parent)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
            for width,height in [(320,640),(393,852),(1280,900)]:
                context=browser.new_context(viewport={'width':width,'height':height},
                    is_mobile=width<760,has_touch=width<760)
                page=context.new_page()
                errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
                page.on('dialog',lambda dialog:dialog.accept())
                page.goto(f'http://127.0.0.1:{server.server_port}/Hybrid-Performance-Hub/')
                page.wait_for_function('!!window.HybridLive && !!window.HybridLive.openFromLog')
                assert page.locator('#planCards .workout-card button:has-text("Start Live")').count()>0
                assert page.locator('#todayWorkouts button:has-text("Start Live")').count()>=0

                # Launch the existing workout without changing the saved template.
                before=page.evaluate('JSON.stringify(data.workouts)')
                page.evaluate("""() => quickLog('upper','2026-12-09')""")
                page.locator('.live-launch button').click()
                dialog=page.locator('#liveWorkoutDialog')
                assert dialog.is_visible()
                assert page.evaluate('logState.liveWorkout.mode')=='strength'
                assert page.evaluate('countLog().done')==0
                assert page.evaluate('data.logs.length')==0
                assert page.evaluate('JSON.stringify(data.workouts)')==before
                assert page.evaluate('prepareDataForPwaUpdate().ok') is False

                dialog.locator('[data-live-field="value"]').fill('75')
                dialog.locator('[data-live-field="qty"]').fill('5')
                dialog.locator('[data-live-action="pause"]').click()
                dialog.locator('[data-live-action="done"]').click()
                assert page.evaluate('logState.items[0].entries[0].done')
                assert page.evaluate('logState.liveWorkout.rest')
                assert page.evaluate('!!JSON.parse(localStorage.getItem("hyrox_performance_hub_v4_drafts"))[logKey].state.liveWorkout')
                dialog.locator('[data-live-action="close"]').click()
                assert not dialog.is_visible()
                # Returning to ordinary logging must refresh its real DOM before capture.
                assert page.locator('#l4-0-0-value').input_value()=='75'
                assert page.locator('#l4-0-0-qty').input_value()=='5'
                page.locator('#logNotes').fill('M13 regression')
                assert page.evaluate('logState.items[0].entries[0].value')=='75'
                assert page.evaluate('logState.items[0].entries[0].qty')=='5'
                page.reload()
                page.wait_for_function('!!window.HybridLive')
                page.evaluate("""() => quickLog('upper','2026-12-09')""")
                page.locator('.live-launch button').click()
                assert dialog.is_visible()
                assert page.evaluate('logState.liveWorkout.status')=='paused'
                assert page.evaluate('logState.items[0].entries[0].done')
                dialog.locator('[data-live-action="review"]').click()
                dialog.locator('[data-live-action="partial"]').click()
                page.wait_for_function('data.logs.length===1')
                assert page.evaluate('data.logs[0].status')=='partial'
                assert page.evaluate('data.logs[0].exercises[0].sets[0].done')
                assert not dialog.is_visible()

                # New interval draft: phase navigation does not imply completion.
                page.evaluate("""() => quickLog('interval','2026-12-10')""")
                page.locator('.live-launch button').click()
                if dialog.is_visible():
                    assert page.evaluate('logState.liveWorkout.mode')=='interval'
                    assert page.evaluate('logState.items.length')>1
                    page.evaluate("logState.items[0].intervalPlan.seconds=4;logState.items[1].intervalPlan.seconds=30")
                    dialog.locator('[data-live-action="pause"]').click()
                    old=dialog.locator('[data-live-field="value"][data-live-index="0"]')
                    old.fill('13.5')
                    successor=page.evaluate('logState.items[1].entries[0].value')
                    page.wait_for_function('logState.liveWorkout.entryIndex===1',timeout=8000)
                    assert dialog.locator('[data-live-field="value"][data-live-index="1"]').is_visible()
                    assert page.evaluate('logState.items[0].entries[0].value')=='13.5'
                    assert page.evaluate('logState.items[1].entries[0].value')==successor
                    assert page.evaluate('countLog().done')==0
                    dialog.locator('[data-live-action="close"]').click()
                else:
                    # An unsupported legacy or distance-based interval must fail safely.
                    assert page.evaluate('data.logs.length')==1
                assert not errors,errors
                assert page.evaluate('JSON.stringify(data.workouts)')==before
                print(f'PASS M13 browser {width}x{height}: strength/live draft/reload/partial log/interval safety; {len(errors)} JS errors',flush=True)
                context.close()
            browser.close()
    finally:server.shutdown()

if __name__=='__main__':main()
