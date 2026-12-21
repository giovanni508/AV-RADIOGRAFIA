# Markup della v2, per il designer

> **Aggiornamento del 20/12/2026:** senza database e con il feedback sul design. Le sezioni qui sotto restano la storia dello stile; dove dicono altro (indirizzi con il gettone `/r/<gettone>/…`, Regia, `/prenota` con gli orari, `/prenotata`, «Cambia orario», il 3D dietro le aree a destra, le regole per altezze corte) vale **l'ultima sezione, «Senza database e feedback del 20/12/2026»**.

09/12/2026 · Radiografia, prototipo con dati inventati. Le pagine sono fatte dal server (`src/pagine-lead.ts`, `src/pagine-regia.ts`) e funzionano senza JavaScript. Il CSS di oggi (`pubblico/radiografia.css`) è minimo e funzionale: si può sostituire. Classi e attributi qui sotto sono stabili; i pezzi `av-*` vengono da Brand AV (`pubblico/stile/av.css`).

Vincolo: ogni schermata di domanda e di «Ecco cosa vedo» deve stare in **390×844 senza scorrere** (lo controlla `prove/interfaccia.test.ts`, funzione `senzaScorrere`). Il risultato e la Regia possono scorrere.

## Pagine del lead (registro «negozio», `body[data-registro="negozio"]`, tema chiaro)
Tutte hanno: `p.av-prova` (striscia «Prototipo con dati inventati», sopra) e `div.av-app` > `header.av-testa` + `main.av-corpo` + `div.av-basso.av-basso--azione` (barra in basso, dove c'è).

| Indirizzo | Pagina | `main` |
|---|---|---|
| `/r/<gettone>` o `/r/<gettone>/inizio`, `/r/nuova` | Apertura | `main.apertura` con la mappa `ol.aree` (tutte `spento`) |
| `/r/<gettone>/<domanda>` | Una domanda | `main.schermata-domanda[data-domanda="tipo"]` |
| `/r/<gettone>/ecco-<area>` | «Ecco cosa vedo» | `main.schermata-spunto[data-area][data-stato]` |
| `/r/<gettone>/dati` | Dati di contatto (solo /r/nuova) | `main` con `form#f` |
| `/r/<gettone>/risultato` | «La tua radiografia» | `main.risultato` |
| `/r/<gettone>/prenota`, `/prenotata` | Orari e conferma | come nella v1 |

Ordine dei passi (domande `data-domanda`): `tipo`, `punti`, `anni`, `priorita`, `fascia`, `scontrino`, `vendite`, `giorni`, `ecco-vendite`, `merce`, `vecchia`, `ecco-magazzino`, `canali`, `pubblicita`, `ecco-nuovi`, `contatti`, `quanti` (solo se i contatti non sono «No»), `ecco-tornano`, `margine`, `ecco-numeri`.

## La mappa delle 5 aree
```html
<ol class="aree" aria-label="Le 5 aree del negozio">
  <li class="area" data-area="magazzino" data-stato="approfondire" aria-current="step" data-priorita="si">
    <span class="area-nome">Magazzino</span>
    <span class="area-stato av-stato av-stato--attesa"><svg class="av-ico">…</svg>Da approfondire</span>
    <span class="area-priorita"><svg class="av-ico">…</svg>La tua priorità</span>
  </li>
  …
</ol>
<p class="aree-nota">Secondo le tue risposte</p>
```
- Dove sta: nella testata blu delle domande e di «Ecco cosa vedo» (`.av-testa .aree`); nel corpo chiaro dell'apertura, del risultato (`section.mappa`) e della Regia.
- `data-area`: `vendite`, `magazzino`, `nuovi`, `tornano`, `numeri` (sempre in quest'ordine).
- `data-stato`:

| Valore | Scritta visibile | Quando |
|---|---|---|
| `subito` | Da guardare subito | area finita (classe `av-stato--errore`, icona punto esclamativo) |
| `approfondire` | Da approfondire | area finita (`av-stato--attesa`, icona lente) |
| `forza` | Punto di forza | area finita (`av-stato--ok`, icona spunta) |
| `scoprire` | Da scoprire | area finita con «Non lo so» (nessuna variante di colore, icona punto di domanda) |
| `ora` | Adesso | l'area della domanda in corso (`aria-current="step"`) |
| `spento` | niente a vista; «ancora da fare» solo per la voce (`.av-solo-voce`) | area non ancora fatta |

- Su «Ecco cosa vedo» l'area appena finita ha `aria-current="step"` **e** il suo stato (non `ora`).
- `data-priorita="si"` e `span.area-priorita` («La tua priorità»): su «Ecco cosa vedo», risultato e Regia. Con la priorità «Lavorare meno ore» nessuna area ce l'ha.
- `p.aree-nota`: «Secondo le tue risposte» (lead), «Secondo le risposte del lead» (Regia). Non c'è sulle domande.
- Nella testata il nome del negozio (`.chi-sono small`) sta su una riga con i puntini, e gli stati sono senza icona (la parola resta): servono a stare in 390×844 col nome lungo 80 caratteri e tutte le aree accese. La prova «C15 anche nei casi lunghi» misura proprio questo.

## Una domanda (`main.schermata-domanda`)
```html
<form id="f" method="post" action="…/fascia" class="av-pila domande">
  <fieldset class="domanda" data-tipo="una|piu|numero" [aria-describedby="fascia-err"]>
    <legend><h1 class="d">Quanto incassi in un mese normale, IVA inclusa?</h1></legend>
    <p class="perche"><b>Perché te lo chiedo:</b> …</p>
    [<p class="av-aiuto">Puoi sceglierne più di una.</p>]        <!-- solo piu -->
    [<span class="av-err" id="fascia-err">…</span>]               <!-- errore -->
    <div class="scelte"> … </div>
  </fieldset>
</form>
```
- `data-tipo="una"` (scelta singola): ogni risposta è un bottone del modulo, un tocco salva e passa avanti, anche senza JavaScript:
  `<button class="av-scelta scelta" name="fascia" value="f10_25" aria-pressed="true|false">10.000-25.000 €</button>`. `aria-pressed="true"` = la risposta già data (si ritocca per andare avanti). Nella barra in basso c'è solo «Indietro».
- `data-tipo="piu"` (la 5a): `label.av-scelta > input[type=checkbox]` dentro `.scelte`; nella barra «Indietro» e «Avanti» (`button.av-btn--primario[form=f]`).
- `data-tipo="numero"`: `.av-campo.numero` (etichetta, campo, `.av-aiuto` o `.av-err`) e, dove c'è, `label.av-scelta.non-so > input[type=checkbox]` «Non lo so»; con «Non lo so» spuntato il campo si nasconde (`:has`). Barra con «Avanti».
- «Altro» (solo `tipo`): dopo il primo tocco compare `div.av-campo.se-altro` con etichetta, campo e `button.scelta-altro` («Avanti», primo bottone del modulo); intanto le risposte stanno su due colonne.
- Errore: niente avviso in cima, solo `.av-err` accanto e il fuoco sul campo.

## «Ecco cosa vedo» (`main.schermata-spunto[data-area][data-stato]`)
```html
<h1>Ecco cosa vedo</h1>
<p class="spunto-area"><b>Vendite</b> <span class="area-stato av-stato av-stato--ok">…Punto di forza</span></p>
<ul class="spunti">
  <li class="spunto" data-spunto="V1">Una vendita in più al giorno vale circa 14.000 € …</li>
</ul>
<!-- oppure, se il blocco non ha spunti: -->
<p class="spunti-vuoto">Qui mi mancano dei numeri: li ricostruiamo insieme in call.</p>
<p class="nota">È incasso, non guadagno.</p>          <!-- solo Vendite con spunti -->
<p class="av-fonte">Conti fatti solo con i numeri che hai scritto tu, nessuna media di settore.</p>
```
- 1 o 2 spunti per schermata. `data-spunto`: `V1` `V2` `V3`, `M1` o `M1+M2` (due frasi), `M3` `M4`, `N1`…`N4`, `N5a`, `N5b`, `T1` `T2` `T3`, `U1` `U2` `U3`.
- Barra: «Indietro» (`a.av-btn`) e «Continua» (`a.av-btn.av-btn--primario`); dopo Numeri «Vedi la tua radiografia» (o «Continua» verso i dati da /r/nuova).

## «La tua radiografia» (`main.risultato`)
Nell'ordine:
1. `header.av-testa h1`: «La radiografia di {negozio}».
2. `section.mappa` con `ol.aree` (stati e priorità) e `p.aree-nota`.
3. `section.prenota[data-dove="alto"]`: `p` col messaggio, `a.av-btn.av-btn--primario.av-btn--grande.prenota-btn` «Prenota la call», `p.av-aiuto` «45 minuti, gratuita. Guardiamo insieme la tua radiografia.». Se già prenotata: `span.av-stato--ok` «Call prenotata» con l'orario e `a.av-btn.prenota-btn` «Cambia orario» (di contorno).
4. `section.spunti-forti` > `h2` «Ecco cosa vedo» + `ol.spunti > li.spunto[data-spunto][data-area]` (al massimo 3) + `p.nota` se c'è uno spunto di Vendite.
5. `section.in-call` > `h2` «Cosa vediamo insieme in call» + `ul.righe-call > li[data-area]` (al massimo 4; la riga «Lavorare meno ore» e «Come far crescere…» non hanno `data-area`).
6. `section.prenota[data-dove="basso"]`: come in alto, senza il messaggio.
7. `details.come-conti` (chiuso) > `summary` «Come ho fatto i conti» + `dl.conti > div > dt + dd` (una formula per riga; dove manca un dato `span.av-manca` «Non lo so: manca …») + `p.av-fonte`.

Non c'è barra in basso: i due «Prenota la call» sono nel corpo.

## Regia (registro «lavoro», `body[data-registro="lavoro"]`, segue il tema del Mac)
Scheda `/regia/r/<id>`, colonna sinistra, `section` «La radiografia come la vede il lead»:
- `ol.aree` con priorità e `p.aree-nota`, poi `p.av-fonte` («Ricalcolati dalle risposte…»);
- per ogni area finita `section.area-scheda[data-area][data-stato]` > `h3` (nome + `span.area-stato`) + `ul.spunti > li.spunto[data-spunto]` oppure `p.spunti-vuoto`, e `p.nota`;
- a radiografia finita: `section.area-scheda` «I 3 spunti più forti del risultato» (`ol.spunti`) e `section.area-scheda.in-call` (`ul.righe-call`);
- `details.come-conti` come nel risultato.
Poi le 3 domande consigliate (`ol.consigliate`), il lead e le risposte raggruppate per area (`dl.dati`, titoli in `.numero-schermata`). Elenco: lo stato «A metà: <area>».

## Stati da disegnare
Normale, sopra, fuoco (`:focus-visible`), premuto, `aria-pressed="true"` per le scelte, `aria-busy="true"` sui bottoni con `data-attesa` mentre salvano, errore (`.av-err`, `[aria-invalid="true"]`), «Non lo so» (`.av-manca`, `.spunti-vuoto`), area `spento`/`ora`, prenotata.

## Stile «LED chiaro» (designer, 10/12/2026)
Riccardo: «si facciamolo cosi piu led e futuristico brandizzato abbigliamento vincente». Stile in `pubblico/radiografia.css`, proposta e prove in `design/`. Cosa è cambiato nel markup (le classi sopra restano valide dove non detto):
- **Testata** (`header.av-testa`, pagine del lead): niente più fascia blu. `div.av-testa-riga` ha `a.av-btn.indietro` (dove si può tornare) e `img.marchio` (`/logo/orizzontale-su-chiaro.svg`, 180×56, la misura minima del marchio). «Indietro» non sta più nella barra in basso: la barra ha solo il bottone pieno, e sulle scelte singole non c'è.
- **Lastra** (`section.lastra[data-lettura="pronta|leggo|vista|ok"]`): lo schermo scuro che contiene `ol.aree`. Dentro: `p.lettura` (spia `span.spia` + parola a sinistra, «domanda 2 di 4» o «2 di 5 aree» o la data a destra), `div.avanzamento` (un `i` per passo di `PASSI`, `.fatto` / `.qui`; decorativa, `aria-hidden`) solo su domande ed «Ecco cosa vedo». Sta nella testata su domande ed «Ecco cosa vedo», nel `main` su apertura (`main.apertura`), risultato (`section.mappa`) e Regia. Funzione `lastra()` in `src/pagine-lead.ts`.
- **Un'area** (`li.area`): `span.osso` (la vertebra, con l'icona dello stato: `ok`, `lente`, `esclamativo`, `puntoDomanda`), poi `span.area-testi` con `span.area-nome`, `span.area-stato` (solo la parola: la spia la mette il CSS) e `span.area-priorita` (icona `bandiera` + `span.pri-testo`). `ol.aree[data-fin]` = indice dell'ultima area accesa. Il midollo fra due aree accese si accende da solo (`:has`).
- **Priorità**: ora anche sulle domande. In testata si vede la bandiera accanto al nome e la parola «La tua priorità» resta solo per la voce (`.pri-testo`), così le schermate stanno in 390×844; nel risultato e nella Regia la parola si vede.
- `p.aree-nota` resta solo nell'apertura; altrove la frase sta nella riga di lettura.
- **Spunti**: i numeri dentro la frase sono `b.cifra` (funzione `testoSpunto()`, il testo non cambia). Sotto lo spunto `M1`/`M1+M2`: `div.barra` (segmenti `i.si` = sicuro, `i.forse` = fin dove può arrivare) + `p.scala`, `aria-hidden`; su «Ecco cosa vedo» solo la barra della merce, nel risultato anche quella dei giorni.
- **Risultato**: `main.risultato` > `div.fermo` (lastra + Prenota in alto) + `div.scorre` (resto). Ogni `li.spunto` ha `span.spunto-dove` (area + `statoScritto`) e `span.spunto-testo`. Ogni riga di `ul.righe-call` con area ha `data-stato` e `b` col nome dell'area. In fondo `footer.firma` (anche nell'apertura).
- **Movimento**: all'arrivo su «Ecco cosa vedo» e sul risultato passa una riga di scansione sulla lastra e le vertebre si accendono; le barre si riempiono. Tutto fermo con «riduci movimento».
- Nuove risorse in `pubblico/`: `logo/orizzontale-su-chiaro.svg`, `logo/segno-su-chiaro.svg`. Icone nuove in `src/pezzi.ts`: `esclamativo`, `puntoDomanda`, `bandiera`.

### Secondo giro (10/12/2026): carattere e movimento
Riccardo: «mi piace molto, riusciamo ad utilizzare dei font piu attuali e meno robotici, inoltre si riesce ad animare e rendere piu interattivo?»
- **Carattere**: Plus Jakarta Sans per tutto (il font del marchio, dichiarato in `stile/av.css`); titoli 800, cifre 800 tabulari. Archivo tolto da `pubblico/font/`.
- **Risultato**: le vertebre con uno spunto qui sotto hanno `a.area-nome.area-link[href="#spunto-<area>"]` (tutta la riga si tocca, freccia a destra); il primo spunto di ogni area ha `id="spunto-<area>"` e si illumina quando lo si raggiunge (`:target`). Funziona anche senza JavaScript.
- **Movimento** (tutto fermo con «riduci movimento», niente in loop):
  - in CSS: la domanda nuova entra da destra mentre la lastra resta al suo posto; scansione, vertebre e spia dello stato che si accendono; cifre che si accendono; «Come ho fatto i conti» che si apre scorrendo (`::details-content`, dove il browser lo sa fare); bottoni che si abbassano alla pressione;
  - in `pubblico/radiografia.js`: al tocco su una risposta la pillola si accende (`.acceso`) e la vertebra pulsa, poi il modulo parte entro 140 ms; i segmenti delle barre si accendono in fila. Il JS non calcola nessun numero.
- **Provati e lasciati fuori**: i passaggi fra documenti (`@view-transition`), perché nei Chromium di prova si interrompono con un errore nella pagina; le cifre che contano fino al valore e gli spunti che entrano scorrendo (vietati dallo stile LED e dalla regola «niente animazioni di entrata su ogni sezione»).
- **Prove nuove** in `prove/interfaccia.test.ts`: percorso intero dal link personale con JavaScript spento fino al risultato (e il link di una vertebra); con «riduci movimento» `document.getAnimations()` è vuoto su domanda, «Ecco cosa vedo» e risultato.

### Terzo giro (10/12/2026): i suoni
Riccardo: «va bene mettiamo anche dei suoni per catturare l attenzione in base al risultato positivo o negativo».
- Tutto in `pubblico/radiografia.js`, sintetizzato con la Web Audio API: niente file audio, niente librerie, la CSP non cambia. Solo pagine del lead (`body[data-registro="negozio"]`), mai nella Regia, mai in loop, ogni suono sotto 0,4 s e a basso volume.
- Suoni: `clic` (tocco su una risposta o una casella), `forza` (tre note che salgono; vale anche per `ora`), `approfondire` (una nota; vale anche per `scoprire`), `subito` (due note che scendono, gravi), e nel risultato `v-forza` / `v-approfondire` / `v-subito` (una nota per vertebra, ogni 70 ms come le animazioni) più `chiusura` (accordo). Su «Ecco cosa vedo» lo stato suona a 300 ms, insieme alla spia.
- **Quando può suonare**: il clic esce sempre, perché è dentro il tocco. All'arrivo su una pagina il contesto audio è nuovo: in Chrome, se la pagina è stata aperta da un tocco sullo stesso sito, parte (provato con `--autoplay-policy=document-user-activation-required`); se la pagina è stata aperta senza tocco (indirizzo scritto, ricarica) resta sospeso e la pagina sta zitta, mai un suono in ritardo. Safari non è stato provato.
- `button.av-btn.suoni[aria-pressed]` in `div.av-testa-riga`, creato dal JS (senza JavaScript non c'è): spia accesa = suoni sì, altoparlante con le onde o barrato. Con «Indietro» in testata sotto i 440 px è tondo, senza la parola visibile (resta come nome accessibile «Suoni»). Preferenza in `localStorage` (`radiografia-suoni` = `si`/`no`), di base accesa.
- Con «riduci movimento»: niente clic e niente sequenza; restano il suono dello stato su «Ecco cosa vedo» e l'accordo di chiusura del risultato.
- Il logo in testata è un `<picture class="marchio-cornice">`: sotto i 375 px diventa il segno, perché il logo intero alla sua misura minima (180 px) non ci sta accanto a «Indietro» e «Suoni».
- Ogni suono manda l'evento `av-suono` su `document` (`detail: { nome, tra }`): lo usano le prove e il video con l'audio.

### Correzione del 10/12/2026 (sviluppatore, dopo il collaudo v4)
- **Suoni** (SPEC, «Correzione 10/12/2026 → Suoni»): `forza` (positivo, vale anche per `ora`); `approfondire` (negativo leggero, due note che scendono); `subito` (negativo marcato, tre note gravi che scendono); `scoprire` (nuovo, una nota neutra). Nel risultato `v-forza`, `v-scoprire`, `v-approfondire`, `v-subito` e l'accordo `chiusura-negativa` se almeno un'area ha `data-stato` `subito` o `approfondire`, altrimenti `chiusura-positiva` (`chiusura` non c'è più). Gli stati si leggono da `data-stato`, il JS non ricalcola niente.
- **Video dei suoni**: `node design/video-suoni.mjs` rifà `design/schermate/v6/suoni-di-stato.mp4` e `percorso-390-con-suoni.mp4` (porta 4793 o PORTA_VIDEO, database temporaneo; servono ffmpeg e il Chromium di Playwright).
- **Doppio tocco** (rifatto dopo il secondo collaudo): appena arrivata la pagina del lead ha `html.rx-attesa` per 600 ms (fino a 1 s dal tocco che l'ha aperta, ora salvata in `sessionStorage` `radiografia-tocco`). Intanto `.av-app` ha `pointer-events:none` e risposte, campi e bottoni (`.scelte`, `.se-altro`, `.av-campo`, `.non-so`, `.orari`, `.av-basso`, i bottoni in testata e in `main`) hanno opacità 0,45; alla fine tornano a 1 (dissolvenza di 120 ms, secca con «riduci movimento»). Dopo il primo invio o il primo link che cambia pagina c'è `html.rx-partita`: tutto fermo, aspetto invariato. Clic da tastiera (`detail` 0) sempre ammessi. `window.avPronta()` dice alle prove quando la pagina accetta i tocchi. Al momento dell'invio il JS aggiunge ai moduli POST del lead `input[type=hidden][name=js][value=1]`. Sul server, `Fretta` non salva un modulo senza `js=1` arrivato meno di 400 ms dopo la sua pagina.
- **Apertura** di una radiografia finita: il bottone è «Rivedi la tua radiografia» e porta a `…/risultato`.
- **`aria-busy="true"`** anche sulla risposta toccata (`.scelta`) mentre salva.
- **«Altro»** col campo chiuso ha `formmethod="get"`: apre `…/tipo?tipo=altro`. Gli errori dei moduli arrivano con un rinvio 303 (Post/Redirect/Get): il markup delle pagine d'errore non cambia, cambia solo l'indirizzo (resta quello della domanda).
- **Apertura**: `h1.nome-lungo` (nome del negozio oltre 32 caratteri) è più piccolo; il testo è a 16 px; le vertebre più basse (`--riga:30px`).
- **5a con l'errore**: `.domanda:has(>.av-err)>.av-aiuto` è nascosta.
- **Risultato a 1280**: `section.prenota[data-dove="basso"]` si vede, col bottone di contorno.
- **Orari** da 375 px: «La tua radiografia» prende solo lo spazio che le serve, i due bottoni stanno su una riga; sotto i 375 px stanno uno sopra l'altro, ognuno su una riga.
- **Regia**: titolo della scheda e `p.av-fila` vanno a capo anche dentro una parola lunga o un indirizzo web.

### Restyling del 20/12/2026 (agente restyling): stesso marchio, più cura
Obiettivo: più bella, più comoda al pollice, risultato e ringraziamento che danno soddisfazione. Marchio AV v2 invariato (Plus Jakarta Sans, blu/navy/azzurro, oro e crema solo per la festa, la lastra come firma). Classi e attributi di sopra restano; cosa è nuovo o cambia:
- **Testata**: «Indietro» diventa un tondo da 44 px sotto i 441 px, con la parola dentro `span.ind-testo` (nascosta alla vista, resta il nome accessibile). Il marchio sta al centro quando c'è «Indietro», altrimenti a sinistra; «Suoni» a destra. Il meta `theme-color` delle pagine del lead è chiaro (`#EEF4FF`), quello della Regia resta navy.
- **Tela**: la luce azzurra in alto è lo sfondo del `body` del lead (non più di `.av-app`). Schede bianche con ombra morbida; il filo tratteggiato (l'«imbastitura» del marchio) lega i passi.
- **Apertura**: `ol.come` (3 passi: Rispondi, Vedi le aree, Prenoti la call; `li > span.come-n` decorativo) fra la lastra e il testo; non c'è sull'apertura di una radiografia già finita. Il testo «Al massimo 15 domande…» non cambia (lo legge `prove/server.test.ts`). Titolo di apertura più piccolo (`body:has(.apertura)`), vertebre a 28 px: così sta in 390×844 anche con tre righe di titolo.
- **Domande**: `.perche` è una nota su velo azzurro; le risposte sono pillole da 58 px (46 px con sei o più risposte, come prima, per stare in 390×844). Le risposte entrano in fila (30 ms l'una), la spia scatta quando si tocca.
- **«Ecco cosa vedo»**: gli spunti (`ul.spunti`) stanno su una scheda bianca; tra due spunti, filo tratteggiato.
- **Risultato**: `ul.riepilogo[aria-label="In sintesi"]` dentro `section.mappa`, sotto la lastra: una pillola per stato presente (`li[data-stato]` con `b.n` = quante aree e il nome dello stato scritto: «1 da guardare subito», «2 punti di forza»). È solo un conteggio di quello che la mappa già dice. Gli spunti forti (`li.spunto`) sono schede; le righe «in call» hanno il filo tratteggiato; «Prenota la call» in fondo ha il bordo tratteggiato. Sempre due link «Prenota la call» (o due «Cambia orario»).
- **Cifre che contano** (solo JS, `radiografia.js`, `contaLeCifre()`): nel risultato ogni `b.cifra` sale fino al suo valore quando arriva sullo schermo (0,8 s, una volta); il testo vero resta quello del server tutto il tempo e a fine corsa si rimette identico; non anima una cifra spezzata su due righe; con «riduci movimento» non parte. Nessun valore nasce nel JS.
- **Ringraziamento** (`/r/<gettone>/prenotata`, `div.av-app.av-grazie`): testata col solo marchio; `main.grazie` con
  - `section.biglietto` > `div.b-alto` (schermo scuro: `div.coriandoli` decorativo con 18 `i`, `svg.spunta` che si disegna, `h1` «Call prenotata», `p.quando` «lun 21 dicembre, 11:00» — il testo `Call prenotata` + `p.quando` resta di seguito, lo leggono le prove —, `div.foglietto[aria-hidden]` col mese e il giorno) e `ul.dettagli` (strappo con le due tacche: orario «11:00–11:45», «45 minuti», «Gratuita», «Ora di Roma»);
  - `section.e-adesso` > `h2` «E adesso?» + `ol.passi-grazie` (3 `li`: conferma, «Il consulente ha già la tua radiografia», «Partiamo da <area>»: la priorità se c'è, altrimenti l'area del primo spunto forte, altrimenti «In call la guardiamo insieme»);
  - `div.grazie-azioni`: `a.av-btn` «Rivedi la tua radiografia» (`…/risultato`) e `a.av-btn.av-btn--testo` «Cambia orario»;
  - `footer.firma`;
  - barra in basso `div.av-basso.av-basso--azione` con `a.av-btn.av-btn--primario[download]` «Aggiungi al calendario» → `…/call.ics`.
  I coriandoli (solo oro, crema e azzurro del marchio) partono una volta e non ci sono con «riduci movimento»; senza JavaScript la pagina è identica.
- **File .ics** (`GET /r/<gettone>/call.ics`, `src/calendario.ts`, rotta minima in `src/server.ts`): `text/calendar`, `Content-Disposition: attachment`, `Cache-Control: no-store`. Dentro solo giorno, ora (UTC), durata e un promemoria mezz'ora prima; nessun dato del lead e nessun suo link. Senza prenotazione risponde 303 a `…/prenota`. Il link ha `download`, così `radiografia.js` non lo prende per un cambio di schermata e non ferma la pagina.
- **Messaggi** (`paginaNonValido()`, `paginaErroreLead()`, `paginaChiusa()`): `main.messaggio[data-segno="domanda|errore|chiuso"]` con `div.mess-arte` (vertebra grande, decorativa), `h1`, `p` e, per «Link non valido», `p.mess-aiuto` con un `mailto:`. I titoli e i testi del server non cambiano. «Questo orario è appena stato preso» e gli altri avvisi dei moduli sono `.av-avviso` con l'icona in un tondo.
- **Dati**: `p.sotto` nella testata («Ultimo passo, poi vedi la tua radiografia. Servono per prenotare…»); caselle e campi più alti, il consenso è una scheda.
- **Attesa**: sui bottoni e sulle risposte con `aria-busy="true"` passa una luce (`::after`, solo transform, solo mentre si aspetta; fermo con «riduci movimento»).
- **Movimento nuovo** (tutto sotto `prefers-reduced-motion: no-preference`, tutto una volta sola): risposte in fila, scheda di «Ecco cosa vedo», conteggio del risultato, biglietto, spunta che si disegna, foglietto, coriandoli, tre passi. Solo `transform`/`opacity`/`translate`/`scale`/`rotate`. Niente `view-timeline`, niente loop, così `document.getAnimations()` finisce sempre.
- **Icone nuove** in `src/pezzi.ts`: `busta`, `documento`, `bersaglio`, `scarica`, `lucchetto`, `scintilla`, `orologio`, `matita`.
- **Prove**: `prove/ringraziamento.test.ts` (R1 pagina, R2 file .ics, R3 messaggi) e, in `prove/interfaccia.test.ts`, il ringraziamento con e senza JavaScript e con «riduci movimento» (download, axe, coriandoli). `CHROMIUM_PATH` indica un Chrome diverso da quello di Playwright (Windows, Linux).

### Restyling del 20/12/2026, secondo giro: thinking orbs, scena 3D, mobile
- **Thinking orbs** (libreria MIT di Jakub Antalik, 0.3.1; `pubblico/vendor/thinking-orbs/thinking-orbs.standalone.js` con `LICENSE.txt` e `LEGGIMI.txt`, 8 kB compressi; escluso da oxlint in `.oxlintrc.json`). Si caricano con `import()` dinamico al primo tocco (`radiografia.js`), mai prima; senza JavaScript, o se il file non arriva, il percorso è identico. Solo dove c'è un'attesa: (1) `button[data-attesa]` mentre il modulo parte («Salvo…», «Prenoto…», «Un momento…»): davanti alla parola c'è sempre `span.orb-spazio[aria-hidden]` da 26 px (niente salti) e, se l'attesa supera 300 ms, l'orb `working` al suo posto; resta almeno 0,5 s; (2) il passaggio verso «La tua radiografia» (tocco su «Vedi la tua radiografia» o invio dei dati): `div.attesa-pagina[role="status"]` con `div.attesa-targa` (orb `solving` da 72 px su un quadrato scuro come la lastra) e le parole «Metto insieme la tua radiografia…», per 0,7 s al massimo o il tempo della risposta se è più lungo. Con «riduci movimento» o «risparmio dati» la targa non c'è e non si aspetta niente in più; l'orb, dove c'è, è ferma (lo fa il pacchetto). Colore: `currentColor` (testo del bottone; azzurro del marchio nella targa).
- **Scena 3D** (`pubblico/media/radiografia-loop.mp4|.webm`, `radiografia-poster.webp`, di Blender, 540×720, 5 s): `div.scena[aria-hidden]` > `video[muted][playsinline][loop][preload="metadata"][poster]` (prima mp4, poi webm) **dentro `section.lastra`**, solo nell'apertura e nel risultato (`lastra(…, conScena)`), mai nelle domande né in «Ecco cosa vedo». Sta a destra in posizione assoluta (31% della lastra nell'apertura, 37% nel risultato): non occupa spazio e non sposta niente; si fonde con `mix-blend-mode: screen` (il suo fondo è il nero della lastra) e una maschera. `radiografia.js` (`scene()`) lo fa partire quando la lastra è visibile almeno al 25% e lo ferma quando esce o la scheda è nascosta; con «riduci movimento», «risparmio dati» o rete 2G resta il poster; senza JavaScript, il poster. Niente `autoplay` nel markup, così chi chiede meno movimento non vede mai partire il video.
  Il markup c'è sempre (i file stanno nel repository, in `pubblico/media/`, e li serve Vercel).
- **CSP**: `media-src 'self'` in `src/server.ts` e due volte in `vercel.json`; le intestazioni statiche di `vercel.json` ora valgono anche per `/vendor/` e `/media/`; `src/server.ts` serve anche `.webp`, `.mp4`, `.webm`, `.txt`.
- **Mobile** (verificato a 360×740, 390×844, 430×932 e 1280: nessuno scroll di lato, bersagli ≥ 44 px, campi a 16 px o più, `inputmode` numerico e `tel`, `100dvh`, safe-area): a 390×844 domande, «Ecco cosa vedo» e apertura (anche con 80 caratteri) stanno in una schermata; a 360×740 le domande a sei risposte scorrono di poche decine di pixel (il vincolo della SPEC è 390×844).

### Rifinitura del 20/12/2026 (altezze corte, capo 3D, ritmo)
- **Altezze corte** (`pubblico/radiografia.css`, sezione 11): sotto 830 px di altezza si stringono padding e gap sulla scala (4/8/12/16); sotto 780 px sparisce la barra a segmenti `.avanzamento` e le risposte a sei o più scendono a 44 px; sotto 700 px la mappa in testata diventa una riga di cinque vertebre (l'icona dice lo stato, nomi e parole restano per la voce, il nome dell'area di adesso è nella riga di lettura) e i tre passi `.come` dell'apertura spariscono. Risultato: nessuno scorrimento nelle domande e in «Ecco cosa vedo» a 360×740, 375×667, 375×812 e 390×844 (anche con nome da 80 caratteri nell'apertura). Sotto i 390×844 non c'è altro vincolo: a 320 si può scorrere.
- **Capo 3D e testo non si toccano mai**: `.lastra` è un contenitore (`container-type: inline-size`); `.scena` misura lo spazio che il testo lascia (`--testo-fine`: 244 px nell'apertura, 252 px nel risultato) e sparisce sotto i 300 px di larghezza utile; con le aree già accese (`.lastra[data-lettura="vista"]`) non c'è. Nel risultato nomi a 17 px e vertebre da 44 px; nell'apertura vertebre da 38 px.
- **Animazioni**: entrate di 300-420 ms con `--av-esce`, stato iniziale solo prima dell'inizio (`backwards`), niente animazione sul «Prenota la call» in alto (subito toccabile), tutto sotto `no-preference`; senza animazioni il contenuto è già al suo posto.
- **Ritmo**: spazi dei blocchi nuovi solo sulla scala 4/8/12/16/24/32/48 (restano fuori scala solo la geometria delle icone nei tondi e un allineamento ottico di 2 px della casella); margini laterali 16 px; `text-wrap: pretty` anche su spunti, righe in call e passi.

## Senza database e feedback del 20/12/2026
Cosa vale adesso (sostituisce quello che sopra dice altro).

**Indirizzi** (nessun gettone, lo stato è nel cookie): `/` e `/r/nuova` e `/r/inizio` = apertura; `/r/<domanda>`, `/r/ecco-<area>`; `/r/dati` (nome, negozio, città, telefono, **email**, consenso); `/r/risultato`; `/r/prenota` (il calendario); `/grazie` e `/grazie.ics`; `/privacy`. La Regia non c'è più (404): niente `body[data-registro="lavoro"]` per il lead.

**Il 3D su ogni schermata** (`div.scena[aria-hidden] > video[muted playsinline loop preload="metadata" poster]`, mp4 poi webm, `pubblico/media/`): una finestra 4:5 al centro, **in colonna e mai sopra il testo**:
- in cima alla `section.lastra` (apertura, domande, «Ecco cosa vedo», risultato), prima della riga di lettura; grande nell'apertura e nel risultato (`--scena-w: clamp(136px, 40vw, 176px)`), piccola altrove (`clamp(80px, 22vw, 96px)`);
- nei dati e nella prenotazione, da solo in `div.lastra.lastra--solo` nella testata, sotto il marchio;
- nel biglietto del ringraziamento (`.b-alto .scena`), sopra la spunta.
Il video è ingrandito (`scale(1.5)`), si fonde con `mix-blend-mode: lighten` e una maschera ellittica: il suo nero è il nero della lastra. Parte quando è visibile (`radiografia.js`, `scene()`); con «riduci movimento», «risparmio dati», rete 2G o senza JavaScript resta il poster. Il markup c'è solo se i file ci sono (`RADIOGRAFIA_SCENA=si` online).

**Testata**: griglia a tre colonne; il marchio **sempre al centro geometrico** (colonna 2), «Indietro» a sinistra (tondo da 44 px sotto i 600 px) e «Suoni» a destra (tondo sotto i 600 px, anche senza «Indietro»). Il titolo (`h1`, e `h2` del contenuto) **al centro sotto i 900 px**, `text-wrap: balance`.

**La mappa in testata** (domande ed «Ecco cosa vedo»): cinque vertebre in fila sotto il 3D, con l'icona dello stato; nomi e parole di stato restano per la voce (`.area-nome`, `.area-stato` sr-only), la bandiera della priorità è sull'angolo. Nell'apertura e nel risultato (`section.lastra` nel `main`) la mappa resta l'elenco con nomi e stati.

**Respiro** (tutto sulla scala 4/8/12/16/24/32/48): risposte con **16 px** fra l'una e l'altra e alte 60 px (56 da sei in su); `legend` (il titolo) → `.perche` 16 px → risposte 28 px; padding dell'area 24 px sopra, 16 ai lati; barra azione `.av-basso--azione` sticky con 16 px sopra, 16 + safe-area sotto, ombra che la stacca, pulsanti da 56 px con 16 px in mezzo; blocchi dei risultati e del ringraziamento a 32 px. Le domande stanno nel mezzo dello spazio libero (`.schermata-domanda > .domande { margin-block: auto }`). **Non c'è più il vincolo «senza scorrere» a 390×844** (sostituito da «pulsante principale sempre in vista e nessuno scorrimento di lato»); tolte le regole per le altezze corte.

**Prenotazione** (`div.av-app.av-prenota`): testata con il 3D, `h1` «Prenota la call», `p` «45 minuti, gratuita. Orari di Roma.»; `main.prenota-pagina > form#f.orari > fieldset.giorno` (un giorno per fieldset, `legend` «mer 9 dicembre») con `.ore > label.av-scelta > input[type=radio][name=orario]` (valore «2026-12-09T10:00», ora di Roma): pillole grandi (min 52 px, 24 px fra un giorno e l'altro, 12 px fra le pillole). In basso la barra azione con il solo pulsante «Prenota la call» (si torna indietro dalla testata) (`form="f"`; «Cambia orario» se il lead ha già prenotato, e `p.hai-prenotato` dice quale). Messaggi (`.av-avviso`): «Questo orario è appena stato preso» (409), «Manca l’orario», «La prenotazione non è passata», «Troppe richieste al calendario», e, se GoHighLevel non risponde (503), «Non riesco a leggere il calendario» + `a.riprova` «Riprova» senza orari. Senza `GHL_TOKEN`: `.av-avviso` «La prenotazione non è ancora attiva», niente orari. Nessun iframe, nessuno script esterno: la CSP non ha `frame-src`. I due «Prenota la call» del risultato (`section.prenota`) non ci sono senza calendario.

**Ringraziamento** (`/grazie`): dopo la prenotazione; l'orario lo sa il cookie (certo), `?inizio=` valido è solo un ripiego per chi arriva senza cookie. Biglietto, `.quando`, foglietto con giorno e ora, «11:00–11:45», tre passi (compreso «Ti arriva la conferma»), coriandoli, barra «Aggiungi al calendario» (file `.ics`) e `a.av-btn--testo` «Cambia orario» (solo con la prenotazione nel cookie; riporta a `/r/prenota`). Senza orario: «Controlla la conferma: ti arriva da noi con giorno e ora.», niente foglietto, niente barra «Aggiungi al calendario». «Rivedi la tua radiografia» solo se il cookie c'è.

**Dati**: il campo email (`input#email[type=email][inputmode=email][autocomplete=email][maxlength=120]`, errore `#email-err`) dopo il telefono; gli altri come prima; `p.sotto` nella testata.

**Prove**: `prove/interfaccia.test.ts` controlla il 3D su ogni schermata a 320, 360, 390 e 430 (poster visibile, a un posto fisso, senza coprire il testo), logo e titolo al centro, spazi (≥ 14 px fra le risposte, ≥ 24 px fra «Perché» e risposte), barra azione sticky e in vista, axe su ogni schermata.

### Ritocco del 20/12/2026: il 3D a DESTRA (sostituisce «in colonna al centro»)
Sopra occupava troppa altezza. Ora il video (`div.scena`, 4:5) sta nella colonna destra della `section.lastra` ed è posizionato in modo assoluto (`right: 12px; top: 50%`): la lastra riserva a destra `padding-right = scena + 24 px`, quindi il testo (riga di lettura, barra, mappa) ha la sua colonna a sinistra e **non si sovrappone mai**. Larghezza `--scena-w: clamp(84px, 30vw, 112px)` (68-88 px sotto i 360 px); altezza minima della lastra = altezza del 3D + 24 px. Il 3D c'è su ogni schermata e a ogni larghezza (320-430): con «riduci movimento», risparmio dati o senza JavaScript resta il poster.
- **Domande, «Ecco cosa vedo», dati, prenotazione:** la lastra in testata è bassa (circa 165 px, prima 250): a sinistra riga di lettura (spia + parola, «domanda 1 di 4» sotto), barra a segmenti, cinque vertebre in fila; a destra il 3D. Dati e prenotazione hanno ora la stessa lastra («Quasi fatta» / «Radiografia pronta», «5 di 5 aree») invece della finestra solo-3D (`.lastra--solo` non esiste più). Lo spazio guadagnato va al titolo (32 px sopra) e alle risposte (titolo → «Perché» 12 px, → risposte 24 + 16 px, risposte alte 56-60 px con 16 px in mezzo).
- **Apertura e risultato:** la mappa con nomi e stati nella colonna sinistra (vertebre da 34 px, 24 px sotto i 360; nomi che vanno a capo; freccia a 4 px dal bordo), il 3D a destra, centrato in verticale.
- **Ringraziamento:** nel biglietto il 3D è a destra del check e del foglietto (`grid-template-areas: "spunta scena" "foglietto scena" "titolo titolo" "quando quando"`).
- **Prove:** `prove/interfaccia.test.ts` controlla su 320, 360, 390 e 430 che il 3D ci sia, stia a destra (centro oltre il 60 % della larghezza), non copra testo visibile, non sia sotto i 64 px e che la lastra in testata non superi i 200 px.

## Loader, 3D dei progressi, transizioni e coreografie (20/12/2026)

**Il loader dopo le risposte** (`radiografia.js`, sezione «Il loader dopo le risposte»; CSS `.rx-carico`). Un solo elemento `div.rx-carico[role=status][aria-live=polite]` figlio di `<html>` (sopravvive al cambio di schermata), creato in idle insieme al pacchetto delle orb (`/vendor/thinking-orbs`). Velo del colore della lastra (#030A1A al 90 %, blur 6 px, `position: fixed; inset: 0`, safe-area), orb 72 px (`working` o `solving`) e una frase di una riga. Chiuso è `visibility: hidden` (invisibile anche alla voce). Non c'è focus trap: il velo copre i tocchi (`touch-action: none`) e il modulo è `aria-busy` finché dura.
- **Tempi:** compare nello stesso istante del tocco (la pillola parte dal suo gestore, prima dei 140 ms di animazione; fade-in 160 ms), resta **almeno 550 ms**, **800** alla conferma della call, **700** per leggere gli orari, **1000** verso «Ecco cosa vedo», **1200** verso il risultato; poi si dissolve in 180 ms appena la schermata nuova è al suo posto. Se la risposta tarda resta fino all'arrivo (al massimo 20 s). Se la rete cade sparisce subito e il browser ripete il modulo normale (errore già previsto dalla pagina).
- **Frasi:** «Leggo la tua risposta…» (domande); «Accendo l’area {nome}…» (verso «Ecco cosa vedo»; lo si sa a risposta arrivata); «Preparo la prossima domanda…» («Continua»); «Preparo le tue domande…» («Inizia»); «Preparo l’ultimo passo…» (verso i dati); dai dati «Calcolo i conti del tuo negozio…» e poi «Metto insieme la tua radiografia…» (1200 ms in tutto); «Apro la tua radiografia…» (link al risultato); «Controllo gli orari liberi…» (link a /r/prenota); «Fisso la tua call…» (scelta dell'orario). «Indietro» non ha il velo (non è una risposta).
- **Il ringraziamento** è una pagina vera (non una schermata): il velo tiene fino al minimo, passa la sua frase alla pagina nuova (`sessionStorage`, solo testo) che lo ripresenta senza stacchi e lo dissolve.
- **Animazioni d'arrivo in pausa mentre il velo è aperto:** `html.rx-velo` mette in pausa tutte le animazioni CSS; partono quando il velo è già a metà dissolvenza, così la coreografia del risultato non si consuma sotto il velo.
- **Dove non c'è:** senza JavaScript (moduli normali), con «riduci movimento», `Save-Data` o rete 2G nessun velo e **nessuna attesa in più**. Le orb nei bottoni (`.orb-spazio`) restano come ripiego.
- La targa vecchia (`.attesa-pagina`, `.attesa-targa`) non c'è più.

**Il 3D dei progressi** (`scena(k, prima)` in `src/pagine-lead.ts`): `div.scena[data-aree]` con un solo `<video>` (`preload=metadata`, mp4 poi webm, poster sempre). Apertura: `data-aree="loop"` (`radiografia-loop`, scansione). Domande e «Ecco cosa vedo»: `radiografia-s{K}` con K = aree finite (`fatte()`, la stessa cifra della mappa e di «K di 5 aree»). Dati, prenotazione, risultato e ringraziamento: `s5` (tutte le vertebre colorate: è la più bella e dice «completa»). In «Ecco cosa vedo» K include l'area appena finita: sotto la clip c'è `img.scena-prima` col poster di K-1 e la clip nuova (partendo dal suo poster) entra con una dissolvenza di 300 ms (`.scena--sale video`, solo CSS: funziona anche senza JavaScript). Con «riduci movimento» niente immagine di prima e niente dissolvenza: solo il poster nuovo.

**Transizioni fra pagine:** `pubblico/transizioni.css` (`@view-transition { navigation: auto }`, nomi `rx-lastra`, `rx-titolo`, `rx-barra`, dissolvenze di 140/200 ms e spostamento di 260 ms, solo opacity/transform, solo con `prefers-reduced-motion: no-preference`) arriva dentro un `<noscript>`: serve a chi naviga davvero da una pagina all'altra (senza JavaScript). A chi ha JavaScript non arriva: le schermate si cambiano senza ricaricare e il passaggio lo fa il loader; un passaggio fra documenti mentre il velo copre la pagina si interrompeva con un errore («Transition was aborted because of invalid state») nel Chrome 159 di prova. Dove le View Transitions non ci sono, la regola è ignorata (nessun lampo).

**Coreografia del risultato** (tutto in `@media (prefers-reduced-motion: no-preference)`, solo transform/opacity e il colore della vertebra): le 5 vertebre si accendono a 0, 110, 220, 330 e 440 ms e «scattano» (`rx-scatta`) 160 ms dopo, con la spia di ogni stato (`rx-spia`); poi i conteggi (760-1000 ms, a 80 ms); poi gli spunti a cascata (1000, 1120, 1240 ms); il «Prenota la call» in alto respira due volte (`rx-respiro`, scale 1,03) dopo 2,6 s. I suoni del risultato seguono lo stesso ritmo (una nota ogni 110 ms). «Ecco cosa vedo»: la vertebra dell'area appena finita si accende e scatta (420 ms) e gli spunti entrano uno alla volta (420, 580, 740, 900 ms); su Android una vibrazione breve ([10, 30, 16] ms) se l'utente ha già toccato la pagina. Su iPhone `navigator.vibrate` non esiste: niente vibrazione (non c'è un modo pulito di farla). Con «riduci movimento» nessuna di queste animazioni esiste e il contenuto è già al suo posto.

**Telefoni stretti (fino a 389 px):** mappa di apertura e risultato con nomi a 15 px e stati a 13 px, conteggi in pillole più compatte, centrate.

**Prove:** `prove/interfaccia.test.ts` — velo (comparsa ≤ 80 ms, ≥ 550 ms, frasi, 1000/1200 ms, risposta lenta con axe sul velo aperto, rete che cade, riduci movimento senza velo né attese, senza JavaScript senza velo), 3D per numero di aree (un solo video, poster, mp4 prima di webm, coerenza con la mappa, dissolvenza di 300 ms), riduci movimento (video fermo, nessun contenuto invisibile, nessuna animazione), `<noscript>` con le transizioni, coreografia del risultato (110 ms fra le aree, cascata, respiro).

### Ritocco del 21/12/2026: il velo solo sui risultati, la testata che respira
**Il loader (velo con orb) c'è solo per i risultati.** Tolto da ogni altro passaggio: risposte alle domande, «Continua», «Inizia», verso «Ecco cosa vedo» e verso i dati, scelta dell'orario e conferma della call, «Indietro»: la navigazione è immediata, senza attese artificiali e senza velo. Il velo resta in due casi: **dall'invio dei dati verso «La tua radiografia»** («Calcolo i conti del tuo negozio…», poi «Metto insieme la tua radiografia…», almeno 1,2 s, entra subito) e **quando il risultato si apre da un link** («Apro la tua radiografia…», almeno 550 ms; «Indietro» non lo attiva). Se una richiesta è davvero lenta, dopo **400 ms** compare l'orb dentro il bottone premuto (ripiego onesto di prima, non più a 300 ms); la pillola resta «occupata» e il modulo `aria-busy`. Spariti dal JavaScript: le frasi «Leggo la tua risposta…», «Preparo la prossima domanda…», «Preparo le tue domande…», «Preparo l’ultimo passo…», «Controllo gli orari liberi…», «Fisso la tua call…», «Accendo l’area …», «Metto insieme gli spunti…», i tempi 700/800/1000 ms, il passaggio del velo al ringraziamento (`sessionStorage`) e l'avvio del velo dalla pillola. Resta il resto del paragrafo «Loader» qui sopra per la parte tecnica del velo (un solo elemento su `<html>`, accessibilità, `rx-velo` che tiene in pausa le animazioni d'arrivo, nessun velo con riduci movimento/risparmio dati/2G).

**Testata.** La lastra in testata (domande, «Ecco cosa vedo», dati, prenotazione) sta ora **24 px sotto la riga del marchio** (`margin-top: var(--av-5)`, prima 4 px). Nell'apertura e nel risultato il titolo sta **40 px** sopra la prima card (prima 32), e nel ringraziamento il biglietto a 36-44 px dalla riga del marchio. La barra azione resta in basso.
