# Milepæl 15 – Live Workout 2.0

Baseline: published M14 main commit `30ce3df4f05f433b1afc3dc7629b7bf240f82f71`. Feature branch only.
PWA resource version: `live-v2-20261210-3`. Existing visible app version, JSON version 1 and storage keys unchanged.

## Scope and behavior

- HYROX Live uses existing structured round plans, including before/after parts, custom stations, sets and planned round rest. It does not create a parallel training log.
- Current station, planned targets, following part, measured station/round/session time and separate transition time. Confirm actual results explicitly; an empty time may use measured time on confirmation. Start next station explicitly after a transition.
- Intervals support time, distance and mixed plans. Time phases advance without confirming results; distance phases require user action. Distance is manually recorded, not GPS-measured.
- Interval/HYROX running clocks use persisted timestamps. On visibility return or draft reopening they reconcile elapsed time, including across timed boundaries, only as far as the next manual distance/station gate. Manual pause excludes subsequent time. Strength mode retains background pause.
- Clock anomalies (backward clock or time beyond 12 hours) pause for explicit review. Failed persistence pauses in memory, with a warning; unpersisted values cannot be guaranteed after forced shutdown.
- No assumption of results, no automatic completion. Explicit review/partial/complete uses existing log IDs and confirmed results. Optional liveTiming metadata is validated on backup import; old versions remain readable.
- PWA limitation: iOS can suspend JavaScript and audio while locked/backgrounded; this is elapsed-wall-time reconciliation, not guaranteed active background execution or exact sound delivery. Robust native timing is a pre-release goal. Race mode is a separate milestone.

## Original implementation validation
Full Node suite: 1220/1220 passed (16 new M15 regressions). Targeted Live suite: 90/90 passed. git diff --check and Python syntax check passed.

Run `node --test tests/*.test.cjs`, `git diff --check`, `python -m py_compile tests/browser-live-workout.py`.
New Node regression cases cover mixed phase catch-up, manual gates, paused time, HYROX transition/rest, actual values, reload, invalid input, storage failure, JSON, languages, review and clock anomalies.
Browser regression scenario added to existing browser-live-workout.py at 320/375/393/1280px.
Chromium execution was blocked in the original implementation environment: /usr/bin/chromium launcher existed but /usr/lib/chromium/chromium was absent (exit 127). That implementation-stage browser run was **not verified**. See the subsequent independent QA below.

## Manual acceptance after browser QA (PC, physical iPhone Safari, installed PWA)

- [ ] 15A: Existing strength Live launches, pause/resume and rest/skip still work; app switch pauses.
- [ ] 15A: Existing workouts/history/Analytics remain unchanged.
- [ ] 15B: Create HYROX with pre/post parts, two rounds, custom station and multi-set station; Live launches from Today, Plan and Log.
- [ ] 15B: Current and next exercise present correct targets, including during a run.
- [ ] 15B: Actual distance, repetitions, weight, time and note remain editable; planned values are never automatically confirmed.
- [ ] 15C: Confirm station; transition time counts separately; start next station manually.
- [ ] 15C: Planned rest counts down; timed navigation does not mark it done.
- [ ] 15C: Round, session and transition counters display appropriate values.
- [ ] 15D: Mixed interval warmup advances to distance without confirming; distance phase waits for action.
- [ ] 15D: Confirm distance and time; timed recovery and next phase function.
- [ ] 15E: Interval app switch and lock for 15–30 seconds; elapsed time reconciles on return.
- [ ] 15E: Cross multiple timed boundaries during lock; no auto-confirmed results; distance gate is preserved.
- [ ] 15E: HYROX lock during run/station and transition; time reconciles in correct phase.
- [ ] 15E: Manual pause before locking excludes background time.
- [ ] 15F: Reload active interval/HYROX session; draft values, position and measured time restored without double counting.
- [ ] 15F: Invalid in-progress values survive reload and prevent confirmation.
- [ ] 15G: Review edits and explicit confirmation; partial save/reopen and complete without duplicate IDs.
- [ ] 15G: Actual results reach existing history and Analytics; optional backup roundtrip preserves timing.
- [ ] 15H: Norwegian/English labels, layouts on phone and desktop, offline reopening, PWA update guard.

No PR, merge or publication without user approval.

## Uavhengig teknisk kvalitetssikring – 2026-12-10

Utgangspunkt: `feature/live-workout-v2-m15`, commit `8a5073a0ef43064889162909fc23ca1b2cdcabdd`. Før nye rettinger bestod **1224/1224 Node-tester og 20/20 nettlesertestskript**. Opprinnelig testdekning for M15-001–003 er beholdt, inkludert validering av annen HYROX-rad i gjennomgang, rundetid med pågående overgang, delvis lagring med samme ID og grensen ved mislykket `pagehide`.

| Funn | Alvorlighet | Bekreftet feil og retting |
| --- | --- | --- |
| M15-004 | Middels | Ved slutten av en tidsstyrt HYROX-hvile kunne innhenting av bakgrunnstid skrive feltkladden vellykket, men feile ved den etterfølgende faseovergangen. Tilbakeføringen brukte en referanse som allerede var endret til overgangsmodus. En hvile på 3 sekunder kunne dermed få 16 sekunder. Den opprinnelige fasegrensen bevares nå separat før transaksjonen; timeren pauses i minnet ved grensen. Gjenopprettet lagring starter ikke timeren automatisk. |
| M15-005 | Middels | En historisk styrkeøkt kunne avvises av Live dersom dagens mal var byttet til intervallmodus, selv om historikken inneholdt riktige styrkedata. Valg av Live-modus bruker nå øvelsesdataene i den aktuelle loggen/kladden. Dagens mal endrer ikke den lagrede øktens type. |

### Regresjonsdekning og dataintegritet

- Nye Node-tester simulerer feil ved første og andre kladdskriving på HYROX-hvilegrensen, riktig tid ved vellykket innhenting, manuell gjenopptakelse og eksplisitt start av neste stasjon. Historiske styrke- og intervallsnapshots kontrolleres etter at dagens mal er endret.
- Nye nettleserscenarioer bruker virkelig `localStorage` med selektiv kvotefeil ved andre skriving. De kontrollerer pause på 3 sekunder og 5 sekunder samlet økttid, riktig neste stasjon, ingen automatisk bekreftelse og bevaring av resultater.
- Uferdig HYROX-tekst eksporteres/importeres som JSON og åpnes igjen etter ekte offline-omlasting. Ugyldig tekst kan ikke bekreftes; korrigerte faktiske verdier (950/850 meter og eksplisitt tid) bevares separat fra plan og målt Live-tid.
- Historisk styrkeøkt åpnes i riktig Live-modus etter malendring og lagres på nytt med samme logg-ID og identiske øvelsesdata.
- Norsk/engelsk, neste-del-forhåndsvisning og skjermbredder 320/375/393/1280 px kontrolleres uten horisontal siderulling eller app-JavaScript-feil.
- Ingen lagringsnøkler, JSON-datastruktur, synlig versjonsmerke eller produksjonsdata endres. PWA-ressursversjonen er koordinert til `live-v2-20261210-3` i HTML, PWA-script og service worker for å unngå en blanding av gamle og nye ressurser.

### Endelige testresultater etter retting

- **1229/1229 Node-tester bestod**, 0 feil og 0 hoppet over. Alle 1224 tidligere tester er beholdt; fem nye regresjonstester er lagt til. Den målrettede Live-pakken har **99/99 bestått**.
- **20/20 nettlesertestskript bestod** i en full ny kjøring etter rettingene. Alle tidligere scenarioer er beholdt; ingen testkrav er svekket.
- Live-scenarioene bestod ved **320, 375, 393 og 1280 px**, inkludert nye feiltilfeller, norsk/engelsk, neste stasjon, faktisk kontra planlagt distanse/tid, JSON-rundtur og ekte offline-omlasting.
- Ingen app-JavaScript-feil eller horisontal siderulling ble observert i de utvidede Live-scenarioene.
- I tillegg ga 18 separate sammenligninger av tids-/distanseintervaller og seks HYROX-sammenligninger samme resultat i forgrunn og ved bakgrunnsinnhenting. Timede grenser, manuelle distansestopp, stasjonstid, overgang, hvile og registrerte felt inngikk. Disse tilleggskontrollene kommer utenom antallet vedlikeholdte Node-tester.
- Tidligere logging, kladder, historikk, Analytics, øktbyggere, HYROX, bibliotek, uke-/flerukersplanlegging, Fuel, Smart Program Builder og offline/PWA bestod i fullpakken.
- `git diff --check` bestod. De testede appressursene er kontrollert uendret etter fullkjøringen. Ressursrelease `live-v2-20261210-3` er lik i HTML, PWA-script og service worker.
- Endringene ligger lokalt på samme feature-branch med utgangspunkt i `8a5073a`. Ingen commit, push, PR, merge eller publisering er utført i denne runden. Anbefaling: klar for målrettet manuell PC-/iPhone-testing; fysisk Safari og installert PWA er fortsatt manuelle akseptansekriterier.

Nettlesertestskript som bestod:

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

### Målrettet manuell etterkontroll

- [ ] HYROX: la en hvile fullføres i bakgrunnen; bekreft at overskytende tid normalt tilhører overgangen, ikke hvilen.
- [ ] Simuler lagringsfeil ved faseovergang: timeren skal bli pauset, riktige felt skal bestå, og gjenopptakelse skal kreve handling.
- [ ] Åpne en historisk styrkeøkt etter malendring; kontroller opprinnelig type, faktiske verdier og samme historikk-ID ved ny lagring.
- [ ] Gjenta bakgrunn/låst skjerm, overgang, distansebekreftelse, uferdig tekst og offline-gjenåpning i Safari og installert PWA på fysisk iPhone.

Begrensninger: Nettlesertestene bruker Chromium og simulerte klokke-/synlighetshendelser. De verifiserer ikke iOS sin faktiske bakgrunnskjøring eller lyd under låst skjerm. Ved tvungen avslutning mens lagring er blokkert kan verdier som bare finnes i minnet ikke garanteres gjenopprettet. Kontrollert veggklokkeinnhenting gir fortsatt ingen GPS-måling eller automatisk bekreftelse av faktiske resultater.

## QA pass on initial M15 commit 64aec6a

- M15-001: Review confirmation validates the selected HYROX row, not just the current row. Invalid repetitions cannot be confirmed.
- M15-002: Round summary includes ongoing transition time when reviewing before starting the next station.
- M15-003: Storage failure during delayed pagehide stops at the known timed-phase boundary rather than crediting excess time to that phase.
- Same-ID partial HYROX reopening and re-saving verified, preserving measured and transition time.
- Codex Cloud authentication returned 401; local Codex failed to initialize (read-only filesystem). This QA is a direct review, not an independent Codex review. Chromium remains unavailable.
- Updated full Node suite: 1224/1224 passed (94/94 Live tests, 20 new M15 regression cases total). Python syntax and git diff --check passed. Browser scenarios also cover mixed time/distance background catch-up, but browser execution is still pending.

## Endelig manuell akseptansetest – 2026-12-10

Testet kode: `3ef45915f6b17bb35e1bba486544a6c269cff190` på `feature/live-workout-v2-m15`; PWA `live-v2-20261210-3`.
Alex har bekreftet alle punktene nedenfor bestått i den samlede manuelle testserien, inkludert fysisk iPhone i Safari og installert PWA, PC og offline. Listen dokumenterer de faktiske 60 rapporterte kontrollpunktene; tidligere sjekklister ovenfor er historiske testplaner. Automatisert QA: 1229/1229 Node, 20/20 nettleserskript, fem feil rettet.

| Test | Bestått | Resultat |
| --- | ---: | --- |
| 15A – Styrketrening | 7/7 | Bestått |
| 15B – HYROX Live Workout | 7/7 | Bestått |
| 15C – Stasjonstid, overgangstid og rundehvile | 7/7 | Bestått |
| 15D – Tids- og distansebaserte intervaller | 8/8 | Bestått |
| 15E – Bakgrunnstid på fysisk iPhone | 9/9 | Bestått |
| 15F – Lagring og dataintegritet | 9/9 | Bestått |
| 15G – Avsluttende regresjonstest | 13/13 | Bestått |
| **Samlet** | **60/60** | **Bestått** |

### 15A – Styrketrening (7/7)

- [x] Start Live fra en styrkeøkt.
- [x] Start timeren og la den gå i minst 10 sekunder.
- [x] Pause og fortsett fungerer.
- [x] Bekreft et sett og kontroller at hviletimeren starter.
- [x] Hopp over hvilen og kontroller at neste sett vises.
- [x] Bytt app på iPhone og kontroller at styrketimeren pauses.
- [x] Avslutt testøkten uten å lagre i historikken.

### 15B – HYROX Live Workout (7/7)

- [x] Start Live er tilgjengelig på HYROX-økten.
- [x] Riktig øvelse og rundenummer vises.
- [x] Planlagt distanse, repetisjoner og belastning vises korrekt.
- [x] Neste øvelse vises mens du er på løpedelen.
- [x] Timeren starter og teller oppover.
- [x] Faktiske treningsverdier kan registreres og redigeres.
- [x] Ingen øvelser markeres automatisk som gjennomført.

### 15C – Stasjonstid, overgangstid og rundehvile (7/7)

- [x] Stasjonstiden registreres korrekt ved bekreftelse.
- [x] Overgangstimeren starter automatisk.
- [x] Neste stasjon og treningsmål vises under overgangen.
- [x] Neste stasjon starter først ved manuelt knappetrykk.
- [x] Stasjonstimeren starter fra null.
- [x] Planlagt rundehvile teller ned korrekt.
- [x] Rundetid og samlet økttid stemmer, inkludert overgangstid.

### 15D – Tids- og distansebaserte intervaller (8/8)

- [x] Blandede tids- og distansebaserte intervaller kan startes.
- [x] Oppvarmingen teller ned og går automatisk videre.
- [x] Distanseintervallet teller tiden oppover.
- [x] Neste del vises med riktig treningsmål.
- [x] Distanseintervallet avsluttes ikke automatisk.
- [x] Faktisk distanse og tid kan registreres og bekreftes.
- [x] Hvilen teller ned og går automatisk videre.
- [x] Ingen resultater bekreftes automatisk av timeren.

### 15E – Bakgrunnstid på fysisk iPhone (9/9)

- [x] Bytt app i 15 sekunder. Timeren inkluderer tiden.
- [x] Lås skjermen i 30 sekunder. Timeren inkluderer tiden.
- [x] Tidsbaserte intervaller går videre til riktig del.
- [x] Distanseintervallet venter på manuell bekreftelse.
- [x] Lås skjermen under løping. Stasjonstiden fortsetter.
- [x] Lås skjermen under overgang. Overgangstiden fortsetter.
- [x] Lås skjermen under rundehvile. Overskytende tid tilhører overgangen.
- [x] Manuell pause før skjermlås fungerer. Ingen ekstra tid registreres.
- [x] Ingen resultater bekreftes automatisk.

### 15F – Lagring og dataintegritet (9/9)

- [x] Oppdater nettsiden midt i økten.
- [x] Riktig øvelse, fremdrift og registrerte verdier gjenopprettes.
- [x] Økttiden gjenopprettes uten dobbelttelling.
- [x] Lagre økten som pågående.
- [x] Åpne den pågående økten og fortsett der du slapp.
- [x] Fullfør økten med minst én hoppet over stasjon.
- [x] Faktiske resultater vises korrekt i historikken.
- [x] Ingen dupliserte økter opprettes.
- [x] Bekreftede treningsresultater vises korrekt i Analytics.

### 15G – Avsluttende regresjonstest (13/13)

- [x] Oversikt og ukeplan fungerer.
- [x] Øktbyggeren og øvelsesbiblioteket fungerer.
- [x] Vanlig treningslogging fungerer.
- [x] Tidligere treningshistorikk er bevart.
- [x] Performance Analytics fungerer.
- [x] Fuel og kostholdslogging fungerer.
- [x] Live Workout vises korrekt på iPhone.
- [x] Live Workout vises korrekt på PC.
- [x] Engelsk og norsk språk fungerer.
- [x] Live Workout fungerer fra installert PWA på iPhone.
- [x] Bakgrunnstid fungerer også i installert PWA.
- [x] En pågående økt kan gjenåpnes uten internett.
- [x] Appen kan gå tilbake på nett uten tap av treningsdata.

### Publiseringsvurdering

Anbefalt for PR og separat mergegodkjenning. Bakgrunnstid er verifisert av bruker, men PWA kan fortsatt ikke garantere lyd eller kontinuerlig JavaScript under låst skjerm. Pålitelig native timer/varsling er fortsatt et krav før kommersiell lansering. Ingen ny appkode eller PWA-versjon endres i dokumentasjonscommiten. Bruker har godkjent PR, ikke merge eller publisering.
