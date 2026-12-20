# 0004. Senza database: lo stato nel cookie, i dati su GoHighLevel

20/12/2026 · decisa dall'utente («senza database, tutto su GHL») · contratto in `SPEC.md`, sezione «Versione senza database (20/12/2026)» · passi in `docs/messa-online.md` · sostituisce `0003-postgres-e-vercel.md` (che resta come storia)

## Contesto
Radiografia teneva risposte, prenotazioni, invii e Regia in Postgres (Supabase), con un cron per la coda degli invii. Ma tutto quello che serve al business sta già in GoHighLevel: il contatto, la pipeline, il calendario. Il database era un secondo posto dove tenere dati personali, da pagare, migrare, proteggere e mantenere in pausa o in vita.

## Decisione
1. **Nessuno stato sul server.** Lo stato di ogni lead (id della radiografia, risposte, dati e consenso, utm e id del contatto, ora di inizio, «inviata», la prenotazione) è in un **cookie firmato** HMAC-SHA256 con una chiave derivata da `GHL_TOKEN` (HMAC del token con un'etichetta fissa: il token non è la chiave e non finisce nel cookie): HttpOnly, SameSite=Lax, 30 giorni, sotto i 3,5 KB, `__Host-` e Secure online. Un cookie toccato, scaduto o troppo grande non vale (confronto a tempo costante).
2. **I dati vanno al CRM subito**, nella richiesta dei dati, con scadenza e un secondo tentativo; se fallisce il lead va avanti e si ritenta a ogni visita del risultato e alla prenotazione. Il contratto è `docs/crm-webhook.md`.
3. **La prenotazione passa dall'API di GoHighLevel, senza stato:** l'app legge gli orari liberi veri del calendario a ogni caricamento, fa l'upsert del contatto e crea l'appuntamento (con la conferma email del calendario); orario, id dell'appuntamento e id del contatto restano nel cookie. Il doppio booking lo impedisce GoHighLevel stesso. Poi la nostra pagina `/grazie`, che conosce l'orario con certezza.
4. **Una sola variabile d'ambiente, `GHL_TOKEN`:** webhook del CRM, id del sub-account e del calendario sono costanti in `src/costanti.ts`; l'indirizzo del sito si ricava dalla richiesta.
5. **Niente più** Regia, coda degli invii, cron, `/ghl/radiografia`, link per radiografia, migrazioni, driver di database. Meno codice, meno superficie d'attacco, nessun dato personale a riposo da noi.
6. **Anti-robot senza archivio:** campo trappola e tempo minimo (15 s) leggono l'ora di inizio nel cookie firmato; il limite di frequenza per IP è in memoria, per istanza (best effort), e online lo completa il Firewall di Vercel.

## Conseguenze (cosa si perde, scelto)
- **Niente ripresa su un altro dispositivo:** chi cambia telefono o cancella i cookie ricomincia (le risposte stavano nel cookie).
- **Niente Regia:** i consulenti lavorano nel CRM, dove arrivano i dati.
- **Niente coda dei ritentativi:** se il CRM è giù e il lead chiude prima di un invio riuscito, quei dati non partono più (restano due tentativi nella richiesta dei dati e uno a ogni visita del risultato/prenotazione).
- **Il token è nel codice che gira online** (come variabile d'ambiente, mai nel repository): ha permessi di contatti e calendario del sub-account; il registro e i messaggi d'errore non lo scrivono mai.
- **Niente funnel** (passi visti, abbandoni): restano utm e id del contatto nel payload.
- Il cookie non è cifrato, solo firmato: chi ha il telefono vede le sue risposte; per questo niente dati nell'indirizzo e nessun cookie di terze parti.

## Alternative scartate
- **Tenere un database leggero (KV, Redis):** un servizio in più con dati personali, per un vantaggio (ripresa fra dispositivi) che a questo funnel non serve.
- **Stato nell'indirizzo:** dati personali nei registri, nella cronologia e nelle anteprime. No.
- **Il widget del calendario in un iframe:** gli orari non sono nostri (niente regole, niente pagina di ringraziamento propria dopo la prenotazione) e serviva una CSP con `frame-src`. Scartato dall'utente: si usa l'API.
