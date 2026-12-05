# Milepæl 12 – Fuel 2.0 og UX-opprydding

Arbeidsbranch: `feature/fuel-2-v7`.
Utgangspunkt: `main` / `b4290bfd2a4866c12c5fbe72f4c05b3b967b66a5`.
Synlig appversjon er fortsatt 4.1.0. Intern ressursrelease: `fuel-20261205-1` i HTML, `pwa.js` og `sw.js`.

## Funksjoner og flyttede elementer

- Fuel har valgt dato, dagbytte, registrerte kalorier/protein/karbohydrater/fett, personlige mål og fremdrift. «Nytt måltid» ligger øverst.
- Frokost, lunsj, middag, kveldsmat og mellommåltider kan inneholde flere uavhengige måltider på samme dato.
- Personlig matvarebibliotek med eget navn, merke, næringsverdier per 100 g, porsjoner, søk, favorittfilter, arkivering og gjenoppretting.
- Måltider kan redigeres, kopieres til en dato og slettes etter bekreftelse. Gram og desimale porsjoner støttes.
- Favorittmåltider er selvstendige maler. Opprettelse, redigering og åpning av en favoritt registrerer ikke matinntak. Bruk av en favoritt åpner et utkast som må lagres aktivt.
- Kostholdsmål er flyttet til Fuel. Kalorier/protein bruker fortsatt `settings.calories` og `settings.protein`. Karbohydrat- og fettmål er valgfrie.
- Den synlige «Mine mål»-seksjonen med de gamle innstillingsfeltene er fjernet. `settings.sessions` og `settings.gain` er beholdt internt, uten overskriving. Ukemål bruker fortsatt aktivt program, deretter treningsprofil, deretter eldre `settings.sessions`.
- Samme `archiveCard`/`archiveList` er flyttet fra Plan til Innstillinger → Administrer økter. Gjenoppretting bruker opprinnelig mal og ID; ingen rekonstruksjon av øvelser eller logger.
- Samme `archivedDraftsCard`/`archivedDrafts` er flyttet fra Plan til Logg, med navn «Uferdige økter» og «Fortsett økt». Kladdnøkler, identiteter, historikk og videreføring er beholdt. Det vises ikke en ekstra kopi på Plan.
- Arkiverte treningsprogrammer er fortsatt på sin opprinnelige plass.
- Kroppsvekt, vektgraf og eldre notater finnes i en egen Fuel-seksjon og fortsatt i Progresjon.

## Valgfrie felt i eksisterende version:1-format

Hovednøkkelen er fortsatt `hyrox_performance_hub_v1`. Ingen ny database, datamigrering eller backend er innført. Ingen Fuel-felt eller eksempelmatvarer legges til automatisk ved oppstart. Nye felt oppstår ved eksplisitt lagring.

| Felt | Innhold |
| --- | --- |
| `nutritionFoods` | Matvarer: `id`, `name`, `brand`, `kcal`, `protein`, `carbs`, `fat`, `portions`, `favorite`, `archived`. Næringsstoffer gjelder per 100 gram. |
| `nutritionMeals` | Registreringer: `id`, `date`, `category`, `name`, `note`, `items`, `created`, `updated`. |
| `nutritionFavoriteMeals` | Maler med `id`, `name`, `category`, `note`, `items`, `created`, `updated`. Ingen registreringsdato. |
| `nutritionTargets` | `{carbs: number|null, fat: number|null}`. Kalorier/protein ligger fortsatt i gamle innstillinger. |

Porsjoner: `{id, name, grams}`.

Matvarelinjer: `{id, foodId, snapshot, amount, unit, portionId}`. `unit` er `g` eller `portion`. `portionId` er null for gram og ellers en referanse til en porsjon **i øyeblikksbildet**. `foodId` peker på en eksisterende matvare, som kan være arkivert. Matvarer slettes ikke permanent.

Øyeblikksbildet inneholder `id`, `name`, `brand`, alle fire næringsverdier og kopierte porsjoner. Nye bibliotekverdier, navn, arkivstatus eller endrede/slettede porsjoner endrer ikke lagrede måltider eller favorittmaler. Kopiering og bruk av favoritter gir nye registrerings-/linje-ID-er, men beholder øyeblikksbildet. Tidspunkter er millisekunder siden Unix-epoken; opprinnelig opprettelsestid beholdes ved redigering.

Kategorier: `breakfast`, `lunch`, `dinner`, `supper`, `snack`. Egen tekst oversettes ikke. Ledetekster, tomme visninger, kategorier og meldinger oversettes sentralt til norsk/engelsk.

Beregning: `gram / 100 × lagret næringsverdi per 100 g`. Porsjonsmengde ganges først med lagret gramvekt. Kalorier kommer fra den registrerte kaloriverdien, uavhengig av 4/4/9. Beregningene beholder JavaScripts tallpresisjon; avrunding til én desimal skjer bare i visningen.

### Validering og størrelsesgrenser

- Kalorier per 100 g: 0–1000; hver makro: 0–100 g. Null er gyldig; tomme nødvendige verdier avvises.
- Porsjonsvekt: 0,001–5000 g. Mengde: minst 0,001, maksimalt 10 000 g per linje; inntil 1000 porsjoner dersom gramgrensen fortsatt overholdes.
- Kalorimål: 1000–6000; proteinmål: 0–350; karbohydratmål: 0–1000; fettmål: 0–500. Valgfrie mål kan være null. Et mål på null gir ikke divisjon med null.
- Nye manuelle dagssummer: 0–30 000 kcal / 0–2000 g protein. Kroppsvekt bruker eksisterende 30–250 kg-grense.
- Matvare-/måltidsnavn: 150 tegn; merke: 100; porsjonsnavn: 60; notat: 2000.
- Inntil 1000 matvarer, 5000 måltider, 300 favoritter, 50 linjer per måltid/favoritt og 20 porsjoner per matvare.
- Nye Fuel-samlinger er begrenset til 1 500 000 JSON-tegn samlet, omtrent opptil 3 MB med UTF-16. Nettleserens ledige plass kan være mindre. Feil beholder utkast og tidligere data.
- Dupliserte ID-er, manglende matvarer, ugyldige porsjonsreferanser, typer, datoer, tidspunkter, negative/uendelige/ugyldige tall og farlige prototypefelt avvises før import/lagring.
- Importert egen tekst beholdes som tekst og HTML-escapes ved visning. Den settes ikke inn som kjørbar HTML eller JavaScript.

## Gamle dagsregistreringer og dobbeltelling

`data.nutrition` er beholdt i sitt opprinnelige format. Gamle registreringer konverteres ikke til måltider.

1. Uten nye måltider på en dato vises eksisterende manuelle kalorier/protein når de finnes. Ukjente karbohydrater/fett vises som «Ukjent», ikke som registrerte nuller.
2. Med minst ett nytt lagret måltid brukes bare summene fra disse måltidene. Gamle dagsummer legges **ikke** til, heller ikke når måltidssummen er null.
3. En tydelig melding forteller at en eldre dagsregistrering fortsatt finnes. Kroppsvekt, kalorier/protein og notat kan åpnes/redigeres separat nedenfor.
4. Fjerning av siste nye måltid gjør gamle manuelle verdier synlige som dagsgrunnlag igjen; den gamle posten blir ikke slettet.
5. Sletting av en eldre dagsregistrering berører ikke måltider. Sletting av et måltid berører ikke eldre vekt/notater.

## Lagring, utkast og gjenoppretting

Fuel lager et kandidatsnapshot, validerer hele resultatet og persisterer før `data` i minnet erstattes. Ved feil blir gamle data stående og et åpent skjema beholder alle verdier for nytt forsøk. Ingen suksessmelding vises ved feil. Sletting og arkiv-/favorittendringer følger samme mønster.

Fuel-utkast ligger i minnet. De lagres ikke som faktisk matinntak automatisk. Endrede utkast krever bekreftelse ved Avbryt/Lukk/Escape eller navigasjon som vil forkaste dem. De blokkerer PWA-oppdatering og import. Nettleseren varsles ved omlasting/lukking når endringer finnes. Mobilens operativsystem kan likevel avslutte nettleseren uten varsel; lagre før full avslutning. Vanlige treningskladder bruker fortsatt det eksisterende automatiske localStorage-systemet.

Ulagrede vekt-/notatfelt beholdes ved vanlig navigasjon. Dagbytte spør før slike felt forkastes. Gjentatt valg av samme dato laster dem ikke inn på nytt. Lagring av et måltid på en annen dato beholder eventuelle ulagrede vektfelt og lar valgt dag bli stående; bekreftelsen oppgir måltidets lagringsdato.

JSON-eksport omfatter alle nye og gamle felt. Import bruker fortsatt samme importjournal, gjenopprettingskopi og tilbakeføring ved delvis feil. Gamle filer uten Fuel-felt er gyldige. Eldre appversjoner har ikke denne Fuel-valideringen; bruk denne eller nyere appversjon for disse sikkerhetskopiene.

«Nullstill alle loggede data» omfatter nå nye måltider, eldre dagsregistreringer, treningslogger og treningskladder. Matvarer, favorittmaler, mål og treningsmaler beholdes. Den eksplisitte bekreftelsen beskriver dette. Samme transaksjonsmekanisme som import sikrer samlet lagring og en gjenopprettingskopi før nullstilling. Denne kopien blir den nyeste gjenopprettingskopien.

PWA bruker de samme syv appressursene og samme `/Hybrid-Performance-Hub/`-scope. HTML, `pwa.js` og service worker har koordinert cache-ID. Ingen kostholds-API-er, kontoer, synkronisering eller eksterne matvarekall er innført.

## Automatiserte kontroller

Kjør fra repositoryets rot:

```bash
node --test tests/*.test.cjs
for browser_test in tests/browser-*.py; do
  PYTHONDONTWRITEBYTECODE=1 python3 "$browser_test" || break
done
git diff --check
```

Utgangspunkt: 960 automatiserte tester og 17 Chromium-skript. Nye tester er `tests/fuel.test.cjs` og `tests/browser-fuel.py`.

Den nye nettlesertesten bruker faktisk service worker og går offline før Fuel-scenarioene. Den dekker 320, 375, 393 og 1280 px, også en redusert visningshøyde som tilnærming til åpent mobiltastatur. Den sjekker fokus i dialogen, Escape, synlig lagreknapp, egne tekster, HTML-visning, gamle/nye JSON-filer, importavvisning, lagringsfeil, omstart, arkiv/gjenoppretting og videreføring av treningskladd. En enkel kontroll med 1000 matvarer måler rendring og søk; den er ikke en ytelsesgaranti for fysisk iPhone.

Eksisterende tester er beholdt. Seks Chromium-skript følger de bestilte nye plasseringene for arkiv og kladder. To Node-tester følger det nye knappenavnet. Den eksisterende testen av mislykket dagsregistrering er styrket med kontroll av uendret datamodell; PWA-grunnen er nå et åpent skjema fremfor den gamle feilaktige mutasjonen av minnet før lagring.

**Endelig resultat: 1078/1078 automatiserte tester bestod** (960 eksisterende og 118 nye). **Alle 18 Chromium-skript bestod** (17 eksisterende og ett nytt). Ingen JavaScript-feil, dupliserte DOM-ID-er eller horisontal rulling ble funnet i den nye Fuel-flyten på 320, 375, 393 og 1280 px. Den isolerte kontrollen med 1000 matvarer brukte cirka 108 ms på rendring og søk i dette testmiljøet. `git diff --check` var uten feil.

Chromium-skript som bestod:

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
- `tests/browser-logging-cards-shortened.py`
- `tests/browser-multiweek-programs.py`
- `tests/browser-offline-pwa.py`
- `tests/browser-personal-smart-program.py`
- `tests/browser-premium-ux.py`
- `tests/browser-week-planning.py`
- `tests/browser-workout-cards.py`
- `tests/browser-workout-management.py`

## Manuell testplan – PC og fysisk iPhone

Bruk isolerte testdata. Eksporter en egen sikkerhetskopi før import-, slette- og lagringsfeiltester.

1. Åpne både en ny installasjon og en kopi med gamle logger, arkiverte økter, kladder, vekt og manuelle kalorier/protein. Ingenting skal skrives om ved oppstart.
2. Innstillinger: «Mine mål» skal være borte. Språk, treningsprofil, Administrer økter, sikkerhetskopi og PWA-hjelp skal finnes. Bekreft eksisterende kalorier/protein i Fuel → Kostholdsmål og uendret treningsukemål.
3. Gjenopprett en arkivert mal til søndag fra Innstillinger. Kontroller opprinnelig ID, øvelser, historikk og kladd. Arkiver et program separat; programarkivet skal fortsatt ligge under Plan.
4. Logg: åpne «Uferdige økter», også en arkivert mal. Fortsett med dato, vekter/repetisjoner, RPE, varighet og notater intakt. Åpne en lagret delvis økt fra historikken.
5. Fuel: velg dato, bruk forrige/neste dag. Uregistrerte dager skal vise ukjente verdier. Lagrede manuelle dagsverdier skal kunne vises uten å fremstille ukjente makroer som null.
6. Opprett en matvare med verdier fra en emballasje og en porsjon på 40 g. Prøv nullverdier, desimalkomma/-punktum, tomt felt, negativt tall, feil tekst og for store verdier. Ugyldig lagring skal beholde skjemaet.
7. Søk på navn og merke, marker favoritt, filtrer, arkiver og gjenopprett. Prøv lange navn og egne norske/engelske tekster.
8. Opprett et måltid med flere matvarer. Test 25,5 g, 0,5 porsjon og 1,25 porsjon. Regn manuelt fra emballasjen. Ingen registrering eller dagsum skal oppstå før Lagre.
9. Rediger mengder, fjern/legg til linjer, bytt kategori og lagre flere måltider i samme kategori/dato. Bare valgt måltid skal endres.
10. Lagre en favoritt, gi den eget navn og endre dens mengder. Åpne/avbryt bruk av den uten at et nytt måltid oppstår. Lagre så en tilpasset kopi på en annen dato.
11. Endre matvarens navn, næringsverdier og porsjon i biblioteket; arkiver den. Gamle måltider og favoritter skal fortsatt bruke opprinnelige øyeblikksbilder.
12. Kopier et måltid, velg dato og kontroller uavhengighet. Avbryt først sletting, bekreft deretter. Andre måltider og gamle dagsregistreringer skal være uendret.
13. På en dag med gammel dagsum: legg til et nytt måltid. Summene skal komme fra måltider alene, med melding om bevart eldre registrering. Fjern siste nye måltid og kontroller gamle summer igjen.
14. Registrer bare kroppsvekt eller notat uten å endre eksisterende kalorier/protein. Kontroller vektgraf i Fuel og Progresjon. Prøv avvist dagbytte med ulagret vekt og valg av samme dato på nytt.
15. Lagre et måltid på en annen dato mens et vektfelt er ulagret. Vektfeltet og valgt dag skal bli stående; måltidets bekreftelse skal oppgi riktig dato.
16. Kostholdsmål: endre kalorier/protein, legg til/fjern karbohydrat-/fettmål. Treningsprofil, gamle `sessions`/`gain`, logger og programmer skal være uendret.
17. Bytt språk med en åpen Fuel-dialog og med lange egne navn/notater. Kategorier og ledetekster skal oversettes, egen tekst skal ikke oversettes.
18. På iPhone: prøv Safari-tastatur, liggende visning, stor tekst og VoiceOver. På PC: Tab/Shift+Tab, Enter/Space og Escape. Kontroller fokus, store trykkflater, vertikal dialogrulling og tilgjengelig Lagre uten horisontal rulling.
19. Eksporter og importer en ny testkopi med alle Fuel-felt og treningsdata. Importer gammel JSON uten Fuel-felt. Prøv også ugyldig JSON, feil referanse og avbrutt import. Kontroller kopi fra før import.
20. På PC med utviklerverktøy: simuler feil i `localStorage.setItem`. Matvare-/mål-/måltidslagring, sletting og arkivering skal beholde tidligere lagrede data. Et åpent utkast skal beholdes for nytt forsøk, uten suksessmelding.
21. Vent på «Offline-filer klare», last om med nett og bruk flymodus. Gjenta matvare, måltid, favoritt, mål, eksport og gjenåpning helt offline. Test Safari og installert PWA separat.
22. Når en senere testoppdatering er tilgjengelig: la et Fuel-skjema stå ulagret. PWA skal ikke laste det bort. Lagre/lukk først, og bruk deretter sikker oppdatering. Kontroller fortsatt treningslogging og kladder.
23. På en isolert testkopi: avbryt nullstilling. Bekreft så nullstilling og kontroller at matvarer/favoritter/maler beholdes og at gjenopprettingskopien inneholder de slettede registreringene. Prøv også lagringsfeil.

## Isolert Codespaces-forhåndsvisning på port 3000

Opprett Codespaces fra `feature/fuel-2-v7` etter godkjent feature-push. Kontroller at branch og commit samsvarer med leveranserapporten før du starter. Kommandoene nedenfor kopierer appfilene fra denne utsjekkingen til en separat mappe under `/tmp`. De endrer ikke main eller GitHub Pages. Ved testing av fremtidige ulagrede endringer må du fortsatt kopiere arbeidsfilene; `git archive HEAD` inkluderer bare det som er committet.

Etter godkjent commit/push av **kun feature-branchen**, uten PR/merge/Pages-publisering:

1. Opprett en ny Codespace fra `AlexHaug91/Hybrid-Performance-Hub`, velg `feature/fuel-2-v7` under branch.
2. I terminalen, fra repositoryets rot:

```bash
git branch --show-current
git rev-parse HEAD

preview_dir="$(mktemp -d /tmp/hybrid-fuel-preview.XXXXXX)"
mkdir -p "$preview_dir/Hybrid-Performance-Hub"
cp index.html pwa.js sw.js manifest.webmanifest "$preview_dir/Hybrid-Performance-Hub/"
cp -R icons "$preview_dir/Hybrid-Performance-Hub/"
printf 'https://%s-3000.%s/Hybrid-Performance-Hub/\n' \
  "$CODESPACE_NAME" \
  "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
python3 -m http.server 3000 --bind 0.0.0.0 --directory "$preview_dir"
```

3. Kontroller først at port 3000 er ledig. Under **Ports**, bruk port 3000 med **Private** og protokoll **HTTP** til Python-serveren. Codespaces gir nettleseren HTTPS foran serveren.
4. Åpne den utskrevne HTTPS-adressen med hele `/Hybrid-Performance-Hub/`-undermappen. Bruk samme adresse på iPhone og logg inn på GitHub ved behov. Ikke åpne `localhost:3000` på egen PC/iPhone.
5. Vent på offline-klargjøring og last om én gang med nett. Service-worker-scope skal være denne undermappen. Test deretter flymodus og eventuelt Legg til på Hjem-skjerm.
6. Safari og installert iPhone-PWA kan ha forskjellige lokale data. Bruk testdata og egen eksport/import; ingenting synkroniseres automatisk. Produksjonsappen på GitHub Pages bruker en annen origin og påvirkes ikke.

Ingen Pages-konfigurasjon eller publisering trengs for denne forhåndsvisningen.

## Filer

Nye:

- `MILESTONE_12_TESTING.md`
- `tests/fuel.test.cjs`
- `tests/browser-fuel.py`

Endrede appfiler:

- `index.html`
- `pwa.js`
- `sw.js`

Tilpassede eksisterende tester:

- `tests/browser-hyrox-round-builder.py`
- `tests/browser-multiweek-programs.py`
- `tests/browser-premium-ux.py`
- `tests/browser-week-planning.py`
- `tests/browser-workout-cards.py`
- `tests/browser-workout-management.py`
- `tests/offline-pwa-data.test.cjs`
- `tests/week-planning.test.cjs`
- `tests/workout-management.test.cjs`

## Begrensninger

- Næringsverdier er brukerens egne opplysninger; ingen ekstern database eller kontroll av emballasjen inngår.
- Åpne Fuel-utkast er i minnet, med forkastelses-/oppdateringsvern. De overlever ikke garantert en tvungen OS-avslutning. Treningskladder er fortsatt automatisk lokalt lagret.
- Fysisk iPhone, Safari-tastatur, VoiceOver og installert iOS-PWA må testes manuelt. Chromium-emulering er ikke en fysisk iPhone.
- Lagergrenser og nettleserkvoter kan kreve eksport og eksplisitt opprydding over tid. Ingen automatisk sletting av historikk utføres.
