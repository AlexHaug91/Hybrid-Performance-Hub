# Milepæl 14 – Performance Analytics 1.0

## Scope and data rules
- New read-only analytics in Progresjon: Overview, Running, Strength and HYROX.
- 7/30/90/365 calendar days including today, compared with the same number of immediately preceding days. Local calendar date; no UTC-day shift.
- Only saved completed logs (including legacy records without a status). Partial logs, drafts, plans and skipped/unconfirmed entries are excluded. Latest saved log ID wins. No new storage key, schema, migration or change to log saving.
- Duration and RPE use only recorded valid values; coverage is displayed. Missing measurements are shown as a dash; zero completed sessions is a genuine zero.
- Running distance adds actual running segments, including HYROX running (not counted twice). Pace and speed are weighted by actual distance/time from matched entries. Rest segments are excluded. The best exact 1/5/10 km recorded segments require actual distance and time, distance-based entry or HYROX actual data; not estimated from shorter or timed segments. Legacy distance-only logs do not imply a time.
- Strength: max recorded load, reps and kg × reps volume, plus estimated 1RM (Epley, 1–10 reps; one rep = actual load). Load and reps are evaluated independently; a missing load does not discard recorded reps, and explicit zero reps remain zero. Stable library ID or normalized name + recorded unit separates exercises and load conventions. Per-hand/sled weights are not added to the total kg volume, but are displayed per exercise; legacy aggregate weight has no synthetic reps or estimated 1RM.
- HYROX: station results, best comparison and time trend only within matching recorded distances, reps, load and load basis; loaded stations require a recorded load, not the planned load. Custom and strength stations without standardized comparable metrics are not ranked.
- Charts and date tables show recorded points; prior-period values are separate. Existing weight, weekly session and exercise charts remain available under Other progress. Norwegian/English; no network dependency.
- PWA resource release: analytics-20261210-2; ten shell resources. Complete previous Analytics (ten), Live (nine) and Fuel (seven) releases remain eligible for retention. Visible app version and schema remain unchanged.

## Original implementation verification
Base: main dc1c2504e001475156a049c72c492ba5d8cc4ecb.
- `node --test tests/*.test.cjs`: 1185 passed, 0 failed (30 new tests; 29 analytics, 1 PWA).
- Browser regression script added: `tests/browser-performance-analytics.py` (320/375/393/1280 px, localization, controls, storage and offline).
- Chromium could not launch in the original implementation environment: executable `/usr/lib/chromium/chromium` was absent. That implementation-stage browser run was **not verified**; see the independent QA results below for the subsequent full browser runs.
- Python syntax check of new browser test passed. Existing Node tests unremoved.

## Uavhengig avsluttende kvalitetssikring – 2026-12-10

Utgangspunkt: `feature/performance-analytics-v1-m14`, commit `a0f7b0e559e5e75a687c27551a583ed0471435ec`. Før rettinger bestod 1185/1185 Node-tester og alle 20/20 Chromium-skript. Kodegjennomgang og nye tester avdekket likevel følgende beregningsfeil:

| Funn | Alvorlighet | Bekreftet feil og retting |
| --- | --- | --- |
| M14-001 | Middels | Registrerte styrkerepetisjoner ble utelatt når belastningen manglet. Eksplisitt null repetisjoner ble vist som manglende data. Belastning og repetisjoner behandles nå uavhengig; volum krever begge verdier, og 1RM krever positiv belastning og 1–10 repetisjoner. |
| M14-002 | Middels | Burpee Broad Jumps og Sandbag Lunges med faktisk repetisjonsantall/tid, men uten distanse, ble ikke sammenlignet. Begge registreringsmåter støttes nå, med separate grupper for forskjellig distanse, reps, vekt og vektgrunnlag. Lunges krever fortsatt faktisk registrert belastning for sammenligning. |
| M14-003 | Middels | En ro-/HYROX-stasjon med navn «Running» kunne telle med i løpedistanse og løpeanalyse. Lagret stasjonstype og bibliotekkobling har nå forrang fremfor brukerens visningsnavn. Eldre navnebasert løpegjenkjenning uten slik metadata er beholdt. |
| M14-004 | Middels | Eldre strukturerte logger uten valgfritt `kind`-felt kunne åpnes i historikken, men bli utelatt fra styrke-/intervallanalysen. Den samme tolkningen av lagret type og enhet som i historikkredigeringen brukes nå i analyseprojeksjonen. Ingen migrering eller endring av lagrede logger. |

Alle rettingene gjelder den lesende analyseprojeksjonen. Øktlagring, historikk, maler, kladder, localStorage-nøkler, JSON-format og synlig appversjon er uendret. Ingen produksjonsdata brukes i nettlesertestene.

### Utvidet regresjonsdekning

- 18 nye beregningstester gjenskaper M14-001–004. Manglende/eksplisitt null belastning eller reps, separate HYROX-sammenligningsgrupper, ikke-løpende stasjoner med misvisende navn, ekte løping med egne navn og eldre logger uten `kind` er dekket.
- Én ny PWA-test kontrollerer at en komplett tidligere Analytics-cache med ti ressurser beholdes ved aktivering av den nye ressursversjonen.
- `browser-performance-analytics.py` beholder alle tidligere scenarioer og legger til gyldige JSON-testdata uten `kind`/status, alle fire perioder, faktiske tall og manglende verdier, repsbaserte stasjoner, ukjørbar HTML-lignende tekst, eksakt uendret datamodell/hovedlagring/kladder under analysebruk, ekte JSON-eksport/import og offline-omlasting.
- Nettlesertesten bruker nå den faktiske `/Hybrid-Performance-Hub/`-undermappen og kontrollerer at service worker er innenfor dette området. PC og 320/375/393 px testes i Chromium; dette er ikke en fysisk Safari/iPhone-test.

### Endelige testresultater etter siste retting

- **1204/1204 Node-tester bestod**, 0 feil, 0 hoppet over. Alle 1185 tidligere tester er beholdt; 18 nye beregningstester og én ny PWA-test er lagt til.
- **20/20 Chromium-testskript bestod** i en full ny kjøring etter rettingene. Alle tidligere nettleserscenarioer er beholdt.
- Den utvidede analysetesten bestod ved **320, 375, 393 og 1280 px**, uten app-JavaScript-feil eller horisontal siderulling, på norsk og engelsk og etter ekte offline-omlasting.
- Eksisterende øktbyggere, HYROX, øktkort, treningslogging/Live, kladder, historikk, uke-/flerukersplaner, bibliotek, Fuel, Smart Program Builder, import/gjenoppretting og PWA ble kjørt i samme fullpakke.
- `git diff --check` bestod. De testede appressursene er kontrollert uendret etter fullkjøringen. HTML/PWA/service-worker-diffene inneholder bare koordinert ressursversjon, `analytics-20261210-2`.
- Ingen kritiske gjenstående funn i de testede scenarioene. Anbefaling: klar for målrettet manuell testing på PC og fysisk iPhone før videre godkjenning. Ingen PR, merge eller publisering er utført.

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
- `tests/browser-week-planning.py`
- `tests/browser-workout-cards.py`
- `tests/browser-workout-management.py`

### Kjente begrensninger og videre godkjenning

- Eldre logger uten bibliotekkobling eller stasjonsmetadata må fortsatt gjenkjennes fra støttede øvelsesnavn og lagrede enheter. Et vilkårlig egendefinert navn kan ikke alltid klassifiseres sikkert som løping; ingen brukerdata omskrives for å gjette dette.
- Manglende historiske målinger rekonstrueres ikke fra dagens mal eller plan. Estimert 1RM er fortsatt en beregnet modell, ikke målt maksstyrke.
- Analysefane og valgt periode huskes i den åpne siden, men tilbakestilles etter omlasting. Ingen ny lagringsnøkkel er innført.
- Fysisk iPhone-testing er etterfølgende rapportert bestått av Alex (se manuell akseptanse nedenfor). En separat installert PWA-test er ikke særskilt dokumentert i denne runden; offline-omlasting inngår i den godkjente sjekklisten.

## Browser verification
In an isolated development copy with Python Playwright and Chromium installed:
```sh
node --test tests/*.test.cjs
for f in tests/browser-*.py; do python "$f" || exit 1; done
```
The repository's browser scripts expect `/usr/bin/chromium`.

## Combined physical iPhone checklist (after browser suite passes)
Use feature branch test URL, not production. Export an optional backup before testing, and use temporary test sessions if needed.
1. Progresjon opens on the analytics overview without errors.
2. All four analytics categories selectable.
3. Each of the four date periods selectable.
4. Current and previous period dates do not overlap.
5. Saved completed sessions included; ongoing sessions excluded.
6. Missing RPE and duration not displayed as zero; coverage counts correct.
7. Running distance matches confirmed saved results, not planned/skipped segments.
8. Pace/speed use only matching actual distance and elapsed time.
9. Exact 5 km timed distance result appears as best segment; split shorter segments do not create a 5 km best.
10. Strength: 75 kg × 5 reps = 375 kg volume; estimated 1RM = 87.5 kg.
11. Skipped/unconfirmed sets and missing reps do not add volume.
12. Exercise selection changes chart and separates per-hand/total weight.
13. HYROX: identical stations/distances/load/basis compare correctly; different load or distance not pooled.
14. Existing three progress charts accessible under Other progress.
15. English switch translates analytics labels and preserves data.
16. All tabs, controls and tables fit iPhone viewport without page-wide horizontal scrolling.
17. Offline reload opens analytics and retains saved results.
18. New/edit/delete saved test sessions update analytics without duplicate records; switch back to Log and confirm original data is intact.
19. Record five confirmed strength reps with no load: show five reps, but no invented volume or 1RM. Separately record 75 kg × 0 reps: show zero volume and no estimated 1RM.
20. Compare Sandbag Lunges with 20 reps/20 kg at 60 and 50 seconds: same group, best 50 seconds. A 30-rep result must remain a separate group. Repeat with rep-based Burpee Broad Jumps.
21. Rename a recorded Row station to Running: its distance must not appear in running totals. A genuine running station with a custom name must still count.
22. Import a test copy of old structured logs without `kind` or status. Confirm weight/reps/volume and old interval speed/minutes match history and are not rewritten.
23. Export/import a test backup after using all analytics controls; verify histories and drafts remain unchanged. Reload offline under `/Hybrid-Performance-Hub/` and repeat the calculations.

## Manuell akseptanse og publiseringsvurdering – 2026-12-10

Testet appcommit: `30e4316469317bcfb2b91aaaee49f2ceee74f36b`. PWA-ressursversjon: `analytics-20261210-2`.

Alex bekreftet at test 14A–14F er bestått, alle 23 manuelle kontrollpunkter, etter testing via eksisterende Codespace på iPhone. Ingen avvik rapportert. Resultatet er brukerens akseptanserapport; automatiserte resultater er dokumentert ovenfor.

| Test | Område | Resultat |
| --- | --- | --- |
| 14A | Oversikt og perioder | Bestått (6/6) |
| 14B | Løpsanalyse | Bestått (3/3) |
| 14C | Styrkeanalyse | Bestått (4/4) |
| 14D | HYROX-analyse | Bestått (3/3) |
| 14E | Design, språk og mobilvisning | Bestått (3/3) |
| 14F | Dataintegritet og offline | Bestått (4/4) |

Samlet: 1204/1204 Node-tester, 20/20 Chromium-skript og 23/23 rapporterte manuelle kontrollpunkter. M14-001–004 er lukket etter regresjonstesting. Ingen blokkerende funn rapportert. Kjente begrensninger er beskrevet ovenfor.

Publiseringsvurdering: anbefalt klar for Pull Request. Denne dokumentasjonsoppdateringen endrer ingen appressurser. Ingen PR, merge eller publisering før Alex gir eksplisitt godkjenning. Ikke endre `main` i denne fasen.
