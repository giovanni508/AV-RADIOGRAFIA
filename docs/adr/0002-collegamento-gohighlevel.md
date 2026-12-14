# 0002. Collegamento a GoHighLevel: contatti senza doppioni, coda nel database, webhook con segreto

11/12/2026 · decisa da Mako, sulle decisioni di Riccardo del 10/12/2026 · contratto in `SPEC.md`, sezione «GoHighLevel (10/12/2026)»

## Contesto
Riccardo vuole che chi fa una radiografia finisca in GoHighLevel e che un contatto già lavorato si veda nella sua scheda. I lead del mattino si contano dalle opportunità nuove: un contatto copiato conterebbe due volte lo stesso lead. GoHighLevel è esterno, lento a volte, con limiti di frequenza (100 richieste ogni 10 secondi, 200.000 al giorno, condivisi fra le Private Integration del sub-account). Il prototipo gira sul Mac; la fetta successiva va online su Vercel e Supabase, dove un processo non resta acceso.

Documentazione letta l'11/12/2026: specifiche OpenAPI ufficiali (`github.com/GoHighLevel/highlevel-api-docs`, ultimo aggiornamento del repository 19/06/2026), `marketplace.gohighlevel.com/docs` (limiti, Private Integrations, doppioni), guide di help.gohighlevel.com sulle azioni Webhook e Custom Webhook. Dettaglio in `Backend e SaaS.md` del vault, sezione 15.

## Decisioni
1. **Niente copie.** Contatto cercato per telefono E.164 (`GET /contacts/search/duplicate`); se c'è, tag `radiografia` + `radiografia-ritorno`, link nel campo, nota; se non c'è, contatto nuovo con tag e link, nota, opportunità. Scartata la copia «con le stesse informazioni e note» (gonfierebbe i lead e spezzerebbe la storia del contatto in due schede).
2. **Upsert di GoHighLevel scartato** (`POST /contacts/upsert`): sovrascrive i campi del contatto trovato, cioè cambierebbe nome e tag di un contatto già lavorato col testo scritto dal lead. Ricerca e poi creazione, con le protezioni del punto 4.
3. **Una coda nel database** (tabella `invii`, una riga per radiografia e tipo), non chiamate dirette dalla richiesta del lead: tentativi con attesa crescente, motivo visibile nella Regia, ripresa dopo un riavvio. La sola prenotazione si fa mentre il lead aspetta, perché deve sapere subito se è passata; anche lei lascia la sua riga.
4. **Tutto lo stato nel database**, niente in memoria che online si perde: un invio si prende con una scrittura condizionata (un processo solo), uno «in corso» da più di 5 minuti si riprende; il telefono si chiude con un lucchetto in `contatti_ghl`. Ogni passo che crea si segna «provato» prima, e al ritentativo si cerca in GoHighLevel prima di rifarlo (contatto per data di creazione, nota e appuntamento per il loro `rif`, opportunità per contatto e pipeline).
5. **Webhook col segreto in un'intestazione** (`X-Radiografia-Segreto`), confronto a tempo costante. GoHighLevel non firma le richieste dei workflow; l'azione «Custom Webhook» permette intestazioni proprie. Il contatto si rilegge da GoHighLevel e deve essere del nostro sub-account.
6. **Nessun pacchetto nuovo.** `fetch` di Node con `AbortSignal.timeout`, controlli delle risposte scritti a mano (un centinaio di righe in `src/ghl.ts`): Zod non vale una dipendenza di esercizio per sei forme di risposta.
7. **Database in versione 2**: `radiografie` e `prenotazioni` rifatte (SQLite non cambia i vincoli), copiate riga per riga in una transazione con le chiavi esterne spente e controllate prima del commit. L'orario unico vale solo per le prenotazioni senza GoHighLevel: il calendario può avere più consulenti sullo stesso orario.

## Costo
0 € al mese in più da parte nostra. In GoHighLevel l'azione «Custom Webhook» è «premium» (a consumo; il prezzo non è scritto nella guida letta). Le chiamate API sono nel piano.

## Come si torna indietro
Si tolgono le variabili da `.env` (o si cancella il file) e si riaccende: l'app torna quella di prima, con gli orari inventati. Il database resta in versione 2 (legge e scrive come prima); per tornare alla 1 c'è la copia in `~/progetti/radiografia-dati-copia-prima-ghl`. Quello che è già stato scritto in GoHighLevel resta lì: si toglie a mano (tag `radiografia`, note con `rif. radiografia`).

## Quando riaprirla
- Se Riccardo vuole scrivere nota e tag anche per chi viene dal webhook e non prenota (I33), o se l'avvocato chiede un consenso esplicito anche lì.
- Se il conteggio dei lead del mattino cambia fonte (non più le opportunità nuove).
- Se GoHighLevel comincia a firmare le richieste dei workflow: si passa alla firma.
- Online, se la coda ha bisogno di un lavoratore sempre acceso invece del cron.
