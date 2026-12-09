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
- `sw.js` og `pwa.js`: internt ressursrelease `live-20261209-3`; begge nye filer er fullstendig cachet offline. Synlig produktversjon og JSON-rotversjon er uendret.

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

## Release gate

- [x] Full Node-testpakke for stabiliseringsrunde 2: 1137/1137 bestod, inkludert alle 1103 opprinnelige og 34 nye tester (2026-12-09).
- [x] Alle 19 Chromium-skript for stabiliseringsrunde 2 bestod (2026-12-09). Live dekker 320, 375, 393 og 1280 px.
- [ ] Fysisk iPhone Safari + installert PWA manuelt bestått, inkludert offline og lagringsfeil.
- [ ] Kodegjennomgang og kritiske funn lukket.
- [ ] Brukergodkjent PR, merge og publisering, i separate eksplisitte trinn.

**Ingen PR, merge eller publisering uten ny eksplisitt godkjenning.**
