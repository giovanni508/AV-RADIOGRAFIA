# Radiografia

Il lead di un negozio risponde dal telefono a una domanda per schermata (al massimo 15). Mentre risponde si accendono le 5 aree del negozio (Vendite, Magazzino, Clienti nuovi, Clienti che tornano, Numeri) e dopo ogni area vede «Ecco cosa vedo», con spunti calcolati solo dalle sue risposte. Alla fine lascia i dati col consenso, vede «La tua radiografia», sceglie un orario vero del calendario di GoHighLevel (letto in tempo reale con l'API), prenota e arriva a una pagina di ringraziamento con giorno e ora certi.

**Dal 20/12/2026 non c'è nessun database.** Lo stato di ogni lead sta in un cookie firmato, i dati partono subito verso un Workflow di GoHighLevel (webhook), gli orari e la prenotazione passano dall'API di GoHighLevel (senza stato: il doppio booking lo impedisce GoHighLevel). Perché: `docs/adr/0004-senza-database.md`; cosa cambia e cosa non c'è più: `SPEC.md`, «Versione senza database (20/12/2026)».

- Il lead entra da `/` o `/r/nuova` (anche con `?utm_source=&utm_campaign=&cid=` e, per precompilare, `?nome=&negozio=&citta=`). Le pagine sono `/r/<passo>` (`/r/tipo`, `/r/ecco-vendite`, `/r/dati`, `/r/risultato`, `/r/prenota`) più `/grazie` (dove si arriva dopo aver prenotato).
- Non c'è Regia, né coda, né cron: i consulenti lavorano nel CRM.

## Accendere (sul Mac, o su Windows)
Doppio clic su `Accendi Radiografia.command`, oppure da Terminale, in questa cartella:
```
npm start          # = node --env-file-if-exists=.env src/avvio.ts   (Node 26)
```
Si apre su http://127.0.0.1:4791/ (cambia con `PORTA=4792`). Dal telefono **non si apre**: risponde solo a questo computer; per vederlo a misura di telefono basta stringere la finestra. L'unica variabile è `GHL_TOKEN` (`.env.example`), ed è facoltativa sul Mac: senza, i tasti «Prenota la call» non si vedono e i cookie sono firmati con una chiave per questo avvio. Il resto (webhook del CRM, sub-account, calendario) sta in `src/costanti.ts`; sul Mac l'invio dei dati al CRM è spento, per non sporcare il CRM vero (si accende con `CRM_WEBHOOK_URL=http://127.0.0.1:<porta>/…` verso un finto CRM). Su Windows con Node 24 serve `node --harmony-temporal src/avvio.ts` (Temporal arriva di serie con Node 26).

Le prove (`npm test`) usano un finto CRM e un finto GoHighLevel locali (`prove/aiuti.ts`): nessuna prova chiama il CRM vero.

## Spegnere
Doppio clic su `Spegni Radiografia.command` (o Ctrl+C nel Terminale). Non c'è altro da spegnere.

## Online (pronta)
Vercel. **Una sola variabile: `GHL_TOKEN`** (la Private Integration di GoHighLevel). Passi: `docs/messa-online.md`. Tornare indietro: «Instant Rollback» di Vercel; per spegnere, pausa del progetto. Senza informativa e titolare veri in `contenuti/` la produzione non accetta dati personali e lo dice.

## Per chi ci mette le mani
Node 26 e **nessun pacchetto** a runtime. Per le prove: `npm ci`, poi `npm run typecheck`, `npm run lint`, `npm test` (`node --test prove/*.test.ts`: nessun database da accendere; per le prove nel browser serve un Chrome/Chromium, `CHROMIUM_PATH` se non è quello di Playwright sul Mac). `npm run build` compila in `dist/` quello che gira su Vercel.
Cosa deve fare e perché: `SPEC.md`. Scelte di base: `docs/adr/`. Classi e stati delle pagine per chi ridisegna lo stile: `docs/markup-v2.md`. Contratto dei dati verso il CRM: `docs/crm-webhook.md`.

| File | Cosa contiene |
|---|---|
| `src/domande.ts` | le domande (una per schermata), le 5 aree, il percorso, lo schema dei moduli (dati e email compresi) |
| `src/regole.ts` | i conti, «torna», le domande consigliate: funzioni pure |
| `src/spunti.ts` | stati delle aree, spunti, i 3 più forti, «Cosa vediamo insieme in call»: funzioni pure |
| `src/stato.ts` | lo stato di un lead nel cookie firmato (formato compatto, firma, scadenza, ingresso da utm/cid) |
| `src/webhook.ts` | il payload verso il CRM (funzione pura) e l'invio con scadenza e secondo tentativo |
| `src/ghl.ts` | il cliente dell'API di GoHighLevel, senza stato: orari liberi, contatto (upsert), appuntamento (crea, sposta) |
| `src/costanti.ts` | le costanti: webhook del CRM, sub-account, calendario |
| `src/calendario.ts` | il file .ics e la lettura severa di `?inizio=` (ripiego di `/grazie` senza cookie) |
| `src/config.ts`, `src/contenuti.ts` | configurazione controllata all'avvio (chiave del cookie derivata da `GHL_TOKEN`); titolare, informativa e consenso da `contenuti/` |
| `src/server.ts`, `src/pagine-lead.ts`, `src/pezzi.ts` | richieste, pagine, pezzi comuni |
| `src/avvio.ts`, `src/vercel.ts`, `api/index.js`, `vercel.json` | l'avvio sul Mac e la funzione di Vercel |
| `pubblico/` | stile, script, font, loghi, il 3D (`media/`) e le orb (`vendor/`) |

## Cosa non è in questo repository
- `.env` (le variabili vere): nel repository c'è solo `.env.example`. Online le variabili stanno su Vercel.
- `node_modules/`, `dist/` e `.vercel/`: si rifanno con `npm install` e `npm run build`.
- `design/schermate/` e `design/backup-prima-v3/`: restano solo in locale.
