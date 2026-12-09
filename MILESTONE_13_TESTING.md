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
- `sw.js` og `pwa.js`: internt ressursrelease `live-20261209-2`; begge nye filer er fullstendig cachet offline. Synlig produktversjon og JSON-rotversjon er uendret.

## Datasikkerhet

En Live-session ligger i `logState.liveWorkout`, og dermed i eksisterende `draftsV4`-objekt og JSON-eksport. Det er et valgfritt tillegg som gamle kladder ikke trenger. Live-state har versjon, modus, gjeldende del, timerstatus, hvile, tidsstempler og opptjent tid.

- Ingen sett eller intervall merkes utført av en timer. Kun direkte brukervalg setter `done`.
- Alle brukerhandlinger som endrer Live-session skriver først til eksisterende draft-lagring. Ved feil rulles tilstands- og kladdendringer tilbake og feilmelding vises.
- Lagring som pågående/fullført bruker eksisterende `saveLog('partial')`/`saveLog('complete')`. Før dette synkroniseres de skjulte ordinære loggfeltene, slik at de ikke overskriver Live-endringer.
- Ved retur til vanlig logging oppdateres loggfeltene fra Live-kladden. Endrede intervallresultater erstatter utdatert formatert tekst (M13-002).
- Automatisk fasebytte lagrer et gyldig fokusert felt på riktig del før neste del vises; ugyldig verdi pauser timeren. Ingen automatisk bekreftelse (M13-003).
- PWA beholder én verifisert tidligere ressursrelease, inkludert Fuel-releasen med sju filer. Live-releaser krever alle ni filer (M13-004).
- PWA-tid er best-effort i nettleser. Appen pauses ved bakgrunnsskifte og gjenopptar en tidligere aktiv sesjon i pauset tilstand. Ingen automatisk gjennomføring eller catch-up etter låst skjerm.
- Lokale data synkroniseres ikke mellom enheter.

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
- `tests/browser-live-workout.py`: Chromium 320/393/1280 px, Live-åpning, redigering, restart, pågående logg, intervallnavigering, ingen automatisk fullføring eller endring i mal.
- `tests/browser-offline-pwa.py`: kontroll på at shell-cachen nå har 9 filer.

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

## Release gate

- [x] Full Node-testpakke bestått (1103/1103, 2026-12-09).
- [ ] Alle Chromium-skript bestått (må kjøres i miljø med fungerende Chromium).
- [ ] Fysisk iPhone Safari + installert PWA manuelt bestått, inkludert offline og lagringsfeil.
- [ ] Kodegjennomgang og kritiske funn lukket.
- [ ] Brukergodkjent PR, merge og publisering, i separate eksplisitte trinn.

**Ingen PR, merge eller publisering uten ny eksplisitt godkjenning.**
