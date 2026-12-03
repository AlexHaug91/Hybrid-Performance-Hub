"""Exercise library: real UI workflows, all builders, backup integrity and offline mobile use."""
import json
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
 extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.webmanifest':'application/manifest+json','.js':'application/javascript'}
 def log_message(self,*args):pass
 def do_GET(self):
  try:super().do_GET()
  except (BrokenPipeError,ConnectionResetError):pass

def main():
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT.parent)))
 Thread(target=server.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
   for width,height in [(1280,900),(320,640),(375,667),(393,852)]:
    context=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<760,has_touch=width<760)
    page=context.new_page();errors=[];answers=[];messages=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    def dialog(d):
     messages.append(d.message)
     if answers and not answers.pop(0):d.dismiss()
     else:d.accept()
    page.on('dialog',dialog)
    page.goto(f'http://127.0.0.1:{server.server_port}/Hybrid-Performance-Hub/')
    page.wait_for_function("navigator.serviceWorker.controller&&document.getElementById('pwaStatus').textContent.includes('Offline-filer klare')")
    context.set_offline(True)
    original=page.evaluate('structuredClone(defaultWorkouts)')
    def nav(label):page.locator('#mobileNav' if width<760 else '#sidenav').get_by_role('button',name=label,exact=False).click()
    modal=page.locator('#exerciseLibraryDialog')
    def close():modal.get_by_role('button',name=re.compile(r'^(Lukk|Close)$')).click()
    def card(id):return modal.locator('[data-library-id="'+id+'"]')
    def select(id,replace=False):
     # Filters are deliberately reset between independent selections.
     modal.get_by_role('button',name='Nullstill filtre',exact=True).click()
     card(id).get_by_role('button',name='Bytt øvelse' if replace else 'Legg til i økt',exact=True).click()
    def accept():
     modal.get_by_role('button',name='Bekreft øvelsesvalg',exact=True).click()
     assert page.evaluate('innerWidth')==width
     assert page.evaluate('document.documentElement.scrollWidth')<=width
    def save():
     assert page.evaluate('innerWidth')==width
     assert page.evaluate('document.documentElement.scrollWidth')<=width
     page.get_by_role('button',name='Lagre øktoppsett',exact=False).click()
    nav('Øvelsesbibliotek')
    assert page.locator('#library-results-page article').count()==79
    search=page.locator('#library-search-page');search.fill('BeNcH PrEsS')
    assert page.locator('#library-results-page article').count()>=2
    page.locator('#library-category-page').select_option('Strength')
    page.locator('#library-equipment-page').select_option('barbell')
    assert page.locator('#library-results-page article').count()==1
    search.fill('NOT-A-REAL-EXERCISE');assert 'Ingen øvelser' in page.locator('#library-results-page').text_content()
    page.get_by_role('button',name='Nullstill filtre',exact=True).click()
    bench=page.locator('#library-results-page [data-library-id="strength.bench_press"]')
    bench.get_by_role('button',name='Favoritt',exact=False).click()
    page.locator('#library-favorites-page').check();assert page.locator('#library-results-page article').count()==1
    bench.get_by_role('button',name='Se øvelse',exact=True).click()
    assert modal.locator('ol li').count()>=2 and 'Vanlige feil' in modal.text_content()
    assert modal.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    modal.get_by_role('button',name='Se alternativer',exact=True).click()
    assert card('strength.dumbbell_bench_press').count()==1
    assert 'ikke nødvendigvis' in modal.text_content();page.keyboard.press('Escape');assert not modal.is_visible()
    page.get_by_role('button',name='Nullstill filtre',exact=True).click()
    # Custom user text remains escaped in cards, details and editing, in both languages.
    page.get_by_role('button',name='Opprett egen øvelse',exact=True).click()
    own='Min egen <img src=x onerror=alert(1)> øvelse'+'x'*130
    modal.locator('#custom-exercise-name').fill(own)
    modal.locator('#custom-exercise-equipment').select_option(['dumbbells'])
    modal.locator('#custom-exercise-description').fill('Min egen beskrivelse Løping')
    modal.locator('#custom-exercise-technique').fill('Mitt første trinn\nMitt andre trinn')
    # Real storage exception: form and old local data must remain, then retry.
    before=page.evaluate('localStorage.getItem(KEY)')
    page.evaluate('() => {window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY)throw new DOMException("Full","QuotaExceededError");return originalSet.call(this,k,v)}}')
    modal.get_by_role('button',name='Lagre egen øvelse',exact=True).click()
    assert modal.locator('#custom-exercise-name').input_value()==own
    assert page.evaluate('localStorage.getItem(KEY)')==before
    page.evaluate('() => {Storage.prototype.setItem=originalSet}')
    modal.get_by_role('button',name='Lagre egen øvelse',exact=True).click()
    custom_id=page.evaluate('data.customExercises[0].id')
    assert modal.locator('img').count()==0
    assert modal.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    close()
    assert page.evaluate('data.workouts')==original
    # New strength workout; repeated library entries have independent plans.
    nav('Plan');page.get_by_role('button',name='Ny økt',exact=True).click()
    page.locator('#editTitle').fill('Bibliotekstyrke')
    page.locator('#openExerciseLibrary').click();assert modal.locator('#library-search-modal').evaluate('(e)=>e===document.activeElement')
    page.keyboard.press('Tab');assert page.evaluate('document.activeElement.id')=='library-category-modal'
    page.keyboard.press('Shift+Tab');assert page.evaluate('document.activeElement.id')=='library-search-modal'
    # Reduced visible height checks scrolling/focus; physical iOS keyboard remains manual.
    page.set_viewport_size({'width':width,'height':350})
    assert modal.locator('#library-search-modal').is_visible()
    assert page.evaluate('innerWidth')==width
    assert modal.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    page.set_viewport_size({'width':width,'height':height})
    select('strength.bench_press')
    modal.locator('#library-review-dose').fill('4 × 6');modal.locator('#library-review-target').fill('70');accept()
    assert page.locator('#editTitle').input_value()=='Bibliotekstyrke'
    page.locator('#openExerciseLibrary').click();page.keyboard.press('Escape')
    assert page.locator('#openExerciseLibrary').evaluate('(e)=>e===document.activeElement')
    page.locator('#openExerciseLibrary').click();select('strength.bench_press')
    modal.locator('#library-review-dose').fill('2 × 10');modal.locator('#library-review-target').fill('50');accept()
    assert page.evaluate('editedWorkout().exercises.map(e=>e.target)')==['70','50']
    page.locator('#editExercises .builder-edit-card').first.get_by_role('button',name='Kopier øvelse',exact=True).click()
    assert page.evaluate('editedWorkout().exercises.length')==3
    # Replacement review shows both identities and clears previous load; cancellation is harmless.
    before=page.evaluate('structuredClone(editedWorkout())')
    page.locator('#editExercises .library-replace').first.click();select('strength.dumbbell_bench_press',True)
    assert modal.locator('#library-review-target').input_value()==''
    assert modal.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    modal.get_by_role('button',name='Avbryt øvelsesvalg',exact=True).click();page.keyboard.press('Escape')
    assert page.evaluate('editedWorkout()')==before
    page.locator('#openExerciseLibrary').click();select(custom_id)
    modal.locator('#library-review-dose').fill('4 × 8');modal.locator('#library-review-target').fill('20');accept()
    workout=page.evaluate('editing');save()
    # Logging retains snapshots, collapsible cards and an explicitly reviewed short variant.
    page.evaluate('(id)=>quickLog(id,iso(new Date()))',workout)
    page.get_by_role('button',name='Jeg har bare 30 minutter',exact=True).click()
    page.get_by_role('button',name='Bruk forkortet økt',exact=True).click()
    page.locator('#l4-0-0-value').fill('72.5');page.locator('#logExercises .log-entry').first.locator('.mark').click()
    page.locator('#logExercises .log-card-toggle').first.click()
    assert page.locator('#logExercises .log-ex-body').first.is_hidden()
    page.locator('#savePartialButton').click()
    record=page.evaluate('structuredClone(data.logs.at(-1))');assert record['exercises'][0]['libraryId']=='strength.bench_press'
    assert record['variant']['originalPlan']['exercises'][-1]['libraryId']==custom_id
    # Editing/archiving the custom definition cannot alter its earlier plans/logs/drafts.
    nav('Øvelsesbibliotek');page.get_by_role('button',name='Nullstill filtre',exact=True).click()
    owncard=page.locator('[data-library-id="'+custom_id+'"]')
    owncard.get_by_role('button',name='Rediger egen øvelse',exact=True).click()
    modal.locator('#custom-exercise-name').fill('Endret eget navn');modal.get_by_role('button',name='Lagre egen øvelse',exact=True).click();close()
    owncard.get_by_role('button',name='Arkiver',exact=True).click()
    assert page.evaluate('data.logs.at(-1)')==record
    assert owncard.count()==0
    page.get_by_label('Inkluder arkiverte egne øvelser',exact=True).check()
    owncard.get_by_role('button',name='Gjenopprett',exact=True).click()
    # Advanced intervals require explicit amounts and keep the existing builder and pace conversions.
    nav('Plan');page.get_by_role('button',name='Ny økt',exact=True).click();page.locator('#editTitle').fill('Bibliotekintervall');page.locator('#editMode').select_option('interval')
    page.locator('#openExerciseLibrary').click();select('strength.bench_press');assert 'støtter ikke' in messages[-1]
    select('running.threshold_intervals');accept();assert 'Angi gyldig' in messages[-1]
    modal.locator('#library-review-basis').select_option('distance');modal.locator('#library-review-amount').fill('400')
    modal.locator('#library-review-speed-unit').select_option('min/km');modal.locator('#library-review-speed').fill('5:30');accept()
    assert page.evaluate('editedWorkout().exercises[0].intervalPlan.meters')==400
    assert abs(page.evaluate('editedWorkout().exercises[0].intervalPlan.speedKmh')-60/5.5)<1e-9
    page.locator('#editExercises .interval-row').first.get_by_label('Fartsmål',exact=True).fill('5:00');page.locator('#editExercises .interval-row').first.get_by_label('Fartsmål',exact=True).press('Tab')
    assert page.evaluate('editedWorkout().exercises[0].libraryId')=='running.threshold_intervals'
    page.locator('#openExerciseLibrary').click();select('conditioning.row_erg');modal.locator('#library-review-amount').fill('2:00');accept();save()
    # All native HYROX stations are selectable, preserving per-hand kg and stable part identity.
    nav('Plan');page.get_by_role('button',name='Ny økt',exact=True).click();page.locator('#editTitle').fill('Bibliotek-HYROX');page.locator('#editMode').select_option('hyrox_rounds')
    for station in ['run','ski','push','pull','burpees','row','farmers','lunges','wall']:
     page.locator('#openExerciseLibrary').click();select('hyrox.'+station)
     if station=='farmers':
      assert 'Vekt per hånd' in modal.text_content();modal.locator('#library-hyrox-kg').fill('24');modal.locator('#library-hyrox-meters').fill('40')
     accept()
    old=page.evaluate('structuredClone(editedWorkout().exercises.find(e=>e.hyrox.station==="farmers"))')
    oldid=old['hyrox']['partId'];farmer=page.locator('#hp-'+oldid+'-station').locator('xpath=..')
    farmer.get_by_role('button',name='Bytt øvelse / se alternativer',exact=True).click();select('hyrox.push',True)
    assert modal.locator('#library-hyrox-kg').input_value()=='' and modal.locator('#library-hyrox-meters').input_value()=='40'
    answers.append(False);accept();assert page.evaluate('(pid)=>editedWorkout().exercises.find(e=>e.hyrox.partId===pid)',oldid)==old
    accept();new=page.evaluate('(pid)=>editedWorkout().exercises.find(e=>e.hyrox.partId===pid)',oldid)
    assert new['hyrox']['roundId']==old['hyrox']['roundId'] and new['hyrox']['plan']['kg'] is None
    # An own per-hand carry selects its HYROX model explicitly; no total-kg conversion.
    page.locator('#openExerciseLibrary').click();modal.get_by_role('button',name='Opprett egen øvelse',exact=True).click()
    modal.locator('#custom-exercise-name').fill('Min egen bæring per hånd')
    modal.locator('#custom-exercise-measurement').select_option('distance')
    modal.locator('#custom-exercise-units').select_option(['m','kg/hånd'])
    modal.locator('#custom-exercise-hyrox-model').select_option('farmers')
    modal.get_by_role('button',name='Lagre egen øvelse',exact=True).click()
    modal.get_by_role('button',name='Legg til i økt',exact=True).click()
    assert 'Vekt per hånd' in modal.text_content()
    modal.locator('#library-hyrox-kg').fill('16');modal.locator('#library-hyrox-meters').fill('30');accept()
    assert page.evaluate('editedWorkout().exercises.at(-1).hyrox.plan.loadBasis')=='per_hand'
    assert page.evaluate('editedWorkout().exercises.at(-1).hyrox.plan.kg')==16
    save()
    # Program occurrence editing reuses the library without updating source/later snapshots.
    page.get_by_role('button',name='Opprett program',exact=True).click();page.locator('#program-name').fill('Mitt bibliotekprogram')
    page.evaluate('programAddSession("upper",0,0);programAddSession("upper",1,0)')
    before_program=page.evaluate('structuredClone(programDraft.sessions[1])')
    first_id=page.evaluate('programDraft.sessions[0].id')
    page.evaluate('(id)=>editDraftProgramPlan(id)',first_id)
    page.locator('#openExerciseLibrary').click();select('strength.chest_press');modal.locator('#library-review-dose').fill('3 × 8');accept();save()
    page.get_by_role('button',name='Lagre program',exact=True).click()
    assert page.evaluate('data.programs[0].sessions[1]')==before_program
    assert page.evaluate('data.workouts.find(w=>w.id==="upper")')==next(w for w in original if w['id']=='upper')
    # Export and import through the real file input, including recovery, then restart offline.
    nav('Innstillinger');page.locator('#languageChoice').select_option('en');nav('Exercise Library')
    page.get_by_role('button',name='Reset filters',exact=True).click()
    page.locator('#library-search-page').fill('bench press');page.locator('[data-library-id="strength.bench_press"]').get_by_role('button',name='View exercise',exact=True).click()
    assert 'Plant your feet' in modal.text_content();close()
    nav('Settings')
    with page.expect_download() as dl:page.get_by_role('button',name='↓ Export all data (.json)',exact=True).click()
    payload=json.loads(Path(dl.value.path()).read_text())
    assert payload['favoriteExerciseIds']==['strength.bench_press'] and payload['customExercises'][0]['name']['nb']=='Endret eget navn'
    page.locator('input[type=file]').set_input_files({'name':'library.json','mimeType':'application/json','buffer':json.dumps(payload).encode()})
    page.wait_for_function("document.getElementById('toast').textContent==='Data imported'")
    assert page.evaluate('JSON.parse(localStorage.getItem(IMPORT_BACKUP_KEY)).customExercises.length')==2
    page.reload();page.wait_for_function('typeof queryExerciseLibrary==="function"')
    assert page.evaluate('data.logs.at(-1)')==record
    nav('Exercise Library');page.get_by_role('button',name='Reset filters',exact=True).click()
    assert page.locator('#library-results-page article').count()==81
    assert page.locator('#libraryPage img').count()==0
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    if width==393:page.screenshot(path='/tmp/m10-library-393.png',full_page=False)
    assert not errors,errors
    print(f'PASS {width}x{height}: 79 metadata entries; bilingual search/filters/details/favorites/custom edits; all builders and HYROX stations; safe review/cancel/storage failure; program scope; shortened/history/drafts; JSON/recovery/restart and real offline; no JS errors or horizontal overflow',flush=True)
    context.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
