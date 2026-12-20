# Messa online di Radiografia: i passi che restano

11/12/2026 · preparato da Mako (fetta «online») · perché così: `docs/adr/0003-postgres-e-vercel.md` · cosa fa: `SPEC.md`, «Fetta online»

Ogni passo dice **chi** lo fa. Riccardo apre gli account, paga e incolla i segreti; Mako fa il resto con lui (Supabase in autonomia, regola dell'11/12/2026; Vercel, GoDaddy e GoHighLevel col suo sì). **Nessun segreto in chat, negli appunti o in un file**: si genera e si incolla direttamente dove serve. Nessun dato vero nelle prove: Negozio Esempio, telefoni inventati.

Prima di cominciare, da sapere:
- **Vercel Hobby è solo per uso personale o non commerciale** (Termini di Vercel, sezione 4, letti l'11/12/2026). Radiografia raccoglie lead per l'azienda: su Hobby Vercel può fermare il progetto. Si può partire su Hobby per le prove; **prima di accendere le inserzioni conviene il Pro** (20 $ al mese). Le differenze sono nel passo 11.
- Il percorso funziona senza JavaScript, quindi l'anti-robot è fatto in casa (tetti per connessione, campo trappola, tempo minimo): non serve nessun servizio esterno.

---

## 1. Supabase: il progetto (fatto)
Si usa il progetto che c'è: «abbigliamentovincente's Project», ref `msnjttbqitebkhdjfxat`, piano **free**, regione **Irlanda** `eu-west-1` (Riccardo, 14/12/2026: «intanto iniziamo così»). Per questo Vercel gira a Dublino (`dub1`). Pro e Francoforte più avanti: la regione non si cambia, servirà un progetto nuovo e lo spostamento dei dati.
Sul piano free: il progetto va in pausa dopo 7 giorni senza traffico e non ci sono backup giornalieri, quindi copia con `pg_dump` (passo 12) finché si resta sul free.
Mako lavora sul database col connettore Supabase (token personale nel Portachiavi, skill `supabase`).

## 2. Supabase: le impostazioni (Mako, con la skill `supabase`)
- **Settings → API → Data API**: lascia esposto solo `public` (lo schema `radiografia` non deve comparire fra gli «Exposed schemas»).
- **Database → Extensions**: attiva **`pg_cron`** (fa la pulizia privacy ogni notte alle 03:15 UTC). Se vuoi la riserva della coda ogni minuto (passo 9, facoltativo), attiva anche **`pg_net`**.
- **Authentication**: non serve (la Regia non è online). Lascia le iscrizioni chiuse: Authentication → Sign In / Providers → disattiva «Allow new users to sign up».
- **Settings → Database → Network restrictions**: per ora nessuna (Vercel non ha IP fissi su Hobby).

## 3. Supabase: le migrazioni (Mako)
Le tabelle nascono dai due file di `supabase/migrations`, in ordine. Due strade, stesso risultato (ogni file registra la sua versione in `radiografia.migrazioni` e si ferma se è già stato applicato):
- **Editor SQL di Supabase** (consigliata la prima volta): SQL Editor → New query → incolla tutto `20261211120000_radiografia.sql` → Run; poi lo stesso con `20261211170000_funnel.sql`.
- **Col connettore Supabase** (Mako): `apply_migration`, un file alla volta, nell'ordine.
- **Dal Mac**: `npm run migra` con la variabile `DATABASE_URL_ADMIN` = l'indirizzo del pooler «session» che mostra Supabase in Connect (porta 5432, host in `eu-west-1`, utente `postgres.<id-progetto>`, `?sslmode=require` in fondo). La password la scrive Riccardo nel Terminale al momento: mai in un file, in chat o negli appunti.

Poi la **password del ruolo dell'app** (mai in un file): nell'editor SQL
```sql
alter role radiografia_app with login password '<generata qui sotto>';
```
dove la password si genera nel Terminale con `openssl rand -hex 32` e si incolla **solo** qui e nel passo 6 (DATABASE_URL). Controllo: Database → Roles → `radiografia_app` ha «Can login», **non** ha «Bypass RLS».
Controllo della pulizia privacy: `select jobname, schedule from cron.job;` mostra `radiografia-privacy` alle `15 3 * * *`. Se pg_cron è stato attivato dopo le migrazioni, la si accende a mano: `select cron.schedule('radiografia-privacy', '15 3 * * *', 'select radiografia.pulizia_privacy()');`.
Infine **Advisors → Security** e **Performance**: zero errori. Ogni scrittura in produzione va nel `Registro Supabase` del vault.

## 4. Vercel: il progetto (Riccardo con Mako)
Serve che il codice sia su GitHub (privato, skill `github`: lo fa Mako, senza `.env` né `dati/`). Poi:
1. vercel.com → **Add New → Project** → importa il repository `radiografia`.
2. **Framework Preset: Other**. Il resto lo legge da `vercel.json`: install `npm ci`, build `npm run build`, output `pubblico`, funzione `api/index.js`, regione `dub1` (vicina al database in Irlanda), Fluid compute, cron.
3. **Settings → Build and Deployment → Node.js Version: 26.x** (lo dice anche `package.json`).
4. **Settings → Deployment Protection**: «Vercel Authentication» acceso per le **Preview**, spento per la Production (il sito è pubblico). Su Hobby non c'è la protezione con password: non serve.
5. Non pubblicare ancora: prima le variabili.

## 5. Vercel: le variabili d'ambiente (Riccardo incolla, Mako controlla i nomi)
Settings → Environment Variables, ambiente **Production** (e Preview solo se si usa un secondo database: mai lo stesso della produzione con dati veri). Tutte «Sensitive» tranne quelle segnate.

| Nome | Valore | Da dove |
|---|---|---|
| `DATABASE_URL` | `postgres://radiografia_app.<id-progetto>:<password del passo 3>@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?sslmode=require` | Supabase → Connect → «Transaction pooler» (porta **6543**), con utente `radiografia_app.<id-progetto>` al posto di `postgres.<id-progetto>` |
| `RADIOGRAFIA_INDIRIZZO` (non sensibile) | `https://radiografia.abbigliamentovincente.com` | fisso |
| `CRON_SECRET` | `openssl rand -base64 33` nel Terminale, incollato qui | generato |
| `NODEJS_HELPERS` (non sensibile) | `0` | fisso |
| `GHL_TOKEN` | il token della Private Integration (passo 7) | GoHighLevel |
| `GHL_LOCATION_ID` | id del sub-account | GoHighLevel → Settings → Business Profile |
| `GHL_CALENDARIO_CALL1_ID` | id del calendario della call 1 | GoHighLevel → Calendars → impostazioni (indirizzo della pagina) |
| `GHL_PIPELINE_ID` | pipeline «Moduli e altri» | GoHighLevel → Opportunities → Pipelines |
| `GHL_FASE_ID` | prima fase di quella pipeline | idem |
| `GHL_CAMPO_LINK_ID` | id del campo personalizzato «Link radiografia» (testo) | GoHighLevel → Settings → Custom Fields |
| `GHL_SEGRETO_WEBHOOK` | `openssl rand -base64 33`, incollato qui **e** nel workflow (passo 8) | generato |

Le `GHL_` vanno **tutte o nessuna**: senza, Radiografia funziona con orari inventati e non scrive nel CRM (utile per la prima prova). Vercel mette da sé `VERCEL`, `VERCEL_ENV`, `VERCEL_URL`. Una variabile storta: la funzione non parte e il registro di Vercel dice quale (mai il valore).

## 6. Primo rilascio (Mako)
Deployments → Redeploy (o un push). Nei log del build: `npm run build` senza errori. Poi `https://<progetto>.vercel.app/privacy` deve rispondere **421 «Indirizzo sbagliato»** in Production: risponde solo al dominio vero (le Preview rispondono anche al loro indirizzo `*.vercel.app`).

## 7. Dominio e GoDaddy (Riccardo con Mako)
1. Vercel → Settings → **Domains** → Add → `radiografia.abbigliamentovincente.com` (Production).
2. Vercel mostra il record da creare: **tipo CNAME, nome `radiografia`, valore = quello che Vercel scrive in quella schermata** (oggi è un valore proprio del progetto, del tipo `xxxxxxxxxxxx.vercel-dns-0xx.com`; Mako lo legge anche dal connettore Vercel). Non copiare un valore da una guida: vale quello del progetto.
3. GoDaddy (il dominio usa i suoi nameserver: `ns03/ns04.domaincontrol.com`, letti l'11/12/2026) → My Products → `abbigliamentovincente.com` → **DNS** → Add New Record → Type **CNAME**, Name **radiografia**, Value **quello di Vercel**, TTL 1 ora. Non toccare gli altri record (il sito principale e la posta).
4. Torna su Vercel: il dominio passa a «Valid Configuration» e il certificato HTTPS arriva da solo (minuti, a volte qualche ora).
5. Controllo dal Terminale: `dig +short CNAME radiografia.abbigliamentovincente.com` dà il valore di Vercel; `curl -I https://radiografia.abbigliamentovincente.com/privacy` dà 200 con `strict-transport-security`.

## 8. GoHighLevel (Riccardo con Mako)
1. **Private Integration**: Settings → Private Integrations → Create New Integration, nome «Radiografia». Permessi, **solo questi**: `contacts.readonly`, `contacts.write`, `opportunities.readonly`, `opportunities.write`, `calendars.readonly`, `calendars/events.write`. Il token si vede una volta: incollalo subito in `GHL_TOKEN` su Vercel. Da ruotare ogni 90 giorni (promemoria nel calendario). Nella prima prova vera si guarda se la lista appuntamenti del contatto chiede anche `calendars/events.readonly`: se il registro dice 401/403 su `/contacts/…/appointments`, si aggiunge solo quello.
2. **Campo personalizzato** del contatto «Link radiografia», tipo testo (se non c'è già).
3. **Workflow «riprendere i lead»** (quando si decide di usarlo): azione **Custom Webhook**
   - Metodo **POST**, URL **`https://radiografia.abbigliamentovincente.com/ghl/radiografia`**
   - Intestazioni: `Content-Type: application/json` e `X-Radiografia-Segreto: <lo stesso valore di GHL_SEGRETO_WEBHOOK>`
   - Corpo: `{"contact_id": "{{contact.id}}"}`; facoltativi, per sapere da quale campagna arriva: `"utm_source": "{{contact.attributionSource.utmSource}}"`, `"utm_campaign": "…"` (i nomi esatti dei campi di attribuzione sono quelli che GoHighLevel propone nel menu dei valori).
   - Poi **Wait 2 minuti** e «se il campo Link radiografia non è vuoto» → il messaggio al lead col link (aggiungendo `?utm_source=whatsapp&utm_campaign=riprendere-lead` al link, se vuoi misurarlo).

## 9. La coda verso GoHighLevel (Mako)
- **Hobby**: il cron di Vercel gira **una volta al giorno** (03:17 UTC, ±59 min). Ogni modulo inviato da un lead fa anche girare la coda subito dopo la risposta, quindi in pratica un invio parte in pochi secondi; un invio fallito e da ritentare aspetta il prossimo lead o la notte.
- **Riserva facoltativa, gratis anche su Hobby**: pg_cron di Supabase chiama la coda ogni minuto. Nell'editor SQL (con `pg_net` attivo), il segreto si mette nel Vault di Supabase, non nel testo:
  ```sql
  select vault.create_secret('<lo stesso CRON_SECRET di Vercel>', 'radiografia_cron');
  select cron.schedule('radiografia-coda', '* * * * *', $$
    select net.http_get(
      url := 'https://radiografia.abbigliamentovincente.com/cron/coda',
      headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'radiografia_cron')),
      timeout_milliseconds := 55000);
  $$);
  ```
  (Il valore va incollato direttamente nell'editor SQL di Supabase, non in chat.) Si toglie con `select cron.unschedule('radiografia-coda');`.
- **Pro**: in `vercel.json` il cron diventa `"schedule": "* * * * *"` e la riserva di pg_cron si può togliere.

## 9b. Informativa e funnel (prima delle inserzioni)
Radiografia salva da quale campagna arriva il lead (utm, id dei clic `fbclid`/`gclid`, sito di provenienza) e quali schermate vede, con l'ora. **Fatto il 14/12/2026**: `contenuti/informativa.md` ora lo dice, con questi tre punti (manca ancora la rilettura di un avvocato):
- §2, **Dati di navigazione e provenienza**: «la campagna o il link da cui arrivi (parametri utm, identificativi del clic di Meta o Google), il sito da cui arrivi e le schermate della Radiografia che apri, con l'ora».
- §3, una riga in tabella: «Capire quali campagne e quali domande funzionano, per migliorare la Radiografia e le inserzioni» | «Legittimo interesse del titolare (art. 6.1.f GDPR)».
- §7: «Gli identificativi del clic (fbclid, gclid) li cancelliamo dopo 90 giorni; il resto segue i 24 mesi.»

## 10. Prova finale (Mako e Riccardo, con dati inventati)
Prima con le `GHL_` vuote, poi con GoHighLevel acceso.
1. iPhone, Safari, rete cellulare (non il Wi‑Fi di casa): apri `https://radiografia.abbigliamentovincente.com/r/nuova?utm_source=prova&utm_campaign=messa-online`. Niente striscia «Prototipo con dati inventati», piè di pagina con RP SRL e il link all'informativa.
2. Rispondi a tutte le domande (tocchi singoli, anche un doppio tocco voluto), «Non lo so» su una domanda, Indietro del browser a metà.
3. Dati: **Negozio Esempio Prova**, nome «Titolare Prova», città «Roma», telefono inventato `+39 333 000 0000` (con GoHighLevel acceso usa un numero inventato che sai riconoscere e cancellare). Senza spuntare la casella → errore; con la casella → risultato.
4. Prenota un orario; controlla in GoHighLevel: contatto con tag `radiografia`, nota con «Campagna: messa-online (fonte: prova)», opportunità nella pipeline, appuntamento nel calendario della call 1.
5. Su Supabase (editor SQL, come `postgres`): `select * from radiografia.funnel_giorni;` e `select * from radiografia.abbandoni;` mostrano la prova.
6. Pulizia: in GoHighLevel cancella contatto, opportunità e appuntamento di prova; su Supabase `delete from radiografia.radiografie where negozio = 'Negozio Esempio Prova';` (la cascata toglie il resto). Annotalo nel Registro Supabase.
7. `/regia` deve rispondere 404 (la Regia online non c'è). `https://radiografia.abbigliamentovincente.com/ghl/radiografia` senza segreto: 401.

## 11. Hobby oggi, Pro dopo: cosa cambia
| | Hobby (oggi) | Pro |
|---|---|---|
| Uso commerciale | **non permesso** dai Termini | sì |
| Cron della coda | 1 volta al giorno (+ giro dopo ogni modulo, + pg_cron facoltativo) | ogni minuto: `vercel.json` `"* * * * *"` |
| Log | 1 ora | 1 giorno |
| Durata delle funzioni | fino a 300 s (usiamo 60) | uguale |
| Regione | una (`dub1`) | uguale |
| Tetto di spesa | non serve (gratis, si ferma ai limiti) | da impostare in Spend Management |
| Anti-robot e limiti | nel database, uguale | uguale; in più 40 regole WAF |
Il passaggio: Settings → Billing → Upgrade, poi il cron in `vercel.json` e un rilascio.

## 12. Dopo l'accensione
- **Backup**: sul piano free Supabase **non fa backup giornalieri**. Finché si resta lì: copia con `pg_dump` (pooler «session») sul Mac in `~/Mako/backup-supabase/<data>/` almeno una volta alla settimana e prima di ogni cambio. Entro la prima settimana una **prova di ripristino** su un Postgres del Mac, come chiede la lista di controllo prima di andare online. Col Pro: un backup al giorno per 7 giorni, la prova di ripristino si fa lo stesso.
- **Pausa del piano free**: dopo 7 giorni senza traffico il progetto si ferma e Radiografia risponde 503 «manutenzione»; riattivato dalla dashboard, riparte da sola alla richiesta dopo (l'istanza riprova il collegamento, revisione del 14/12/2026).
- **Titolare**: dal 19/12/2026 è la RP SRL (dati dal Registro Imprese, documento del 17/12/2026). Se cambia ancora, si cambiano `contenuti/titolare.txt` e i paragrafi 1 e 6 di `contenuti/informativa.md`, poi un rilascio. Se il titolare del piè di pagina e quello dell'informativa non coincidono, Radiografia smette da sola di accettare dati e lo dice.
- **Registro**: ogni scrittura in produzione nel `Registro Supabase` del vault.

## Scena 3D e orb (20/12/2026)
- I file di `pubblico/media/` e `pubblico/vendor/` sono statici: li serve Vercel da `pubblico/`, con le intestazioni (e `media-src 'self'`) di `vercel.json`.
- Per far comparire il loop 3D dietro le aree nell'apertura e nel risultato, su Vercel va la variabile `RADIOGRAFIA_SCENA=si` (la funzione non vede `pubblico/`, quindi non può accorgersi da sola che i file ci sono). Senza la variabile le pagine funzionano uguale, solo senza il video.
