"""Personal profile/goal and staged, editable smart programs; legacy data and real offline."""
import json,re
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
 extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.webmanifest':'application/manifest+json','.js':'application/javascript'}
 def log_message(self,*a):pass
 def do_GET(self):
  try:super().do_GET()
  except (BrokenPipeError,ConnectionResetError):pass

def main():
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT.parent)));Thread(target=server.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
   for width,height in [(1280,900),(320,640),(375,667),(393,852)]:
    context=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<760,has_touch=width<760,timezone_id='Europe/Oslo')
    page=context.new_page();errors=[];answers=[];messages=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    def respond(d):
     messages.append(d.message)
     if answers and not answers.pop(0):d.dismiss()
     else:d.accept()
    page.on('dialog',respond)
    page.goto(f'http://127.0.0.1:{server.server_port}/Hybrid-Performance-Hub/')
    page.wait_for_function("navigator.serviceWorker.controller&&document.getElementById('pwaStatus').textContent.includes('Offline-filer klare')")
    context.set_offline(True)
    def nav(label):page.locator('#mobileNav' if width<760 else '#sidenav').get_by_role('button',name=label,exact=False).click()
    modal=page.locator('#personalDialog')
    def fits():
     assert page.evaluate('innerWidth')==width
     assert page.evaluate('document.documentElement.scrollWidth')<=width
     if modal.is_visible():assert modal.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    assert page.locator('[data-nav="pro"]').count()==0
    assert not re.search(r'Men.s Open|København|Energihuset|YT vaniljeyoghurt|Pro-progresjon',page.locator('body').inner_text())
    assert page.evaluate('localStorage.getItem(KEY)') is None
    page.evaluate('nav("pro");restorePwaLogContext({tab:"pro"})');assert page.locator('#page-home').evaluate('(e)=>e.classList.contains("active")')
    page.locator('#personalStartCard').get_by_role('button',name='Tilpass Hybrid',exact=True).click()
    modal.get_by_role('button',name='Hopp over / lukk',exact=True).click()
    assert page.evaluate('localStorage.getItem(KEY)') is None
    page.locator('#personalGoalCard').get_by_role('button',name='Sett ditt første treningsmål',exact=True).click()
    own='Mitt <img src=x onerror=alert(1)> mål om HYROX'
    modal.locator('#personal-goal-text').fill(own);modal.locator('#personal-goal-date').fill('2027-06-01');modal.locator('#personal-goal-focus').fill('Mitt eget fokus Løping '+'x'*200)
    modal.get_by_role('button',name='Lagre treningsmål',exact=True).click()
    assert page.locator('#personalGoalCard img').count()==0
    assert own in page.locator('#personalGoalCard').text_content()
    # Profile can be edited without changing any existing plan or personal goal.
    source=page.evaluate('structuredClone(data.workouts)')
    nav('Innstillinger');page.locator('#trainingProfileCard').get_by_role('button',name='Opprett treningsprofil',exact=True).click()
    modal.locator('#profile-experience').select_option('some');modal.locator('#profile-goal').select_option('hyrox')
    modal.locator('#profile-sessions').select_option('4');modal.locator('#profile-minutes').select_option('30')
    modal.locator('.personal-days input[value="6"]').check()
    modal.locator('#profile-equipment-preset').select_option('full')
    fits();modal.get_by_role('button',name='Lagre profil',exact=True).click()
    assert page.evaluate('data.workouts')==source
    assert page.evaluate('data.trainingGoal.text')==own
    # Seed actual prior history and legacy Pro data. All later comparisons are exact snapshots.
    page.evaluate('quickLog("upper",iso(new Date()))')
    page.locator('#l4-0-0-value').fill('77.5');page.locator('#l4-0-0-qty').fill('6');page.locator('#logNotes').fill('Eldre registrering')
    page.locator('#logExercises .log-entry').first.locator('.mark').click();page.locator('#savePartialButton').click()
    page.evaluate('data.pro[0].current=123;persist()')
    logs=page.evaluate('structuredClone(data.logs)');drafts=page.evaluate('structuredClone(logDrafts)');pro=page.evaluate('structuredClone(data.pro)')
    nav('Plan');before=page.evaluate('structuredClone(data)');raw=page.evaluate('localStorage.getItem(KEY)')
    page.get_by_role('button',name='Lag mitt treningsprogram',exact=True).click()
    modal.locator('#profile-sessions').select_option('7');modal.locator('#profile-minutes').select_option('30')
    for day in range(7):modal.locator(f'.personal-days input[value="{day}"]').check()
    modal.get_by_role('button',name='Neste',exact=True).click()
    modal.locator('#profile-equipment-preset').select_option('full')
    modal.get_by_role('button',name='Tilbake',exact=True).click();assert modal.locator('#profile-sessions').input_value()=='7'
    modal.get_by_role('button',name='Neste',exact=True).click();modal.get_by_role('button',name='Neste',exact=True).click()
    modal.locator('#smart-name').fill('Mitt smarte <program>');modal.locator('#smart-length').select_option('12')
    modal.locator('#smart-save-profile').check();modal.locator('#smart-set-goal').check();modal.locator('#smart-goal-text').fill('Mitt godkjente programmål')
    assert page.evaluate('prepareDataForPwaUpdate().reason')=='forms'
    modal.get_by_role('button',name='Forhåndsvis program',exact=True).click()
    assert page.evaluate('data')==before and page.evaluate('localStorage.getItem(KEY)')==raw
    assert page.evaluate('programDraft.sessions.length')==84
    assert page.locator('#smartReview').is_visible()
    assert page.locator('#smartReview script,#smartReview img').count()==0
    # The overview opens a week in the same unsaved draft, not a nonexistent saved program.
    page.locator('#smartReview .program-overview > summary').click()
    page.locator('#smartReview .program-week-row').nth(3).get_by_role('button',name='Åpne uke',exact=True).click()
    assert page.locator('#program-week').input_value()=='3'
    assert page.locator('#program-recovery').is_checked()
    page.locator('#program-week').select_option('0')
    sid=page.evaluate('programDraft.sessions[0].id')
    row=page.locator('#programWeekBody article').filter(has=page.locator('#program-day-'+sid))
    row.locator('summary').click();assert row.locator('li').count()>0
    row.get_by_role('button',name='Øktoppsett',exact=True).click()
    page.locator('#editExercises .library-replace').first.click()
    lib=page.locator('#exerciseLibraryDialog');lib.get_by_role('button',name='Nullstill filtre',exact=True).click()
    lib.locator('[data-library-id="strength.bench_press"]').get_by_role('button',name='Bytt øvelse',exact=True).click()
    lib.locator('#library-review-dose').fill('2 × 8');lib.locator('#library-review-target').fill('25')
    lib.get_by_role('button',name='Bekreft øvelsesvalg',exact=True).click()
    page.get_by_role('button',name='Lagre øktoppsett',exact=False).click()
    assert page.evaluate('programDraft.sessions[0].plan.exercises[0].libraryId')=='strength.bench_press'
    assert 'Tid må vurderes' in row.text_content()
    assert page.evaluate('data')==before
    # Extra templates created in the smart preview are also staged, and vanish when removed.
    page.get_by_role('button',name='Opprett ny øktmal',exact=True).click();page.locator('#editTitle').fill('Ekstra mal før godkjenning')
    page.get_by_role('button',name='+ Ny øvelse',exact=True).click();page.get_by_role('button',name='Lagre øktoppsett',exact=False).click()
    assert page.evaluate('data')==before
    extra_id=page.evaluate('programDraft.sessions.at(-1).id')
    page.locator('#programWeekBody article').filter(has=page.locator('#program-day-'+extra_id)).get_by_role('button',name='Fjern forekomst',exact=True).click()
    # Goal replacement cancellation and a real quota failure both preserve the entire proposal.
    answers.append(False);page.get_by_role('button',name='Godkjenn og lagre program',exact=True).click()
    assert page.evaluate('data')==before and page.evaluate('localStorage.getItem(KEY)')==raw
    page.evaluate('() => {window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY)throw new DOMException("Full","QuotaExceededError");return originalSet.call(this,k,v)}}')
    page.get_by_role('button',name='Godkjenn og lagre program',exact=True).click()
    assert page.evaluate('data')==before and page.evaluate('localStorage.getItem(KEY)')==raw
    assert page.evaluate('!!smartDraft&&!!programDraft')
    page.evaluate('() => {Storage.prototype.setItem=originalSet}')
    page.get_by_role('button',name='Godkjenn og lagre program',exact=True).click()
    assert page.evaluate('data.programs.length')==1
    assert page.evaluate('data.workouts.length')==len(source)+7
    assert page.evaluate('data.trainingProfile.sessions')==7
    assert page.evaluate('data.trainingGoal.text')=='Mitt godkjente programmål'
    assert page.evaluate('data.logs')==logs and page.evaluate('logDrafts')==drafts and page.evaluate('data.pro')==pro
    assert page.evaluate('data.programs[0].active') is False
    pid=page.evaluate('data.programs[0].id')
    page.locator('#programList article').get_by_role('button',name='Aktiver',exact=True).click()
    nav('Oversikt');assert page.locator('#programHome').is_visible()
    page.locator('#todayWorkouts [data-today-occurrence="'+sid+'"]').get_by_role('button',name='Start økt',exact=True).click()
    assert page.evaluate('logState.programContext.programId')==pid
    page.locator('#logNotes').fill('Påbegynt smartøkt');page.locator('#logExercises .log-entry').first.locator('.mark').click();page.locator('#savePartialButton').click()
    recorded=page.evaluate('structuredClone(data.logs.at(-1))')
    nav('Plan');page.locator('#programList article').get_by_role('button',name='Åpne program',exact=True).click()
    started=page.locator('#programWeekBody article').filter(has=page.locator('#program-day-'+sid))
    started.get_by_role('button',name='Øktoppsett',exact=True).click()
    assert 'påbegynt' in messages[-1]
    page.locator('#programEditor').get_by_role('button',name='Lukk',exact=True).click()
    assert page.evaluate('data.logs.at(-1)')==recorded
    # Both languages, offline export/import/recovery, restart, exact historical snapshots.
    nav('Innstillinger');page.locator('#languageChoice').select_option('en')
    nav('Overview');assert 'My training goal' in page.locator('#personalGoalCard').text_content()
    assert page.evaluate('data.trainingGoal.text')=='Mitt godkjente programmål'
    nav('Plan');page.get_by_role('button',name='Build my training program',exact=True).click()
    assert 'Profile and training days' in modal.text_content()
    modal.get_by_role('button',name='Cancel',exact=True).click()
    nav('Settings')
    with page.expect_download() as dl:page.get_by_role('button',name='↓ Export all data (.json)',exact=True).click()
    payload=Path(dl.value.path()).read_bytes();parsed=json.loads(payload)
    assert parsed['version']==1 and parsed['trainingProfile']['sessions']==7
    page.locator('#importFile').set_input_files({'name':'personal.json','mimeType':'application/json','buffer':payload})
    page.wait_for_function("document.getElementById('toast').textContent==='Data imported'")
    page.reload();page.wait_for_function('typeof generateSmartProgram==="function"')
    assert page.evaluate('data.logs.at(-1)')==recorded and page.evaluate('data.pro')==pro
    assert page.evaluate('JSON.parse(localStorage.getItem(IMPORT_BACKUP_KEY)).trainingProfile.sessions')==7
    nav('Overview');fits()
    if width==393:page.screenshot(path='/tmp/m11-overview-393.png',full_page=False)
    assert not errors,errors
    print(f'PASS {width}x{height}: neutral install, optional profile/goal, smart wizard/back/preview, library edit and staged templates, atomic approval/failure/retry, exact goal consent, activation/today/partial/history, Pro preservation, JSON/recovery and real offline; no JS errors or overflow',flush=True)
    context.close()
   browser.close()
 finally:server.shutdown()
if __name__=='__main__':main()
