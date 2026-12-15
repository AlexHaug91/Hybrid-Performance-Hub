# Milestone 16 – HYROX Race Mode (implementation candidate)

Base: published M15 main `a586ab88a9bd6aecf5fcecc69a224a4c74730ab4`.
Branch: `feature/hyrox-race-mode-m16`. Current resource release: `race-20261215-4`.
Visible app version, root JSON version 1 and existing storage keys remain unchanged.

## Scope
- Race dashboard from Overview and Progress; independent dated plans, four HYROX Singles 2026/27 divisions (Women Open, Men Open, Women Pro, Men Pro), eight 1 km runs interleaved with eight stations, official station quantities and load basis.
- A/B/C alternatives with individually editable run/station time goals and Roxzone budget; calculated aggregate vs goal, planned average pace and latest same-division race.
- Race-day start time, countdown, saved equipment checklist and editable warm-up, nutrition and review notes.
- Full, half (same division loads; half quantity), and custom training simulations. Explicit start creates a standalone program-only workout template and resumes via normal log/draft flow. No recurring weekly workout is introduced.
- Existing HYROX Live timing, next exercise and timestamp-based background reconciliation are reused. The race panel shows goal, time budget, measured checkpoint difference and projected finish conditional on the remaining planned targets. Projection becomes unknown for skips, nonconsecutive completion, changed workout or early review, rather than inventing times.
- Official race results entered manually (not live on the race floor); separate from training logs/Analytics, including optional actual splits, Roxzone, penalty and official total. Unknown values stay null. Comparison is restricted to matched divisions; full comparable simulations can be compared against the latest race in the same class. Half/custom results compare against their own plan only.
- Additive optional `raceMode.version=1` data with validation and snapshots. Existing training/draft data remains unchanged by editing race goals. PWA update blocked while Race edits are unsaved. Failed saves retain input. Old backups without Race remain valid.

## Original implementation checks
- Node: 1,254 tests passed (25 new tests). Includes official quantities, independent strategies, unknown results and penalty, comparison, simulations, projection, UI controller/storage error, existing Live logging, schema and M15 PWA cache compatibility.
- `git diff --check`: passed.
- New `tests/browser-race-mode.py`: Python syntax verified. Attempted Chromium launch failed because `/usr/lib/chromium/chromium` is missing; neither new nor full browser suite is verified in this environment. Complete it in Codex/Codespace before approval.
- Codex Cloud CLI returned HTTP 401; local Codex CLI could not write due to sandbox restrictions; implementation performed in the available coding workspace instead.

## Next quality gate (before PR or publish)
1. In a clean checkout run `node --test tests/*.test.cjs` and every executable `tests/browser-*.py` (20 existing scripts + new Race script). Browser scripts should run from a clone named Hybrid-Performance-Hub; new script can use any folder.
2. On desktop and iPhone Safari / installed PWA: create two plans, change division; verify eight runs/stations, quantities and load basis. Exercise A/B/C independent edits and aggregate times; validate invalid time/date, save/cancel, equipment checklist and reload.
3. Enter complete and partial official results; check penalty and discrepancy, same-division comparison, missing values and no extra training record.
4. Start full, half and custom simulation (include/exclude/change quantities), check correct next part, target and actual separation, current checkpoint/projection, explicit transition, skips and review, pause/lock/background/resume, partial save and resume with unchanged log ID. Check log/Analytics counts once. Confirm no repeating weekly session is introduced.
5. Check full simulation vs same-division race; half/custom or unmatched actual quantities must not imply a like-for-like comparison.
6. Verify Norwegian/English, narrow screens (320, 375, 393 px), desktop, offline loading, old export/import and new JSON roundtrip, simulated storage failure, and retention of existing data/drafts. Existing PWA updates should retain the complete M15 cache until the new shell is ready.

## Limitations
- Training simulation only; a phone must not be used on the official HYROX race floor. Actual official results are entered after the event. Scope is Singles only, not Doubles/Relay/Adaptive.
- iOS may suspend JavaScript and audio; elapsed time is reconstructed on return, but locked-screen audio/native continuous execution cannot be guaranteed in the current PWA. No GPS, Garmin, online official results import, cloud synchronization or native app in this milestone.
- Race form edits are held in memory until explicit save (navigation and PWA-update guards); standard Live draft persistence is reused for simulations. No auto-confirmation of actual quantities. Race result is separate from the training-log reset action.
- Official rulebook reference: HYROX Singles 2026/27 rulebook (division presets). Verify current rules against the event before competing.

## Stabilization review – candidate 2 (2026-12-11)
Reviewed candidate `55a9b0e1610a5423cc4016ecfc1096b3572d1cb6`.
Resource release: `race-20261211-2`.

| Finding | Fix |
| --- | --- |
| M16-001 (medium): partial Live measurement could be shown as full simulation time difference, even with manually confirmed splits | Keep measured session time visible; compare full times and Roxzone only when all actual splits have consistent complete Live measurement. Split comparisons remain available. |
| M16-002 (medium): manually completed parts before starting Live could make the projection too optimistic | Suppress checkpoint and projection when completed prefix lacks positive measured times; ensure those measurements fit elapsed and transition time. |
| M16-003 (medium): imported simulation could reference missing or unrelated recurring template | Validate linked existing program-only workout; archived and edited templates remain supported. |
| M16-004 (test defect): browser cache assertion still expected 10 resources | Derive the exact precache count from the resource list, excluding the service worker itself. |

Resume uses the newest saved simulation draft; same-session memory-only values are not unnecessarily reloaded. Controller integration now verifies that resuming a partial simulation and saving again retains the original log ID, and the cache test checks preservation of the prior Race release.

- Final Node suite: 1,259/1,259 passed, including 5 additional regression tests and an extended controller integration test.
- All 21 browser test scripts parse successfully; browser execution remains blocked by the absent Chromium binary. No browser pass claimed.
- Codex Cloud continues to return HTTP 401; local read-only Codex review also failed to create a sandbox thread (read-only filesystem / bwrap permission restriction). This stabilization review used the available coding workspace, not independent Codex review.
- `git diff --check` passed. No PR, merge or publication. Independent browser review and physical PC/iPhone tests remain release gates.

## Uavhengig avsluttende teknisk kvalitetssikring

Utgangspunkt: `feature/hyrox-race-mode-m16`, commit `a0cc26acf7a76c78cd7c8883fc130a5d8a86c84a`. Før rettinger bestod **1259/1259 Node-tester og alle 21/21 nettlesertestskript** i dette miljøet. Den tidligere manglende Chromium-kjøringen er dermed gjennomført uavhengig av implementasjonsgjennomgangen. Testene for M16-001–004 er beholdt.

| Funn | Alvorlighet | Bekreftet feil og retting |
| --- | --- | --- |
| M16-005 | Middels | En bekreftet arbeidsdel med kortere/ukjent distanse, færre reps eller annen vekt kunne gi et misvisende sluttidsestimat og checkpoint som om hele planmengden var gjennomført. En registrert 100-metersdel av et 1000-metersmål kunne vises som foran skjema. Live-estimat og checkpoint krever nå at faktiske mengder i den bekreftede delen av økten samsvarer med simuleringsplanen. Tilsvarende sammenligning av lagret sluttid mot egen plan undertrykkes ved mengdeavvik, mens faktisk målt tid og alle registrerte verdier beholdes. |
| M16-006 | Middels | Live gjenkjente endringer i distanse, reps og kg, men ikke endring fra vekt per hånd til totalvekt. Et endret konkurranseoppsett kunne dermed fortsatt få Race-estimat. Vektgrunnlag inngår nå i kontrollen av at øktsnapshotet fortsatt svarer til simuleringsplanen. |

### Rettede beregninger og regresjonsdekning

- 13 nye Node-tester dekker full/halv/egendefinert simulering, manglende/ufullstendige mengder, for kort/lang distanse, last- og repetisjonsavvik, siste checkpoint, km/m-konvertering, desimalkomma og endret vektgrunnlag.
- Målt treningstid, delresultater og antall bekreftede deler er fortsatt tilgjengelig ved mengdeavvik. Ingen faktisk verdi eller historisk registrering omskrives for å passe målet. Ukjent sammenlignbarhet vises som «–».
- Den positive M16-002-testen er utstyrt med eksplisitt registrert løpsmengde; de opprinnelige kravene om at manglende eller null målt tid gir ukjent prognose er beholdt. Ingen tidligere tester eller krav er fjernet.
- `browser-race-mode.py` beholder alle tidligere scenarioer og legger til kvotefeil/retry, ugyldig tid, vern ved navigasjon og PWA-oppdatering, uavhengige A/B/C-planer, egendefinerte mengder/avkryssinger og avbrutt simulering uten lagring.
- Nye Live-scenarioer kontrollerer målt bakgrunnstid, mengdeavvik, retting av faktiske verdier, endret og gjenopprettet vektgrunnlag, delvis lagring og gjenåpning med samme logg-ID. Konkurranseresultater og treningslogger forblir separate; simuleringen legges ikke til som fast ukeøkt.
- Gyldig JSON eksporteres og importeres i nettleseren, gammel sikkerhetskopi uten Race-felt valideres, og samme planer/resultater/logger gjenåpnes etter ekte offline-omlasting under appens undermappe. Den eksisterende importpakken tester også eldre sikkerhetskopier.
- Norsk/engelsk, HTML-lignende egendefinert tekst og skjermbredder 320/375/393/1280 px er inkludert. Native transportavbrudd ved testomlasting håndteres i testserveren; JavaScript-feil fra appen kontrolleres fortsatt eksplisitt.

Ressursversjonen er koordinert til `race-20261211-3` i HTML, PWA-script og service worker. Synlig appversjon, JSON-format, lagringsnøkler, løpsplaner og treningshistorikk endres ikke av rettingene. Beregningsendringene finnes bare i den lesende Race-projeksjonen.

### Endelige testresultater etter retting

- **1272/1272 Node-tester bestod**, 0 feil og 0 hoppet over. Alle 1259 tidligere tester er beholdt; 13 nye regresjonstester er lagt til. Race-beregningstesten har **39/39 bestått**.
- **21/21 nettlesertestskript bestod** i en full ny kjøring etter rettingene. Alle tidligere nettleserscenarioer er beholdt.
- Den utvidede Race-testen bestod ved **320, 375, 393 og 1280 px**, uten app-JavaScript-feil eller horisontal siderulling, inkludert norsk/engelsk, lagringsfeil/retry, uferdig tid, A/B/C, egendefinerte simuleringsvalg, Live, samme historikk-ID, JSON-rundtur og offline.
- I tillegg bestod 36 separate A/B/C-kontroller av full, halv og egendefinert simuleringsprognose. Målt tid + gjenværende arbeidsmål + gjenværende overgangsbudsjett ga forventet resultat, og datagrunnlaget var identisk før/etter beregningen. Disse kontrollene kommer utenom antallet vedlikeholdte Node-tester.
- Hele pakken omfatter eksisterende øktbyggere, HYROX, distanseintervaller, Live Workout 2.0, historikk, kladder, Analytics, uke-/flerukersplanlegging, bibliotek, Fuel, Smart Program Builder og offline/PWA.
- `git diff --check` bestod. De testede appressursene er kontrollert uendret etter fullkjøringen. HTML/PWA/service-worker-diffene inneholder bare koordinert ressursversjon, `race-20261211-3`.
- Ingen kritiske gjenstående funn i de testede scenarioene. Anbefaling: klar for målrettet manuell PC-/iPhone-testing før videre godkjenning.
- Endringene ligger lokalt på samme feature-branch med utgangspunkt i `a0cc26a`. Ingen commit, push, PR, merge eller publisering er utført i denne runden. `main` er ikke endret.

Alle nettleserskript som bestod:

- `tests/browser-advanced-interval-builder.py`
- `tests/browser-available-training-days.py`
- `tests/browser-drafts-distance.py`
- `tests/browser-exercise-library.py`
- `tests/browser-free-workout-builder.py`
- `tests/browser-fuel.py`
- `tests/browser-history.py`
- `tests/browser-hyrox-exercise-picker.py`
- `tests/browser-hyrox-round-builder.py`
- `tests/browser-import.py`
- `tests/browser-live-workout.py`
- `tests/browser-logging-cards-shortened.py`
- `tests/browser-multiweek-programs.py`
- `tests/browser-offline-pwa.py`
- `tests/browser-performance-analytics.py`
- `tests/browser-personal-smart-program.py`
- `tests/browser-premium-ux.py`
- `tests/browser-race-mode.py`
- `tests/browser-week-planning.py`
- `tests/browser-workout-cards.py`
- `tests/browser-workout-management.py`

### Målrettet manuell etterkontroll

- [ ] Full/halv/egendefinert simulering: bekreft for kort distanse eller annen belastning. Sluttidsestimat og checkpoint skal være ukjent, mens mål og faktisk målt tid beholdes.
- [ ] Rett faktisk mengde til planmengden. Estimat skal bli tilgjengelig igjen når resten av grunnlaget er gyldig.
- [ ] Kontroller vekt per hånd/totalvekt og at en endret økt ikke fremstår som direkte sammenlignbar med den opprinnelige planen.
- [ ] Opprett/rediger planer og resultater, prøv ugyldige og uferdige felt, avbryt og simuler lagringsfeil. Eksisterende data og ulagrede felt skal bestå.
- [ ] Gjenta Live-bakgrunn/låst skjerm, offline og JSON-gjenoppretting i Safari og installert PWA på fysisk iPhone.

Begrensninger: Chromium-kjøring og simulerte synlighet-/klokkehendelser verifiserer ikke faktisk iOS-bakgrunnskjøring eller lyd under låst skjerm. Prognosen er målt tid pluss gjenværende mål og overgangsbudsjett, ikke en fysiologisk prestasjonsmodell. Gjeldende arrangementsregler må fortsatt kontrolleres mot regelboken. Ingen PR, merge eller publisering inngår i denne kvalitetssikringen.

## Manuell etterkontroll – visuelle rettinger (2026-12-15)

Grunnlag: `b9aac0e4934448aa5b28495b0a711460b158f927`, tidligere 1 272/1 272 Node og 21/21 nettleserskript. Alex har rapportert 48/48 beståtte manuelle kontrollpunkter i 16A–16E på denne versjonen, inkludert fysisk iPhone (bakgrunn, skjermlås og installert PWA). 16F pågår.

- M16-007: Full, Half og egendefinert simuleringsvisning merker løping og stasjon separat i hver runde, med egne distanse-/mengde- og tidsfelt. Dette endrer bare presentasjon, ikke plan eller målinger.
- M16-008: iOS-skjermbilde viste overlapp mellom starttidsfelt og klassevalg, samt datofelt utenfor kortet. Konkurranseplanens metadata plasseres i én kolonne på mobil (til og med 640 px); dato/tid og valg begrenses til tilgjengelig bredde, med native felt fortsatt tilgjengelige og mørk fargepalett. Desktop beholder to kolonner. Ingen endring i datamodell eller validering.
- Ressursversjon koordinert til `race-20261215-4`. Én ny Node-baserte UI-regresjon for metadata og alle tre simuleringsformater (inkludert uendret lagring ved avbrutt simulering). Hele Node-pakken: 1 273/1 273 bestått. `git diff --check` bestått.
- Utvidet eksisterende nettlesertest for individuelle feltgrenser, overlapp, tomt/utfylt dato/tid og egne løps-/stasjonsfelt på 320, 375, 393, 402, 430 og 1280 px. Alle 21 Python-skript kan parses. Forsøk på faktisk Chromium-kjøring i dette miljøet feilet ved oppstart da nettleserbinæren manglet; ingen ny nettleserbestått-status påstås.
- Før publisering: bekreft fysisk iPhone-layout (dato, starttid og klasse), separat løp/stasjon, og kjør nettleserpakken på ny kandidat. Ingen PR, merge eller publisering.
