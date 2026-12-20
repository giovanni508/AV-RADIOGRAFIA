# Radiografia: specifica del prototipo

> **Prototipo locale, dati inventati.** Gira solo su 127.0.0.1. Per andare online cambiano accesso, database e hosting, e serve l'ok di Riccardo per collegare GoHighLevel. Domande e regole di calcolo sono di Mako (Riccardo, 08/12/2026: «sviluppa tu le domande»).

## Problema
I lead di Abbigliamento Vincente (negozi di abbigliamento, calzature e accessori) restano fermi in attesa di una telefonata. Radiografia permette al lead di rispondere a poche domande sul negozio, vedere i propri conti e prenotare da solo la call 1. Il consulente riceve una scheda già pronta. Dal 01 all'08/12/2026 sono entrati 25 lead, con 8 call 1 e 0 firme (GoHighLevel, letto l'08/12/2026).

## Chi lo usa
- **Il lead** (titolare di negozio), dal telefono, spesso di fretta: link personale `/r/<gettone>` (lead già nel CRM, nome e negozio già noti) oppure `/r/nuova` (arriva da una bio o da un webinar: alla fine lascia nome, negozio, città, telefono e consenso).
- **Il consulente della call 1 e Riccardo**: la **Regia**, protetta dal codice personale del modello `strumento-locale`.

## Le domande (8 schermate, circa 3 minuti)
Apertura: «Radiografia del tuo negozio. 8 domande, circa 3 minuti. Alla fine vedi i conti del tuo negozio, fatti solo con i numeri che scrivi tu. Se un numero non lo sai, premi «Non lo so»: va bene lo stesso.»
Ogni schermata ha una riga «Perché te lo chiedo», il tasto «Indietro», la barra «2 di 8». Ogni risposta si salva quando si passa avanti: chi chiude e riapre il link riparte da dove era.

| # | Domanda | Risposte | Perché te lo chiedo |
|---|---|---|---|
| 1a | Che negozio hai? | Abbigliamento donna · uomo · bambino · misto · Calzature · Accessori e borse · Altro (testo, max 60) | Per confrontarti con negozi come il tuo |
| 1b | Quanti punti vendita? | 1 · 2-3 · 4 o più | |
| 1c | Da quanti anni sei aperto? | meno di 2 · 2-5 · 6-15 · più di 15 | |
| 2 | Quanto incassi in un mese normale, IVA inclusa? | meno di 5.000 € · 5.000-10.000 € · 10.000-25.000 € · 25.000-50.000 € · più di 50.000 € · Preferisco non dirlo | Le stesse fasce del modulo delle inserzioni |
| 3a | In media quanto spende un cliente quando compra? | euro, da 1 a 5.000, oppure Non lo so | Con questi tre numeri ricostruiamo il tuo incasso |
| 3b | In un giorno normale, quante vendite fai? | da 1 a 1.000, oppure Non lo so | |
| 3c | Quanti giorni a settimana sei aperto? | 5 · 6 · 7 | |
| 4a | Quanto vale la merce fra negozio e magazzino, a prezzo di costo? | euro, da 100 a 10.000.000, anche arrotondato, oppure Non lo so | Sono soldi che hai già speso |
| 4b | Di quella merce, quanta è di stagioni passate? | meno del 10% · 10-30% · 30-50% · più del 50% · Non lo so | |
| 5a | Da dove arrivano oggi i clienti nuovi? (più risposte) | Passano davanti · Passaparola · Instagram e Facebook · Inserzioni a pagamento · Google · Non lo so | Per capire da cosa dipende il negozio |
| 5b | Quanto spendi al mese in pubblicità? | Niente · meno di 300 € · 300-1.000 € · più di 1.000 € | |
| 6a | Hai i contatti dei tuoi clienti? | No · Qualche numero in rubrica · Una lista WhatsApp o una carta fedeltà · Un gestionale con nomi e numeri | I clienti che hai già sono i più facili da far tornare |
| 6b | Quanti, più o meno? (solo se non «No») | da 1 a 100.000, facoltativo | |
| 7 | Sai quanto ti resta a fine mese, dopo affitto, personale e merce? | Sì, lo calcolo ogni mese · Più o meno · No | |
| 8 | Cosa vuoi risolvere per primo? | Più clienti nuovi · Far tornare i clienti che ho · Svuotare il magazzino · Capire i miei numeri · Lavorare meno ore in negozio | Partiamo da qui in call |
Solo per `/r/nuova`, dopo la 8: nome (max 80), nome del negozio (max 80), città (max 60), telefono (cifre, spazi e +, da 8 a 16 cifre), casella del consenso con l'informativa (testo segnaposto, **da far scrivere all'avvocato**). Senza consenso non si salva nulla di personale.

## Il risultato
Regola: **solo conti fatti coi numeri del lead, mai medie di settore.** Ogni scheda ha «Come l'ho calcolato» con la formula e i suoi numeri. Se manca un dato la scheda dice «Non lo so: manca …» e non mostra numeri. Denaro in centesimi, mostrato arrotondato alle centinaia di euro con «circa».

1. **Soldi fermi in merce vecchia** = valore merce × quota. Quote: <10% → «fino a X» (X = 10%); 10-30% e 30-50% → «fra X e Y»; >50% → «più di X» (X = 50%). Testo: «Sono soldi che hai già speso e che oggi non lavorano.»
2. **Il tuo incasso, ricostruito** = scontrino × vendite al giorno × giorni × 52 / 12. Se la fascia del punto 2 è data: «torna» se il calcolato è ≥ minimo × 0,8 e (senza massimo oppure ≤ massimo × 1,2); altrimenti «Hai indicato <fascia>: uno dei due numeri va ricontrollato, lo guardiamo insieme in call.» Nessun giudizio su quale sia giusto.
3. **Una vendita in più al giorno vale** = scontrino × giorni × 52, all'anno. Sempre con la parola «incasso, non guadagno».
4. Solo se 6b è dato: «Hai circa N clienti nei contatti: scrivere a loro non costa pubblicità.» Nessuna percentuale di ritorno inventata.
Esempio da calcolare a mano (dati inventati): scontrino 45 €, 10 vendite, 6 giorni, fascia 10.000-25.000 €, merce 40.000 €, 10-30% → (1) fra circa 4.000 e 12.000 €; (2) circa 11.700 € al mese, torna; (3) circa 14.000 € di incasso all'anno (14.040).
Sotto: «La tua priorità: <risposta 8>» e **Prenota la call** (45 minuti, gratuita).

## Prenotazione (nel prototipo, orari inventati)
Orari dal giorno dopo per 7 giorni, lunedì-sabato, 10:00-18:00 ogni ora, fuso `Europe/Rome`, mostrati come «mar 9 dicembre, 11:00». Un orario si prende una volta sola (vincolo nel database): chi arriva secondo vede «Questo orario è appena stato preso» e gli altri orari. Una radiografia ha al massimo una prenotazione; si può cambiare. Nella versione vera gli orari vengono dal calendario della call 1 su GoHighLevel.

## La Regia (consulente)
- Elenco: negozio, città, fascia, priorità, stato (link mandato · aperto · a metà, schermata N · finita · prenotata il …). Prima le prenotate per data, poi le finite non prenotate, poi le altre. **Fascia oltre 25.000 € segnata «negozio grande, da chiamare per primo».**
- Contatori in alto: link creati, aperti, finiti, prenotati (con «dati inventati» finché lo sono).
- Scheda: tutte le risposte («Non lo so» scritto come tale, mai zero), i conti come li vede il lead, e **3 domande consigliate per la call**, scelte in quest'ordine fra quelle che valgono:
  1. merce vecchia ≥30%: «Come ti liberi oggi della merce di stagioni passate?»
  2. incasso che non torna: «Dai tuoi numeri l'incasso è circa X, hai indicato Y: quale è più vicino?»
  3. risposta 7 «No» o «Più o meno»: «Quanto ti costano ogni mese affitto e personale?»
  4. clienti nuovi solo «Passano davanti» e pubblicità «Niente»: «Se domani passasse meno gente, da dove arriverebbero i clienti?»
  5. contatti diversi da «No»: «Quando hai scritto l'ultima volta ai tuoi clienti?»
  6. sempre valida: domanda legata alla priorità (una per ciascuna delle 5).
- Crea un link personale per un lead (nome, negozio, città): mostra il link una volta, da copiare.

## Cosa NON fa
Non scrive in GoHighLevel, non manda messaggi, non va online, non usa dati veri, non ha AI, non fa Borsa dei Negozi né Giro Merce (ma salva le risposte in modo che la stessa scheda del negozio si possa riusare).

## Criteri di accettazione
1. Un lead con link personale completa le 8 schermate dal telefono a 390 px e vede il risultato; con l'esempio sopra i numeri sono quelli calcolati a mano.
2. Ogni «Non lo so» toglie solo i conti che ne dipendono, con la frase «Non lo so: manca …».
3. Chiudere a metà e riaprire il link riporta alla prima schermata senza risposta; le risposte date ci sono ancora.
4. Un gettone sbagliato, scaduto o inventato dà «Link non valido», senza dire se è esistito. Il gettone è salvato solo come impronta SHA-256.
5. Due prenotazioni sullo stesso orario: una passa, l'altra vede l'avviso. Doppio invio dello stesso modulo: una prenotazione sola.
6. `/r/nuova` senza consenso non salva nome né telefono.
7. La Regia senza codice non mostra nulla; dalle pagine del lead non si arriva alla Regia né alle radiografie di altri.
8. Le 3 domande consigliate seguono l'ordine scritto sopra.
9. Ogni input rispetta limiti e formati; testo con HTML si mostra come testo.
10. Funziona senza JavaScript (moduli normali); il JavaScript serve solo per comodità.
11. Marchio AV v2, controllato con `strumenti/controlla.py` del Brand AV; accessibilità controllata con axe.

## Dati inventati di partenza
Negozio Esempio Uno (Roma, link mandato, mai aperto), Negozio Esempio Due (Milano, a metà, schermata 4), Negozio Esempio Tre (Napoli, finita, non prenotata, è l'esempio del calcolo a mano), Negozio Esempio Quattro (Torino, prenotata, fascia oltre 50.000 €). Un codice di Regia per «Consulente Prova».

## Come si prova
`npm run typecheck`, `npm run lint`, `npm test` (regole pure, server, interfaccia con Playwright a 390 px e a 1280 px), poi uso vero dell'app.

## Ipotesi scelte nel prototipo (da confermare)
Prese da chi ha scritto il codice, 08/12/2026, perché la specifica non le dice. Ognuna si cambia in una riga.
- **I1. «Perché te lo chiedo» della schermata 7.** La tabella non ne ha una: provvisoria «Per sapere da quali numeri partiamo in call».
- **I2. Le domande legate alla priorità** (regola 6 delle domande consigliate), non scritte nella specifica: Più clienti nuovi → «Oggi quanti clienti nuovi entrano in una settimana, e da dove arrivano?»; Far tornare i clienti → «Cosa fai oggi perché un cliente torni dopo il primo acquisto?»; Svuotare il magazzino → «Quale merce ti resta di più a fine stagione, e perché?»; Capire i numeri → «Quale numero del negozio vorresti sapere ogni mattina?»; Lavorare meno ore → «Quali lavori fai tu in negozio che potrebbe fare qualcun altro?».
- **I3. Orari 10:00-18:00:** l'ultima call parte alle 17:00 e finisce alle 17:30. Se si vuole anche quella delle 18:00, si cambia `ORA_ULTIMA` in `src/regole.ts`.
- **I4. Il link vale 30 giorni** dalla creazione, poi dà «Link non valido».
- **I5. /r/nuova senza consenso** non va avanti: risultato e prenotazione si vedono solo dopo i dati col consenso. Le risposte sul negozio, senza nome né telefono, restano salvate.
- **I6. «Non lo so» scelto vale più del numero scritto** nello stesso campo.
- **I7. Sotto i 100 €** un conto si scrive «meno di 100 €»: arrotondato alle centinaia darebbe 0.
- **I8. Le schermate si fanno in ordine:** chi prova ad andare avanti di quella da fare (anche scrivendo l'indirizzo) torna alla prima senza risposta. Indietro si va sempre.
- **I9. «Link creati»** conta anche le radiografie nate da /r/nuova; «aperti» = chi ha aperto il link almeno una volta.
- **I10. Testi di servizio scritti da me** (non sono domande): «Inizia», «Avanti», «Vedi i tuoi conti», «I tuoi dati», gli errori dei campi, la casella del consenso («Ho letto l'informativa e acconsento al trattamento dei miei dati per essere ricontattato.») con l'informativa segnaposto, il titolo «I clienti che hai già» della scheda 4.
- **I11. Il consulente non manda nulla:** il link si copia e si manda a mano dal CRM.
- L'esempio della specifica scrive «mar 9 dicembre»: nel 2026 il 9 dicembre è mercoledì, quindi le pagine mostrano «mer 9 dicembre».

## Minacce (prototipo su 127.0.0.1)
| Confine | Cosa può andare storto | Cosa facciamo | Prova |
|---|---|---|---|
| Lead → server | Indovinare il link di un altro | Gettone di 32 byte casuali (256 bit); nel database solo l'impronta SHA-256; stessa risposta per sbagliato, scaduto e inventato | C4 |
| | Dal link arrivare alla Regia o a un'altra radiografia | Il gettone trova una riga sola; la Regia vuole la sessione, il suo cookie vale solo sotto `/regia` | C7 |
| | Testo che diventa pagina | Tutto passa dal modello che neutralizza; CSP senza script in linea | C9 |
| | Invii enormi o storti | Tetto di 10 KB, schema su ogni campo, vincoli anche nel database | C9 |
| | Due persone sullo stesso orario, doppio invio | Scrittura in transazione esclusiva + vincolo unico sull'orario e sulla radiografia | C5 |
| | Dati personali senza consenso | Il server non li scrive, e il database rifiuta nome o telefono senza consenso | C6 |
| Consulente → server | Provare codici a caso | Codice personale del modello, attese crescenti per persona | prova accesso |
| | Un altro sito scrive al posto nostro | `Sec-Fetch-Site`/`Origin`, `SameSite=Strict`, controllo di `Host` | prova ingressi |
| File sul Mac | Qualcuno copia il database | Gettoni e codici solo come impronta, file leggibile solo dall'utente | permessi 600 |

**Accettato nel prototipo:** /r/nuova può creare radiografie vuote senza limite (solo da questo Mac). Chi ha il link di un lead vede e cambia le sue risposte: è il funzionamento voluto, il link è la chiave. Il gettone di /r/nuova nasce nella pagina d'apertura e torna col modulo: chi lo sostituisce con uno scelto da lui si crea un link prevedibile, ma solo per sé (chi conosce un gettone ha già quella radiografia). Dal modello `strumento-locale`: chi conosce la sigla di un codice della Regia (le prime 3 lettere) può far scattare l'attesa a quel consulente; online va sostituito insieme a tutto l'accesso.

## Cosa cambia per andare online
Serve l'ok di Riccardo. Accesso della Regia con il login deciso in `Scelte tecniche.md` (caso B) e cookie `__Host-`; database Postgres con regole di riga; HTTPS; limite di frequenza e controllo anti-robot su /r/nuova; orari letti dal calendario della call 1 di GoHighLevel e prenotazione scritta lì; informativa vera dell'avvocato; registro di chi apre le schede. Restano: domande, regole di calcolo (`src/regole.ts`, `src/domande.ts`), testi, schermate e prove.

---

# Versione 2 (Riccardo, 09/12/2026)
> Riccardo: «lo stile va rivisto perché è brutto ma è interessante. Vorrei dare più valore subito quando rispondono alle domande, per invogliarli poi a prenotare la call dove vedranno insieme la radiografia. Bisogna dare subito più spunti in base a ciò che dicono.»
> Questa sezione **vale sopra** a quelle precedenti dove le contraddice. Testi e regole degli spunti sono di Mako.

## Cosa cambia
1. **Una domanda per schermata**, un tocco dove possibile (scelta = si passa avanti da solo con JavaScript; senza JavaScript resta «Avanti»). Le domande e le risposte restano quelle della tabella sopra; la 6b compare solo se la 6a non è «No».
2. **La radiografia si costruisce mentre risponde.** Il negozio ha 5 aree: **Vendite**, **Magazzino**, **Clienti nuovi**, **Clienti che tornano**, **Numeri**. In alto, al posto di «4 di 8», si vedono le 5 aree; quella in corso è evidenziata, quelle finite mostrano il loro stato.
3. **Dopo ogni blocco, una schermata «Ecco cosa vedo»** con 1-2 spunti su quello che ha appena detto e lo stato dell'area. Poi «Continua». Cinque schermate così: dopo la 3c (Vendite), 4b (Magazzino), 5b (Clienti nuovi), 6a/6b (Clienti che tornano), 7 (Numeri). Le domande 1a-1c e 2 non hanno schermata spunto.
4. **Il risultato diventa «La tua radiografia»**: le 5 aree con il loro stato, i 3 spunti più forti, e «Cosa vediamo insieme in call», una riga per ogni area da guardare. Il tasto **Prenota la call** sta in alto e in fondo. Messaggio: il quadro c'è già; il **come intervenire, area per area, lo vediamo insieme in 45 minuti**.
5. «Come l'ho calcolato» non si ripete sotto ogni numero: un solo «Come ho fatto i conti» in fondo, chiuso, con tutte le formule.
6. La Regia mostra le stesse 5 aree e gli spunti che il lead ha visto.

## Regola degli spunti
- Solo conti coi numeri del lead o deduzioni logiche dalle sue risposte. **Mai medie di settore, percentuali di altri negozi o promesse di risultato.**
- Forma: cosa ha detto → cosa vuol dire per il suo negozio → (facoltativo) cosa vediamo in call. Massimo 2 frasi brevi per spunto.
- Se manca un dato, lo spunto che ne dipende non compare; se un blocco non ha nessuno spunto valido, la schermata dice: «Qui mi mancano dei numeri: li ricostruiamo insieme in call.»
- Giorni arrotondati all'intero, euro alle centinaia con «circa», come sopra.

## Stati delle aree
Quattro stati, sempre con la scritta (non solo il colore): **Da guardare subito** · **Da approfondire** · **Punto di forza** · **Da scoprire** (= ha risposto «Non lo so» ai dati che servono). Sotto la mappa: «Secondo le tue risposte».
| Area | Da guardare subito | Da approfondire | Punto di forza | Da scoprire |
|---|---|---|---|---|
| Vendite | — | l'incasso ricostruito non torna con la fascia | torna con la fascia, oppure fascia «Preferisco non dirlo» e i tre numeri ci sono | manca scontrino o vendite |
| Magazzino | merce vecchia 30-50% o più del 50% | 10-30% | meno del 10% | quota «Non lo so» |
| Clienti nuovi | solo «Passano davanti» e/o «Passaparola» | usa Instagram/Google/inserzioni ma pubblicità «Niente»; oppure spende in pubblicità e alla 5a ha messo «Non lo so» | inserzioni a pagamento fra le risposte e spesa indicata | solo «Non lo so» |
| Clienti che tornano | contatti «No» | «Qualche numero in rubrica» | lista WhatsApp/carta fedeltà o gestionale | — |
| Numeri | «No» | «Più o meno» | «Sì, lo calcolo ogni mese» | — |
L'area legata alla priorità (8) ha il segno «La tua priorità» (nuovi→Clienti nuovi, tornare→Clienti che tornano, magazzino→Magazzino, numeri→Numeri, ore→nessuna area: compare solo nella riga di call).

## Gli spunti, blocco per blocco
`G` = incasso di un giorno = scontrino × vendite al giorno.

**Vendite (dopo la 3c)**
- V1, se scontrino e giorni ci sono: «Una vendita in più al giorno vale circa {scontrino × giorni × 52} € di incasso in un anno.»
- V2, se ci sono anche le vendite: «Se ogni cliente spendesse 5 € in più, sarebbero circa {5 × vendite × giorni × 52} € in un anno, senza un cliente in più.»
- V3, se l'incasso ricostruito non torna con la fascia: «Coi tuoi numeri l'incasso sarebbe circa {X} € al mese, ma hai indicato {fascia}. Capire quale è vero è la prima cosa che facciamo in call.» (Al posto di V2.)
- Sempre sotto: «È incasso, non guadagno.»

**Magazzino (dopo la 4b)**
- M1, se merce e quota ci sono: «Fra circa {A} e {B} € della tua merce sono di stagioni passate: soldi già spesi che oggi non lavorano.» (con «fino a» / «più di» come nel risultato v1)
- M2, se c'è anche `G`: «Per rientrare di quei soldi ti servono fra {A/G} e {B/G} giorni del tuo incasso.» (con «fino a» / «più di» come sopra)
- M3, se quota «più del 50%»: «Più della metà della merce è ferma: è il primo punto da guardare in call.»
- M4, se quota «meno del 10%»: «Hai poca merce ferma: è un punto di forza da cui partire.»

**Clienti nuovi (dopo la 5b)**, uno solo, il primo che vale:
- N1, solo «Passano davanti» e/o «Passaparola»: «Oggi i clienti nuovi ti trovano solo se passano davanti o se qualcuno parla di te: due cose che non decidi tu. In call vediamo come portarne di nuovi senza aspettare che passino.»
- N2, spende in pubblicità e 5a contiene «Non lo so»: «Spendi in pubblicità ma non sai da dove arrivano i clienti nuovi: oggi non puoi sapere quale euro ti rende.»
- N3, usa Instagram e pubblicità «Niente»: «Usi Instagram senza pubblicità: chi vede i tuoi contenuti lo decide l'algoritmo, non tu.»
- N4, pubblicità «più di 1.000 €»: «Spendi più di 1.000 € al mese in pubblicità: in call guardiamo quanti clienti ti porta ogni euro.»
- N5, altrimenti: «Hai già più strade per farti trovare: in call vediamo quale ti porta più clienti.»

**Clienti che tornano (dopo la 6a, o la 6b se compare)**
- T1, con il numero dei contatti N: «Hai circa {N} clienti nei contatti. Un messaggio al mese a ciascuno sono {N × 12} occasioni l'anno per farli tornare, senza pagare pubblicità.»
- T2, contatti diversi da «No» senza N: «Hai già i contatti dei tuoi clienti: sono i più facili da far tornare.»
- T3, «No»: «Ogni cliente che esce senza lasciarti un contatto puoi solo sperare di rivederlo.»

**Numeri (dopo la 7)**
- U1 «No»: «Senza sapere quanto ti resta, un mese di incassi alti può essere un mese in perdita, e non lo scopri.»
- U2 «Più o meno»: «"Più o meno" vuol dire decidere a sensazione: in call mettiamo in fila i numeri da guardare ogni mese.»
- U3 «Sì»: «Sapere quanto ti resta è la base: in call partiamo da quel numero.»

## Il risultato v2
- Titolo: «La radiografia di {negozio}» (o «del tuo negozio»). Sotto: le 5 aree con lo stato.
- **I 3 spunti più forti**, in quest'ordine: quelli dell'area della priorità; poi quelli delle aree «Da guardare subito»; poi «Da approfondire». V3 prima di V1 se c'è.
- **Cosa vediamo insieme in call** (una riga per area «Da guardare subito» o «Da approfondire», massimo 4, l'area della priorità per prima):
  - Vendite: «Quale dei due incassi è vero, e da dove si parte.»
  - Magazzino: «Come liberare {i soldi fermi} senza svendere tutto.» (con l'importo di M1 se c'è)
  - Clienti nuovi: «Da dove possono arrivare clienti nuovi, oltre a chi passa.»
  - Clienti che tornano: «Come raccogliere i contatti e farli tornare.»
  - Numeri: «I numeri da guardare ogni mese per sapere quanto ti resta.»
  - Priorità «Lavorare meno ore»: «Cosa puoi togliere dalla tua giornata in negozio.»
  - Se nessuna area è da guardare: «Come far crescere quello che già funziona.»
- Prenota la call: in alto (sotto la mappa) e in fondo. «45 minuti, gratuita. Guardiamo insieme la tua radiografia.»

## Esempio calcolato a mano (Negozio Esempio Tre, dati inventati)
Scontrino 45 €, 10 vendite, 6 giorni, fascia 10.000-25.000 €, merce 40.000 €, 10-30%, contatti 350, priorità Svuotare il magazzino. `G` = 450 €.
- V1 circa 14.000 € (14.040); V2 circa 15.600 € (15.600); niente V3 (torna). Vendite = Punto di forza.
- M1 fra circa 4.000 e 12.000 €; M2 fra 9 e 27 giorni (8,9 e 26,7). Magazzino = Da approfondire, con «La tua priorità».
- T1: 350 clienti, 4.200 occasioni l'anno.

## Criteri di accettazione aggiunti
12. Le regole degli spunti e degli stati sono funzioni pure con una prova per ogni riga delle tabelle, più l'esempio a mano.
13. Nessuno spunto mostra un numero che dipende da un «Non lo so».
14. Con JavaScript spento il percorso intero funziona.
15. Il percorso completo a 390 px dura al massimo 15 domande + 5 schermate spunto, ogni schermata senza scorrere a 390×844 (tranne il risultato).

## Correzione v2 (Mako, 09/12/2026, dopo la proposta del designer)
- **La domanda 8 «Cosa vuoi risolvere per primo?» si sposta subito dopo la 1c**, così il segno «La tua priorità» può comparire già nelle schermate «Ecco cosa vedo». Le altre domande restano nell'ordine. Testo e risposte invariati.
- La domanda 2 (fascia d'incasso) appartiene all'area **Vendite** nella mappa.
- Le risposte a scelta singola sono `<button name value>` dentro il `<form>`: un tocco invia anche senza JavaScript.
- Gli stati delle aree in `data-stato`: `forza`, `approfondire`, `subito`, `scoprire`, più `ora` (area in corso) e `spento` (non ancora).

## Ipotesi della v2 (da confermare)
Prese da chi ha scritto il codice, 09/12/2026, dove la v2 è ambigua o tace; scelta la lettura più prudente. Ognuna si cambia in una riga di `src/spunti.ts` o `src/pagine-lead.ts`.
- **I12. «Clienti nuovi», righe che si toccano.** «Non lo so» alla 5a va sempre da solo, quindi «solo Non lo so» e «contiene Non lo so» coincidono: con spesa in pubblicità vale la riga più precisa (**Da approfondire**, spunto N2), senza spesa **Da scoprire**. Chi spende in pubblicità ma non segna «Inserzioni a pagamento» (caso che la tabella non copre): **Da approfondire**.
- **I13. N5:** superata dalla «Correzione N5» (N5a una strada, N5b due o più). Una strada «Passano davanti» o «Passaparola» insieme a «Non lo so» (il modulo non lo permette) scriverebbe «chi passa davanti» / «il passaparola»: testi miei.
- **I14. I 3 spunti più forti:** se priorità, «Da guardare subito» e «Da approfondire» ne danno meno di 3, si completa con le altre aree nell'ordine della mappa. Se le aree non ne hanno, se ne mostrano meno di 3.
- **I15. M2 sta nello stesso spunto di M1** (due frasi: «quei soldi» rimanda a M1), così la schermata resta a 1-2 spunti. M2 non compare quando l'unico numero sarebbe «più di 0 giorni»; sotto un giorno si scrive «ti serve meno di un giorno».
- **I16. V3 prima di V1** anche su «Ecco cosa vedo», come nel risultato. «È incasso, non guadagno.» compare solo se c'è almeno uno spunto con l'incasso.
- **I17. «Cosa vediamo insieme in call»:** un'area «Da scoprire» non ha riga, anche se è la priorità (la tabella dà righe solo a «Da guardare subito» e «Da approfondire»). Ordine: priorità, poi «Da guardare subito», poi «Da approfondire». Con «Lavorare meno ore» la sua riga va in cima, anche insieme a «Come far crescere quello che già funziona».
- **I18. Riaprire il link.** Si riparte dalla prima domanda senza risposta, ma se subito prima c'è la «Ecco cosa vedo» di un'area appena finita si riapre su quella, così gli spunti non si saltano (da /r/nuova, a domande finite e senza dati, si riapre su «Ecco» Numeri). La 6b è facoltativa: non resta mai «senza risposta», quindi chi chiude dopo la 6a riapre su «Ecco» Clienti che tornano. Con la 6a «No» la 6b si salta avanti e indietro, e il numero già scritto si cancella.
- **I19. Spostamento della 8 (Correzione v2) e radiografie salvate dalla v1.** Le domande ora sono: 1a, 1b, 1c, **8**, 2, 3a, 3b, 3c, «Ecco» Vendite, 4a, 4b, «Ecco» Magazzino, 5a, 5b, «Ecco» Clienti nuovi, 6a, 6b, «Ecco» Clienti che tornano, 7, «Ecco» Numeri; poi i dati (solo /r/nuova) e il risultato. Una radiografia v1 lasciata a metà non ha la priorità: riapre sulla 8 e poi ripercorre le risposte già date (già segnate, un tocco ciascuna) fino alla prima vuota. Il database non cambia (stesse colonne, `user_version` 1). Prove: «le radiografie salvate dalla v1…» in `prove/server.test.ts`, «una domanda per schermata…» in `prove/regole.test.ts`, C1 nelle due prove del percorso.
- **I20. «La tua priorità» nella mappa** si vede su «Ecco cosa vedo», nel risultato e nella Regia; non sulle schermate di domanda, per stare in 390×844.
- **I21. Testi di servizio della v2 scritti da me:** apertura («Al massimo 15 domande, una alla volta: circa 3 minuti.», «Mentre rispondi vedi il tuo negozio area per area, con conti fatti solo con i numeri che scrivi tu.»); «Ecco cosa vedo» anche come titolo degli spunti nel risultato; «Il quadro c'è già. Come intervenire, area per area, lo vediamo insieme in 45 minuti.»; «Adesso» sull'area in corso; «Continua» e, dopo l'ultima area, «Vedi la tua radiografia»; la fonte sotto gli spunti («Conti fatti solo con i numeri che hai scritto tu, nessuna media di settore.»); nella Regia «Secondo le risposte del lead», «La radiografia come la vede il lead», «I 3 spunti più forti del risultato», «A metà: <area>». Apostrofi tipografici e «Più o meno» fra caporali, come nel resto dell'app.
- **I22. Spazio a 390×844:** la striscia di prova è diventata «Prototipo con dati inventati» (una riga); sulle domande l'errore sta solo accanto al campo, che prende il fuoco, senza avviso in cima. La pagina dei dati di /r/nuova (non è una domanda) è alta 881 px.
- **I23. «Altro» con le risposte a bottone:** il primo tocco su «Altro» mostra il campo «Che negozio?» (senza errore) col suo «Avanti», che è il primo bottone del modulo: Invio salva «Altro». Con il campo aperto le risposte stanno su due colonne.
- **I24. Il JavaScript non fa più passare avanti da solo:** con i bottoni (Correzione v2) un tocco invia già il modulo. Resta solo per il doppio tocco, Safari e «Copia il link». Sulle domande a bottone non c'è «Avanti»: ritoccare la risposta già data (segnata con `aria-pressed`) passa avanti.
- **I25. «Come ho fatto i conti»** elenca anche le righe che mancano con «Non lo so: manca …» (criterio 2 della v1).
- **I26. Accettato nel prototipo:** un modulo della v1 rimasto aperto in una scheda (indirizzo `/r/<gettone>/3`) riporta all'inizio senza salvare né avvisare. Nella Regia gli spunti si ricalcolano dalle risposte: le radiografie finite con la v1 non li hanno visti, e la scheda lo scrive.

## Correzione N5 (Mako, 09/12/2026)
N5 si divide in due, sempre come ultimo caso dopo N1-N4. «Non lo so» non conta come strada.
- **N5a**, una sola strada segnata: «Oggi l'unica strada che hai segnato è {strada}: se si ferma, si fermano anche i clienti nuovi. In call vediamo quali altre aprire.» ({strada} in minuscolo come nella risposta: «Instagram e Facebook», «le inserzioni a pagamento», «Google».)
- **N5b**, due strade o più: il testo N5 di prima, «Hai già più strade per farti trovare: in call vediamo quale ti porta più clienti.»

## Correzione 10/12/2026 (Mako, dopo il collaudo v4 e le richieste di Riccardo)
### Testo N5a
La frase di prima diceva «l'unica strada che hai segnato è le inserzioni a pagamento», che non è italiano corretto. Nuovo testo:
- **N5a**: «Oggi i clienti nuovi ti trovano da una strada sola: {strada}. Se si ferma, si fermano anche loro. In call vediamo quali altre aprire.» Per {strada} vale l'elenco di prima, con la maiuscola iniziale perché la parola viene dopo i due punti: «Instagram e Facebook», «Le inserzioni a pagamento», «Google».

### Suoni (Riccardo, 10/12/2026)
«sia suoni arancioni che rossi devono essere negativi, alla fine comunque ci deve essere suono negativo se c'è almeno un punto negativo così lo aiutiamo»
- **Da guardare subito** (rosso): suono negativo, il più marcato.
- **Da approfondire** (arancione): suono negativo, più leggero di quello rosso ma riconoscibile come negativo, non neutro.
- **Punto di forza** e **ora**: suono positivo.
- **Da scoprire** («Non lo so», grigio tratteggiato): una nota neutra. Non è un punto negativo.
- **Spento**: nessun suono.
- **Fine del risultato:** se c'è almeno un'area «Da guardare subito» o «Da approfondire», l'accordo finale è negativo. È positivo solo se non ce n'è nessuna. La nota di ogni vertebra nella sequenza segue lo stato della sua area.
- I suoni negativi restano campanelli gravi e morbidi, mai un cicalino da «sbagliato»: devono spingere a capire, non giudicare.
- **iPhone (Riccardo, 19/12/2026: «si sentono solo i suoni quando clicco ma non poi quando mi dà il risultato»).** Safari blocca l'audio in ogni pagina nuova finché non la si tocca. Le schermate del lead (`/r/…`) si cambiano quindi senza ricaricare: il JavaScript chiede la pagina al server e mette il contenuto al posto di quello di prima. Il server non cambia (stesse pagine, salvataggi e controlli); la CSP ha `connect-src 'self'`. Se la richiesta cade o la risposta non è una schermata del lead, si torna al passaggio normale. Indietro e Avanti del browser ricaricano. Un errore ripetuto sullo stesso campo non aggiunge più passi alla cronologia (supera I31).

### Privacy in fondo alle pagine (Riccardo, 19/12/2026)
«L'informativa dei dati mettila in un menu cliccabile a scomparsa.» In fondo si vede solo «Privacy e dati aziendali»: un tocco apre ragione sociale, sede, partita IVA e il link all'informativa. Funziona anche senza JavaScript. La casella del consenso resta visibile, col link, e «Leggi l'informativa qui» sotto è chiuso.

### Collaudo v4: come è stato corretto (chi ha scritto il codice, 10/12/2026)
- **I27. Doppio tocco** (rifatto dopo il secondo collaudo, 10/12/2026). Tre difese:
  1. **All'arrivo**, su tutta la pagina del lead (risposte, caselle, campi, Avanti, Continua, Prenota, link, Indietro, Suoni): per **600 ms dall'arrivo, e comunque fino a 1 s dal tocco che ha aperto la pagina**, i tocchi di dito e mouse non fanno niente, e si vede: risposte, campi e bottoni sono più chiari e non rispondono alla pressione, poi si accendono (con «riduci movimento» il cambio è secco, senza dissolvenza). La tastiera passa sempre. Perché questi numeri: nel collaudo i secondi tocchi involontari arrivavano fino a 900 ms dopo il primo, quello voluto a 1,2 s; la pagina nuova arriva circa 175 ms dopo il tocco (35 ms con «riduci movimento», che non aspetta l'animazione), quindi 600 ms dall'arrivo da soli non bastavano, e l'ancora a 1 s dal tocco tiene anche se la pagina arriva in fretta. L'ora del tocco passa alla pagina dopo in `sessionStorage` (solo un numero, solo per quella scheda) e vale solo se è degli ultimi 3 s: un'ora nel futuro, per un orologio del telefono tornato indietro, non conta.
  2. **Dopo il primo invio**, o il primo link che cambia pagina, tutto resta fermo fino alla pagina nuova (al massimo 10 s, se il server non risponde).
  3. **Sul server**, per chi non ha JavaScript o ce l'ha lento: un modulo che arriva meno di 400 ms dopo che il server ha servito quella pagina a quel lead non si salva e torna con un 303 alla stessa pagina (classe `Fretta` in `src/server.ts`: tempo vero della macchina, solo in memoria, voci di 10 s, al massimo 2.000). I moduli mandati da una pagina col JavaScript hanno il campo nascosto `js=1` e non passano da qui: l'attesa l'ha già fatta la pagina, e la tastiera va sempre subito.
  **Cosa copre senza JavaScript, onestamente:** solo il secondo tocco che *manda subito un modulo* sulla pagina nuova (una risposta a bottone, Avanti, Prenota) entro circa 400 ms dall'arrivo. Non copre il secondo tocco su un link («Continua» dopo la 6b, «La tua radiografia» dopo Prenota: si cambia pagina senza salvare niente) né su una casella («Non lo so» resta spuntata e si salva se poi si preme Avanti). Accettato: chi apre il link senza JavaScript è quasi nessuno, e un blocco fatto solo col CSS rischierebbe di bloccare la pagina su Safari.
  L'attesa del punto 1 parte quando gira lo script (caricato con `defer`): su 127.0.0.1 è un attimo, e nel frattempo vale il punto 3; online va riguardata insieme alla cache dei file. Prove: i test «doppio tocco…» e «l'attesa all'arrivo si vede…» in `prove/interfaccia.test.ts`, «doppio tocco senza JavaScript…» e «Fretta…» in `prove/server.test.ts`.
- **I28. Post/Redirect/Get.** Un modulo con un errore (domande, dati di /r/nuova, orario mancante o non più valido, «Crea un link» nella Regia) risponde con un rinvio 303 alla stessa pagina, che mostra l'errore e quello che era scritto. Il messaggio sta solo in memoria, legato al lead o alla sessione della Regia, si legge una volta sola alla prima pagina chiesta dopo, dura al massimo 10 minuti (gli scaduti si buttano a ogni scrittura e lettura; al massimo 500 insieme) e si perde se l'app si riavvia. «Altro» col campo chiuso è un GET (`…/tipo?tipo=altro`). Restano risposte d'errore vere: link non valido 404, orario preso 409, codice della Regia sbagliato 401, troppi tentativi 429, doppio «Crea un link» 409.
- **I29. Schermate a 390×844.** L'apertura ha il testo a 16 px e, col nome del negozio oltre 32 caratteri, il titolo più piccolo; sulla 5a con l'errore «Scegli almeno una risposta» la riga «Puoi sceglierne più di una» lascia il posto all'errore. Così stanno in 844 px anche col nome di 80 caratteri.
- **I30. «Prenota la call» in fondo a 1280 px** si vede, di contorno: quello pieno resta a sinistra, sempre visibile (un solo bottone pieno sullo schermo).
- **I31. Errori ripetuti e cronologia.** Ogni errore sullo stesso campo aggiunge un passo alla cronologia del browser (il rinvio 303 porta alla stessa pagina, e Chromium la conta come pagina nuova). Lasciato così: per toglierlo servirebbe mandare il modulo dal JavaScript e poi sostituire la pagina, ma il messaggio d'errore si legge una volta sola e andrebbe perso. Indietro funziona, solo con qualche passo in più.
- **I32. Apertura di chi ha finito.** Chi riapre `/inizio` a radiografia finita vede «Rivedi la tua radiografia», che porta al risultato, non «Inizia la radiografia».


---

# GoHighLevel (10/12/2026)
> Riccardo, 10/12/2026: «si collega a gohighlevel e quando uno fa una radiografia si crea il contatto, ovviamente se la fa un contatto che avevamo gia lavorato puoi crearne un altro con le stesse info che avevamo salvato comprese le note oppure fai tu in un modo che possiamo vederlo». Online andrà a nome della RP SRL su radiografia.abbigliamentovincente.com (hosting deciso dopo questa fetta: Vercel Pro fra1 + Supabase Pro Francoforte).
> Questa sezione **vale sopra** a quelle precedenti dove le contraddice (in particolare «Cosa NON fa: non scrive in GoHighLevel» e «Prenotazione: orari inventati»). Le scelte qui sotto sono di Mako.
> **Ancora nessuna chiamata al GoHighLevel vero.** Il modulo si accende solo con le variabili d'ambiente; ogni prova sul CRM vero vuole il via di Riccardo.

## Contratto
**Niente doppioni.** I lead del mattino si contano dalle opportunità nuove nelle pipeline «Moduli e altri» e «Abbigliamento Vincente»: un contatto copiato conterebbe due volte lo stesso lead. Quindi un contatto già lavorato non si copia: si arricchisce la sua scheda.

**Da /r/nuova, col consenso** (la casella che c'è già), quando il lead lascia i dati:
- si cerca il contatto col **telefono in formato E.164** (senza prefisso vale +39: «333 123 4567» → +393331234567; «0039…» e «+…» restano com'erano). L'email non si cerca perché /r/nuova non la chiede.
- **Contatto nuovo:** si crea con nome, telefono, nome del negozio e città, tag `radiografia`, il link del lead nel campo personalizzato; poi una **nota** col riassunto e un'**opportunità** «Radiografia · {negozio}», aperta, nella pipeline e fase della configurazione.
- **Contatto già presente:** nessun contatto nuovo, nessuna opportunità. Sulla sua scheda: tag `radiografia` e `radiografia-ritorno`, il link nel campo (sostituisce quello di prima), la nota. I suoi dati (nome, tag di prima) non si toccano.
- La **nota**: le 5 aree con lo stato e «(la sua priorità)», la priorità, i 3 spunti principali, «Cosa vediamo insieme in call», il link della scheda nella Regia e in fondo `rif. radiografia {id}`. Il link del lead (che porta il suo gettone) sta solo nel campo, non nella nota.

**Link personale per i lead già nel CRM** («riprendere i lead»):
- un workflow di GoHighLevel, azione **Custom Webhook**, manda `POST /ghl/radiografia` con corpo JSON `{"contact_id": "{{contact.id}}"}` e l'intestazione `X-Radiografia-Segreto`;
- Radiografia crea una radiografia (origine `ghl`) e risponde subito 201 `{"esito":"creata"}`; dalla coda legge il contatto (deve essere del nostro sub-account), ne prende nome, negozio e città, e scrive il link nel campo personalizzato;
- il messaggio al lead lo manda il workflow col campo. **Il workflow deve aspettare che il campo sia pieno** (passo «Wait» di 2 minuti e poi «se il campo non è vuoto»): il webhook risponde prima di scrivere il link.
- Lo stesso contatto non ha due radiografie aperte: un secondo webhook risponde 200 `{"esito":"gia"}` e non cambia il link. Una radiografia scaduta (30 giorni) si chiude e se ne apre una nuova; una finita pure.
- Quando un lead del webhook **prenota**, sulla sua scheda vanno tag `radiografia` e `radiografia-ritorno` e la nota (vedi I33). Mai contatto nuovo né opportunità.

**Prenotazione** (GoHighLevel acceso): gli orari sono quelli liberi del calendario della call 1 (free slots, dal giorno dopo per 7 giorni, ora di Roma, anche alle :30); l'appuntamento di 45 minuti (la durata del calendario «Analisi Marketing Gratuita», 20/12/2026) si scrive lì, confermato, legato al contatto, col titolo «Call 1 · Radiografia · {negozio} · rif {8 caratteri dell'id}». La prenotazione risulta fatta **solo se GoHighLevel la conferma**. Se GoHighLevel non risponde: niente orari inventati, il lead legge «Non riesco a leggere il calendario» o «La prenotazione non è passata», e le sue risposte restano. Cambiare orario sposta lo stesso appuntamento.

**Accensione.** Otto variabili d'ambiente (in `.env`, modello `.env.example`): `GHL_TOKEN` (Private Integration), `GHL_LOCATION_ID`, `GHL_CALENDARIO_CALL1_ID`, `GHL_PIPELINE_ID`, `GHL_FASE_ID`, `GHL_CAMPO_LINK_ID`, `GHL_SEGRETO_WEBHOOK`, `RADIOGRAFIA_INDIRIZZO`. Nessuna: spento, l'app è quella di prima. Tutte: acceso. A metà o con un valore storto: l'app non parte e dice quali, senza mostrare i valori.

**Invio affidabile.** Ogni scrittura su GoHighLevel è una riga della tabella `invii` (una per radiografia e tipo: `contatto`, `link`, `appuntamento`), con tentativi, attesa crescente (30 s, poi il doppio, al massimo un'ora, 8 tentativi) e scadenza di 10 s su ogni chiamata. Si ritenta solo ciò che è ripetibile: rete, scadenza, 429 (aspettando quanto dicono le intestazioni del limite), 5xx, risposta in un formato sconosciuto. 400, 401, 403, 404, 422 vanno in errore col motivo. Ogni passo si può rifare senza doppioni (vedi «Casi limite»). Tutto lo stato sta nel database: un invio «in corso» da più di 5 minuti (processo morto) si riprende, quindi dopo un riavvio la coda riparte da sola. `npm run gestione -- riprova-invii` rimette in coda quelli finiti in errore.

**La Regia** mostra nell'elenco «GoHighLevel: In coda / Errore / Inviato» (il peggiore fra gli invii della radiografia) e nella scheda ogni invio con stato, tentativi, ora, motivo dell'ultimo errore e quando riprova.

## Cosa non fa
Non manda messaggi al lead (li manda GoHighLevel). Non cerca per email. Non cancella né sposta contatti, opportunità o appuntamenti creati da altri. Non crea un contatto per i link fatti dalla Regia (non hanno telefono). Non tocca le pipeline oltre all'opportunità nuova. Non è ancora online: il webhook da GoHighLevel non arriva a 127.0.0.1.

## Criteri di accettazione (GoHighLevel)
G1. Senza variabili spento; con tutte acceso; a metà o storte l'app non parte, senza mostrare i valori (anche avviando il programma vero).
G2. /r/nuova col consenso, contatto nuovo: ricerca per telefono E.164; contatto con nome, telefono, negozio, città, tag e link; nota col riassunto calcolato a mano; opportunità nella pipeline e fase; intestazioni `Authorization` e `Version` giuste; il gettone non resta nel database né nella nota.
G3. Contatto già presente: nessun contatto nuovo né opportunità; tag `radiografia` e `radiografia-ritorno`, link nel campo, nota; i suoi dati restano.
G4. Due radiografie dello stesso telefono, anche spedite insieme da due processi: un contatto solo, la seconda è un ritorno.
G5. Senza consenso, o con GoHighLevel spento, nessuna richiesta; spento, orari inventati come prima e webhook 404.
G6. Guasto e scadenza si ritentano con attesa crescente; 401 no, col motivo; `riprova-invii` li rimette in coda; 429 col limite del giorno aspetta (al massimo un'ora); un invio rimasto «in corso» si riprende dopo 5 minuti.
G7. Risposta persa dopo una scrittura (contatto, nota, opportunità): il ritentativo riconosce quello nato e non lo rifà.
G8. Orari dal calendario (anche :30, solo 7 giorni); un orario non libero dà «appena preso» (409); l'appuntamento è legato al contatto con inizio e fine col fuso di Roma; salvato solo se confermato; cambiare orario sposta lo stesso; orari storti respinti.
G9. GoHighLevel giù: 503 col messaggio, nessun orario; prenotazione non passata detta chiara e non salvata; appuntamento nato con la risposta persa: il lead riprova e si usa quello, senza un secondo.
G10. Webhook: segreto mancante, sbagliato o accorciato 401; corpo non JSON, senza `contact_id` o storto 400; troppo grande 413; giusto: una radiografia, link nel campo che apre la radiografia, nome del negozio mostrato come testo; lo stesso contatto (anche due insieme) non ne apre due; contatto di un altro sub-account: errore, campo non scritto.
G11. Lead del webhook: finito senza prenotare non scrive niente; prenotando, appuntamento, tag e nota, nessun contatto né opportunità. Link della Regia con GoHighLevel acceso: «Da qui non si prenota».
G12. Regia: stati degli invii nell'elenco e nella scheda, motivo dell'errore.
G13. Risposte storte di GoHighLevel: errore col motivo, mai un valore inventato.
G14. Migrazione del database dalla versione 1 alla 2: nessuna riga persa, stesse tabelle di un database nuovo, tutto o niente. Provata anche sulla copia dei dati in `~/progetti/radiografia-dati-copia-prima-ghl` (239 radiografie, 239 risposte, 5 prenotazioni, 1 persona, 51 sessioni: uguali prima e dopo).
G15. Telefono E.164 e orari del calendario: funzioni pure con i casi scritti nelle prove.
Prove: `prove/ghl.test.ts` (G1-G14, con il finto GoHighLevel di `prove/finto-ghl.ts`), `prove/regole.test.ts` (G15).

## Casi limite
- **Risposta persa** (scadenza dopo che GoHighLevel ha scritto): ogni passo che crea si segna «provato» prima di partire. Al ritentativo: il contatto si cerca fra i doppioni e, se è nato da quando è partita la nostra creazione (5 minuti di tolleranza sugli orologi), è il nostro; la nota si cerca fra le note del contatto col suo `rif.`; l'opportunità fra quelle del contatto nella pipeline; l'appuntamento fra quelli del contatto, col `rif` nel titolo (la lista di GoHighLevel dà l'ora senza fuso: non si confronta l'ora).
- **Due radiografie dello stesso telefono insieme:** il telefono si chiude con un lucchetto nella tabella `contatti_ghl` (nel database, vale anche con più processi); la seconda aspetta e poi trova il contatto lì, anche se la ricerca dei doppioni di GoHighLevel non lo vede ancora.
- **Consenso dato quando GoHighLevel era spento:** l'invio del contatto parte alla prima prenotazione.
- **Radiografie della Regia** (nessun contatto): niente invii; con GoHighLevel acceso non prenotano da sole («ti chiamiamo noi») e «Crea un link» lo avvisa.
- **Prenotazioni fatte prima di accendere GoHighLevel:** restano; un cambio d'orario crea l'appuntamento nel calendario.
- **Webhook ripetuto da GoHighLevel:** stesso esito, nessun link nuovo (il link vecchio resta valido).
- Nome del negozio letto da GoHighLevel: pulito, accorciato a 80 caratteri, mostrato come testo.

## Ipotesi (da confermare)
- **I33. Consenso dei lead del webhook.** La specifica non lo dice. Sono già nel CRM e il link arriva da un messaggio di GoHighLevel, ma non hanno spuntato una casella su Radiografia. Strada prudente scelta: per loro su GoHighLevel si scrive **solo il link** quando nasce la radiografia, e **nota e tag solo quando prenotano** (chiedere la call è chiedere di essere ricontattati). Se finiscono senza prenotare, le risposte restano nella Regia. Da confermare con l'avvocato insieme all'informativa; per scrivere anche senza prenotazione si cambia una riga in `src/invii.ts`.
- **I34. Link della Regia con GoHighLevel acceso:** non prenotano da soli (non c'è un contatto a cui legare l'appuntamento). I link collegati li crea il workflow.
- **I35. Il nome del contatto** si manda in `name` intero (GoHighLevel lo divide in nome e cognome? Non è scritto nella documentazione: da guardare nella prima prova vera).
- **I36. Il link nel campo è quello del lead** (apre e modifica la sua radiografia): serve al messaggio del workflow. Per il consulente la nota ha il link della scheda nella Regia, che vuole il codice.
- **I37. Il segreto del webhook va in un'intestazione** (azione «Custom Webhook», a pagamento in GoHighLevel: «premium», prezzo non scritto). L'azione «Webhook» normale non documenta intestazioni proprie; se si vuole quella, il segreto andrebbe nei «Custom Data» del corpo (si cambia una riga in `src/server.ts`).
- **I38. Appuntamento confermato** (`appointmentStatus: confirmed`) e automazioni di GoHighLevel accese (promemoria del calendario): come se il lead avesse prenotato dal calendario.

## Minacce (confine verso GoHighLevel e webhook)
| Confine | Cosa può andare storto | Cosa facciamo | Prova |
|---|---|---|---|
| Webhook ← internet | Chiunque chiama `/ghl/radiografia` e si crea link o riempie il database | Segreto condiviso di almeno 32 caratteri, confronto a tempo costante sulle impronte SHA-256 (la lunghezza non trapela), 401 senza dettagli; GoHighLevel non firma le richieste dei workflow (letto il 11/12/2026) | G10 |
| | Corpo enorme o storto | Tetto di 10 KB, solo JSON, `contact_id` alfanumerico fino a 64 | G10 |
| | Chi ha il segreto prova id di contatti di altri | Il contatto si rilegge da GoHighLevel e deve avere il nostro `locationId`, altrimenti errore e niente scritto | G10 |
| | Lo stesso webhook ripetuto, anche insieme | Transazione + indice unico «una aperta per contatto» | G10 |
| Radiografia → GoHighLevel | Il token esce | Solo variabile d'ambiente, mai in un file del codice né nei messaggi d'errore; permessi minimi; online nelle variabili segrete dell'hosting; da ruotare ogni 90 giorni (consiglio della documentazione) | G1 |
| | Contatti doppi che gonfiano i lead | Ricerca per E.164, lucchetto sul telefono nel database, passi ripetibili | G2-G4, G7 |
| | Doppie note, opportunità, appuntamenti dopo una risposta persa | «Provato» prima, controllo in GoHighLevel prima di rifare | G7, G9 |
| | GoHighLevel lento o giù blocca il lead | Scadenza 10 s, coda per tutto tranne la prenotazione, messaggio chiaro | G6, G9 |
| | Risposta di GoHighLevel inattesa usata come vera | Ogni campo letto con un controllo; formato sconosciuto = errore, mai un valore di ripiego | G13 |
| | Testo del lead o del CRM che diventa pagina | Tutto passa dal modello che neutralizza; motivo d'errore di GoHighLevel accorciato e mostrato come testo | G10, G12 |
| | Il gettone del lead resta in giro | Nel database solo finché l'invio non è fatto; nella nota no; nel campo sì (serve al messaggio) | G2, G10 |
| | Limiti di frequenza (100 ogni 10 s, 200.000 al giorno, condivisi da tutte le Private Integration del sub-account) | Un invio alla volta per processo; 429 = attesa dalle intestazioni | G6 |
| Dati personali | Scritti senza consenso | /r/nuova solo col consenso; webhook: solo il link finché non prenota (I33) | G5, G11 |

**Accettato nel prototipo:** il webhook risponde solo su 127.0.0.1 (controllo di `Host`), quindi da GoHighLevel non arriva finché non si va online. Chi conosce il segreto può creare radiografie per contatti veri del sub-account: è il funzionamento voluto, il segreto è la chiave. I messaggi una tantum e la difesa dal doppio tocco restano in memoria (erano già così): online vanno in tabella.

## Cosa cambia per andare online (GoHighLevel)
Il controllo di `Host` accetta `radiografia.abbigliamentovincente.com`; il giro della coda ogni 15 s diventa un cron dell'hosting che chiama la coda (`Coda.giro`), più una sveglia dopo ogni risposta; le variabili vanno nelle impostazioni segrete dell'hosting; `RADIOGRAFIA_INDIRIZZO` = `https://radiografia.abbigliamentovincente.com`. Il resto della coda è già pensato per più processi (presa e lucchetto nel database).

---

# Fetta online (11/12/2026)
> Decisioni di Riccardo dell'11/12/2026: online su Vercel (si parte **Hobby**, poi Pro) + Supabase Postgres 17 (dal 14/12/2026 il progetto free che c'è già, in Irlanda; Vercel quindi a Dublino, `dub1`), all'indirizzo `https://radiografia.abbigliamentovincente.com`; **titolare Scaling Up Digital LLC** finché non parte la RP SRL; **informativa adattata da quella del sito** (testo in `contenuti/informativa.md`, copiato dal vault). La seconda migrazione (funnel: attribuzioni e passi) è una richiesta di Riccardo preparata in un'altra sessione di Mako e adottata qui. Questa sezione **vale sopra** a quelle precedenti dove le contraddice. Scelte tecniche: `docs/adr/0003-postgres-e-vercel.md`. Passi per accendere: `docs/messa-online.md`. **Non è ancora online**: niente account, niente deploy, niente dati veri.

## Cosa cambia
1. **Database: Postgres, ovunque.** Supabase in produzione; sul Mac il Postgres 17 di Homebrew acceso da `Accendi Radiografia.command` (dati in `dati/pg`); nelle prove un'istanza usa e getta. SQLite è in pensione (`docs/sqlite-in-pensione/`). Schema in `supabase/migrations` (due file), schema `radiografia` non esposto all'API di Supabase, ruolo `radiografia_app` senza `bypassrls`, regole di riga accese su ogni tabella, nessun permesso ad `anon`, `authenticated`, `service_role`.
2. **Quello che era in memoria è in tabella**: messaggi una tantum (`messaggi`), doppio tocco (`pagine_servite`), limiti di frequenza (`limiti`). Valgono fra più istanze.
3. **Su Vercel** una funzione sola (`api/index.js` → `src/vercel.ts`), file di `pubblico/` serviti dalla rete di Vercel con intestazioni di sicurezza e cache (`vercel.json`), regione `dub1` (accanto al database in Irlanda), HSTS. La coda verso GoHighLevel gira dopo ogni modulo (in `waitUntil`) e col cron `/cron/coda` (Hobby: una volta al giorno; Pro: ogni minuto; riserva con pg_cron di Supabase in `messa-online.md`).
4. **Si risponde solo all'indirizzo pubblico** (Host = quello di `RADIOGRAFIA_INDIRIZZO`; nelle anteprime anche il loro `*.vercel.app`); i moduli devono venire da `https://` dello stesso indirizzo. Il webhook GHL funziona sul dominio pubblico, sempre col segreto.
5. **Anti-robot e limiti** (senza servizi esterni, funzionano senza JavaScript): `/r/nuova` al massimo 30 radiografie all'ora per connessione e 1.000 in tutto; i dati al massimo 10 all'ora per connessione e 200 in tutto; il webhook 600 all'ora. Oltre: 429 «Troppe richieste» con `Retry-After`, niente salvato. Campo trappola invisibile nel modulo dei dati (pieno = 400, niente salvato). Dati arrivati meno di 15 s dopo la nascita della radiografia: 429 «Troppo veloce». La connessione si conta con un'impronta HMAC dell'IP (chiave casuale nata col database), mai l'IP in chiaro.
6. **La Regia non va online**: su Vercel `/regia` risponde 404, e la nota su GoHighLevel non ha il link alla scheda (ha `rif. radiografia {id}`). Sul Mac resta com'era.
7. **Testi legali in `contenuti/`**: `titolare.txt` (piè di pagina: «Radiografia è uno strumento di Abbigliamento Vincente, marchio di RP SRL – società a socio unico – Viale Garibaldi 42, 51017 Pescia (PT) – C.F., P. IVA e Registro Imprese di Pistoia-Prato 02147430470 – REA PT-629964. Informativa privacy»), `informativa.md` (pagina `/privacy` e sotto la casella), `consenso.md` (la casella: «Ho letto l’informativa privacy e chiedo di essere ricontattato per la call gratuita.», col link a `/privacy`). **In produzione**, se uno dei tre manca, contiene «SEGNAPOSTO» o l'informativa non nomina il titolare del piè di pagina, `/r/nuova` e i dati rispondono **503 «Radiografia non è ancora aperta»** e il webhook 503 «Informativa privacy non configurata»; il registro lo scrive all'avvio. Un segnaposto non si mostra mai come testo vero. Con i testi di oggi il blocco è tolto.
8. **In produzione niente striscia «Prototipo con dati inventati»** (resta sul Mac e nelle anteprime).
9. **Configurazione solo da variabili d'ambiente**, controllate all'avvio (`src/config.ts`): online servono `DATABASE_URL` (con `sslmode=require`), `RADIOGRAFIA_INDIRIZZO` in https, `CRON_SECRET` (32+ caratteri), `NODEJS_HELPERS=0`; le `GHL_` tutte o nessuna. Un errore ferma l'avvio e dice quale variabile, mai il valore.
10. **Funnel** (migrazione `20261211170000_funnel.sql`): `attribuzioni` (utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid, gclid, dominio del Referer, ora d'arrivo; una volta per radiografia, la prima vince) e `passi` (prima visita di ogni schermata). Gli utm arrivano da `/r/nuova?utm_…` (portati nei campi nascosti del modulo «Inizia», perché la radiografia nasce alla richiesta dopo), dalla prima visita del link personale con gli utm, o dal corpo del webhook GHL (`utm_source`, `utm_campaign`, … facoltativi). La nota su GoHighLevel ha la riga «Campagna: {utm_campaign} (fonte: {utm_source})» se si sa. Viste `funnel_giorni` e `abbandoni` per Riccardo e Mako (non per l'app). Cancellazioni a cascata (diritto all'oblio). `pulizia_privacy()`: via le radiografie ferme da 24 mesi dall'ultimo contatto e gli id dei clic dopo 90 giorni; la fa pg_cron di Supabase alle 03:15 UTC e, come riserva, il cron di Vercel e il Mac ogni 10 minuti.

## Criteri di accettazione (online)
O1. Le migrazioni su un database vuoto si applicano in ordine; la seconda volta non fanno niente; rilanciate a mano si fermano; un errore a metà non lascia tabelle; `VERSIONE_SCHEMA` è l'ultima.
O2. Regole di riga accese su ogni tabella; `anon`, `authenticated`, `service_role` non leggono né scrivono niente, anche provandoci; `radiografia_app` non è proprietario né `bypassrls`, non scrive versioni e impostazioni, non legge le viste del funnel.
O3. Tutte le prove di prima passano su Postgres (le due che parlavano della memoria e la migrazione SQLite 1 → 2 riscritte per il database).
O4. Configurazione online: variabili mancanti o storte fermano l'avvio con il nome, mai il valore; anche la funzione compilata (`npm run build`).
O5. Produzione senza testi veri: `/r/nuova`, dati e webhook 503 con la frase; con i testi veri si entra, `/privacy` mostra l'informativa, il piè di pagina il titolare, la Regia 404.
O6. Online solo l'Host pubblico (altri 421); moduli solo da `https://` dello stesso indirizzo (altrimenti 403).
O7. Anti-robot: trappola 400, troppo veloce 429, oltre il tetto per connessione 429 con `Retry-After`, niente salvato; nel database nessun IP in chiaro.
O8. Cron: senza segreto 401, col segreto gira coda e pulizie; sul Mac 404.
O9. Funnel: utm da `/r/nuova`, dal link personale e dal webhook salvati una volta; passi una volta per schermata; la nota GHL con la campagna; cascata e pulizia privacy (24 mesi, clic 90 giorni).
Prove: `prove/online.test.ts` (O1, O2, O4-O9), le altre in `prove/*.test.ts` (O3).

## Ipotesi (da confermare)
- **I39. Hobby e uso commerciale.** Riccardo parte su Hobby; i Termini di Vercel (sezione 4) lo limitano all'uso personale o non commerciale. Configurazione pronta per i due piani; consiglio di passare a Pro prima delle inserzioni.
- **I40. Tetti dei limiti** (30/1.000 radiografie, 10/200 dati, 600 webhook all'ora): scelti larghi per i telefoni che escono dallo stesso IP. Si cambiano in `LIMITI` (`src/server.ts`).
- **I41. 15 secondi minimi** fra la nascita della radiografia e i dati: un umano non risponde a 15 domande più in fretta.
- **I42. La Regia online** non c'è finché non arriva il login vero (Supabase Auth): i consulenti lavorano dalla nota in GoHighLevel.
- **I43. Attribuzione del link personale**: si segna alla prima visita **che porta utm o un sito di provenienza**; una visita senza niente non scrive una riga vuota. Il webhook la può dare prima, e allora vince quella.
- **I44. Testo della casella del consenso**: quello del vault, con l’apostrofo tipografico come nel resto dell’app. La riga d’errore resta «Senza il tuo consenso non salvo i tuoi dati.».

## Minacce (online)
| Confine | Cosa può andare storto | Cosa facciamo | Prova |
|---|---|---|---|
| Internet → Supabase | Qualcuno legge i lead con le chiavi pubbliche di Supabase | Schema non esposto, nessun permesso ad anon/authenticated/service_role, RLS accesa | O2 |
| App → database | Un errore dell'app scavalca le regole | Ruolo dell'app senza `bypassrls`, non proprietario, solo i permessi che usa | O2 |
| Internet → /r/nuova | Robot che creano radiografie o contatti finti nel CRM | Tetti per connessione e per tutti nel database, trappola, tempo minimo | O7 |
| Internet → webhook | Chiamate da fuori | Segreto, tetto orario, Host pubblico | G10, O6 |
| Internet → cron | Qualcuno fa girare la coda | `CRON_SECRET` a tempo costante | O8 |
| Altro sito → moduli | Moduli inviati da un altro sito | `Sec-Fetch-Site`/`Origin` https, Host | O6 |
| Dati personali | Raccolti senza informativa | Blocco esplicito in produzione | O5 |
| Conservazione | Dati tenuti oltre quanto promesso | `pulizia_privacy()` con pg_cron, riserva nel cron | O9 |
| Segreti | Finiscono nei file o nei messaggi | Solo variabili d'ambiente; i messaggi d'errore non mostrano valori | O4, G1 |

**Non provato** (serve l'account vero): il rilascio su Vercel (build, `includeFiles`, `outputDirectory` con la cartella `api/`, `waitUntil`), il pooler di Supabase col ruolo `radiografia_app`, pg_cron su Supabase, il certificato sul dominio, iPhone/Safari sul dominio vero.

## Correzioni dopo la revisione (14/12/2026)
- **Tetti**: prima quello per connessione, poi quello per tutti, e quello per tutti conta solo ciò che sta per essere salvato (gettone giusto; dati senza errori). Una connessione sola non può più chiudere Radiografia agli altri. Prova: «limiti: una connessione che supera il suo tetto…».
- **Guasti passeggeri**: la chiave degli IP e il controllo dello schema su Vercel non restano rotti in memoria dopo un errore: si riprova alla richiesta dopo. Prova: «un guasto passeggero sulla chiave degli IP…».
- **Cron**: `/cron/coda` si controlla prima dell'Host (Vercel lo chiama sull'indirizzo `*.vercel.app` del rilascio di produzione), sempre col segreto. Prova: «il cron passa anche dall'indirizzo *.vercel.app…».
- **Diritto alla cancellazione**: cancellando l'ultima radiografia che usa un contatto GHL, va via anche il suo telefono in `contatti_ghl` (trigger `togli_contatto_ghl`, migrazione funnel). Prova nella prova della cascata.
- **Anteprime dei link** (WhatsApp, Telegram, Facebook…) e richieste HEAD non segnano apertura, attribuzione né passi. Prova: «le anteprime dei link…».
- **`npm run esempio`** si rifiuta di scrivere dati inventati fuori dal database del Mac.
- **Giro della coda dopo una sveglia** al massimo 12 s di invii nuovi, così una prenotazione non aspetta un giro lungo.
- **G4** non dipende più dall'ordine in cui arrivano i due processi (il primo tiene il telefono finché la prova non lo lascia).
- Aperto, non è codice: l'informativa non nomina ancora utm, id dei clic e schermate viste (testo proposto in `docs/messa-online.md`, 9b). `sslmode=require` cifra ma non verifica il certificato del pooler: `verify-full` vorrebbe il certificato di Supabase installato, da valutare al passaggio a Pro.

# Versione senza database (20/12/2026)
Decisa dall'utente: «senza database, tutto su GoHighLevel». Scelta e alternative: `docs/adr/0004-senza-database.md`. Questa sezione **sostituisce** quello che le sezioni sopra dicono di database, Regia, prenotazione con orari inventati, coda degli invii e `/ghl/radiografia`; i testi delle domande, i conti, gli spunti, gli stati e il risultato **non cambiano**.

## Cosa cambia
- **Lo stato sta in un cookie firmato** (`rx`; online `__Host-rx`, Secure): id della radiografia (uuid), risposte, dati di contatto col consenso (nome, negozio, città, telefono, email), utm (`utm_source`, `utm_campaign`) e `cid` (id del contatto GoHighLevel) della prima visita, ora di inizio e di fine, se i dati sono già partiti verso il CRM (`inviata`) e la prenotazione (orario, id dell'appuntamento, id del contatto). HMAC-SHA256; la chiave **deriva da `GHL_TOKEN`** (HMAC del token con un'etichetta fissa: il token non è mai la chiave e non entra mai nel cookie; se il token cambia i cookie vecchi non valgono più). Senza token: chiave per istanza dal rilascio (online) o a caso per processo (sul Mac). HttpOnly, SameSite=Lax, 30 giorni dall'ultima scrittura, sotto i 3,5 KB. Un cookie toccato, firmato con un'altra chiave, scaduto o troppo grande non vale e il lead riparte dall'apertura.
- **Una sola variabile d'ambiente: `GHL_TOKEN`.** Webhook del CRM, id del sub-account e del calendario sono costanti in `src/costanti.ts`. L'indirizzo del sito si ricava dalla richiesta (intestazione `X-Forwarded-Host`/`Host`, accettata solo se ha forma di nome: `^[a-z0-9.-]+(:\d+)?$`).
- **Indirizzi:** `/` e `/r/nuova` (apertura e «Inizia»), `/r/<passo>` senza gettone (`tipo`, `punti`, … `ecco-vendite`, … `dati`, `risultato`, `prenota`), `/grazie`, `/grazie.ics`, `/privacy`. Niente gettone né dati personali nell'indirizzo. Ingresso con `?utm_source=&utm_campaign=&cid=` (cid solo lettere e cifre, al massimo 64) e, per precompilare i dati, `?nome=&negozio=&citta=` (puliti e accorciati).
- **Il percorso:** 15 domande al massimo → dati col consenso → risultato → «Prenota la call» → ringraziamento. I dati sono **nome, negozio, città, telefono ed email** (obbligatoria: serve a identificare il contatto nel calendario) col consenso; il risultato si vede solo dopo.
- **Invio al CRM** (`docs/crm-webhook.md`): quando i dati sono validi (consenso, campo trappola vuoto, almeno 15 secondi dall'inizio) l'app fa subito, prima di rispondere, la POST di `radiografia_completata` al webhook del CRM (scadenza 6 s, 2 tentativi a 1 s) e risponde con un rinvio a `/r/risultato`, col cookie `inviata` se il CRM ha risposto 2xx. Se fallisce il lead va avanti lo stesso; si ritenta una volta a ogni visita di `/r/risultato` e di `/r/prenota` finché va a buon fine. Nessun evento `call_prenotata`, nessun `link_radiografia`.
- **Prenotazione, via API di GoHighLevel** (`src/ghl.ts`, senza stato): `/r/prenota` legge a ogni caricamento gli orari liberi reali del calendario (prossimi 14 giorni, fuso Europe/Rome; le regole del calendario non si duplicano) e li mostra giorno per giorno in pillole grandi. Se GoHighLevel non risponde: «Non riesco a leggere il calendario» con «Riprova», mai orari inventati. All'invio dell'orario l'app rilegge gli orari del giorno (se non c'è più: 409 e «Questo orario è appena stato preso» con la lista aggiornata), fa l'upsert del contatto (telefono E.164, email, nome), crea l'appuntamento confermato «Call 1 · Radiografia · {negozio} · rif {8 caratteri dell'id}» da 45 minuti con `toNotify: true` (la conferma email la manda il calendario), salva orario, id appuntamento e id contatto nel cookie, e rinvia a `/grazie`. Doppio invio = una prenotazione (cookie, o appuntamento già nato fra quelli del contatto). La creazione non si ripete alla cieca: dopo un esito incerto si controlla se è nato. Cambiare orario sposta lo stesso appuntamento. Chiamate con scadenza di 10 s; 429 = messaggio gentile. Il doppio booking lo impedisce GoHighLevel stesso. Senza `GHL_TOKEN` la prenotazione non c'è (i tasti non si vedono, la pagina lo dice).
- **`/grazie`:** dopo la prenotazione: l'orario lo sa il cookie (certo); `?inizio=<ISO con scarto>` valido (fra ieri e un anno) è solo un ripiego per chi arriva senza cookie; senza orario, la versione semplice («Controlla la conferma»). Biglietto, tre passi (compreso «Ti arriva la conferma», vero), file `.ics` (`/grazie.ics?inizio=`, nessun dato del lead) e «Cambia orario». Durata della call: 45 minuti.
- **Anti-robot e abuso, senza archivio:** campo trappola; tempo minimo di 15 secondi (ora di inizio nel cookie firmato); doppio tocco senza JavaScript (400 ms); corpo al massimo 10 KB (letto dallo stream o da `req.body` già letto da Vercel); schema dei campi; controllo di Host, Origin e Sec-Fetch-Site; CSP severa (senza `frame-src`: non c'è nessun iframe) e HSTS. Limite di frequenza per IP **in memoria, per istanza** (30 inizi, 10 invii dei dati, 120 visite o prenotazioni del calendario all'ora; 1000, 200 e 3000 per tutti): best effort; online lo completa il rate limit del Firewall di Vercel (`docs/messa-online.md`).

## Cosa non c'è più
- **La Regia** e l'accesso con codice: i consulenti lavorano nel CRM.
- **Il link per riprendere su un altro dispositivo** (e i link personali creati dalla Regia): chi cambia telefono o cancella i cookie ricomincia (se aveva già prenotato, l'appuntamento resta nel calendario).
- **La coda dei ritentativi:** se il CRM è giù e il lead chiude prima di un invio riuscito, quei dati non partono più.
- **`/ghl/radiografia`, il cron, le migrazioni, il database** (Postgres/Supabase), l'iframe del widget, il funnel dei passi visti, gli orari inventati.

## Criteri di accettazione (senza database)
1. Con il cookie giusto ogni pagina del lead mostra le risposte date; senza, si riparte da `/r/nuova`.
2. Un cookie toccato, con un'altra chiave, scaduto o troppo grande non vale; la firma si confronta a tempo costante; la chiave non è il token.
3. I dati partono al CRM una volta sola per radiografia (stesso `radiografia_id` ai ritentativi); un 4xx non si ripete; il lead non resta mai bloccato.
4. L'email è obbligatoria e valida; telefono ed email non vanno mai nel registro, e il token nemmeno.
5. `/r/prenota` mostra solo orari che GoHighLevel dà liberi in quel momento; un orario già preso dà 409 con la lista aggiornata; un doppio invio non crea due appuntamenti; cambiare orario sposta lo stesso appuntamento; con GoHighLevel giù si dice e non si inventa niente.
6. `/grazie` mostra l'orario del cookie; ignora un `?inizio=` storto.
7. Le prove girano senza database (`npm test`), con un finto CRM e un finto GoHighLevel locali: nessuna prova chiama il CRM vero.
