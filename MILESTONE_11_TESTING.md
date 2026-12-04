# Milepæl 11: Personlig Hybrid og smart programbygger

Arbeidsbranch: `feature/personal-hybrid-smart-program-v6`.
Utgangspunkt: main `e521c18e1e066fd1ab1829edeacb517b01527ea8`.
Synlig appversjon: **4.1.0**, uendret. JSON-versjon: **1**, uendret.

Ingen commit, push, Pull Request, merge eller publisering skal gjøres før separat godkjenning.

## Implementert

- Valgfri treningsprofil som opprettes, hoppes over og redigeres uten førstegangsveiviser som tvinger gamle brukere gjennom nytt oppsett.
- Eget fritekstmål på Oversikt, med valgfri dato og fokus. Mål kan endres eller fjernes uten å endre profilen eller historikken.
- «Lag mitt treningsprogram» i Plan og fra Oversikt: tre steg, tilbakeknapp, forhåndsvisning, redigering og eksplisitt godkjenning.
- Deterministiske forslag på 6, 8 eller 12 uker, med 2–7 økter på valgte ukedager.
- Øvelsesvalg fra de 79 standardoppføringene i eksisterende bibliotek, med utstyrs-, nivå-, preferanse- og unngå-filtre.
- Forsiktig progresjon i repetisjoner eller varighet og lettere restitusjonsuker. Ingen antatte personlige arbeidsvekter eller maksfarter.
- Redigering gjennom eksisterende program-, styrke-, intervall- og HYROX-byggere, inkludert bibliotekbytte før godkjenning.
- Generelle tekster og nøytrale treningssteder for nye installasjoner. Road to Pro er fjernet fra navigasjonen, mens gamle Pro-data beholdes.

## Generelle standarder og gamle data

Gamle `defaultWorkouts` er beholdt som en skrivebeskyttet sammenligningsreferanse, `legacyDefaultWorkouts`. Nye installasjoner får generelle eksempelmaler med samme stabile økt-ID-er, tomt treningssted og beskjed om at innhold, fart og mengde må tilpasses. Fire gyldige maler beholdes, slik at appens eksisterende krav om minst én mal og gamle øktvalg fortsatt fungerer.

`load()` skriver ikke om eksisterende data. Lagrede steder, titler, øvelser og planer beholdes ordrett. Språkvisningen kjenner igjen både gamle og nye, uendrede standardmaler uten å endre lagret innhold.

Personlige København-/Pro-tekster, fast frokost og vektøkningsrettet veiledning er fjernet fra den generelle brukerflaten. Nye, generiske kostholdsmål i standardinnstillingene er manuelle startverdier, ikke beregnede personlige anbefalinger. Lagrede innstillinger fra tidligere versjoner endres ikke. Den gamle `settings.gain`-verdien beholdes i data og ved lagring av innstillinger; den tilbys ikke lenger som et universelt mål om vektøkning. Kostholdsstatistikken viser faktiske endringer mellom veiinger.

`data.pro` og tidligere registreringer beholdes i lagring, eksport og import. Den tidligere Pro-fanen er skjult og kan ikke aktiveres gjennom normal navigasjon. Gamle PWA-returtilstander og `nav('pro')` går til Oversikt. Også eksplisitt nullstilling av logger/veiinger lar nå de skjulte Pro-verdiene stå.

## Nye valgfrie JSON-felter

### `trainingProfile`

```js
{
  version: 1,
  experience: 'beginner',
  goal: 'general',
  sessions: 3,
  days: [1, 3, 5],
  minutes: 45,
  equipmentPreset: 'bodyweight',
  equipment: ['bodyweight'],
  avoidExerciseIds: [],
  preferredExerciseIds: [],
  avoidMovements: [],
  preferences: [],
  notes: ''
}
```

- Erfaring: `beginner`, `some`, `experienced`, `very_experienced`.
- Mål: `muscle_gain`, `strength`, `weight_loss`, `endurance`, `hyrox`, `general`.
- Økter: heltall 2–7. Ukedager bruker eksisterende kalenderkoder 0=søndag til 6=lørdag, uten duplikater. Antallet tilgjengelige dager må være minst like stort som antallet økter. Hybrid velger nøyaktig ønsket antall treningsdager blant disse. Ved nøyaktig like mange dager brukes alle, som før.
- Tid: 30, 45, 60, 75 eller 90 minutter.
- Utstyrspreset: `full`, `limited`, `home`, `bodyweight` eller `custom`. Den konkrete utstyrslisten er det generatoren bruker; brukeren må kontrollere forhåndsvalgene.
- Treningsformer: `strength`, `running`, `conditioning`, `hyrox`. Tom liste betyr at alle former er tillatt.
- Øvelsesreferanser bruker stabile bibliotek-ID-er. Praktiske notater har grense på 1000 tegn.

Erfaringsnivå er en egenskap ved brukerens planvalg. Øvelsens `difficulty` er fortsatt egen bibliotekmetadata.

### `trainingGoal`

```js
{ text: 'Mitt eget mål', date: null, focus: 'Mitt eget fokus' }
```

Målteksten er påkrevd ved lagring og begrenset til 500 tegn. Fokus er valgfritt, maksimalt 1000 tegn. Dato er `null` eller en gyldig ISO-kalenderdato. Målet fjernes eksplisitt, ikke ved at en profilendring nuller det.

Programveiviseren kan bruke treningsmålet som grunnlag for dette kortet. Brukeren må velge dette eksplisitt. Et eksisterende fritekstmål erstattes bare etter en egen bekreftelse.

### Genereringsgrunnlag og estimater

Et generert program får valgfri `generation` med algoritmeversjonen `hybrid-rules-v1`, en kopi av profilvalgene og forklaringer/advarsler. Dette er opphavet til forslaget, ikke en levende kobling som senere profilendringer oppdaterer.

Øktmaler og programplaner får valgfri `planning`:

```js
{
  algorithm: 'hybrid-rules-v1',
  minutes: 29,
  effort: 'light',
  edited: false,
  week: 1
}
```

Etter manuell redigering av planen markeres estimatet som utdatert (`edited: true`, `minutes: null`). Brukerflaten ber da om ny vurdering av tiden. Faktisk gjennomført varighet kommer fortsatt fra treningsloggen.

Alle nye felter valideres ved lagring/import. Type-, enum-, lengde-, dato-, referanse- og ID-kontroller er lagt til uten å fjerne den eksisterende beskyttelsen mot prototypefelt eller HTML/JavaScript-injeksjon.

## Generatorens grensesnitt og regler

```js
const suggestion = generateSmartProgram(profile, {
  name: 'Mitt program',
  startDate: '2027-01-04',
  length: 8,
  language: 'nb'
}, 'unique-identity-seed');
// { program, workouts, warnings, profile }
```

Resultatet er deterministisk gitt de samme profilvalgene, programvalgene, identitetsfrøet og katalogversjonen. Generatoren bruker ikke DOM, nettverk, personlige resultater, matinntak, Pro-verdier eller kalorimål. Identitetsfrøet opprettes av veiviseren; generatoren behøver ikke tilfeldige eller tidsbaserte verdier for å bygge innholdet.

Reglene:

1. Filtrer standardbiblioteket etter tilgjengelig utstyr, øvelsesnivå, konkrete øvelser og bevegelser som skal unngås.
2. Velg øktfordeling etter treningsmål og antall økter. Når flere dager er tilgjengelige, vurderes alle mulige utvalg. Unngå først tilstøtende moderate økter med overlappende primærmuskelbelastning, fordel deretter hvile og begrens sammenhengende treningsdager. Også ukeskillet vurderes. Lagrede programmer endres aldri automatisk av nye profilvalg. Styrkemål bruker helkropp eller over-/underkroppsfordeling. Kondisjon kombinerer rolige økter, begrensede kvalitetsøkter og styrkestøtte. HYROX kombinerer styrke, utholdenhet og tilgjengelige stasjoner.
3. Foretrekk eksplisitt valgte, kompatible øvelser. Ukjente eller uegnede preferanser blir ikke tvunget inn.
4. Begrens moderate økter til maksimalt to per uke for nybegynnere og tre for øvrige nivåer. Nærliggende dager med overlappende primærmuskelbelastning gjøres lettere, også over ukeskillet.
5. Ved 6–7 økter brukes flere lette teknikk-, utholdenhets- eller restitusjonsorienterte økter. Det betyr ikke sju harde treningsdager.
6. Øk repetisjoner eller varighet forsiktig gjennom perioden. Hver fjerde uke reduseres. Disse ukene har kopier som gjør det mulig å angre restitusjonsendringene gjennom dagens programbygger.
7. Fyll ikke inn ukjente vekter eller løpehastigheter. Planverdier er forslag og markeres aldri som utførte resultater.
8. Beregn forsiktige tidsanslag med omtrent fem minutter oppvarming, tre minutter avslutning, arbeid, hvile og overganger. Forslagene holder seg innenfor valgt maksimal tid. Dette er ikke en garanti for faktisk varighet eller et krav om å bruke hele tidsrammen.

Praktiske fritekstnotater lagres og vises for gjennomgang, men tolkes ikke automatisk. Begrensninger som skal styre øvelsesutvalget må angis gjennom de strukturerte valgene.

Ved begrenset utstyr kan det mangle passende trekk-, lår- eller kondisjonsøvelser i standardkatalogen for et bestemt nivå. Appen forklarer manglene og foreslår kontroll av utstyr eller manuell tilpasning. Hvis ingen tillatte øvelser finnes, avvises genereringen uten lagring. HYROX-forslag bruker utvalgte stasjoner og er ikke komplette konkurransesimuleringer eller automatisk tilordnet Men's Open/Pro.

Egne bibliotekøvelser velges ikke automatisk av generatoren. De kan legges til gjennom biblioteket og den vanlige byggeren ved gjennomgang.

## Eksisterende programmodell og atomisk godkjenning

`programDraft` er fortsatt programutkastet. `smartDraft` holder bare nye maler og godkjenningsvalg i minnet. Det er ikke innført et parallelt system for lagrede programmer.

- Forhåndsvisning lager ingen lagrede eller skjulte øktmaler.
- Nye maler opprettet fra den eksisterende byggeren inne i et smart forslag holdes også i minnet.
- Brukeren kan åpne uker, se planlagte øvelser, bytte via biblioteket, redigere verdier, flytte, kopiere og fjerne forekomster.
- `saveProgram()` godkjenner et samlet kandidatsnapshot. Brukte, nye `programOnly`-maler og programmet skrives sammen til den eksisterende hovednøkkelen.
- Forslag som er fjernet før første godkjenning, etterlater ikke ubrukte maler eller referanser.
- Programmet lagres som inaktivt. Aktivering og overlapp håndteres av den eksisterende, eksplisitte mekanismen.
- En ID-kollisjon avvises fremfor å erstatte et lagret program.
- En lagringsfeil beholder gamle data samt hele forslaget for nytt forsøk.

Forekomstene beholder egne `program-occ-…`-ID-er, gyldige malreferanser og selvstendige `plan`-kopier. Flytting av startdato bruker fortsatt dagens kalenderlogikk og `programFreezeDates()`. Historiske og påbegynte økter beskyttes av de eksisterende logg-/forekomst-ID-ene og snapshots.

Programuker er syvdagersperioder fra startdato, ikke nødvendigvis mandag–søndag. Valgte ukedager omregnes til riktige offset-verdier. Årsskifte og sommer-/vintertid er testet.

## Train, Fuel og Connect

Dataansvaret er konkret, uten et nytt rammeverk:

- Train: `trainingProfile`, `trainingGoal`, `workouts`, `programs`, logger og treningskladder.
- Fuel: eksisterende `nutrition` og manuelle innstillinger, uendret registreringsflyt.
- Connect: ingen data eller backend er innført i denne milepælen.

Treningsprogrammet avhenger ikke av kostholds-, community-, konto- eller betalingsdata. Det er ingen nye eksterne datakall, brukerkontoer eller automatisk dataoverføring.

## JSON, historikk og PWA

Lagringsnøklene `hyrox_performance_hub_v1`, `hyrox_performance_hub_v4_drafts`, språkvalget og eksisterende importjournal/gjenopprettingskopi er beholdt. Gamle sikkerhetskopier uten profil og treningsmål importeres fortsatt. Nye sikkerhetskopier inkluderer dem og genereringsgrunnlaget.

Import krever at profil-, mål- og programutkast lagres eller lukkes først. Eksisterende transaksjon og tilbakeføring ved importfeil er beholdt. Eldre appversjoner kan ignorere eller avvise de nye feltene; bruk den nye versjonen for sikkerhetskopier med disse dataene.

Katalog, generator og veiledninger følger dagens inline-script. De samme syv appressursene caches, og service-worker-scope er fortsatt `/Hybrid-Performance-Hub/`. Intern ressursrelease er koordinert i HTML, `pwa.js` og `sw.js`.

Profil-, mål-, veiviser- og programutkast inngår i oppdateringsbarrieren og avslutningsvarselet. Nettlesere garanterer ikke avslutningsvarsler ved OS-avslutning på iPhone. Ulagrede forslag er bare i minnet; godkjenn/lagre før appen lukkes. Vanlige treningskladder bruker fortsatt automatisk lokal lagring.

## Automatiserte kontroller

```bash
node --test tests/*.test.cjs
for browser_test in tests/browser-*.py; do
  PYTHONDONTWRITEBYTECODE=1 python3 "$browser_test" || break
done
git diff --check
```

Baseline før implementering: 628/628 automatiserte tester og alle 15 eksisterende Chromium-skript bestod.

Nye testfiler:

- `tests/personal-smart-program.test.cjs`
- `tests/browser-personal-smart-program.py`

Sju eksisterende nettlesertester har fått navigasjonssveipet oppdatert fra den bevisst fjernede Pro-fanen til Øvelsesbibliotek. De øvrige scenarioene og datakontrollene er beholdt. Ingen testfiler er slettet.

Komplett kjøring før rettingen av tilgjengelige dager: **849/849 automatiserte tester bestod** (628 eksisterende og 221 nye). **Alle 16 Chromium-skript bestod** (15 eksisterende og ett nytt). Ingen JavaScript-feil eller horisontal rulling ble påvist i de nye flytene ved 320, 375, 393 og 1280 piksler. `git diff --check` var uten feil.

Alle følgende nettleserskript bestod: `browser-advanced-interval-builder.py`, `browser-drafts-distance.py`, `browser-exercise-library.py`, `browser-free-workout-builder.py`, `browser-history.py`, `browser-hyrox-exercise-picker.py`, `browser-hyrox-round-builder.py`, `browser-import.py`, `browser-logging-cards-shortened.py`, `browser-multiweek-programs.py`, `browser-offline-pwa.py`, `browser-personal-smart-program.py`, `browser-premium-ux.py`, `browser-week-planning.py`, `browser-workout-cards.py` og `browser-workout-management.py`.

Sju oppdaterte navigasjonstester: `browser-free-workout-builder.py`, `browser-hyrox-round-builder.py`, `browser-multiweek-programs.py`, `browser-offline-pwa.py`, `browser-premium-ux.py`, `browser-week-planning.py` og `browser-workout-management.py`. Bare den bevisst fjernede Pro-destinasjonen er erstattet med biblioteket; de øvrige testscenarioene er beholdt.

Under kvalitetssikringen ble blant annet en gjenværende København-tekst i sidefoten, navigasjon til uker i et ulagret forslag, prioritering av tilgjengelige knebøyøvelser, reversible restitusjonsuker og håndtering av en minimal gammel PWA-returtilstand rettet og regresjonstestet.

Den statiske ZIP-testpakken ble også åpnet på port 3000 med riktig undermappe og standard Python-server. Service-worker-scope, offline-omlasting og generering av et seksukersprogram bestod. Det ble ikke skrevet til treningslageret under denne kontrollen.

## Rettelse etter manuell testing: tilgjengelige treningsdager

Profilens `days` angir nå dager brukeren kan trene, ikke et krav om at alle dagene skal fylles. Det kreves minst like mange tilgjengelige dager som ønskede økter. Ved for få dager viser både profilskjemaet og veiviseren ønsket antall og antallet som er valgt. Endring av øktantall legger ikke lenger til eller fjerner avkryssede dager automatisk. Ledetekst og veiledning er oppdatert på norsk og engelsk.

Ved flere tilgjengelige dager vurderer generatoren alle utvalg med riktig størrelse. Den prioriterer avstand mellom moderate økter med felles primærmuskelbelastning, færre tilstøtende treningsdager, kortere sammenhengende treningsrekker og jevnere hvile. Ukeskillet er med i vurderingen. Eksisterende begrensning av belastning gjelder fortsatt. Hviledager beregnes fra faktisk planlagte dager. Ved nøyaktig like mange dager som økter brukes alle, som før.

Lagrede profiler, programmer, logger og kladder endres ikke automatisk. JSON-felt, lagringsnøkler og synlig appversjon er uendret. Bare den interne ressursreleasen i HTML, PWA-script og service worker er økt til `personal-smart-20261204-2`, slik at rettingen kan oppdateres trygt i offline-cachen.

111 nye automatiserte regresjonstester dekker kombinasjoner av 2–7 økter og 0–7 tilgjengelige dager, dagvalg fra alle ukedager som startdato, alle treningsmål/nivåer, hvile/belastning, valideringsfeil, lagringsfeil, import og bevaring av lagrede data. Alle gyldige ukedagsutvalg kontrolleres også samlet. De opprinnelige scenarioene er beholdt; den eksisterende nettlesertesten krysser nå eksplisitt av tilgjengelige dager ved endring av øktantall.

Ny nettlesertest: `tests/browser-available-training-days.py`. Den tester 5/4 med avvisning, 5/7 med fem valgte dager, nøyaktig 5/5, korrekte hviledager, uendrede lagrede programmer, norsk/engelsk, JSON og offline-omstart på 320, 375, 393 og 1280 piksler.

Etter rettingen består **960/960 automatiserte tester og alle 17 Chromium-skript**. Den nye nettlesertesten bestod på alle fire skjermbredder uten JavaScript-feil eller horisontal rulling. `git diff --check` var uten feil. En separat sammenligning av 144 oppsett med nøyaktig like mange dager som økter gir identiske programforslag som commiten før rettingen.

Manuell kontroll på PC og fysisk iPhone: prøv 5 økter med 7, 5 og 4 tilgjengelige dager i både profil og veiviser. Kontroller fem planlagte økter og to hviledager ved 5/7, at 5/4 avvises tydelig, og at et tidligere godkjent program ikke flyttes når tilgjengeligheten endres.

## Isolert Codespaces-testing uten commit eller push

Branchen og endringene er foreløpig lokale i Codex. Den kan derfor ikke velges som GitHub-branch i en ny Codespace før en separat godkjenning av push. For manuell testing nå kan en statisk testpakke lastes opp i en Codespace uten å endre repositoryet.

Testpakken skal bare inneholde appfilene under `Hybrid-Performance-Hub/`: HTML, PWA-script, service worker, manifest og ikoner. Den inneholder ikke `.git`, nettleserlagring, treningslogger eller hemmeligheter. SHA-256 for pakken: `0040b8c53f75f526fa95f65aada7b57fbcf2accce3f43be197128615d048a008`. Kontrollfilen `Hybrid-M11-preview.sha256` følger rapporten.

1. Last ned testpakken fra rapporten.
2. Åpne en ny Codespace fra repositoryet. Ikke endre eller commit på main.
3. Velg File → Open Folder → `/tmp` i Codespaces, og last opp `Hybrid-M11-preview.zip` dit gjennom filutforskeren. Dette berører ikke Git-arbeidsområdet.
4. Kjør:

```bash
preview_dir="$(mktemp -d /tmp/hybrid-m11-preview.XXXXXX)"
python3 -m zipfile -e /tmp/Hybrid-M11-preview.zip "$preview_dir"
printf 'https://%s-3000.%s/Hybrid-Performance-Hub/\n' \
  "$CODESPACE_NAME" \
  "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
python3 -m http.server 3000 --bind 0.0.0.0 --directory "$preview_dir"
```

5. Under Ports: port 3000, synlighet Private og protokoll HTTP. Codespaces gir nettleseren HTTPS foran serveren.
6. Åpne den utskrevne HTTPS-adressen med hele `/Hybrid-Performance-Hub/`-stien, også på fysisk iPhone. Logg inn på GitHub ved behov.
7. Vent på «Offline-filer klare», last siden på nytt med nett og test deretter uten nett. Safari og installert PWA kan ha egne datalagre.

## Manuell testplan for PC og fysisk iPhone

1. Start på en ny testadresse uten gamle data. Kontroller at ingen personlig København-/Pro-/frokosttekst vises. Hopp over profiloppsettet; bruk vanlig Plan og logging.
2. Opprett et eget fritekstmål, dato og langt fokus. Bytt språk; egne tekster skal være uendret. Rediger og fjern målet.
3. Opprett/rediger profil. Prøv alle fire erfaringsnivåer, alle seks mål, 2 og 7 økter, konkrete ukedager, 30 og 90 minutter samt utstyrspreset og manuelle avkrysninger. Lagrede økter/programmer skal være uendret.
4. Gå frem og tilbake i veiviseren. Forhåndsvis, endre valg, avbryt og kontroller at ingen nye maler er lagret. Prøv også et oppsett som mangler utstyr; les forklaringen.
5. I forhåndsvisningen: åpne en uke fra oversikten, rediger én økt, bytt øvelse via biblioteket, flytt dag, kopier/fjern og opprett en ekstra mal. Kontroller at alt fortsatt er utkast før godkjenning.
6. Godkjenn et program med lagring av profil og mål. Avbryt først erstatning av et eksisterende mål. Bekreft så; program og nye maler skal lagres samlet, uten nye logger eller markeringer som utført.
7. Aktiver programmet. Kontroller Dagens økt, flere økter samme dag, delvis lagring, Fortsett og historikk. Prøv å endre en påbegynt forekomst; historikken skal beholdes. Endre en senere forekomst separat.
8. Prøv restitusjonsuke og angre-funksjonen. Kontroller uker over årsskifte og sommer-/vintertid, og bevaring av loggdato ved endret programstart.
9. Test på 320–393 px, med Safari-tastatur, stor tekst og VoiceOver. Kontroller fokus, felter, dialogrulling og knapper nederst. Chromium-mobilvisning er ikke en fysisk iPhone.
10. Vent på offline-klargjøring, bruk flymodus og opprett/rediger/godkjenn et nytt program. Test også installert PWA og oppdateringsbeskyttelse med et ulagret forslag.
11. Eksporter/importer en testkopi med profil, mål, bibliotekdata, programmer og kladder. Prøv gammel JSON og en ugyldig fil. Kontroller gjenopprettingskopien og at gamle Pro-verdier fortsatt finnes i eksporten.
12. Simuler full/blokkert lagring på PC. Prøv profil, mål, programgodkjenning og import. Åpne utkast skal beholdes med tydelig feil og mulighet for nytt forsøk.

Bruk isolerte testdata og behold en egen eksport før importtesting. Ikke bland testadressen med produksjonsdata.

## Kjente begrensninger

- Generatoren er et konservativt, regelbasert utgangspunkt, ikke en vurdering av faktisk kapasitet eller medisinsk egnethet.
- Begrenset standardkatalog/utstyr kan gi mangelfull muskel- eller stasjonsdekning. Dette vises og må gjennomgås; appen antar ikke at manglende utstyr finnes.
- Tidsanslag gjelder det opprinnelige forslaget, ikke garantert faktisk varighet eller senere manuelle endringer.
- Praktiske fritekstnotater tolkes ikke automatisk.
- Ulagrede forslag og profil-/målskjemaer beholdes i den åpne appen, men har ikke automatisk lagring ved full avslutning.
- Fysisk iPhone, Safari-tastatur, VoiceOver og installert iOS-PWA krever manuell test.
