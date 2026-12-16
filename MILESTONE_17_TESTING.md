# Milestone 17 – Performance Insights 2.0

Implementation candidate, based on published M16 main `de5d94a8ce07d0a3d3d6975aa292d34f89af8975`.
Feature branch: `feature/performance-insights-v2-m17`. Current PWA release: `insights-20261215-2`.

## Scope and data rules
- Expand Progress with a summary, running, strength, HYROX, personal records and goals. Keep previous period filters (7/30/90/365 days) and existing analytics.
- Weekly trends and session distribution derive from saved completed sessions, deduplicated by log ID. Week buckets use calendar Mondays, with partial weeks marked. Missing measurements are unknown instead of zero.
- Session-RPE load requires both recorded duration and RPE. Display measurement coverage and distinguish unknown values; this is not a physiological recovery score.
- Personal records use all saved history through today, not the chosen period. Use actual confirmed values, exact measured 1/5/10 km distances, exercise identity and weight units, comparable station quantities/load basis, and matching race division/rulebook. Ties are not new records; estimated 1RM is labeled and limited to 1–10 reps.
- Explicitly recorded zero-rep attempts do not set load records or achieve record-based strength goals. The original attempt/load remains in history and raw analytics. Legacy unknown repetitions are not treated as zero.
- Goals for measured running times, exercise weight, HYROX race time and completed sessions in the current calendar week. Optional `performanceGoals.version=1` data is additive. Validate imports and explicit saves; retain the editor on storage failure, and guard navigation and PWA reload while editing. No training records are written by this view.
- Focus suggestions are deterministic, use recorded data only, and distinguish low coverage from actual comparable time trends. No medical/recovery diagnosis, forecast, or implied causal finding.
- HYROX comparison reuses race-mode snapshots and comparison rules. Full simulations require matching actual amounts and measured times; half/custom or unmatched simulations do not imply comparable official results. Official results stay separate from training logs.
- Norwegian and English, responsive layouts, offline shell, previous storage keys, visible app version and root JSON version 1 retained.

## Original implementation checks (implementation candidate, 2026-12-15)
- `node --test tests/*.test.cjs`: **1,299 / 1,299 passed**, none skipped or failed (25 new Insights tests and 1 new PWA regression).
- `git diff --check`: passed.
- All 22 `tests/browser-*.py` scripts parsed successfully. New `browser-performance-insights.py` covers 320/375/393/430/1280 px, goals and storage failure, reload, language, offline, HYROX, backup and unchanged source data.
- Browser execution was attempted but blocked by missing Chromium executable at `/usr/lib/chromium/chromium`. **No browser pass is claimed.** Run the entire browser suite in a properly provisioned Codex environment before manual approval.
- Standalone Codex Cloud CLI returned authentication HTTP 401; implementation was performed in the available coding workspace instead. Separate Codex quality review is pending.

## Next quality gate
Run the entire Node and Chromium suite on the exact candidate commit. Independently review calculations, boundaries and UI/data integrity; fix and regression-test confirmed defects. Then conduct targeted manual checks (desktop, iPhone Safari and installed PWA):
1. **17A – Overview:** periods, weekly trends, sRPE coverage, classification and honest empty-state handling. Compare to known training log quantities.
2. **17B – Running/strength:** exact distance, weight units, historical records, ties, improvement, no result from skipped/planned/unconfirmed data.
3. **17C – HYROX:** same-class official result and full comparable simulation, unknown splits, no comparisons for half/custom/changed amounts.
4. **17D – Goals:** create/edit/delete all four types, progress, weekly reset by calendar week, invalid inputs, reload and persistence; training history unchanged.
5. **17E – Mobile:** narrow widths, no clipping/overflow; switch language; confirm readable charts and accessible controls; inspect offline reload.
6. **17F – Data integrity / regression:** existing logs, drafts, Live and Race preserved; old/new JSON round trips; failed storage retains unsaved goal inputs; PWA update blocked while editing and previous complete M16 cache retained until new resources ready.

Manual checks are pending. No new PR, merge or deployment is approved at this stage.

## Uavhengig teknisk kvalitetssikring

Utgangspunkt: `feature/performance-insights-v2-m17`, commit `3cf333481abdcdb02fb4d1b3e367f9ae2db9b518`. Før rettinger bestod 1299/1299 Node-tester. Hele Chromium-pakken ble kjørt: 21/22 skript bestod; det nye Insights-skriptet stoppet på en feil i testverktøyets JavaScript-kall før lagringsfeiltesten kunne utføres.

| Funn | Alvorlighet | Bekreftet feil og retting |
| --- | --- | --- |
| M17-001 | Middels | Et bekreftet sett med 200 kg og 0 repetisjoner kunne overta en tidligere 80 kg-rekord og oppfylle et 100 kg-mål. Et eksplisitt registrert forsøk med null repetisjoner inngår nå ikke i belastningsrekorder eller mål som bruker disse rekordene. Forsøket beholdes uendret i treningshistorikk og rå analyser. Vellykkede enkeltrepetisjoner og eldre logger med ukjent repetisjonsantall støttes fortsatt. |
| M17-002 | Testfeil | `page.evaluate` returnerte funksjonen som skulle blokkere/gjenopprette `Storage.setItem`. Playwright forsøkte å kalle den uten riktig Storage-mottaker og stoppet med «Illegal invocation». Kallene er nå omsluttet av funksjoner uten slik returverdi. Alle opprinnelige krav til lagringsfeil, bevarte felt og retry er beholdt og faktisk kjørt. Dette var ikke en feil i appens lagringsfunksjon. |
| M17-003 | Lav | Ugyldige mål i en JSON-sikkerhetskopi ga den engelske meldingen «Invalid performance goal» også på norsk. Importgrensen bruker nå den eksisterende oversatte valideringsmeldingen med feltet `performanceGoals`. Valideringskrav og datastruktur er uendret. Nettleserregresjonen feilet med den opprinnelige meldingen før rettingen og består etterpå. |
| M17-004 | Lav | Visuell kontroll viste at «94 %» kunne brytes over tre linjer ved et langt målnavn på 320 px. Målnavnet får nå brytes innenfor sin tilgjengelige bredde, mens prosent/status beholder én linje. En reell layouttest kontrollerer høyde og plassering av både prosent og oppnådd-status på norsk/engelsk ved alle fem testbredder. Testen gjenskapte feilen før CSS-rettingen. |

### Regresjoner og dataintegritet

- Seks nye Node-tester dekker kg, kg per hånd og kg inkludert slede, bare mislykkede forsøk, ukjent kontra null reps, gyldige enkeltrepetisjoner og ny beregning etter sletting, retting eller endring til pågående logg.
- Det opprinnelige nettleserscenarioet er beholdt. I tillegg opprettes alle fire måltyper gjennom UI, med kontroll av faktisk målstatus for løping, belastning, kalenderuke og offisiell HYROX-tid. Null-rep-forsøket blir verken PR eller et oppnådd belastningsmål.
- Uferdig målverdi og egendefinert tekst beholdes ved språkbytte og periodebytte, avvist navigasjon, blokkert JSON-import og lagringsfeil. Ugyldig verdi avvises uten at lagrede mål endres; nytt lagringsforsøk beholder mål-ID og treningstall.
- Reell JSON-eksport/import og offline-gjenåpning kontrollerer at mål, treningslogger, maler, Race-data og kladder bevares. Gamle sikkerhetskopier uten `performanceGoals` er fortsatt gyldige; den eksisterende importpakken tester også reell import av eldre data.
- Import av en sikkerhetskopi med ugyldig måltall avvises på både norsk og engelsk. Testen sammenligner lagrede hoveddata, kladder, gjenopprettingskopi og importjournal før/etter, og kontrollerer at verken mål eller treningsdata i minnet endres.
- PC og 320/375/393/430 px kontrolleres på norsk/engelsk, uten app-JavaScript-feil eller horisontal siderulling. HTML-lignende egendefinert tekst vises som tekst.
- Skjermbilder ble i tillegg inspisert ved 320 og 393 px. Lange målnavn skal brytes uten å presse prosent/status over flere linjer; dette kontrolleres nå eksplisitt og ikke bare med sidens totale rullebredde.
- Beregningsrettingen ligger i den lesende rekordprojeksjonen. Ingen migrering, endring av treningslogger, root JSON-versjon, localStorage-nøkler eller synlig appversjon er innført. PWA-ressursversjonen er koordinert til `insights-20261215-2` i HTML, PWA-script og service worker.

### Målrettet manuell etterkontroll

1. Registrer et fullført sett med høy vekt og null repetisjoner. Forsøket skal være synlig i historikken, men skal ikke overta en vellykket belastningsrekord eller oppfylle et belastningsmål.
2. Rett forsøket til én faktisk repetisjon; kontrollér ny rekord/målstatus. Slett eller endre loggen til pågående og kontrollér at beregningen følger de gjenværende fullførte loggene.
3. Opprett/rediger løps-, belastnings-, uke- og HYROX-mål. Prøv uferdig tid/tall, språkbytte, avbrutt navigasjon og lagringsfeil/retry uten tap av skjematekst eller treningstall.
4. Test mål og rekorder etter JSON-gjenoppretting og offline-omlasting i Safari og installert PWA på fysisk iPhone.
5. Bruk lange målnavn og både prosent/«Oppnådd» på smal skjerm. Status skal være leselig på én linje. Prøv en ugyldig målsikkerhetskopi på norsk/engelsk og kontrollér språk og uendrede eksisterende data.

Begrensninger: Automatiserte nettleserkontroller bruker Chromium og erstatter ikke fysisk Safari/iPhone-akseptanse. Målstatus er en beregning fra lagrede data, og prosent er ikke en sannsynlighet. Estimert 1RM er fortsatt en modell; sRPE er registrert varighet × RPE, ikke en medisinsk eller fysiologisk restitusjonsdiagnose.


## Avsluttende testresultater etter rettingene

Utgangspunktet er fortsatt commit `3cf333481abdcdb02fb4d1b3e367f9ae2db9b518`, med lokale rettinger M17-001–M17-004 på samme feature-branch.

- Hele Node-pakken: **1305/1305 bestått**, 0 feil, 0 hoppet over. Kommando: `node --test tests/*.test.cjs`. Dette inkluderer alle 1299 opprinnelige tester og seks nye regresjonstester.
- Hele Chromium-pakken: **22/22 skript bestått**, med systemets Chromium og Python Playwright. Alle eksisterende testskript er beholdt; det nye Insights-skriptet er utvidet. Ingen tidligere testkrav er fjernet eller svekket.
- M17-scenarioene er kjørt ved **320, 375, 393, 430 og 1280 px**, med norsk/engelsk, alle fire måltypene, feil/retry ved lagring, avvist/gyldig import, JSON-eksport, offline-gjenåpning og uendrede treningsdata. Lange målnavn, prosent og status kontrolleres med faktiske elementmål.
- Beregningskontrollen omfatter perioder, kalenderuker, sRPE, vektet tempo, eksakte løpsdistanser, enheter, rekorder, uavgjorte resultater, ukjente verdier, mål og sammenlignbare HYROX-data. Ekstra kontroll med omordnet historikk ga samme tall/progresjon uten mutasjon av kildedata.
- Eksisterende logger, historikkredigering, separate økter samme dag, kladder, Live, Race, ukeplanlegging, byggere og gamle/nye JSON-sikkerhetskopier dekkes også av den samlede regresjonspakken.
- PWA-pakken består reell offline-navigasjon, logging, kladd, historikk, språk og JSON under `/Hybrid-Performance-Hub/`, oppdateringsvern og bevaring av tidligere komplett cache. Ressursversjonen er `insights-20261215-2`; synlig appversjon er fortsatt 4.1.0.
- SHA-256 av applikasjonsressursene ble sammenlignet før/etter hele den siste Chromium-kjøringen og ved ferdigstilling. Koden var uendret under kjøringen. Etterpå er bare denne testdokumentasjonen oppdatert.
- `git diff --check`: bestått.

| Chromium-skript | Resultat |
| --- | --- |
| `browser-advanced-interval-builder.py` | Bestått |
| `browser-available-training-days.py` | Bestått |
| `browser-drafts-distance.py` | Bestått |
| `browser-exercise-library.py` | Bestått |
| `browser-free-workout-builder.py` | Bestått |
| `browser-fuel.py` | Bestått |
| `browser-history.py` | Bestått |
| `browser-hyrox-exercise-picker.py` | Bestått |
| `browser-hyrox-round-builder.py` | Bestått |
| `browser-import.py` | Bestått |
| `browser-live-workout.py` | Bestått |
| `browser-logging-cards-shortened.py` | Bestått |
| `browser-multiweek-programs.py` | Bestått |
| `browser-offline-pwa.py` | Bestått |
| `browser-performance-analytics.py` | Bestått |
| `browser-performance-insights.py` | Bestått |
| `browser-personal-smart-program.py` | Bestått |
| `browser-premium-ux.py` | Bestått |
| `browser-race-mode.py` | Bestått |
| `browser-week-planning.py` | Bestått |
| `browser-workout-cards.py` | Bestått |
| `browser-workout-management.py` | Bestått |

### Endrede filer og videre godkjenning

Kun disse sju filene er endret: `analytics.js`, `index.html`, `pwa.js`, `sw.js`, `tests/performance-insights.test.cjs`, `tests/browser-performance-insights.py` og `MILESTONE_17_TESTING.md`.

Det er ikke avdekket gjenværende blokkere i de utførte kontrollene. Kandidaten anbefales for målrettet manuell testing på PC og fysisk iPhone/Safari, inkludert installert PWA, før publiseringsgodkjenning. Legacy-logger med ukjent repetisjonsantall beholder tidligere støtte for registrert belastning; ukjent blir ikke omskrevet til null. Ingen garanti om datakvaliteten i opprinnelig brukerregistrering gis av beregningene.

Endringene ligger lokalt uten commit eller push. Ingen PR, merge eller publisering er utført. `main` er ikke endret.
