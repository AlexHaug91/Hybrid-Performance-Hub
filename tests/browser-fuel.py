"""Fuel 2.0: actual mobile forms, frozen nutrition, persistence safety and real offline."""
import json, math
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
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
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT.parent)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
            for width,height in [(1280,900),(320,640),(375,667),(393,852)]:
                context=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<760,has_touch=width<760,timezone_id='Europe/Oslo')
                page=context.new_page();errors=[];answers=[];messages=[]
                page.on('pageerror',lambda error:errors.append(str(error)))
                def respond(dialog):
                    messages.append(dialog.message)
                    if answers and not answers.pop(0):dialog.dismiss()
                    else:dialog.accept()
                page.on('dialog',respond)
                page.goto(f'http://127.0.0.1:{server.server_port}/Hybrid-Performance-Hub/')
                page.wait_for_function("navigator.serviceWorker.controller&&document.getElementById('pwaStatus').textContent.includes('Offline-filer klare')")
                context.set_offline(True)
                def nav(name):page.locator('#mobileNav' if width<760 else '#sidenav').get_by_role('button',name=name,exact=False).click()
                dialog=page.locator('#fuelDialog')
                def save():dialog.locator('#fuelDialogSave').click()
                def fits():
                    assert page.evaluate('document.documentElement.scrollWidth')<=width
                    if dialog.is_visible():
                        assert dialog.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
                        assert dialog.locator('#fuelDialogSave').is_visible()
                        assert dialog.locator('#fuelDialogSave').bounding_box()['y']+dialog.locator('#fuelDialogSave').bounding_box()['height']<=page.evaluate('innerHeight')
                        assert dialog.evaluate('(e)=>e.contains(document.activeElement)')
                def block_storage():page.evaluate('() => {window.fuelOriginalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY)throw new DOMException("Full","QuotaExceededError");return fuelOriginalSet.call(this,k,v)}}')
                def unblock_storage():page.evaluate('() => {Storage.prototype.setItem=window.fuelOriginalSet}')
                # Explicit fixture in a fresh test origin; old fields are never migrated by the app.
                page.evaluate('data.settings={...data.settings,sessions:6,calories:3000,protein:150,gain:.15};data.nutrition=[{date:"2026-12-04",weight:79,kcal:null,protein:null,note:"Veiedag"},{date:"2026-12-05",weight:80,kcal:2200,protein:160,note:"Gammel dagsregistrering"}];persist();renderAll()')
                old_backup=page.evaluate('({...structuredClone(data),draftsV4:structuredClone(logDrafts)})')
                page.evaluate('quickLog("upper","2026-12-05")')
                page.locator('#l4-0-0-value').fill('72.5');page.locator('#l4-0-0-qty').fill('7');page.locator('#logNotes').fill('Bevar denne kladden')
                page.evaluate('archiveWorkout("upper")')
                logs=page.evaluate('structuredClone(data.logs)');drafts=page.evaluate('structuredClone(logDrafts)')
                nav('Plan');assert page.locator('#page-plan #archiveCard,#page-plan #archivedDraftsCard').count()==0
                nav('Innstillinger');assert page.locator('#workoutManagementSettings #archiveCard').is_visible()
                assert page.get_by_role('heading',name='Mine mål',exact=True).count()==0
                assert page.locator('#settingCalories,#settingProtein,#settingSessions,#settingGain').count()==0
                page.locator('#archiveList select').select_option('0');page.locator('#archiveList').get_by_role('button',name='Gjenopprett',exact=True).click()
                assert page.evaluate('data.workouts.find(w=>w.id==="upper").day')==0
                assert page.evaluate('logDrafts')==drafts and page.evaluate('data.logs')==logs
                nav('Logg');assert page.locator('#archivedDraftsCard').is_visible()
                page.locator('#archivedDrafts').get_by_role('button',name='Fortsett økt',exact=True).click()
                assert page.locator('#l4-0-0-value').input_value()=='72.5' and page.locator('#logNotes').input_value()=='Bevar denne kladden'
                nav('Kosthold');page.locator('#fuelDate').fill('2026-12-05');page.locator('#fuelDate').dispatch_event('change')
                assert '2\u00a0200' in page.locator('#nutritionStats').text_content() or page.evaluate('fuelDaySummary(fuelDate).totals.kcal')==2200
                assert 'Ukjent' in page.locator('#nutritionStats').text_content()
                assert page.locator('#nutriWeight').input_value()=='80' and page.locator('#nutriNote').input_value()=='Gammel dagsregistrering'
                page.locator('#fuelFoodLibrary > summary').click();page.get_by_role('button',name='Ny matvare',exact=True).click()
                own_name='Frokost <img src=x onerror=alert(1)>'
                dialog.locator('#fuel-food-name').fill(own_name);dialog.locator('#fuel-food-brand').fill('Eget merke')
                for key,value in [('kcal','-1'),('protein','10,4'),('carbs','30,2'),('fat','8,3')]:dialog.locator('#fuel-food-'+key).fill(value)
                save();assert dialog.is_visible() and 'gyldige' in messages[-1]
                dialog.locator('#fuel-food-kcal').fill('251,7');dialog.get_by_role('button',name='Legg til porsjon',exact=True).click()
                dialog.locator('#fuel-portion-name-0').fill('Min skive');dialog.locator('#fuel-portion-grams-0').fill('40');fits()
                if width<760:
                    page.set_viewport_size({'width':width,'height':400});dialog.locator('#fuel-portion-grams-0').focus();fits();page.set_viewport_size({'width':width,'height':height})
                save();food_id=page.evaluate('data.nutritionFoods[0].id');assert page.locator('#fuelFoods img').count()==0
                page.locator('#fuelFoods').get_by_role('button',name='Merk som favoritt',exact=True).click()
                page.locator('#fuelFoodSearch').fill('eget merke');assert page.locator('#fuelFoods article').count()==1
                page.locator('#fuelFoodOnlyFavorites').check();assert page.locator('#fuelFoods article').count()==1
                page.locator('#fuelFoodOnlyFavorites').uncheck();page.locator('#fuelFoodSearch').fill('')
                if width==1280:
                    timing=page.evaluate('''() => {
                        const original=data.nutritionFoods;
                        data.nutritionFoods=[...original,...Array.from({length:999},(_,i)=>({...structuredClone(original[0]),id:'food-benchmark-'+i,name:'Test food '+i}))];
                        const began=performance.now();renderFuelFoods();fuelSearch='Test food 998';renderFuelFoods();
                        const count=document.querySelectorAll('#fuelFoods article').length,ms=performance.now()-began;
                        data.nutritionFoods=original;fuelSearch='';renderFuelFoods();return {ms,count};
                    }''')
                    assert timing['count']==1
                    print(f"PERFORMANCE: render and search across 1000 foods took {timing['ms']:.0f} ms",flush=True)

                page.get_by_role('button',name='Nytt måltid',exact=True).click()
                dialog.locator('#fuel-meal-name').fill('Min frokost <svg onload=alert(1)>');dialog.locator('#fuel-food-choice').select_option(food_id)
                dialog.locator('#fuel-add-food').click();portion_id=page.evaluate('fuelDraft.value.items[0].snapshot.portions[0].id')
                dialog.locator('#fuel-item-unit-0').select_option(portion_id);dialog.locator('#fuel-item-amount-0').fill('0,5')
                dialog.locator('#fuel-meal-note').fill('Eget notat Frokost <img>');fits()
                assert page.evaluate('prepareDataForPwaUpdate().reason')=='forms'
                before=page.evaluate('structuredClone(data)');raw=page.evaluate('localStorage.getItem(KEY)')
                block_storage();save();assert dialog.is_visible() and 'Kunne ikke lagre Fuel' in messages[-1]
                assert page.evaluate('data')==before and page.evaluate('localStorage.getItem(KEY)')==raw
                assert dialog.locator('#fuel-item-amount-0').input_value()=='0,5'
                unblock_storage();save();assert not dialog.is_visible()
                summary=page.evaluate('fuelDaySummary("2026-12-05")');assert math.isclose(summary['totals']['kcal'],50.34)
                assert math.isclose(summary['totals']['protein'],2.08) and math.isclose(summary['totals']['carbs'],6.04) and math.isclose(summary['totals']['fat'],1.66)
                assert page.locator('#fuelLegacyNotice').is_visible() and page.locator('#fuelMeals img,#fuelMeals svg').count()==0
                original=page.evaluate('structuredClone(data.nutritionMeals[0])')
                page.locator('#fuelMeals').get_by_role('button',name='Lagre som favorittmåltid',exact=True).click()
                dialog.locator('#fuel-meal-name').fill('Min favoritt Frokost');assert page.evaluate('data.nutritionMeals.length')==1
                save();assert page.evaluate('data.nutritionMeals.length')==1
                favorite=page.evaluate('structuredClone(data.nutritionFavoriteMeals[0])')
                # Change the live food and portion; both existing snapshots must remain frozen.
                page.locator('#fuelFoods').get_by_role('button',name='Rediger',exact=True).click()
                dialog.locator('#fuel-food-kcal').fill('900');dialog.locator('#fuel-portion-grams-0').fill('100');save()
                assert page.evaluate('data.nutritionMeals[0]')==original and page.evaluate('data.nutritionFavoriteMeals[0]')==favorite
                page.locator('#fuelFoods').get_by_role('button',name='Arkiver matvare',exact=True).click();assert page.locator('#fuelFoods article').count()==0
                page.locator('#fuelFoodArchived').check();page.locator('#fuelFoods').get_by_role('button',name='Gjenopprett matvare',exact=True).click()
                page.locator('#fuelFoodArchived').uncheck();assert page.locator('#fuelFoods article').count()==1
                page.locator('#fuelFavoriteLibrary > summary').click();page.locator('#fuelFavorites').get_by_role('button',name='Rediger favorittmal',exact=True).click()
                dialog.locator('#fuel-item-amount-0').fill('1,25');save();assert page.evaluate('data.nutritionMeals[0]')==original
                page.locator('#fuelFavorites').get_by_role('button',name='Bruk favorittmåltid',exact=True).click()
                assert page.evaluate('data.nutritionMeals.length')==1
                dialog.locator('#fuel-meal-date').fill('2026-12-06');dialog.locator('#fuel-item-amount-0').fill('0,75');save()
                assert math.isclose(page.evaluate('fuelDaySummary("2026-12-06").totals.kcal'),75.51)
                assert page.evaluate('data.nutritionMeals[0]')==original
                page.locator('#fuelMeals').get_by_role('button',name='Kopier til dato',exact=True).click()
                answers.append(False);dialog.get_by_role('button',name='Avbryt',exact=True).click();assert dialog.is_visible()
                answers.append(True);dialog.get_by_role('button',name='Avbryt',exact=True).click();assert page.evaluate('data.nutritionMeals.length')==2
                page.locator('#fuelMeals').get_by_role('button',name='Kopier til dato',exact=True).click();dialog.locator('#fuel-meal-date').fill('2026-12-07');save()
                assert page.locator('#nutriDate').input_value()==page.locator('#fuelDate').input_value()
                copied=page.evaluate('structuredClone(data.nutritionMeals.at(-1))');assert copied['id']!=original['id'] and copied['items'][0]['id']!=original['items'][0]['id']
                page.locator('#fuelMeals').get_by_role('button',name='Kopier til dato',exact=True).click();save();assert page.locator('#fuelMeals article').count()==2
                before=page.evaluate('structuredClone(data)');delete=page.locator('#fuelMeals').get_by_role('button',name='Slett måltid',exact=True).last
                answers.append(False);delete.click();assert page.evaluate('data')==before
                block_storage();delete.click();assert page.evaluate('data')==before;unblock_storage();delete.click();assert page.locator('#fuelMeals article').count()==1
                page.get_by_role('button',name='Kostholdsmål',exact=True).click()
                assert dialog.locator('#fuel-target-calories').input_value()=='3000' and dialog.locator('#fuel-target-protein').input_value()=='150'
                for key,value in [('calories','2500'),('protein','180'),('carbs','300'),('fat','80')]:dialog.locator('#fuel-target-'+key).fill(value)
                save();assert page.evaluate('data.settings.sessions')==6 and page.evaluate('data.settings.gain')==.15
                assert page.evaluate('data.nutritionTargets')=={'carbs':300,'fat':80}
                page.locator('#fuelDate').fill('2026-12-05');page.locator('#fuelDate').dispatch_event('change')
                page.locator('#nutriWeight').fill('80,5');page.get_by_role('button',name='Lagre dagsregistrering',exact=True).click()
                legacy=page.evaluate('data.nutrition.find(n=>n.date==="2026-12-05")');assert legacy['weight']==80.5 and legacy['kcal']==2200 and legacy['protein']==160 and legacy['note']=='Gammel dagsregistrering'
                assert page.locator('#fuelWeightChart svg circle').count()==2
                page.locator('#nutriWeight').fill('81');answers.append(False);page.locator('#fuelDate').fill('2026-12-06');page.locator('#fuelDate').dispatch_event('change')
                assert page.locator('#fuelDate').input_value()=='2026-12-05' and page.locator('#nutriWeight').input_value()=='81'
                answers.append(True);page.locator('#fuelDate').fill('2026-12-04');page.locator('#fuelDate').dispatch_event('change')
                assert page.evaluate('fuelDaySummary(fuelDate).totals.carbs') is None
                page.get_by_role('button',name='Ny matvare',exact=True).click();dialog.locator('#fuel-food-name').fill('Ulagret Frokost')
                page.evaluate('setLanguage("en")');assert dialog.locator('#fuel-food-name').input_value()=='Ulagret Frokost'
                assert 'Food name' in dialog.text_content() and 'Grams per portion' not in dialog.text_content()
                answers.append(True);page.keyboard.press('Escape');assert not dialog.is_visible()
                nav('Settings');assert page.get_by_role('heading',name='My goals',exact=True).count()==0
                with page.expect_download() as downloaded:page.get_by_role('button',name='↓ Export all data (.json)',exact=True).click()
                payload=Path(downloaded.value.path()).read_bytes();parsed=json.loads(payload)
                assert parsed['version']==1 and all(k in parsed for k in ['nutritionFoods','nutritionMeals','nutritionFavoriteMeals','nutritionTargets'])
                assert parsed['logs']==logs and parsed['draftsV4']==drafts
                raw=page.evaluate('localStorage.getItem(KEY)');bad=json.loads(payload);bad['nutritionMeals'][0]['items'][0]['foodId']='missing'
                page.locator('#importFile').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps(bad).encode()})
                page.wait_for_function('!importBusy');assert page.evaluate('localStorage.getItem(KEY)')==raw
                page.locator('#importFile').set_input_files({'name':'old.json','mimeType':'application/json','buffer':json.dumps(old_backup).encode()})
                page.wait_for_function("document.getElementById('toast').textContent==='Data imported'")
                assert page.evaluate('data.nutritionFoods') is None
                page.locator('#importFile').set_input_files({'name':'fuel.json','mimeType':'application/json','buffer':payload})
                page.wait_for_function("!importBusy&&document.getElementById('toast').textContent==='Data imported'")
                page.reload();page.wait_for_function('typeof renderFuel==="function"')
                assert page.evaluate('data.nutritionMeals')==parsed['nutritionMeals'] and page.evaluate('logDrafts')==drafts
                nav('Nutrition');fits();
                if width in [393,1280]:page.screenshot(path=f'/tmp/m12-fuel-{width}.png',full_page=False)
                assert page.locator('#page-nutrition img,#page-nutrition script').count()==0
                nav('Progress');assert page.locator('#weightChart svg circle').count()==2
                assert not errors,errors
                assert page.locator('[id]').evaluate_all('(nodes)=>{const ids=nodes.map(n=>n.id);return ids.length===new Set(ids).size}'), 'duplicate DOM IDs'
                print(f'PASS {width}x{height}: offline foods/portions/macros, atomic save/delete retry, frozen history/favorites, copies, mixed legacy sums/weight, targets, moved archive/drafts, NB/EN, old/new JSON and restart; no JS errors or horizontal scrolling',flush=True)
                context.close()
            browser.close()
    finally:server.shutdown()
if __name__=='__main__':main()
