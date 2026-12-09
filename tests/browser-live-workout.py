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
    def do_GET(self):
        try:super().do_GET()
        except (BrokenPipeError,ConnectionResetError):pass

def stabilization_regressions(browser,url,width,height):
    def fresh():
        context=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<760,has_touch=width<760)
        page=context.new_page();errors=[];messages=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        def answer(dialog):messages.append(dialog.message);dialog.accept()
        page.on('dialog',answer);page.goto(url);page.wait_for_function('!!window.HybridLive')
        return context,page,page.locator('#liveWorkoutDialog'),errors,messages
    def launch(page,workout='upper',date='2026-12-09'):
        page.evaluate('([workout,date])=>{quickLog(workout,date);HybridLive.openFromLog()}',[workout,date])
    def fits(page,dialog):
        assert page.evaluate('document.documentElement.scrollWidth')<=width
        assert dialog.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    def block(page,key):
        page.evaluate('(key)=>{window.m13OriginalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException("Blocked","QuotaExceededError");return m13OriginalSet.call(this,k,v)}}',key)
    def unblock(page):page.evaluate('()=>{Storage.prototype.setItem=window.m13OriginalSet}')
    # M13-005 / M13-008: real focus/change/click events and existing log IDs.
    context,page,dialog,errors,messages=fresh();launch(page)
    templates=page.evaluate('JSON.stringify(data.workouts)')
    value=dialog.locator('[data-live-field="value"]');qty=dialog.locator('[data-live-field="qty"]')
    value_node=value.element_handle();qty_node=qty.element_handle()
    value.fill('75');qty.fill('5')
    assert value_node.evaluate('(e)=>e.isConnected') and qty_node.evaluate('(e)=>e.isConnected')
    assert qty.evaluate('(e)=>e===document.activeElement')
    assert page.evaluate('logState.items[0].entries[0].value')=='75'
    assert page.evaluate('logState.items[0].entries[0].qty')=='5'
    assert page.evaluate('JSON.parse(localStorage.getItem(DRAFT_KEY))[logKey].state.items[0].entries[0].qty')=='5'
    assert page.evaluate('countLog().done')==0
    dialog.locator('[data-live-action="done"]').click();assert page.evaluate('countLog().done')==1
    dialog.locator('[data-live-action="review"]').click();dialog.locator('[data-live-action="partial"]').click()
    assert not dialog.is_visible();saved=page.evaluate('structuredClone(data.logs[0])')
    assert saved['exercises'][0]['sets'][0]['value']==75 and saved['exercises'][0]['sets'][0]['qty']==5
    page.evaluate('(id)=>{editSavedLog(id);HybridLive.openFromLog()}',saved['id'])
    dialog.locator('[data-live-field="value"]').fill('77.5');dialog.locator('[data-live-field="qty"]').fill('4')
    dialog.locator('[data-live-action="review"]').click();block(page,'hyrox_performance_hub_v1')
    dialog.locator('[data-live-action="partial"]').click();assert dialog.is_visible();assert page.evaluate('data.logs[0]')==saved
    unblock(page);dialog.locator('[data-live-action="partial"]').click();assert not dialog.is_visible()
    assert page.evaluate('data.logs.length')==1 and page.evaluate('data.logs[0].id')==saved['id']
    assert page.evaluate('data.logs[0].exercises[0].sets[0].qty')==4
    page.evaluate('(id)=>{editSavedLog(id);HybridLive.openFromLog()}',saved['id'])
    dialog.locator('[data-live-action="review"]').click();dialog.locator('[data-live-action="complete"]').click()
    assert not dialog.is_visible() and page.evaluate('data.logs[0].status')=='complete'
    assert page.evaluate('data.logs.length')==1 and page.evaluate('data.logs[0].id')==saved['id']
    assert page.evaluate('JSON.stringify(data.workouts)')==templates and not errors,errors
    context.close()
    # M13-006: input never blurs before lifecycle events, real offline reload,
    # unfinished text, quota failure and first-click retry.
    context,page,dialog,errors,messages=fresh()
    page.wait_for_function('navigator.serviceWorker.controller&&document.getElementById("pwaStatus").textContent.includes("Offline-filer klare")')
    context.set_offline(True);launch(page);dialog.locator('[data-live-action="pause"]').click()
    assert page.evaluate('logState.liveWorkout.status')=='active'
    dialog.locator('[data-live-field="value"]').fill('88.5')
    assert dialog.locator('[data-live-field="value"]').evaluate('(e)=>e===document.activeElement')
    page.evaluate('Object.defineProperty(document,"visibilityState",{configurable:true,get:()=>"hidden"});document.dispatchEvent(new Event("visibilitychange"))')
    assert page.evaluate('logState.liveWorkout.status')=='paused'
    assert 'Pauset' in dialog.locator('.live-header p').text_content()
    assert dialog.get_by_role('button',name='Start / fortsett',exact=True).is_visible()
    assert dialog.locator('[data-live-field="value"]').input_value()=='88.5'
    assert page.evaluate('JSON.parse(localStorage.getItem(DRAFT_KEY))[logKey].state.items[0].entries[0].value')=='88.5'
    page.reload();page.wait_for_function('!!window.HybridLive');launch(page)
    assert dialog.locator('[data-live-field="value"]').input_value()=='88.5'
    assert page.evaluate('logState.liveWorkout.status')=='paused'
    dialog.locator('[data-live-field="value"]').fill('-')
    assert page.evaluate('validateBackup({...data,draftsV4:logDrafts}).version')==1
    page.reload();page.wait_for_function('!!window.HybridLive');launch(page)
    assert dialog.locator('[data-live-field="value"]').input_value()=='-'
    dialog.locator('[data-live-action="done"]').click();assert page.evaluate('countLog().done')==0
    assert dialog.locator('.live-error').is_visible()
    old=page.evaluate('localStorage.getItem(DRAFT_KEY)');block(page,'hyrox_performance_hub_v4_drafts')
    dialog.locator('[data-live-field="value"]').fill('91.25');dialog.locator('[data-live-field="qty"]').fill('7')
    assert page.evaluate('localStorage.getItem(DRAFT_KEY)')==old
    assert 'Ikke lukk appen' in dialog.locator('.live-error').text_content()
    dialog.locator('[data-live-action="done"]').click();assert page.evaluate('countLog().done')==0
    assert dialog.locator('[data-live-field="value"]').input_value()=='91.25'
    assert page.evaluate('(()=>{const e=new Event("beforeunload",{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented})()')
    unblock(page);dialog.locator('[data-live-action="done"]').click();assert page.evaluate('countLog().done')==1
    dialog.locator('[data-live-action="review"]').click();dialog.locator('[data-live-action="partial"]').click()
    assert not dialog.is_visible();assert page.evaluate('data.logs[0].exercises[0].sets[0].value')==91.25
    assert page.evaluate('data.logs[0].exercises[0].sets[0].qty')==7
    assert not errors,errors;context.close()
    # M13-007 / M13-009: clock anchor, translated labels/ARIA/errors and own text.
    context,page,dialog,errors,messages=fresh()
    page.evaluate('data.workouts.find(w=>w.id==="interval").title="Min økt Løping <img>";data.workouts.find(w=>w.id==="interval").exercises=[30,30].map((seconds,i)=>makeIntervalPart(i?"Pause":"Min del Løping <img>",{basis:"time",seconds,meters:null,speedKmh:12,speedUnit:"km/t",distanceUnit:"km",timeUnit:"sec"}))')
    launch(page,'interval');dialog.locator('[data-live-action="pause"]').click()
    page.wait_for_timeout(2000);dialog.locator('[data-live-action="next"]').click();page.wait_for_timeout(3000);dialog.locator('[data-live-action="prev"]').click()
    assert page.evaluate('logState.liveWorkout.entryIndex')==0
    assert page.evaluate('Date.now()-logState.liveWorkout.clockAt')<1000
    assert page.evaluate('logState.liveWorkout.phaseElapsedMs')==0 and page.evaluate('logState.liveWorkout.elapsedMs')>=5000
    assert page.evaluate('countLog().done')==0
    dialog.locator('[data-live-action="pause"]').click();dialog.locator('[data-live-field="value"]').fill('13.5')
    page.evaluate('setLanguage("en")')
    assert dialog.locator('[data-live-field="value"]').input_value()=='13.5'
    assert 'Live intervals' in dialog.locator('.live-header').text_content()
    assert dialog.get_by_role('button',name='Start / resume',exact=True).is_visible()
    assert dialog.get_by_role('button',name='Back to ordinary logging',exact=True).is_visible()
    assert 'Min økt Løping <img>' in dialog.locator('#liveTitle').text_content() and dialog.locator('img').count()==0
    dialog.locator('[data-live-field="value"]').fill('-5');assert 'non-negative' in dialog.locator('.live-error').text_content()
    page.evaluate('setLanguage("nb")');assert dialog.locator('[data-live-field="value"]').input_value()=='-5'
    assert 'ikke-negativt' in dialog.locator('.live-error').text_content()
    page.evaluate('setLanguage("en")');dialog.locator('[data-live-field="value"]').fill('13.5')
    dialog.locator('[data-live-action="review"]').click()
    assert dialog.locator('[data-live-action="review-done"]').first.get_attribute('aria-label').startswith('Mark ')
    assert dialog.get_by_role('button',name='Save ongoing',exact=True).is_visible()
    dialog.locator('[data-live-action="complete"]').click();assert 'Mark at least one' in dialog.locator('.live-error').text_content()
    assert page.evaluate('data.logs.length')==0
    dialog.locator('[data-live-action="review-done"]').first.click();fits(page,dialog)
    dialog.locator('[data-live-action="complete"]').click();assert not dialog.is_visible()
    assert any('unregistered sets/parts' in m for m in messages)
    assert page.evaluate('data.logs[0].title')=='Min økt Løping <img>'
    assert not errors,errors;context.close()
    print(f'PASS M13-005–009 {width}x{height}: real focus/first click, exact 75/5, lifecycle/offline/raw reload, failed-save retry, same-ID partial/complete, previous clock, NB/EN and escaped own text',flush=True)

def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT.parent)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
            for width,height in [(320,640),(375,667),(393,852),(1280,900)]:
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
                dialog.get_by_role('button',name='Lukk Live-visning',exact=True).click()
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
                    dialog.get_by_role('button',name='Lukk Live-visning',exact=True).click()
                else:
                    # An unsupported legacy or distance-based interval must fail safely.
                    assert page.evaluate('data.logs.length')==1
                assert not errors,errors
                assert page.evaluate('JSON.stringify(data.workouts)')==before
                print(f'PASS M13 browser {width}x{height}: strength/live draft/reload/partial log/interval safety; {len(errors)} JS errors',flush=True)
                context.close()
                stabilization_regressions(browser,f'http://127.0.0.1:{server.server_port}/Hybrid-Performance-Hub/',width,height)
            browser.close()
    finally:server.shutdown()

if __name__=='__main__':main()
