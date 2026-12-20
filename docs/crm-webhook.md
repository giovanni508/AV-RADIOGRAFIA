# Webhook verso il CRM (20/12/2026)

Quando un lead **vede il risultato** (`radiografia_completata`) e quando **prenota la call 1** (`call_prenotata`), Radiografia manda una POST JSON al webhook in ingresso di un Workflow di GoHighLevel (trigger «Inbound Webhook»). Il workflow crea o aggiorna il contatto (per telefono), scrive i campi personalizzati, mette i tag e porta la persona nella pipeline «Radiografia» (fase «Radiografia completata»; con `call_prenotata` la sposta su «Call 1 prenotata»).

- **Accenderlo:** variabile `CRM_WEBHOOK_URL` (Vercel, o `.env` sul Mac). Vuota = spento. È un segreto. Prima si applica la migrazione `supabase/migrations/20261220120000_webhook_crm.sql`.
- **Affidabilità:** ogni invio è una riga di `webhook_invii` (tentativi con attesa crescente fino a 1 ora, otto tentativi; un rifiuto 4xx non si ritenta). La `call_prenotata` aspetta che la `radiografia_completata` sia arrivata, così l'opportunità non torna indietro di fase. Dopo un errore sistemato: `npm run gestione -- riprova-invii`.
- **Chi non parte:** una radiografia senza telefono né contatto del CRM (link creato dalla Regia) non invia nulla: il workflow non saprebbe di chi sono i dati.
- **Una prenotazione cambiata** (altro orario) rimanda `call_prenotata` con l'orario nuovo: il workflow deve aggiornare la stessa opportunità, non crearne un'altra.
- **Privacy:** il payload porta il link personale del lead (come già il campo «link radiografia» dell'altra integrazione). Né il registro né il database tengono l'indirizzo del webhook o i dati inviati; il link resta in tabella solo finché l'invio non è fatto.
- Il codice: `src/webhook.ts` (payload puro `costruisciPayload`, coda `WebhookCrm`), prove `prove/webhook.test.ts`.

## Il payload
JSON piatto. Le chiavi senza valore **non ci sono** (un «Non lo so» non diventa mai zero). Importi in euro interi, date ISO con l'ora di Roma.

| Chiave | Esempio | Note |
|---|---|---|
| `evento` | `radiografia_completata` / `call_prenotata` | sempre |
| `radiografia_id` | `7b1c0e9a-…` | sempre |
| `contact_id` | id del contatto GoHighLevel | solo radiografie nate dall'automazione |
| `first_name`, `last_name`, `full_name` | Carla · Maria Rossi | il nome si divide al primo spazio |
| `phone` | `+393331234567` | E.164 |
| `negozio`, `citta` | Boutique Carla · Napoli | |
| `consenso`, `consenso_il` | `true` · `2026-12-20T10:14:00+01:00` | |
| `link_radiografia` | `https://…/r/<gettone>` | |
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
| `call_prenotata_il`, `call_prenotata_testo` | `2026-12-22T11:00:00+01:00` · mar 22 dicembre, 11:00 | solo `call_prenotata` |
| `utm_source`, `utm_campaign` | | se la radiografia arriva da un'inserzione |

## Limite da conoscere
Con il solo webhook gli **orari della call** restano quelli dell'app (10:00-18:00, inventati finché non si accende l'integrazione API di `src/ghl.ts` con la Private Integration): la prenotazione arriva nel CRM come opportunità in fase «Call 1 prenotata» con data e ora, ma **non scrive nel calendario** di GoHighLevel e non ne legge le disponibilità. Per orari veri dal calendario servono le variabili `GHL_*` (vedi README).
