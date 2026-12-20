# Radiografia online (senza database, 20/12/2026)

Radiografia è una sola funzione di Vercel. Non c'è database, non c'è cron, non c'è nessun altro servizio: lo stato di ogni lead sta nel suo cookie firmato, i dati vanno al CRM di GoHighLevel (webhook) e il calendario si legge e si prenota con l'API di GoHighLevel. Perché così: `docs/adr/0004-senza-database.md`.

## Cosa serve: una sola variabile
Su Vercel (Settings > Environment Variables, ambiente **Production**, e Preview se si provano le anteprime):

| Variabile | Valore |
|---|---|
| `GHL_TOKEN` | il token della Private Integration di GoHighLevel (lo crea il titolare dell'account). Segreto: mai in chat, nel repository o nei registri |

Tutto il resto è nel codice, in `src/costanti.ts`: l'indirizzo del webhook del CRM, l'id del sub-account e quello del calendario. L'indirizzo del sito non serve: l'app lo ricava dalla richiesta, e Vercel instrada solo i domini configurati nel progetto.

### Come si crea il token (una volta)
GoHighLevel, sub-account di Abbigliamento Vincente > Impostazioni > Integrazioni private > Crea nuova integrazione. Nome «Radiografia». Permessi (scope): `contacts.readonly`, `contacts.write`, `calendars.readonly`, `calendars/events.write`. Si copia il token (si vede una volta sola) e lo si incolla su Vercel nella variabile `GHL_TOKEN`. Poi si rifà il rilascio (Deployments > Redeploy): le variabili si leggono all'avvio.

Senza `GHL_TOKEN` l'app parte lo stesso e il quiz e l'invio dei dati al CRM funzionano; la prenotazione no (i tasti «Prenota la call» non si vedono e `/r/prenota` dice che non è ancora attiva). Con un token sbagliato o senza permessi la pagina degli orari dice «Non riesco a leggere il calendario» e il registro di Vercel dice perché (mai il token).

## I passi
1. **Progetto Vercel:** il rilascio fa `npm ci` e `npm run build` (`tsc` e copia di `contenuti/` in `dist/`); `vercel.json` manda tutto quello che non è un file di `pubblico/` alla funzione `api/index.js`. Regione `dub1` (come in `vercel.json`).
2. **Dominio:** quello che decide il cliente, aggiunto al progetto (Settings > Domains) e ai DNS come chiede Vercel.
3. **`GHL_TOKEN`** come sopra, e un rilascio nuovo.
4. **Contenuti legali:** `contenuti/titolare.txt` e `contenuti/informativa.md` veri (senza segnaposto): finché non lo sono, online l'app non accetta dati personali e lo dice.
5. **Rate limit:** i limiti di frequenza dell'app (per IP: 30 inizi, 10 invii dei dati e 120 visite o prenotazioni del calendario all'ora; globali: 1000, 200 e 3000) stanno **in memoria, per istanza**: sono una difesa di base, non un tetto vero (ogni istanza conta per sé). Online va aggiunta una regola di **rate limit nel Firewall di Vercel** (Settings > Firewall) per `POST /r/nuova`, `POST /r/dati` e `/r/prenota`.
6. **Provare:** aprire il dominio, fare una radiografia con dati inventati, controllare che nel CRM arrivi il contatto con i campi, che `/r/prenota` mostri gli orari veri del calendario, e che dopo la prenotazione si arrivi a `/grazie` e arrivi la conferma per email.

## Il calendario (cosa fa l'app, cosa fa GoHighLevel)
- Gli **orari** li legge l'app da GoHighLevel a ogni caricamento (prossimi 14 giorni): le regole (giorni, ore, durata, preavviso) sono quelle del calendario, l'app non le duplica. Se GoHighLevel non risponde, l'app lo dice e non mostra orari inventati.
- La **prenotazione**: l'app rilegge gli orari del giorno (se quello scelto non c'è più: «Questo orario è appena stato preso»), fa l'upsert del contatto (telefono, email e nome dai dati del lead: stesso contatto del webhook), poi crea l'appuntamento confermato «Call 1 · Radiografia · {negozio} · rif {8 caratteri}» legato al contatto, con la conferma via email al lead. Il doppio booking lo impedisce GoHighLevel stesso (non accetta due appuntamenti nello stesso orario).
- Se `GHL_UTENTE_ID` serve (il calendario chiede un utente assegnato), si scrive in `src/costanti.ts`.
- L'automazione del CRM «Call prenotata» sposta l'opportunità a «Call 1 prenotata».

## Tornare indietro, spegnere
«Instant Rollback» di Vercel per tornare al rilascio di prima; per spegnere, pausa del progetto. Non c'è niente da ripristinare: nessun dato resta sul nostro lato (solo nel CRM).

## Il 3D e le orb
I file di `pubblico/media/` e `pubblico/vendor/` sono statici: li serve Vercel da `pubblico/`, con le intestazioni (e `media-src 'self'`) di `vercel.json`.
