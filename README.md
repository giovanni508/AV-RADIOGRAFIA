# Radiografia

Il lead di un negozio risponde dal telefono a una domanda per schermata (al massimo 15). Mentre risponde si accendono le 5 aree del negozio (Vendite, Magazzino, Clienti nuovi, Clienti che tornano, Numeri) e dopo ogni area vede «Ecco cosa vedo», con spunti calcolati solo dalle sue risposte. Alla fine «La tua radiografia» e la prenotazione della call 1. Il consulente lo segue dalla **Regia**. Sul Mac gira con dati inventati; **dall'11/12/2026 è pronta per andare online** (Vercel + Supabase, `docs/messa-online.md`), ma non è ancora online. GoHighLevel è **spento** finché non si riempiono le sue variabili (vedi sotto).

- Il lead entra con il suo link personale `/r/<gettone>` (creato dalla Regia) oppure da `/r/nuova` (lascia i dati alla fine, col consenso).
- La Regia (`/regia`) chiede il codice personale: elenco, contatori, scheda con le 5 aree e gli spunti che il lead ha visto, le risposte, i conti e 3 domande consigliate per la call, crea un link.

## Accendere
Doppio clic su `Accendi Radiografia.command`. Accende il database del Mac (Postgres 17 di Homebrew, dati in `dati/pg`, porta 54791 solo su 127.0.0.1), applica le migrazioni che mancano e accende Radiografia. La prima volta crea i dati inventati (Consulente Prova e cinque negozi di esempio); ogni volta mostra il codice della Regia e i link dei lead di prova, e apre http://127.0.0.1:4791/regia.
Codice e link stanno anche in `dati/codici-di-prova.txt`.

Dal telefono **non si apre**: risponde solo a questo Mac. Per vederlo a misura di telefono basta stringere la finestra.

Dati che ci sono già, negozi di prova nuovi (come per la v2, il 09/12/2026): `npm run esempio -- --aggiungi` aggiunge solo i negozi che mancano, senza toccare codici, link e radiografie fatte, e scrive i link nuovi in `dati/codici-di-prova.txt`.

## GoHighLevel (dal 10/12/2026, spento finché non si accende)
Da acceso: chi finisce /r/nuova col consenso diventa un contatto in GoHighLevel (o arricchisce quello che c'è già, senza copie), gli orari e l'appuntamento della call 1 sono quelli del calendario, e un workflow di GoHighLevel può chiedere un link personale per un contatto già nel CRM (`POST /ghl/radiografia`). Regole e casi: `SPEC.md`, sezione «GoHighLevel». Perché così: `docs/adr/0002-collegamento-gohighlevel.md`.
- **Accendere sul Mac:** copia `.env.example` in `.env`, riempi **tutte** le righe `GHL_` e `RADIOGRAFIA_INDIRIZZO`, spegni e riaccendi. Online le stesse variabili vanno su Vercel. All'accensione il registro dice «GoHighLevel collegato». Con le righe a metà Radiografia non parte e dice quali mancano. **Serve il via di Riccardo**: scrive sul CRM vero.
- **Spegnere:** svuota o butta `.env`, spegni e riaccendi. Torna come prima, con gli orari inventati.
- La Regia mostra per ogni radiografia cosa è partito verso GoHighLevel (in coda, inviato, errore col motivo). Dopo aver sistemato un errore (token sbagliato, per esempio): `npm run gestione -- riprova-invii`.
- Il webhook non arriva su questo Mac (risponde solo a 127.0.0.1): funziona online, su `https://radiografia.abbigliamentovincente.com/ghl/radiografia`.

## Spegnere
Doppio clic su `Spegni Radiografia.command`: spegne Radiografia e il database del Mac. I dati restano in `dati/pg`.

## Online (pronta, non ancora accesa)
- Dove: Vercel (regione `dub1`, si parte Hobby) + Supabase free (Irlanda, `eu-west-1`; decisione di Riccardo del 14/12/2026 «intanto iniziamo così»), su `https://radiografia.abbigliamentovincente.com`. Perché così: `docs/adr/0003-postgres-e-vercel.md`. I passi, in ordine, con chi li fa: `docs/messa-online.md`.
- Online la Regia non c'è (il suo accesso a codice vale solo sul Mac). Senza informativa e titolare veri in `contenuti/` la produzione non accetta dati personali e lo dice.
- Le tabelle nascono da `supabase/migrations` (`npm run migra` con `DATABASE_URL_ADMIN`, o incollate nell'editor SQL di Supabase). L'app non migra mai da sola: all'avvio controlla di conoscere l'ultima versione.
- Tornare indietro online: «Instant Rollback» di Vercel; per spegnere, pausa del progetto su Vercel.

## Tornare indietro
- **Copia fatta prima della fetta online (SQLite):** `~/progetti/radiografia-copia-prima-online` (11/12/2026), codice e dati di prima. I dati inventati del prototipo SQLite restano anche in `dati/sqlite-prima-online/`.
- **Copia:** spegni, poi duplica la cartella `dati`. Per ripristinare: spegni e rimetti la copia al suo posto. Attenzione: `dati/codici-di-prova.txt` contiene in chiaro il codice di prova della Regia e i link dei lead di prova; prima di usare dati veri va tolto, insieme a «Consulente Prova» (`npm run gestione -- spegni "Consulente Prova"`).
- **Copia fatta prima di GoHighLevel:** `~/progetti/radiografia-dati-copia-prima-ghl` (11/12/2026). La prima accensione dopo il collegamento porta il database alla versione 2 (stesse righe, tabelle nuove per gli invii): per tornare alla versione di prima si rimette questa copia, col codice di prima.
- **Copia fatta prima della v2:** `dati-copia-09-12-2026-prima-della-v2` (dati di prima del 09/12/2026, senza il Negozio Esempio Cinque). La v2 legge lo stesso database senza cambiarlo. Il codice della v1 non è stato conservato (il progetto non è in git).
- **Ripartire da zero:** spegni, sposta la cartella `dati` altrove, accendi.
- **Togliere tutto:** spegni e butta questa cartella. Non c'è altro in giro per il Mac.

## Codici della Regia (dal Terminale, in questa cartella)
```
npm run gestione -- elenco
npm run gestione -- persona "Carla Prova"
npm run gestione -- codice "Carla Prova"
npm run gestione -- spegni "Carla Prova"
```
Un codice si vede solo quando nasce. Se si perde, se ne dà uno nuovo. Lo stesso vale per i link dei lead: si vedono una volta sola.

## Per chi ci mette le mani
Node 26 e un pacchetto, `postgres` (il collegamento al database). Per le prove: `npm ci`, poi `npm run typecheck`, `npm run lint`, `npm test`: accende da sé un Postgres 17 usa e getta (Homebrew, `PG_BIN` per un'altra cartella) e usa il Chromium che Playwright ha già sul Mac. `npm run build` compila in `dist/` quello che gira su Vercel.
Cosa deve fare e perché: `SPEC.md` (con le ipotesi da confermare e cosa cambia per andare online). Scelte di base: `docs/adr/0001-base-e-accesso.md`. Classi e stati delle pagine per chi ridisegna lo stile: `docs/markup-v2.md`. I video dei suoni si rifanno con `node design/video-suoni.mjs` (porta 4793 o PORTA_VIDEO, database temporaneo, serve ffmpeg). 

| File | Cosa contiene |
|---|---|
| `src/domande.ts` | le domande (una per schermata), le 5 aree, il percorso, lo schema dei moduli |
| `src/regole.ts` | i conti, «torna», le domande consigliate, gli orari: funzioni pure |
| `src/spunti.ts` | stati delle aree, spunti, i 3 più forti, «Cosa vediamo insieme in call»: funzioni pure |
| `src/radiografie.ts` | unica porta verso radiografie, risposte e prenotazioni |
| `src/calendario.ts` | il file .ics della call prenotata («Aggiungi al calendario»), generato al volo |
| `src/ghl.ts` | configurazione e tutte le chiamate a GoHighLevel, con scadenza e risposte controllate |
| `src/invii.ts` | la coda degli invii verso GoHighLevel, la nota col riassunto, la prenotazione nel calendario |
| `supabase/migrations/` | lo schema del database, in ordine (Postgres, Supabase) |
| `src/database.ts`, `src/migra.ts`, `src/locale.ts` | il collegamento a Postgres, le migrazioni, il database del Mac |
| `src/config.ts`, `src/contenuti.ts` | variabili d'ambiente controllate all'avvio; titolare, informativa e consenso da `contenuti/` |
| `src/vercel.ts`, `api/index.js`, `vercel.json` | la funzione di Vercel e la sua configurazione |
| `src/attribuzione.ts` | da quale campagna arriva il lead (utm) e quali schermate vede (funnel) |
| `prove/postgres.ts` | il Postgres usa e getta delle prove |
| `prove/finto-ghl.ts` | il finto GoHighLevel delle prove: nessuna prova chiama quello vero |
| `src/accesso.ts` | codici e sessioni della Regia |
| `src/server.ts`, `src/pagine-lead.ts`, `src/pagine-regia.ts` | richieste e pagine |
| `docs/sqlite-in-pensione/` | lo schema SQLite del prototipo, per la storia |

## Cosa non è in questo repository
- `dati/` e `dati-copia-*/`: database, log, password e codici di prova (restano solo sul Mac).
- `.env` (le variabili vere): nel repository c'è solo `.env.example`, con i nomi e senza valori. Online le variabili stanno su Vercel.
- `node_modules/`, `dist/` e `.vercel/`: si rifanno con `npm install` e `npm run build`.
- `design/schermate/` (circa 25 MB di immagini e video di prova del design) e `design/backup-prima-v3/`: restano solo in locale.
