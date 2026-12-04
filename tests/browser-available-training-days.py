"""Availability regression: real profile/wizard UI, offline, JSON and existing programs."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.webmanifest': 'application/manifest+json', '.js': 'application/javascript'}
    def log_message(self, *args): pass
    def do_GET(self):
        try: super().do_GET()
        except (BrokenPipeError, ConnectionResetError): pass

def main():
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(ROOT.parent)))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
            for width, height in [(1280, 900), (320, 640), (375, 667), (393, 852)]:
                context = browser.new_context(viewport={'width': width, 'height': height}, is_mobile=width<760, has_touch=width<760, timezone_id='Europe/Oslo')
                page = context.new_page(); errors = []; messages = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                def respond(dialog):
                    messages.append(dialog.message); dialog.accept()
                page.on('dialog', respond)
                page.goto(f'http://127.0.0.1:{server.server_port}/Hybrid-Performance-Hub/')
                page.wait_for_function("navigator.serviceWorker.controller&&document.getElementById('pwaStatus').textContent.includes('Offline-filer klare')")
                context.set_offline(True)
                def nav(label):
                    page.locator('#mobileNav' if width<760 else '#sidenav').get_by_role('button', name=label, exact=False).click()
                modal = page.locator('#personalDialog')
                def set_days(days):
                    for day in range(7): modal.locator(f'.personal-days input[value="{day}"]').set_checked(day in days)
                def fits():
                    assert page.evaluate('document.documentElement.scrollWidth')<=width
                    if modal.is_visible(): assert modal.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
                page.locator('#personalStartCard').get_by_role('button', name='Tilpass Hybrid', exact=True).click()
                assert modal.locator('legend').filter(has_text='Dager du kan trene').count()==1
                modal.locator('#profile-sessions').select_option('5'); set_days([1,2,3,4]); fits()
                raw = page.evaluate('localStorage.getItem(KEY)')
                modal.get_by_role('button', name='Lagre profil', exact=True).click()
                assert 'minst 5' in messages[-1] and 'valgt 4' in messages[-1]
                assert modal.is_visible() and page.evaluate('localStorage.getItem(KEY)')==raw
                set_days(range(7)); modal.get_by_role('button', name='Lagre profil', exact=True).click()
                assert page.evaluate('data.trainingProfile.sessions')==5 and len(page.evaluate('data.trainingProfile.days'))==7
                page.reload(); page.wait_for_function('typeof generateSmartProgram==="function"')
                nav('Plan'); before = page.evaluate('structuredClone(data)')
                page.get_by_role('button', name='Lag mitt treningsprogram', exact=True).click()
                assert modal.locator('.personal-days input:checked').count()==7
                # Wizard validation independently rejects insufficient availability and retains all fields.
                set_days([1,2,3,4]); modal.get_by_role('button', name='Neste', exact=True).click()
                assert page.evaluate('smartWizard.step')==0 and 'minst 5' in messages[-1]
                set_days(range(7)); modal.get_by_role('button', name='Neste', exact=True).click()
                modal.get_by_role('button', name='Neste', exact=True).click()
                modal.locator('#smart-name').fill('Fem av sju'); modal.locator('#smart-start').fill('2027-01-04')
                modal.get_by_role('button', name='Forhåndsvis program', exact=True).click()
                program = page.evaluate('structuredClone(programDraft)')
                for week in range(6):
                    sessions = [s for s in program['sessions'] if s['week']==week]
                    assert len(sessions)==5 and len({s['day'] for s in sessions})==5
                    assert sorted(program['weeks'][week]['restDays'])==sorted(set(range(7))-{s['day'] for s in sessions})
                assert page.evaluate('data')==before; fits()
                page.locator('#programEditor').get_by_role('button', name='Godkjenn og lagre program', exact=True).click()
                saved = page.evaluate('structuredClone(data.programs)')
                nav('Innstillinger'); page.locator('#trainingProfileCard').get_by_role('button', name='Rediger treningsprofil', exact=True).click()
                set_days([1,2,3,4,5]); modal.get_by_role('button', name='Lagre profil', exact=True).click()
                assert page.evaluate('data.programs')==saved
                # Exactly five days remain a valid choice and all five are used.
                nav('Plan'); page.get_by_role('button', name='Lag mitt treningsprogram', exact=True).click()
                modal.get_by_role('button', name='Neste', exact=True).click(); modal.get_by_role('button', name='Neste', exact=True).click()
                modal.locator('#smart-start').fill('2027-01-04'); modal.get_by_role('button', name='Forhåndsvis program', exact=True).click()
                assert page.evaluate('programDraft.sessions.filter(s=>s.week===0).map(s=>s.day)')==[0,1,2,3,4]
                page.locator('#smartReview').get_by_role('button', name='Forkast programforslag', exact=True).click()
                assert page.evaluate('data.programs')==saved
                nav('Innstillinger'); page.locator('#languageChoice').select_option('en')
                page.locator('#trainingProfileCard').get_by_role('button', name='Edit training profile', exact=True).click()
                assert modal.locator('legend').filter(has_text='Days you can train').count()==1
                assert 'Select at least as many available days' in modal.text_content()
                set_days([1,2,3,4]); modal.get_by_role('button', name='Save profile', exact=True).click()
                assert 'at least 5' in messages[-1] and 'selected 4' in messages[-1]
                set_days(range(7)); modal.get_by_role('button', name='Save profile', exact=True).click(); fits()
                with page.expect_download() as download:
                    page.get_by_role('button', name='↓ Export all data (.json)', exact=True).click()
                payload = Path(download.value.path()).read_bytes(); exported = json.loads(payload)
                assert len(exported['trainingProfile']['days'])==7 and exported['programs']==saved
                page.locator('#importFile').set_input_files({'name':'availability.json', 'mimeType':'application/json', 'buffer':payload})
                page.wait_for_function("document.getElementById('toast').textContent==='Data imported'")
                page.reload(); page.wait_for_function('typeof generateSmartProgram==="function"')
                assert page.evaluate('data.programs')==saved and len(page.evaluate('data.trainingProfile.days'))==7
                assert not errors, errors
                print(f'PASS {width}px: offline 5/4 rejection, 5/7 profile/wizard, exactly five days, rest days, unchanged saved program, NB/EN, JSON and restart; no overflow or JS errors', flush=True)
                context.close()
            browser.close()
    finally: server.shutdown()

if __name__=='__main__': main()
