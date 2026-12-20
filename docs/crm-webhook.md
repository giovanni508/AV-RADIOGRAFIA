# Webhook verso il CRM (aggiornato il 20/12/2026, senza database)

Quando il lead **lascia i dati col consenso** (e vede il risultato) Radiografia manda **subito**, prima di rispondere, una POST JSON al webhook in ingresso di un Workflow di GoHighLevel (trigger «Inbound Webhook»). Un solo evento: `radiografia_completata`. Il workflow cerca o crea il contatto (per email e telefono), scrive i campi personalizzati e porta la persona nella pipeline «Radiografia». La **prenotazione** non passa dal webhook: l'app la fa con l'API di GoHighLevel (contatto in upsert con lo stesso telefono e la stessa email, poi l'appuntamento legato a quel contatto), quindi non c'è un evento `call_prenotata`: il Workflow «call prenotata» del CRM parte dall'appuntamento e sposta l'opportunità a «Call 1 prenotata».

- **Accenderlo:** l'indirizzo è una costante in `src/costanti.ts` (`CRM_WEBHOOK_URL`), unico e uguale per tutti gli ambienti online; non è una variabile d'ambiente. Sul Mac l'invio è spento (per non sporcare il CRM vero) salvo `CRM_WEBHOOK_URL=http://127.0.0.1:<porta>/…` in `.env`, verso un finto CRM. È un segreto di fatto: chi lo conosce può scrivere nel CRM, quindi non va nei registri né nei messaggi d'errore.
- **Come parte:** nella stessa richiesta del modulo dei dati, con scadenza di 6 secondi e **2 tentativi** a 1 secondo di distanza (un 5xx, un 429 o la rete che cade si riprovano; un 4xx no: l'indirizzo o il workflow sono sbagliati). Se il CRM risponde 2xx il cookie del lead segna `inviata`. Se non risponde, il lead **va avanti lo stesso** (mai bloccato) e si **ritenta una volta** a ogni visita di `/r/risultato` e di `/r/prenota`, con un tentativo solo e scadenza di 4 secondi, finché non va a buon fine. Non c'è una coda: se il lead chiude prima di un tentativo riuscito, quei dati non partono più (limite noto, `SPEC.md`, «Versione senza database»).
- **Doppioni:** ogni radiografia ha il suo `radiografia_id`, lo stesso a ogni invio: il workflow lo usa come chiave per non creare due opportunità. L'email è obbligatoria nei dati e la usa anche l'upsert del contatto per la prenotazione, così il contatto del CRM è uno solo (stessa email e stesso telefono del webhook).
- **Chi non parte:** una radiografia senza telefono né contatto del CRM non invia nulla (con i dati obbligatori non succede).
- **Privacy:** né il registro né altro tengono l'indirizzo del webhook o i dati inviati. **Telefono ed email non finiscono mai nel registro.** Lo stato del lead sta solo nel suo cookie firmato.
- Il codice: `src/webhook.ts` (payload puro `costruisciPayload`, invio `inviaCrm`), `src/server.ts` (dove parte), prove `prove/webhook.test.ts` e `prove/server.test.ts`.

## Il payload
JSON piatto. Le chiavi senza valore **non ci sono** (un «Non lo so» non diventa mai zero). Importi in euro interi, date ISO con l'ora di Roma.

| Chiave | Esempio | Note |
|---|---|---|
| `evento` | `radiografia_completata` | sempre |
| `radiografia_id` | `7b1c0e9a-…` | sempre; la chiave per non fare doppioni |
| `contact_id` | id del contatto GoHighLevel | solo se il lead arriva da un link del CRM con `?cid=` |
| `first_name`, `last_name`, `full_name` | Carla · Maria Rossi | il nome si divide al primo spazio |
| `phone` | `+393331234567` | E.164 |
| `email` | `carla@esempio.it` | obbligatoria nei dati, in minuscolo |
| `negozio`, `citta` | Boutique Carla · Napoli | |
| `consenso`, `consenso_il` | `true` · `2026-12-20T10:14:00+01:00` | |
| `tipo_negozio`, `punti_vendita`, `anni_attivita`, `priorita` | Abbigliamento donna · 1 · 6-15 · Svuotare il magazzino | testi delle risposte |
| `fascia_incasso` | 10.000-25.000 € | |
| `scontrino_medio`, `vendite_al_giorno`, `giorni_apertura` | 45 · 10 · 6 | |
| `incasso_mensile_calcolato` | 11700 | scontrino × vendite × giorni × 52 / 12 |
| `valore_merce`, `quota_merce_vecchia`, `soldi_fermi_da`, `soldi_fermi_a` | 40000 · 10-30% · 4000 · 12000 | |
| `canali_clienti_nuovi`, `spesa_pubblicita` | Passaparola, Google · meno di 300 € | |
| `contatti_clienti`, `numero_contatti`, `margine_noto` | Una lista WhatsApp… · 350 · Più o meno | |
| `stato_vendite`, `stato_magazzino`, `stato_clienti_nuovi`, `stato_clienti_tornano`, `stato_numeri` | Da guardare subito · Da approfondire · Punto di forza · Da scoprire | |
| `spunti_principali`, `cosa_vediamo_in_call` | righe `- …` | testo lungo |
| `negozio_grande` | `true`/`false` | fascia oltre 25.000 € |
| `completata_il` | `2026-12-20T10:15:00+01:00` | |
| `utm_source`, `utm_campaign` | | se il lead arriva da un'inserzione (`?utm_source=&utm_campaign=` all'ingresso) |

Tolte rispetto alla versione con database: `link_radiografia` (non esiste più un link per radiografia), `call_prenotata_il`, `call_prenotata_testo` e l'evento `call_prenotata`.

## L'ingresso
`/` e `/r/nuova` accettano `?utm_source=&utm_campaign=&cid=` (solo lettere e cifre, al massimo 64) e, per precompilare i dati, `?nome=&negozio=&citta=` (puliti e accorciati). Passano dai campi nascosti del modulo «Inizia» al cookie; niente di questo sta nell'indirizzo delle pagine dopo.

## La prenotazione
`/r/prenota` legge a ogni caricamento gli orari liberi del calendario della call 1 (API, `GET /calendars/{id}/free-slots`, fuso Europe/Rome, prossimi 14 giorni: le regole sono quelle del calendario). All'invio dell'orario: rilegge gli orari del giorno (se non c'è più: «Questo orario è appena stato preso»), fa l'upsert del contatto (`POST /contacts/upsert`: telefono E.164, email, nome e cognome), poi crea l'appuntamento (`POST /calendars/events/appointments`: confermato, 45 minuti, titolo «Call 1 · Radiografia · {negozio} · rif {8 caratteri dell'id}», con `toNotify: true`: la conferma email la manda il calendario). L'id dell'appuntamento e l'orario restano nel cookie: cambiare orario sposta lo stesso appuntamento; un doppio invio non ne crea un altro (nel cookie, o fra gli appuntamenti del contatto). Poi `/grazie` mostra giorno e ora certi. Permessi della Private Integration: `contacts.readonly`, `contacts.write`, `calendars.readonly`, `calendars/events.write`.
