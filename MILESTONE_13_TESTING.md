# Milepæl 13 – Live Workout 1.0 (feature-branch, ikke publisert)

Arbeidsbranch: `feature/live-workout-v1-m13`
Utgangspunkt: `main` / `394c310bdb17cf81edb26a9acc96c0876d693edf`

## Mål og avgrensning

- Egen Live-visning, med start fra Oversikt, Plan eller eksisterende Logg.
- Eksisterende øktbygger, planlagte forekomster, treningshistorikk og `saveLog()` er fortsatt fasit. Live skaper ingen separat logg.
- Styrketrening: ett sett om gangen, faktisk vekt/repetisjoner, manuell gjennomføring og valgfri hviletimer (0–600 sekunder).
- Tidsbaserte intervaller: fasevisning, planlagt varighet, pause/start, lydsignal (best-effort med AudioContext), automatisk timerfasebytte og manuell bekreftelse av faktisk gjennomføring.
- Distansebaserte intervaller, blandede intervalldeler og HYROX-runder er ikke med i 1.0. Disse fortsetter med vanlig logging.
- Ingen GPS, Garmin-synk, varslingsgaranti med skjerm låst eller backend.

## Kode

- Ny `live-workout.js`: Live-motor og modal. Binder seg til nåværende `logState` og `logKey`.
- Ny `live-workout.css`: isolert, mobilførst UI.
- `index.html`: egne Live-knapper ved siden av eksisterende manuelle knapper. Validator kontrollerer valgfrie Live-draftfelt. Oppdateringsbarrieren stopper PWA-reload mens Live er aktiv.
- `sw.js` og `pwa.js`: internt ressursrelease `live-20261210-1`; begge nye filer er fullstendig cachet offline. Synlig produktversjon og JSON-rotversjon er uendret.

## Datasikkerhet

En Live-session ligger i `logState.liveWorkout`, og dermed i eksisterende `draftsV4`-objekt og JSON-eksport. Det er et valgfritt tillegg som gamle kladder ikke trenger. Live-state har versjon, modus, gjeldende del, timerstatus, hvile, tidsstempler og opptjent tid.

- Ingen sett eller intervall merkes utført av en timer. Kun direkte brukervalg setter `done`.
- Feltredigering kladdlagres ved hver `input`-hendelse uten omtegning av feltene. Ved skrivefeil beholdes de nyeste innskrevne verdiene i minnet med tydelig varsel. Handlinger som markerer sett eller bytter del gjennomføres bare etter vellykket kladdlagring; ved feil rulles selve handlingen tilbake.
- Lagring som pågående/fullført bruker eksisterende `saveLog('partial')`/`saveLog('complete')`. Før dette synkroniseres de skjulte ordinære loggfeltene, slik at de ikke overskriver Live-endringer.
- Ved retur til vanlig logging oppdateres loggfeltene fra Live-kladden. Endrede intervallresultater erstatter utdatert formatert tekst (M13-002).
- Automatisk fasebytte lagrer et gyldig fokusert felt på riktig del før neste del vises; ugyldig verdi pauser timeren. Ingen automatisk bekreftelse (M13-003).
- PWA beholder én verifisert tidligere ressursrelease, inkludert Fuel-releasen med sju filer. Live-releaser krever alle ni filer (M13-004).
- PWA-tid er best-effort i nettleser. Appen pauses ved bakgrunnsskifte og gjenopptar en tidligere aktiv sesjon i pauset tilstand. Ingen automatisk gjennomføring eller catch-up etter låst skjerm.
- Lokale data synkroniseres ikke mellom enheter.

## Stabiliseringsrunde 2 – M13-005 til M13-009

Utgangspunkt for rettingene: `87eaa82ebbd1d6f94f3acaa41fa79fd6c9437097`, på samme feature-branch.

| ID | Feil og løsning |
| --- | --- |
| M13-005 | Omtegning under feltbytte kunne erstatte neste felt og miste 5 innskrevne repetisjoner, slik at malens 6 ble lagret. Gyldige verdier skrives nå til kladden ved `input`, og `input`/`change` erstatter ikke dialoginnholdet. Første klikk på Utført/Start/Avslutt skal virke uten ekstra klikk. |
| M13-006 | Et fokusert felt ble ikke hentet ved bakgrunnsskifte/omlasting. Synlige felt tas nå med ved `visibilitychange`, `pagehide` og `beforeunload`, også før Start. Timeren pauses. Uferdig tekst beholdes for retting og blir ikke tolket som et gyldig treningsresultat. Pauset status og Start/fortsett-knapp skal også vises korrekt når feltet har fokus. |
| M13-007 | «Forrige del» nullstilte deltiden uten å oppdatere klokkeankeret. Klokken synkroniseres nå før delbyttet, slik at returfasen får full varighet og samlet økttid bevares. Ingen sett markeres automatisk. |
| M13-008 | Live antok at vellykket lagring måtte endre kladdnøkkelen. Eksisterende `saveLog()` returnerer nå den lagrede oppføringen ved suksess. Live kontrollerer lagret ID/status og lukker dialogen ved vellykket oppdatering av samme ID. Validerings- og lagringsfeil beholder dialog/kladd uten falsk bekreftelse. |
| M13-009 | Nye Live-tekster var hardkodet på norsk. Ledetekster, knapper, ARIA-tekster, status, feil og bekreftelser bruker nå den sentrale norsk/engelsk-ordlisten. Språkbytte bevarer innskriving, fokus og brukerens egne navn. |

### Kladdformat og kompatibilitet

Eksisterende localStorage-nøkler, JSON `version:1`, logg-ID-er, maler og historiske resultater beholdes. Det er ingen automatisk datamigrering eller nye lagringsnøkler. Live tilhører fortsatt den eksisterende `draftsV4`-kladden.

`liveWorkout` kan nå ha et valgfritt `inputs`-objekt, eksempelvis:

```json
{"entryIndex":0,"value":"88."}
```

Dette holder uferdig/ugyldig felttekst som ellers kunne forsvinne når en numerisk input blir tømt av nettleseren. Det lagrer ikke et ferdig resultat. Tillatte tekstfelt er `value`, `qty` og `restSeconds`, med inntil 32 tegn hver. `entryIndex` må tilhøre samme faktiske del som Live-posisjonen. Objektstruktur, typer, ukjente felt og posisjon valideres ved import. Prototypefelt avvises av den eksisterende globale importvalideringen. Tekst HTML-escapes ved visning.

Gyldige numeriske verdier oppdaterer den eksisterende kanoniske loggverdien med full tallpresisjon. Ugyldig tekst endrer ikke siste gyldige verdi, kan ikke markere et sett og kan ikke lagres som ferdig/pågående historikk før retting. Brukeren kan rette teksten i Live eller eksplisitt erstatte verdien i vanlig logging. Eldre kladder uten `inputs` fungerer som før.

Ved full/blokkert nettleserlagring beholdes de siste verdiene i den åpne appen. Fullføring/delbytte blokkeres, og omlasting varsles. **Ingen nettleser kan garantere gjenoppretting av en mislykket skriveoperasjon etter tvungen OS-avslutning eller sletting av nettleserdata.** Behold appen åpen og forsøk igjen når feilvarselet vises. Ikke tolk en slik feil som vellykket lagring.

De to berørte nettlesertestene er oppdatert uten å fjerne scenarioer: Live-testen velger den navngitte Lukk-knappen entydig; øktkorttesten krever både nøyaktig tre knapper og nøyaktig én Logg økt, én Start Live og én treprikkknapp. De tidligere testene av historikk, maler, menyer og mobilflater er beholdt.

## Avsluttende stabilisering – M13-010 og M13-011

Utgangspunkt: `52dd675ec50c00ca7626c2155b92fd2bb969d525`. Samme branch og eksisterende datamodell beholdes. Endringene er committet og pushet i `570b5a0787b4333c01b097c9e993cedf781cffc0`. Intern PWA-release er koordinert til `live-20261210-1` i HTML, PWA-script og service worker; synlig appversjon og JSON-rotversjon er uendret.

### M13-010 – sikker pause uten tilgjengelig nettleserlagring

Den tidligere transaksjonelle pausen kunne rulle status tilbake til aktiv når kladdskriving feilet. Livssykluspause stopper nå klokken i minnet først: observerbar tid synkroniseres, `status` settes til `paused`, og `clockAt` settes til null. Den tilstanden rulles ikke tilbake ved skrivefeil. Feltverdier og kladd beholdes i minnet, mens siste vellykkede lagring på disk blir stående. Feilmeldingen sier eksplisitt at timeren er pauset i minnet og at appen må holdes åpen.

Dette gjelder bakgrunnsskifte, `pagehide`/`beforeunload` og oppdagede tickeravbrudd. I bakgrunnen kan ikke en køet Start-handling starte timeren. Når appen blir synlig, kan en pauset kladd lagres på nytt, men timeren gjenopptas ikke automatisk. Tilgjengelig lagring eller nye tickerhendelser er ikke et Start-signal. Gjenopptakelse krever brukerens Start/fortsett.

Testene kontrollerer at både totaltid, deltid, hviletid, posisjon og gjennomføringsstatus står stille under lagringsfeil og etter gjenopprettet lagring, frem til eksplisitt gjenopptakelse.

Begrensning: Dersom nettleseren eller operativsystemet avslutter appen mens lagring er blokkert, kan endringer som bare finnes i minnet ikke garanteres gjenopprettet. Siste vellykkede diskkladd beholdes. Derfor varsles brukeren om å holde appen åpen til lagringen lykkes; en gjenåpnet sesjon starter uansett ikke timeren automatisk.

### M13-011 – retur til vanlig logging med uferdig felttekst

Retur til vanlig logging krever ikke lenger at uferdig tekst først blir et gyldig tall. Kladdteksten bevares i det allerede eksisterende valgfrie `liveWorkout.inputs`-feltet. Ingen nye JSON-felt, lagringsnøkler eller migreringer er innført i denne runden.

- Det relevante ordinære feltet viser den bevarte teksten som tekstinput; eksempelvis beholdes `88.` bokstavelig i stedet for å bli tømt eller tolket som resultatet 88.
- Dette gjelder også første visning etter omlasting: Live-modulen gjenoppretter råteksten i feltene selv om kjerneloggeren allerede er tegnet før den utsatte modulen lastes. Sluttkontrollen fant og rettet dette visningstilfellet; kladddataene var bevart også før rettingen.
- Siste gyldige, kanoniske resultat beholdes separat frem til teksten er rettet eller eksplisitt tømt.
- En kort melding forklarer at uferdig kladdtekst ikke er et registrert resultat. Redigering av kommentarer eller andre felt forkaster ikke teksten.
- Pågående/fullført historikk kan ikke lagres mens ugyldig kladdtekst gjenstår. Etter en gyldig retting brukes bare den korrigerte verdien. En eksplisitt tømming gir en ukjent verdi, ikke en automatisk null.
- Uferdig intervalltid fra Live redigeres fortsatt som desimalminutter i det ordinære feltet. Ledeteksten opplyser om dette; `0.5` blir 30 sekunder. Ved vanlig omtegning etter retting brukes det ordinære tidsformatet igjen.
- Eventuell uferdig hviletid beholdes og vises i meldingen. Den kan rettes ved å åpne Live igjen.
- Rå tekst settes som inputverdi eller `textContent`, ikke kjørbar HTML. Norsk/engelsk støttes uten å endre selve teksten.
- Den eksisterende beskyttelsen ved mislykket kladdskriving er beholdt: retur avbrytes med feilmelding dersom feltene ikke kan lagres. Verdiene blir stående i den åpne appen for nytt forsøk.

Testene dekker retur, retting og tømming, blokkerte ugyldige lagringsforsøk, oppdatering av samme historikk-ID, offline-omlasting, første feltvisning etter omlasting uten ekstra omtegning og JSON-eksport/import med uferdig tekst.

Brukeren rapporterte **63/63 manuelle kontrollpunkter på fysisk iPhone før denne runden** og **12/12 målrettede kontrollpunkter etter siste retting** (2026-12-10), totalt 75/75. Se manuell akseptanse nedenfor.

## Automatiserte tester

Kjør fra prosjektets rot i en Codespace utsjekket på feature-branchen:

```bash
node --test tests/*.test.cjs
PYTHONDONTWRITEBYTECODE=1 python3 tests/browser-live-workout.py
PYTHONDONTWRITEBYTECODE=1 python3 tests/browser-offline-pwa.py
for browser_test in tests/browser-*.py; do
  PYTHONDONTWRITEBYTECODE=1 python3 "$browser_test" || break
done
git diff --check
```

Nytt:
- `tests/live-workout.test.cjs`: starter, styrkesett, hvile, utkast, lagringsfeil, timer, pause, eksport og gammel logging.
- `tests/browser-live-workout.py`: Chromium 320/375/393/1280 px. Opprinnelige scenarioer samt ekte fokus-/feltbytter, nøyaktig 75 kg / 5 repetisjoner, første klikk, bakgrunn uten blur, offline-omlasting, uferdig tekst, lagringsfeil/retry, samme-ID delvis/fullført, returtimer og språk/ARIA uten endring av egne navn.
- `tests/browser-offline-pwa.py`: kontroll på at shell-cachen nå har 9 filer.

### Endelig automatisk kjøring – stabiliseringsrunde 2

- **1137/1137 Node-tester bestod.** Ingen opprinnelig test er fjernet.
- **19/19 Chromium-skript bestod.** De to tidligere feilende testene er grønne med bevarte og utvidede krav.
- Live-testene observerte ingen JavaScript-feil eller horisontal rulling ved 320, 375, 393 og 1280 px.
- Hele pakken omfatter fortsatt Fuel, øvelsesbibliotek, fri øktbygger, historikk, kladder, intervaller, HYROX, uke-/flerukersplanlegging, JSON-import og PWA.
- `git diff --check` bestod. Synlig produktversjon, hovedlagringsnøkkel og JSON-rotversjon er uendret.
- Fysisk iPhone, Safari-tastatur, OS-låsing og installert iOS-PWA er fortsatt manuelle akseptansekriterier.

Skript som bestod:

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
- `tests/browser-personal-smart-program.py`
- `tests/browser-premium-ux.py`
- `tests/browser-week-planning.py`
- `tests/browser-workout-cards.py`
- `tests/browser-workout-management.py`

### Endelig automatisk kjøring – avsluttende stabilisering (2026-12-10)

- **1155/1155 Node-tester bestod**, fordelt på 20 testfiler. Alle 1137 tester fra stabiliseringsrunde 2 er beholdt; 18 nye regresjonstester dekker M13-010/M13-011. Ingen tester er hoppet over.
- **19/19 Chromium-skript bestod** i en full ny kjøring etter siste retting. Alle skriptene i listen ovenfor er kjørt igjen.
- Live ble kontrollert ved **320, 375, 393 og 1280 px**, uten app-JavaScript-feil eller horisontal rulling. Tidligere Live-scenarioer er beholdt. Den gamle forventningen om at uferdig tekst skulle hindre retur er erstattet med krav om trygg retur, bevart tekst og blokkert ugyldig lagring.
- Nye nettleserscenarioer dekker blokkert lagring, pause i minnet, gjenopprettet lagring uten automatisk start, eksplisitt gjenopptakelse, uferdig tekst i vanlig logging, korrekt desimalminutt-enhet, første visning etter omlasting, ekte offline-omlasting og JSON-eksport/import med uferdig tekst.
- Hele pakken bekrefter også tidligere funksjoner: øktkort/-byggere, HYROX, uke-/flerukersplanlegging, bibliotek, Fuel, Smart Program Builder, historikk, kladder, gamle sikkerhetskopier og offline/PWA.
- `git diff --check` bestod. PWA-release er `live-20261210-1` i alle tre ressurshenvisningene. Eksisterende lagringsnøkler, JSON-datastruktur og synlig appversjon er uendret.
- Den testede koden er committet og pushet som `570b5a0787b4333c01b097c9e993cedf781cffc0`. En uavhengig ny Node-kjøring av denne koden bestod 1155/1155. Chromium-resultatene er fra Codex; ny uavhengig Chromium-kjøring var ikke tilgjengelig. `main` er uendret.

## Manuell akseptanse på fysisk iPhone

1. Start fra Oversikt, bekreft riktig dato og forekomst.
2. Start fra Plan, bekreft samme mal og uendret original.
3. Registrer faktiske verdier og marker ett styrkesett.
4. Bekreft hviletimer og hopp over hvile.
5. Start tidsbasert intervall med arbeidsdrag/pauser.
6. Bekreft at timer-overgang ikke registrerer drag som utført.
7. Test pause/fortsett.
8. Test låsing av skjerm/bakgrunn og forsiktig manuell gjenopptakelse.
9. Test offline, lukk og åpne igjen, fortsett samme kladd.
10. Simuler lagringsfeil og sjekk at tidligere verdier blir stående.
11. Lagre pågående og fullført, kontroller nøyaktig én oppføring per logg-ID.
12. Test vanlig logging, øktbygger, Fuel og Smart Program Builder uten regresjon.

13. Skriv 75 kg og 5 repetisjoner ved å gå direkte mellom feltene. Marker Utført én gang. Historikken skal inneholde 75/5, ikke malens repetisjonstall.
14. Skriv 88,5 uten å forlate feltet. Bytt app, returner, last om og fortsett samme økt. Kontroller både verdien og synlig Pauset / Start/fortsett.
15. Prøv uferdig tekst, for eksempel `88.`. Last om og rett verdien. Den uferdige teksten skal bevares, men skal ikke bli et gjennomført resultat. Kontroller også retting via vanlig logging.
16. Gå frem og tilbake mellom to 30-sekundersdeler mens timeren kjører. Forrige del skal starte med full deltid, mens samlet økttid beholdes.
17. Lagre pågående, åpne samme logg-ID i Live og lagre pågående igjen. Fullfør deretter samme ID. Dialogen skal lukkes ved suksess, og historikken skal fortsatt ha én oppføring. Ved lagringsfeil skal den bli stående med verdiene.
18. Bytt til engelsk og tilbake, også med et åpent felt. Kontroller status, knapper, feilmeldinger, bekreftelser og skjermlesernavn. Egne økt-/øvelsesnavn skal ikke oversettes.

19. Simuler blokkert kladdlagring mens styrke-, intervall- eller hviletimer kjører. Bytt app / lås skjermen. Timeren skal stå pauset i minnet selv om lagring feiler.
20. Gjør lagring tilgjengelig igjen og returner til appen. Vent uten å trykke Start. Ingen tid, hvile, delposisjon eller gjennomføringsstatus skal endres. Trykk deretter Start/fortsett og kontroller normal videreføring.
21. Skriv `88.` eller `-` i et Live-felt og velg Tilbake til vanlig logging. Den samme teksten skal vises i det relevante ordinære feltet, mens siste gyldige resultat beholdes separat.
22. Rediger en kommentar og et annet felt, last om og eksporter/importer en testkopi. Den uferdige teksten skal bestå, men den skal ikke kunne registreres i historikken før retting. Rett den til `82.5`, lagre og kontroller riktig resultat og logg-ID.
23. Prøv uferdig intervalltid `0.` og rett til `0.5` i vanlig logging. Lagret faktisk tid skal bli 30 sekunder. Last også om med kladden på dagens standardvalgte intervalløkt: teksten skal være riktig allerede når loggsiden åpnes. Gjenta på engelsk og kontroller at kladdteksten er uendret.

### Rapportert manuell akseptanse – 2026-12-10

Resultatene nedenfor er brukerens bekreftelser ved testing på fysisk iPhone. Test 12A–12H ble utført på `52dd675` (PWA `live-20261209-3`); 13A–13B på `570b5a0` (PWA `live-20261210-1`).

| Test | Kontroll | Bestått |
| --- | --- | ---: |
| 12A | Inntasting 75 kg / 5 repetisjoner, feltbytte, første trykk og historikk | 5/5 |
| 12B | Fokusert verdi, bakgrunnspause, omlasting og manuell gjenopptakelse | 7/7 |
| 12C | Uferdig tekst, validering, gjenoppretting og korrigering | 6/6 |
| 12D | Returtimer og faseovergang uten automatisk gjennomføring | 6/6 |
| 12E | Pågående/fullført historikk, samme ID og ingen duplikater | 7/7 |
| 12F | Norsk/engelsk, bevarte navn og feltverdier | 7/7 |
| 12G | Installert iOS-PWA, offline, gjenåpning og lagring | 9/9 |
| 12H | Eksisterende funksjoner, data, mobilvisning og skjermlås | 16/16 |
| 13A | Normal timer, pause ved appbytte/skjermlås, ingen automatisk omstart og manuell fortsettelse | 5/5 |
| 13B | Uferdig Live-verdi, retur til vanlig logging, omlasting, blokkert ugyldig lagring og korrigert historikk | 7/7 |
| **Totalt** | | **75/75** |

M13-010: Feil med blokkert localStorage er fremprovosert i de automatiserte Node- og Chromium-testene, ikke særskilt på fysisk iPhone. M13-011: Målrettet fysisk etterkontroll bestått. Utvidede feilsimulerings-, import/eksport-, intervallformat- og språkvarianter er dokumentert i de automatiserte testene; sjekklisten ovenfor innebærer ikke at hver slik variant er kjørt fysisk på nytt.

Avsluttende teknisk vurdering: Ingen identifiserte kritiske funn gjenstår; M13-001–M13-011 er håndtert. Kandidaten anbefales for PR. Risiko ved tvungen OS-avslutning mens lagring er blokkert er fortsatt dokumentert over.

## Release gate

- [x] Full Node-testpakke for stabiliseringsrunde 2: 1137/1137 bestod, inkludert alle 1103 opprinnelige og 34 nye tester (2026-12-09).
- [x] Alle 19 Chromium-skript for stabiliseringsrunde 2 bestod (2026-12-09). Live dekker 320, 375, 393 og 1280 px.
- [x] Full Node-testpakke for avsluttende stabilisering: 1155/1155 bestod, inkludert alle 1137 fra forrige runde og 18 nye regresjonstester (2026-12-10).
- [x] Alle 19 Chromium-skript for avsluttende stabilisering bestod etter siste retting (2026-12-10).
- [x] Brukeren rapporterer 63/63 manuelle kontrollpunkter bestått på fysisk iPhone før M13-010/M13-011.
- [x] Målrettet fysisk iPhone-etterkontroll av M13-010/M13-011: 12/12 bestod; totalt 75/75 manuelle kontrollpunkter. Blokkert localStorage er testet automatisk, ikke fremprovosert fysisk.
- [x] Avsluttende kodegjennomgang: ingen identifiserte kritiske funn gjenstår.
- [x] Brukeren godkjente opprettelse av PR og oppdatering av testdokumentasjonen (2026-12-10).
- [ ] Brukergodkjent merge til `main`.
- [ ] Brukergodkjent publisering og sluttkontroll.

**Ingen commit, push, PR, merge eller publisering uten ny eksplisitt godkjenning.**
