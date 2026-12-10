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

def final_stabilization_regressions(browser,url,width,height):
    def fresh():
        context=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<760,has_touch=width<760)
        page=context.new_page();errors=[];messages=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        def answer(dialog):messages.append(dialog.message);dialog.accept()
        page.on('dialog',answer);page.goto(url);page.wait_for_function('!!window.HybridLive')
        return context,page,page.locator('#liveWorkoutDialog'),errors,messages
    def block(page):
        page.evaluate('()=>{window.m13FinalOriginalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===DRAFT_KEY)throw new DOMException("Blocked","QuotaExceededError");return m13FinalOriginalSet.call(this,k,v)}}')
    def unblock(page):page.evaluate('()=>{Storage.prototype.setItem=window.m13FinalOriginalSet}')
    # M13-010: memory pause survives quota errors and storage recovery. No catch-up.
    context,page,dialog,errors,messages=fresh()
    page.evaluate('data.workouts.find(w=>w.id==="interval").exercises=[2,30].map((seconds,i)=>makeIntervalPart(i?"Pause":"Intervall",{basis:"time",seconds,meters:null,speedKmh:12,speedUnit:"km/t",distanceUnit:"km",timeUnit:"sec"}));quickLog("interval","2026-12-09");HybridLive.openFromLog()')
    dialog.locator('[data-live-action="pause"]').click();old=page.evaluate('localStorage.getItem(DRAFT_KEY)');block(page)
    dialog.locator('[data-live-field="value"]').fill('13.5')
    page.evaluate('Object.defineProperty(document,"visibilityState",{configurable:true,get:()=>"hidden"});document.dispatchEvent(new Event("visibilitychange"))')
    paused=page.evaluate('structuredClone(logState.liveWorkout)')
    assert paused['status']=='paused' and paused['clockAt'] is None
    assert 'Pauset' in dialog.locator('.live-header p').text_content()
    assert 'pauset i minnet' in dialog.locator('.live-error').text_content()
    assert page.evaluate('localStorage.getItem(DRAFT_KEY)')==old
    page.wait_for_timeout(2200);unblock(page);page.wait_for_timeout(1000)
    assert page.evaluate('logState.liveWorkout.elapsedMs')==paused['elapsedMs']
    assert page.evaluate('logState.liveWorkout.entryIndex')==0
    assert page.evaluate('logState.liveWorkout.status')=='paused'
    page.evaluate('Object.defineProperty(document,"visibilityState",{configurable:true,get:()=>"visible"});document.dispatchEvent(new Event("visibilitychange"))')
    assert page.evaluate('logState.liveWorkout.status')=='paused'
    assert page.evaluate('JSON.parse(localStorage.getItem(DRAFT_KEY))[logKey].state.liveWorkout.status')=='paused'
    assert page.evaluate('logState.items[0].entries[0].value')=='13.5'
    page.wait_for_timeout(500);assert page.evaluate('logState.liveWorkout.elapsedMs')==paused['elapsedMs']
    dialog.locator('[data-live-action="pause"]').click()
    page.wait_for_function('logState.liveWorkout.entryIndex===1',timeout=5000)
    assert page.evaluate('countLog().done')==0
    assert not errors,errors;context.close()
    # M13-011: unfinished text is editable in the ordinary logger, not a result.
    context,page,dialog,errors,messages=fresh()
    page.wait_for_function('navigator.serviceWorker.controller&&document.getElementById("pwaStatus").textContent.includes("Offline-filer klare")')
    context.set_offline(True)
    page.evaluate('quickLog("upper","2026-12-09");HybridLive.openFromLog()')
    dialog.locator('[data-live-field="value"]').fill('75');dialog.locator('[data-live-field="value"]').fill('-')
    dialog.get_by_role('button',name='Tilbake til vanlig logging',exact=True).click()
    assert not dialog.is_visible()
    raw=page.locator('#l4-0-0-value');assert raw.input_value()=='-' and raw.get_attribute('type')=='text'
    assert page.locator('#logLivePending').is_visible()
    assert page.evaluate('logState.items[0].entries[0].value')=='75'
    page.locator('#savePartialButton').click();assert page.evaluate('data.logs.length')==0
    assert 'Rett uferdige Live-felt' in messages[-1]
    page.locator('#logNotes').fill('Bevar denne teksten');page.locator('#l4-0-0-qty').fill('5')
    assert raw.input_value()=='-' and page.evaluate('logState.liveWorkout.inputs.value')=='-'
    handle=raw.element_handle();raw.fill('88.');assert handle.evaluate('(e)=>e.isConnected&&e===document.activeElement')
    assert page.evaluate('logState.items[0].entries[0].value')=='75'
    page.reload();page.wait_for_function('!!window.HybridLive');page.evaluate('quickLog("upper","2026-12-09")')
    assert not page.locator('#liveWorkoutDialog').is_visible()
    assert page.locator('#l4-0-0-value').input_value()=='88.'
    key=page.evaluate('logKey')
    page.evaluate('nav("settings")')
    with page.expect_download() as downloaded:page.get_by_role('button',name='↓ Eksporter alle data (.json)',exact=True).click()
    payload=Path(downloaded.value.path()).read_bytes();backup=json.loads(payload)
    assert backup['version']==1 and backup['draftsV4'][key]['state']['liveWorkout']['inputs']['value']=='88.'
    page.locator('#importFile').set_input_files({'name':'unfinished-live.json','mimeType':'application/json','buffer':payload})
    page.wait_for_function('!importBusy&&document.getElementById("toast").textContent==="Data importert"')
    page.evaluate('quickLog("upper","2026-12-09")')
    assert page.locator('#l4-0-0-value').input_value()=='88.'
    assert page.evaluate('data.logs.length')==0
    page.locator('#l4-0-0-value').fill('82.5')
    assert page.evaluate('logState.liveWorkout.inputs===undefined')
    assert not page.locator('#logLivePending').is_visible()
    page.locator('#logExercises .log-entry').first.locator('.mark').click();page.locator('#savePartialButton').click()
    saved=page.evaluate('structuredClone(data.logs[0])')
    assert saved['exercises'][0]['sets'][0]['value']==82.5 and saved['exercises'][0]['sets'][0]['qty']==5
    assert saved['notes']=='Bevar denne teksten'
    assert not page.evaluate('document.documentElement.scrollWidth>innerWidth') and not errors,errors
    context.close()
    # Pending interval time keeps decimal-minute semantics, including initial
    # bootstrap after reload before any manual logger redraw.
    context,page,dialog,errors,messages=fresh()
    page.evaluate('data.workouts.find(w=>w.id==="interval").exercises=[30,30].map((seconds,i)=>makeIntervalPart(i?"Pause":"Intervall",{basis:"time",seconds,meters:null,speedKmh:12,speedUnit:"km/t",distanceUnit:"km",timeUnit:"sec"}));persist();quickLog("interval",iso(new Date()));HybridLive.openFromLog()')
    dialog.locator('[data-live-field="qty"]').fill('0.')
    dialog.get_by_role('button',name='Tilbake til vanlig logging',exact=True).click()
    assert page.locator('#l4-0-0-qty').input_value()=='0.'
    assert page.locator('label[for="l4-0-0-qty"]').text_content()=='Tid i minutter'
    page.reload();page.wait_for_function('!!window.HybridLive')
    assert page.locator('#logType').input_value()=='interval'
    assert page.locator('#logDate').input_value()==page.evaluate('iso(new Date())')
    assert page.locator('#l4-0-0-qty').input_value()=='0.'
    assert page.locator('#logLivePending').evaluate('(e)=>!e.hidden')
    page.evaluate('nav("log")')
    assert page.locator('#logLivePending').is_visible()
    assert page.locator('label[for="l4-0-0-qty"]').text_content()=='Tid i minutter'
    page.evaluate('setLanguage("en")')
    assert page.locator('#l4-0-0-qty').input_value()=='0.'
    assert page.locator('label[for="l4-0-0-qty"]').text_content()=='Time in minutes'
    assert 'Unfinished Live draft' in page.locator('#logLivePending').text_content()
    page.locator('#l4-0-0-qty').fill('0.5')
    page.locator('#logExercises .log-entry').first.locator('.mark').click();page.locator('#savePartialButton').click()
    assert page.evaluate('data.logs[0].exercises[0].sets[0].actual.seconds')==30
    assert not errors,errors;context.close()
    print(f'PASS M13-010–011 {width}x{height}: blocked-storage memory pause/recovery/manual resume; ordinary raw correction, no invalid history, offline reload, JSON round-trip and decimal-minute units',flush=True)

def live_v2_regressions(browser,url,width,height):
    context=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<760,has_touch=width<760)
    page=context.new_page();errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('dialog',lambda d:d.accept())
    page.goto(url);page.wait_for_function('!!window.HybridLive')
    page.evaluate("""(()=>{const w=data.workouts.find(w=>w.id==='hyrox');w.mode='hyrox_rounds';w.hyroxRounds={rounds:[{id:'r1'},{id:'r2'}],restSeconds:3};w.exercises=[];for(const id of ['r1','r2']){const run=newHyroxPart(id,'run');run.hyrox.plan.meters=1000;const wall=newHyroxPart(id,'wall');wall.hyrox.plan.reps=20;wall.hyrox.plan.kg=6;w.exercises.push(run,wall)}})();persist();quickLog('hyrox',iso(new Date()));HybridLive.openFromLog()""")
    dialog=page.locator('#liveWorkoutDialog')
    assert dialog.is_visible() and 'Wall Balls' in dialog.text_content()
    assert dialog.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    dialog.locator('[data-live-action="pause"]').click()
    dialog.locator('[data-live-field="hyrox-meters"]').fill('950')
    page.evaluate("""() => {Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));const now=Date.now;Date.now=()=>now()+10000;Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'))}""")
    assert page.evaluate('logState.liveWorkout.status')=='active'
    assert page.evaluate('logState.liveWorkout.phaseElapsedMs')>=10000
    assert page.evaluate('countLog().done')==0
    dialog.locator('[data-live-action="done"]').click()
    assert page.evaluate('logState.liveWorkout.transition')
    assert page.evaluate('logState.items[0].entries[0].hyroxInput.meters')=='950'
    dialog.locator('[data-live-action="start-next"]').click()
    assert not page.evaluate('logState.liveWorkout.transition')
    dialog.locator('[data-live-field="hyrox-reps"]').fill('18')
    dialog.locator('[data-live-field="hyrox-kg"]').fill('6')
    dialog.locator('[data-live-action="done"]').click()
    dialog.locator('[data-live-action="review"]').click()
    dialog.locator('[data-live-action="use-duration"]').click()
    dialog.locator('[data-live-action="partial"]').click()
    assert not dialog.is_visible()
    assert page.evaluate('data.logs[0].exercises[0].sets[0].hyroxActual.meters')==950
    assert page.evaluate('data.logs[0].liveTiming.elapsedMs')>=10000
    assert page.evaluate('data.logs[0].exercises[1].sets[0].hyroxActual.reps')==18
    assert not errors,errors
    context.close()

    # Mixed time/distance plan: advance only the timed segment on return.
    context=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<760,has_touch=width<760)
    page=context.new_page();errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('dialog',lambda d:d.accept())
    page.goto(url);page.wait_for_function('!!window.HybridLive')
    page.evaluate("""() => {const w=data.workouts.find(w=>w.id==='interval');w.exercises=[
      makeIntervalPart('Oppvarming',{basis:'time',seconds:5,meters:null,speedKmh:8,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'}),
      makeIntervalPart('Intervall',{basis:'distance',seconds:null,meters:1000,speedKmh:12,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'}),
      makeIntervalPart('Pause',{basis:'time',seconds:3,meters:null,speedKmh:null,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'})];
      quickLog('interval',iso(new Date()));HybridLive.openFromLog()}""")
    dialog=page.locator('#liveWorkoutDialog')
    assert '1 km' in dialog.locator('.live-next').text_content()
    dialog.locator('[data-live-action="pause"]').click()
    page.evaluate("""() => {Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));const now=Date.now;Date.now=()=>now()+15000;Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'))}""")
    assert page.evaluate('logState.liveWorkout.entryIndex')==1
    assert page.evaluate('logState.liveWorkout.phaseElapsedMs')>=10000
    assert page.evaluate('countLog().done')==0
    dialog.locator('[data-live-field="value"]').fill('0.95')
    dialog.locator('[data-live-field="qty"]').fill('')
    dialog.locator('[data-live-action="done"]').click()
    assert page.evaluate('logState.items[1].entries[0].done')
    assert page.evaluate('logState.items[1].entries[0].value')=='0.95'
    assert page.evaluate('logState.liveWorkout.entryIndex')==2
    assert not errors,errors
    context.close()
    print(f'PASS M15 {width}x{height}: HYROX result, transitions, next preview and mixed interval background timing',flush=True)

def independent_m15_regressions(browser,url,width,height):
    def fresh():
        context=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<760,has_touch=width<760)
        page=context.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
        page.goto(url);page.wait_for_function('!!window.HybridLive')
        return context,page,page.locator('#liveWorkoutDialog'),errors
    context,page,dialog,errors=fresh()
    page.evaluate("""()=>{
      window.qaNow=Date.now();Date.now=()=>qaNow;
      const w=data.workouts.find(w=>w.id==='hyrox');w.mode='hyrox_rounds';w.hyroxRounds={rounds:[{id:'qa-r1'},{id:'qa-r2'}],restSeconds:3};
      w.exercises=w.hyroxRounds.rounds.flatMap(r=>{const run=newHyroxPart(r.id,'run'),wall=newHyroxPart(r.id,'wall');run.hyrox.plan.meters=1000;wall.hyrox.plan.reps=20;wall.hyrox.plan.kg=6;return [run,wall]});
      persist();quickLog('hyrox',iso(new Date()));HybridLive.openFromLog();
    }""")
    dialog.locator('[data-live-action="pause"]').click()
    page.evaluate('qaNow+=1000');dialog.locator('[data-live-field="hyrox-meters"]').fill('950')
    dialog.locator('[data-live-action="done"]').click();dialog.locator('[data-live-action="start-next"]').click()
    page.evaluate('qaNow+=1000');dialog.locator('[data-live-field="hyrox-reps"]').fill('18');dialog.locator('[data-live-field="hyrox-kg"]').fill('6')
    dialog.locator('[data-live-action="done"]').click();assert page.evaluate('logState.liveWorkout.entryIndex')==2
    page.evaluate("""()=>{
      Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));qaNow+=15000;
      window.qaSetItem=Storage.prototype.setItem;let writes=0;
      Storage.prototype.setItem=function(k,v){if(k===DRAFT_KEY&&++writes>=2)throw new DOMException('quota','QuotaExceededError');return qaSetItem.call(this,k,v)};
      Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'));
    }""")
    assert page.evaluate('logState.liveWorkout.status')=='paused'
    assert page.evaluate('logState.liveWorkout.phaseElapsedMs')==3000
    assert page.evaluate('logState.liveWorkout.elapsedMs')==5000
    assert page.evaluate('logState.liveWorkout.entryIndex')==2 and page.evaluate('countLog().done')==2
    assert dialog.locator('.live-error').is_visible()
    page.evaluate("""()=>{Storage.prototype.setItem=qaSetItem;document.dispatchEvent(new Event('visibilitychange'));qaNow+=10000}""")
    assert page.evaluate('logState.liveWorkout.status')=='paused'
    assert page.evaluate('logState.liveWorkout.elapsedMs')==5000
    dialog.locator('[data-live-action="pause"]').click();page.wait_for_function('logState.liveWorkout.entryIndex===3')
    assert page.evaluate('logState.liveWorkout.transition') and page.evaluate('countLog().done')==2
    dialog.locator('[data-live-action="start-next"]').click()
    assert 'Wall Balls' in dialog.locator('.live-next').inner_text()
    dialog.locator('[data-live-field="hyrox-meters"]').fill('8.')
    dialog.get_by_role('button',name='Tilbake til vanlig logging',exact=True).click()
    assert page.locator('#hr-3-0-meters').input_value()=='8.'
    page.evaluate('validateBackup({...data,draftsV4:logDrafts});nav("settings")')
    with page.expect_download() as downloaded:page.get_by_role('button',name='↓ Eksporter alle data (.json)',exact=True).click()
    payload=Path(downloaded.value.path()).read_bytes();backup=json.loads(payload)
    live_drafts=[d for d in backup['draftsV4'].values() if d['state'].get('liveWorkout',{}).get('mode')=='hyrox']
    assert len(live_drafts)==1 and live_drafts[0]['state']['liveWorkout']['elapsedMs']==5000
    assert live_drafts[0]['state']['items'][3]['entries'][0]['hyroxInput']['meters']=='8.'
    page.locator('#importFile').set_input_files({'name':'m15-qa.json','mimeType':'application/json','buffer':payload})
    page.wait_for_function('!importBusy&&document.getElementById("toast").textContent==="Data importert"')
    page.wait_for_function('navigator.serviceWorker.controller&&document.getElementById("pwaStatus").textContent.includes("Offline-filer klare")')
    context.set_offline(True);page.reload();page.wait_for_function('!!window.HybridLive')
    page.evaluate('quickLog("hyrox",iso(new Date()));HybridLive.openFromLog()')
    assert dialog.locator('[data-live-field="hyrox-meters"]').input_value()=='8.'
    assert page.evaluate('logState.liveWorkout.status')=='paused'
    assert page.evaluate('logState.liveWorkout.elapsedMs')==5000
    dialog.locator('[data-live-action="done"]').click();assert page.evaluate('countLog().done')==2
    page.evaluate('setLanguage("en")');assert 'NEXT PART' in dialog.locator('.live-next').inner_text()
    assert dialog.locator('[data-live-field="hyrox-meters"]').input_value()=='8.'
    page.evaluate('setLanguage("nb")')
    dialog.locator('[data-live-field="hyrox-meters"]').fill('850');dialog.locator('[data-live-field="hyrox-seconds"]').fill('0:07')
    dialog.locator('[data-live-action="done"]').click();dialog.locator('[data-live-action="review"]').click();dialog.locator('[data-live-action="partial"]').click()
    assert not dialog.is_visible() and page.evaluate('data.logs.length')==1
    saved=page.evaluate('data.logs[0]');assert saved['liveTiming']['elapsedMs']==5000
    assert saved['exercises'][0]['sets'][0]['hyroxActual']['meters']==950
    assert saved['exercises'][3]['sets'][0]['hyroxActual']['meters']==850
    assert saved['exercises'][3]['sets'][0]['hyroxActual']['seconds']==7
    assert page.evaluate('validateBackup({...data,draftsV4:logDrafts}).version')==1
    assert page.evaluate('document.documentElement.scrollWidth')<=width and not errors,errors
    context.close()

    context,page,dialog,errors=fresh();page.evaluate('quickLog("upper",iso(new Date()));HybridLive.openFromLog()')
    dialog.locator('[data-live-field="value"]').fill('75');dialog.locator('[data-live-field="qty"]').fill('5')
    dialog.locator('[data-live-action="done"]').click();dialog.locator('[data-live-action="review"]').click();dialog.locator('[data-live-action="partial"]').click()
    original=page.evaluate('structuredClone(data.logs[0])')
    opened=page.evaluate("""id=>{const w=data.workouts.find(w=>w.id==='upper');w.mode='interval';w.exercises=[makeIntervalPart('Intervall',{basis:'time',seconds:30,meters:null,speedKmh:12,speedUnit:'km/t',distanceUnit:'km',timeUnit:'sec'})];persist();validateBackup({...data,draftsV4:logDrafts});editSavedLog(id);return HybridLive.openFromLog()}""",original['id'])
    assert opened and page.evaluate('logState.liveWorkout.mode')=='strength'
    assert page.evaluate('data.logs[0]')==original
    assert dialog.locator('[data-live-field="value"]').input_value()=='75'
    assert dialog.locator('[data-live-field="qty"]').input_value()=='5'
    dialog.locator('[data-live-action="review"]').click();dialog.locator('[data-live-action="partial"]').click()
    assert page.evaluate('data.logs.length')==1 and page.evaluate('data.logs[0].id')==original['id']
    assert page.evaluate('data.logs[0].exercises')==original['exercises']
    assert dialog.evaluate('(e)=>e.scrollWidth<=e.clientWidth') and not errors,errors
    context.close()
    print(f'PASS independent M15-004–005 {width}x{height}: second-write quota rollback, paused recovery, explicit next station, raw HYROX JSON/offline round-trip, exact actuals and historical snapshot mode/same ID',flush=True)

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
                final_stabilization_regressions(browser,f'http://127.0.0.1:{server.server_port}/Hybrid-Performance-Hub/',width,height)
                live_v2_regressions(browser,f'http://127.0.0.1:{server.server_port}/Hybrid-Performance-Hub/',width,height)
                independent_m15_regressions(browser,f'http://127.0.0.1:{server.server_port}/Hybrid-Performance-Hub/',width,height)
            browser.close()
    finally:server.shutdown()

if __name__=='__main__':main()
