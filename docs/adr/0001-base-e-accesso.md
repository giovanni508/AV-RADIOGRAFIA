# 0001. Base tecnica, accesso della Regia e link del lead

08/12/2026 · decisa da Mako, sul modello `strumento-locale` del 04/12/2026

## Contesto
Prototipo con dati inventati, solo su questo Mac: caso A delle Scelte tecniche, come prototipo di un futuro caso B. Due porte diverse: il lead, senza account, dal suo link; il consulente, con un codice personale.

## Opzioni valutate
1. Base del caso B (Postgres, Supabase Auth, API separata): rispetta tutto, ma costa circa 45 $ al mese, va online e chiede account. Vietato da questo prototipo.
2. **Node senza pacchetti, pagine fatte dal server, SQLite, l'accesso a codice del modello, link del lead con gettone.**

## Scelta: la 2
- **Regia:** l'accesso del modello: codice di 9 caratteri, segreto con Argon2id, attese crescenti, sessione di 256 bit salvata come impronta. Cookie `HttpOnly; SameSite=Strict; Path=/regia`, senza `__Host-` (Safari lo scarta su http locale): le pagine del lead non lo ricevono nemmeno.
- **Lead:** il link porta 32 byte casuali (`randomBytes`), nel database resta solo l'impronta SHA-256. Basta SHA-256 e non Argon2: il gettone è casuale e lungo, non una parola scelta da una persona. Vale 30 giorni. Gettone sbagliato, scaduto o inventato hanno la stessa risposta.
- **Dati:** SQLite non ha regole di riga. Al loro posto: un solo modulo (`src/radiografie.ts`) tocca radiografie, risposte e prenotazioni; il lead arriva solo col gettone; vincoli nel database per consenso, «Non lo so», orario unico, una prenotazione per radiografia.
- TypeScript, Oxlint, Playwright e axe servono solo alle prove. Per usare lo strumento basta Node.

## Costo
0 € al mese.

## Quando riaprirla
Appena un lead vero deve aprirlo dal telefono: si passa al caso B (HTTPS, `__Host-`, accesso gestito per la Regia, Postgres con regole di riga, limite su /r/nuova, calendario di GoHighLevel). Restano buoni la specifica, `src/domande.ts`, `src/regole.ts` e le prove. **Questa versione non va messa online così com'è.**
