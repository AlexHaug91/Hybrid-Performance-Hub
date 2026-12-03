# Milepæl 10: Øvelsesbibliotek

Branch: `feature/exercise-library-v5`. Utgangspunkt: main `c216ca988fe0b711aa5015e57f28888821ed4cb8`.

Implementasjonen skal gjennomgås før commit, push eller publisering. Synlig appversjon er fortsatt **4.1.0**, JSON-versjon er fortsatt **1**, og eksisterende lagringsnøkler er beholdt. Det skjer ingen automatisk migrering eller kobling av gamle øvelsesnavn.

## Innhold og datamodell

Standardkatalogen inneholder **79 oppføringer**:

| Kategori | Antall |
| --- | ---: |
| Strength | 50 |
| Running | 8 |
| Conditioning | 12 |
| HYROX | 9 |

HYROX-oppføringene inkluderer løping og alle åtte konkurransestasjonene. SkiErg, roing og løping finnes også som generelle treningsformer; HYROX-oppføringene beskriver konkurransekonteksten og bruker eksisterende stasjonskoder. Det er ikke lagt inn generelle konkurransevekter eller andre personlige treningsverdier.

Katalogen er en uforanderlig, lokal `BUILTIN_EXERCISES` med `EXERCISE_CATALOG_VERSION = 1` i det eksisterende inline-scriptet. Dette bevarer de eksisterende testenhetenes innlasting av appen og krever ingen ny nettverksressurs eller avhengighet. Standardoppføringene kan ikke redigeres eller arkiveres gjennom brukergrensesnittet.

Hver oppføring har:

- `id`: stabil ID som `strength.bench_press`, `running.easy_run` eller `hyrox.farmers`.
- `name`, `description` og `safety`: tekst på bokmål og engelsk.
- `keywords`: norske og engelske søkeord.
- `technique` og `mistakes`: norske og engelske lister.
- `categories`, `primaryMuscles`, `secondaryMuscles`, `movement` og `equipment`.
- `difficulty`, `measurement`, `units`, `alternatives`, `goals` og `builders`.
- `hyroxStation`: eksisterende stasjonskode når oppføringen brukes i HYROX.

Metadata beskriver øvelsen. Sett, repetisjoner, faktisk belastning, tid, fart og distanse ligger fortsatt i øktplanen og treningsloggen.

## Standardiserte metadata og fremtidig programbygger

`LIBRARY_SCHEMA` dokumenterer tillatte verdier. Kategorier er `Strength`, `Running`, `Conditioning` og `HYROX`. Vanskelighetsgrad er `Beginner`, `Intermediate`, `Advanced` eller `Expert`. Det er øvelsens krav, ikke brukerens erfaringsprofil.

Treningsmål er `Muscle gain`, `Strength`, `Endurance`, `General fitness`, `HYROX performance` og `Weight management`. Måletype er `sets_reps`, `reps`, `time` eller `distance`. Byggere bruker dagens interne navn `mixed`, `interval` og `hyrox_rounds`.

Muskelgrupper og utstyr har faste koder med oversatte visningsnavn. Bevegelsesmønstre inkluderer blant annet `horizontal_push`, `vertical_push`, `horizontal_pull`, `vertical_pull`, `squat`, `hinge`, `lunge`, `carry`, `run` og `anti_rotation`. Egne øvelser får mønsteret `custom`; det gjøres ingen gjetning basert på navnet.

Det dokumenterte søkegrensesnittet er:

```js
queryExerciseLibrary({
  category: 'Strength',
  primaryMuscle: 'chest',
  equipment: 'barbell',
  difficulty: 'Intermediate',
  movement: 'horizontal_push',
  measurement: 'sets_reps',
  goal: 'Strength',
  builder: 'mixed'
});

// Alle nødvendige utstyrskoder må være tilgjengelige; kroppsvekt krever ikke utstyr.
queryExerciseLibrary({ availableEquipment: ['dumbbells', 'bench'] });

// Fritekstsøk er en egen bekvemmelighet, ikke grunnlaget for programregler.
queryExerciseLibrary({ query: 'bench press', favorites: true });
```

`primaryMuscle` matcher primærmuskler, mens `muscle` også omfatter sekundærmuskler. `equipment` velger øvelser med én bestemt utstyrstype; `availableEquipment` krever at alt nødvendig utstyr finnes i listen. Ulike filtre kombineres med OG. Arkiverte egne øvelser utelates med mindre det andre argumentet er `true`.

Det er ikke utviklet automatisk programgenerering, automatiske progresjonsforslag, AI eller personlige helseprofiler.

## Bibliotek, søk og tilgjengelighet

En egen navigasjonsside heter Øvelsesbibliotek. På små skjermer brukes den korte synlige etiketten «Øvelser», med fullt tilgjengelig navn. Det eksisterende mørke designet er videreført.

Søk støtter begge språk uavhengig av valgt språk. Store/små bokstaver og vanlige norske tegn normaliseres (`æ` → `ae`, `ø` → `o`, `å` → `a`). Navn, søkeord, muskelgrupper og utstyrsnavn inngår. Kategori, muskelgruppe, utstyr, vanskelighetsgrad og favoritter kan kombineres og nullstilles.

Detaljer viser beskrivelse, muskler, utstyr, nivå, teknikk, vanlige feil, sikkerhetsmerknader og alternativer. Ingen bilder, videoer eller eksterne API-er er innført.

Velgeren i øktbyggeren bruker en vanlig HTML-dialog med tastaturfangst fra nettleseren, Escape og tydelig lukkeknapp. Fokus går til søket ved åpning og tilbake til byggeren ved lukking. Søk og filtrering tegner bare bibliotekresultatene om, ikke øktbyggerens inputfelt. Lange navn brytes også i øktbyggeren og loggingen. Bekreftelsesmeldinger blokkerer ikke trykk på kontrollene under dem.

## Favoritter og egne øvelser

Favoritter lagres som det valgfrie `data.favoriteExerciseIds`, uten duplikater og med stabile ID-er. Et favorittvalg endrer ikke maler eller historikk.

Egne øvelser lagres i det valgfrie `data.customExercises`. ID-er har prefikset `custom-exercise-` og en unik identifikator. Brukeren velger navn, kategori, primære/sekundære muskler, utstyr, vanskelighetsgrad, måletype, enheter, beskrivelse og teknikknotater. Egen tekst oversettes ikke automatisk.

Det finnes et eksplisitt valg av HYROX-målemodell. For en egen bæreøvelse med kg per hånd velges Farmers Carry-modellen; appen avviser en kombinasjon som ellers ville tolket bare kg per hånd som totalvekt. Native HYROX-felter, stasjonskoder og belastningsmodeller er beholdt.

Redigering endrer bare katalogoppføringen. Eksisterende øktkopier og programplaner oppdateres ikke automatisk. Egne øvelser arkiveres i stedet for å slettes; de kan gjenopprettes med samme ID. Referanser og favoritter beholdes under arkivering.

Lagring bruker en kandidat og den eksisterende lokale lagringsfunksjonen. Ved feil beholdes tidligere data og det åpne skjemaet/forslaget. Brukeren kan forsøke igjen; det vises ingen falsk bekreftelse. Ulagrede egne øvelser inngår i avslutningsvarselet og PWA-oppdateringsbarrieren.

## Integrasjon med øktbyggerne

«Velg fra øvelsesbibliotek» finnes i dagens bygger. Manuell innskriving, kopiering, flytting og sletting av øvelsesdeler er fortsatt tilgjengelig. Samme bibliotekøvelse kan legges til flere ganger med uavhengige planverdier.

En valgt del får de valgfrie feltene:

```js
{
  libraryId: 'strength.bench_press',
  librarySnapshot: {
    id: 'strength.bench_press',
    name: { nb: 'Benkpress', en: 'Bench press' },
    measurement: 'sets_reps',
    units: ['kg', 'reps'],
    hyroxStation: 'strength'
  }
}
```

Resten av delen beholder dagens `name`, `dose`, `target`, `unit`, eventuelle `intervalPlan` eller `hyrox`-data. En kobling kan fjernes eksplisitt uten at disse verdiene eller tidligere logger endres. Det lagres ingen levende kobling til katalogens nyeste navn.

- **Styrke:** Brukeren fyller selv inn dosering, mål og enhet. Ingen generisk treningsvekt eller antall sett velges automatisk av biblioteket.
- **Intervaller:** Tid eller distanse må angis eksplisitt før tillegging. Fartsmål er valgfritt. Eksisterende `intervalPlan`, fart/tempo, pause, oppvarming og nedjogging beholdes. En uegnet øvelse avvises med beskjed; byggetypen konverteres ikke.
- **HYROX:** Velgeren finnes både samlet og per runde/før/etter rundene. Den opprinnelige nedtrekksmenyen er beholdt. Del- og runde-ID-er beholdes ved bytte; nye deler får nye ID-er. Uferdige, ugyldige målefelt må avklares før erstatning, slik at tekst ikke forsvinner ubemerket.
- **Programmer:** Eksisterende programbygger åpner de samme øktbyggerne. Bibliotekvalg følger valget mellom én forekomst og senere upåbegynte forekomster. Originalmal og allerede lagrede programkopier endres ikke automatisk.

## Alternative øvelser og bekreftet bytte

Alternativer er kuraterte koblinger mellom stabile ID-er. De er mulige erstatninger, ikke påstander om lik treningsvirkning. Et tidligere favoritt- eller tekstfilter skal ikke skjule alternativene.

Før byttet vises gammel øvelse, ny øvelse, opprinnelig plan, ny måletype og relevante enheter. Brukeren kan endre verdiene, avbryte eller bekrefte.

Belastning og fart overføres ikke automatisk til en annen øvelse. Kompatibel mengde kan beholdes, men vises for kontroll. kg per hånd og totalvekt omregnes aldri automatisk. Bytte til en annen native stasjon gjennom den gamle stasjonsmenyen fjerner en eventuell utdatert bibliotekkobling. Brukerens egne omdøpinger beholdes.

## Historikk, kladder og JSON

Bibliotekreferanse og navnesnapshot videreføres gjennom `buildLogState`, historiske øvelser, delvis lagring, kladder, HYROX og kortvarianten. Gamle økter uten referanser fungerer som før. Forrige-resultatforslag blander ikke forskjellige bibliotekidentiteter med samme navn.

Endringer i egendefinerte definisjoner oppdaterer aldri gamle øktplaner, programforekomster eller faktiske resultater. Sammenleggbare kort bruker også bibliotekidentiteten når to øvelser ellers har samme navn og plan.

JSON-versjon 1 og følgende lagringsnøkler er uendret:

- `hyrox_performance_hub_v1`
- `hyrox_performance_hub_v4_drafts`
- `hybrid_ui_language`
- Eksisterende nøkler for importjournal og gjenopprettingskopi.

De nye feltene er valgfrie og eksporteres gjennom dagens eksport. Validering avviser blant annet ugyldige typer, ID-er, kollisjoner, favorittduplikater, ukjente standardreferanser og manglende/ugyldige snapshots. Alle nye tekstverdier escapes før HTML-visning.

En manglende egen definisjon kan fortsatt leses gjennom et gyldig, beholdt snapshot med en korrekt `custom-exercise-…`-ID. Det hindrer at en manglende katalogoppføring gjør historikk eller en plan uleselig. En løs ID uten snapshot avvises. Arkivering beholder selve definisjonen.

Eksisterende importjournal, sikkerhetskopi og tilbakeføring er beholdt. Import avvises mens et bibliotekskjema eller et øvelsesforslag er åpent. Eldre sikkerhetskopier uten bibliotekfelter importeres fortsatt. En eldre appversjon kan avvise eller ignorere nye bibliotekfelter; bruk den nye versjonen når bibliotekdata skal bevares.

## Offline og PWA

Katalogen og alle veiledningene følger inline-koden og er tilgjengelige uten nett etter klargjøring. De samme syv ressursene caches; det er ikke lagt til eksterne nettverksavhengigheter. Intern release er koordinert i HTML, `pwa.js` og `sw.js`; synlig versjon er fortsatt 4.1.0.

Scope er fortsatt `/Hybrid-Performance-Hub/`. Egne øvelser, favoritter, logger og kladder lagres lokalt også offline. Nettleserlagring og appressurscache er fortsatt separate. Safari og installert PWA kan ha separate datalagre; ingen automatisk synkronisering er lagt til.

## Tester

Kjør:

```bash
node --test tests/*.test.cjs
for test_script in tests/browser-*.py; do
  PYTHONDONTWRITEBYTECODE=1 python3 "$test_script" || break
done
git diff --check
```

Baseline før implementering: 550/550 automatiserte tester og alle 14 eksisterende Chromium-skript bestod. Nye tester ligger i `tests/exercise-library.test.cjs` og `tests/browser-exercise-library.py`. De tidligere testfilene er beholdt.

Siste komplette kjøring: **628/628 automatiserte tester bestod** (550 eksisterende og 78 nye). **Alle 15 Chromium-skript bestod** (14 eksisterende og 1 nytt). Bibliotekskriptet er i tillegg kjørt på nytt med eksplisitte Tab/Shift+Tab-kontroller, fokusretur og redusert viewport-høyde. Alle fire bredder bestod. `git diff --check` var uten feil.

| Chromium-skript | Resultat |
| --- | --- |
| browser-advanced-interval-builder.py | Bestått |
| browser-drafts-distance.py | Bestått |
| browser-exercise-library.py | Bestått, alle fire bredder |
| browser-free-workout-builder.py | Bestått |
| browser-history.py | Bestått |
| browser-hyrox-exercise-picker.py | Bestått |
| browser-hyrox-round-builder.py | Bestått |
| browser-import.py | Bestått |
| browser-logging-cards-shortened.py | Bestått |
| browser-multiweek-programs.py | Bestått |
| browser-offline-pwa.py | Bestått |
| browser-premium-ux.py | Bestått |
| browser-week-planning.py | Bestått |
| browser-workout-cards.py | Bestått |
| browser-workout-management.py | Bestått |

Under kvalitetssikringen ble følgende rettet og regresjonstestet: søk på utstyrsnavn, filtre som skjulte alternativer, lange navn som utvidet mobilvisningen, korrekt HYROX-rekkefølge før/i/etter runder, bevaring av uferdige HYROX-felt, eksplisitt modell for egne øvelser med kg per hånd og en importgrense som tidligere ville avvist mer enn 100 favoritter.

Den nye nettlesertesten bruker faktisk offline-frakobling og reelle UI-handlinger ved 1280, 320, 375 og 393 piksler. Den dekker søk, kombinerte filtre, detaljer, favoritter, egne øvelser med farlig/lange tekstverdier, lagringsfeil og nytt forsøk, alle byggere, alle HYROX-stasjoner, egne bæreøvelser, kansellert bytte, programforekomst, kortvariant, logging, folding, historikk, eksport/import, gjenopprettingskopi og omstart.

## Begrensninger og manuell testplan

- Første klargjøring av offline-filene krever nett.
- Egne øvelser trenger brukerens egne, fornuftige metadata; appen kontrollerer struktur, men vurderer ikke kvaliteten på teknikknotater eller medisinsk egnethet.
- Alternativer er kuraterte forslag. Brukeren vurderer belastning og egnethet, og biblioteket beregner ikke likeverdig treningseffekt.
- Det finnes ingen bilder/videoer, skysynkronisering eller programgenerator i denne milepælen.
- Fysisk iPhone, Safari-tastatur, VoiceOver og installert iOS-PWA må kontrolleres manuelt. Chromium i mobilvisning er ikke en fysisk iPhone.

Manuelle kontroller på PC og fysisk iPhone:

1. Åpne Øvelsesbibliotek. Søk på norsk og engelsk, også med store bokstaver og `loping`/`frontboy`. Kombiner alle filtrene, prøv tomt resultat og nullstill.
2. Åpne teknikk og alternativer. Bytt språk og kontroller standardtekstene. Bruk Tab/Shift+Tab, Enter og Escape på PC og VoiceOver på iPhone.
3. Marker/fjern favoritter. Lukk appen, åpne igjen og kontroller at favorittene er beholdt uten duplikater.
4. Opprett en egen øvelse med et langt navn, egne notater og flere utstyrsvalg. Rediger, arkiver og gjenopprett. Egne tekster skal være uendret ved språkbytte.
5. Legg samme styrkeøvelse til to ganger, med ulike sett/reps/vekter. Kopier og flytt den. Åpne biblioteket mens tastaturet er synlig; tidligere innskrevne verdier og rulleposisjon skal beholdes.
6. Bytt til et alternativ. Kontroller gammel/ny øvelse og enhet, avbryt først og bekreft etterpå. Kontroller at vekt ikke overføres blindt. Prøv også å fjerne bare bibliotekkoblingen.
7. Bygg tids- og distanseintervaller med løping, roing og SkiErg. Prøv tempo 5:30 min/km og kontroll av faktisk distanse/tid under logging.
8. Velg alle HYROX-stasjonene fra biblioteket, før, i og etter rundene. Kontroller Farmers Carry med kg per hånd. Opprett en egen bæreøvelse med den eksplisitte Farmers Carry-målemodellen. Avbryt et bytte til Sled Push og kontroller at vekt aldri tolkes som totalvekt uten videre.
9. Legg til en bibliotekøvelse i én programforekomst. Kontroller originalmalen og neste uke. Gjør en separat endring for senere forekomster. Gjennomfør en forkortet økt, lagre delvis, fold kort og fortsett etter omstart.
10. Vent på «Offline-filer klare», slå på flymodus og gjenta søk, favoritter, egen øvelse og logging. Test både Safari og installert app. Kontroller JSON-eksport/import med både gammel sikkerhetskopi og nye bibliotekdata, og last ned gjenopprettingskopien.

Ikke importer testdata over den eneste kopien av ekte treningshistorikk. Behold en separat eksport før manuell importtesting.
