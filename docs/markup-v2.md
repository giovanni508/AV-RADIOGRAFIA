# Markup della v2, per il designer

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
3. `section.prenota[data-dove="alto"]`: `p` col messaggio, `a.av-btn.av-btn--primario.av-btn--grande.prenota-btn` «Prenota la call», `p.av-aiuto` «30 minuti, gratuita. Guardiamo insieme la tua radiografia.». Se già prenotata: `span.av-stato--ok` «Call prenotata» con l'orario e `a.av-btn.prenota-btn` «Cambia orario» (di contorno).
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
