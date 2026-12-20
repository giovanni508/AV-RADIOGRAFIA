// Le pagine del lead: telefono a 390 px, registro chiaro, una domanda per schermata (v2). Funzionano senza JavaScript.
// Il markup ha classi e attributi stabili per chi ridisegna lo stile: l'elenco è in docs/markup-v2.md.
import {
  AREE, domanda as laDomanda, DOMANDE, ELENCO_AREE, FASCE, indirizzo, MASSIMO_DOMANDE, PASSI, passoVicino, VECCHIA,
  NESSUNA, type Area, type Domanda, type Errori, type NomeDomanda, type Passo, type Risposte,
} from './domande.ts';
import { html, Html } from './html.ts';
import { aspettoAttuale, avviso, guscio, icona, segniCampo, sottoCampo, type NomeIcona } from './pezzi.ts';
import { finita, type Radiografia } from './stato.ts';
import {
  calcola, decimale, esatto, giornoBreve, intero, manca, MINUTI_CALL, ora, orarioBreve, quando, ROMA, testoGiorni,
  type Conti,
} from './regole.ts';
import { areaPriorita, MANCANO, notaArea, righeCall, spuntiArea, spuntiForti, statoArea, STATI, type StatoArea } from './spunti.ts';

// Testata chiara (stile «LED chiaro», 10/12/2026): «Indietro» a sinistra, il marchio Abbigliamento Vincente a destra.
const MARCHIO = html`<picture class="marchio-cornice"><source media="(max-width: 374px)" srcset="/logo/segno-su-chiaro.svg" width="36" height="32"><img class="marchio" src="/logo/orizzontale-su-chiaro.svg" alt="Abbigliamento Vincente" width="180" height="56"></picture>`;

/**
 * La testata: il marchio sempre al centro (con «Indietro» e «Suoni» ai lati, che non lo spostano) e, sotto, quello che serve alla pagina
 * (spesso la lastra con la mappa delle aree, che porta il 3D a destra).
 */
function testa(dentro: Html | false, indietro: string | null = null): Html {
  return html`<header class="av-testa">
<div class="av-testa-riga">${indietro !== null && html`<a class="av-btn indietro" href="${indietro}">${icona('indietro')}<span class="ind-testo">Indietro</span></a>`}${MARCHIO}</div>
${dentro}
</header>`;
}

/**
 * In fondo alle pagine lunghe: chi c'è dietro lo strumento, senza pubblicità, col titolare del trattamento (contenuti/titolare.txt)
 * e il link all'informativa. Senza titolare configurato si dice, invece di inventarlo.
 */
function firma(): Html {
  const a = aspettoAttuale();
  // Chiuso in un menu a scomparsa (Riccardo, 19/12/2026): si vede solo «Privacy e dati aziendali», si apre con un tocco, anche senza JavaScript.
  return html`<footer class="firma"><details><summary>Privacy e dati aziendali</summary><p>Radiografia è uno strumento di <b>Abbigliamento Vincente</b>, ${a.titolare === null ? 'titolare del trattamento non ancora indicato' : html`marchio di ${a.titolare}`}. <a href="/privacy">Informativa privacy</a></p></details></footer>`;
}

// ---------- la lastra: lo schermo su cui si accendono le 5 aree ----------
export type Lettura = 'pronta' | 'leggo' | 'vista' | 'ok';
/**
 * La scena 3D (loop di Blender, in pubblico/media): un video muto in una finestra 4:5, a DESTRA della lastra (accanto alla riga di lettura e alla mappa
 * delle aree) e a destra nel biglietto del ringraziamento: su ogni schermata, senza aggiungere altezza. Il testo ha la sua colonna a sinistra: mai sovrapposti.
 * Senza JavaScript, con «riduci movimento» o con «risparmio dati» si vede solo il poster; radiografia.js lo fa partire quando è sullo schermo.
 */
/**
 * Il 3D è legato ai progressi: `k` = quante aree sono finite (le prime k vertebre accese, dall'alto), clip `radiografia-s{k}` con il suo poster.
 * `null` = il loop di scansione dell'apertura. `prima`: il numero di aree di un attimo fa (in «Ecco cosa vedo», la vertebra appena finita si accende):
 * sotto la clip sta il poster di prima e la clip nuova entra in dissolvenza di 300 ms, partendo dal suo poster (solo CSS: senza JavaScript funziona uguale).
 * Un solo <video> per pagina, preload=metadata, mp4 prima di webm (iOS); radiografia.js lo fa partire quando è sullo schermo.
 */
export const scena = (k: number | null = null, prima: number | null = null): Html => {
  const clip = k === null ? 'radiografia-loop' : `radiografia-s${Math.min(5, Math.max(0, k))}`;
  const poster = k === null ? 'radiografia-poster' : clip;
  const sale = k !== null && prima !== null && prima !== k;
  return html`<div class="scena${sale ? new Html(' scena--sale') : ''}" data-aree="${k === null ? 'loop' : String(k)}" aria-hidden="true">${sale && html`<img class="scena-prima" src="/media/radiografia-s${Math.min(5, Math.max(0, prima))}.webp" alt="" width="540" height="720">`}<video muted playsinline loop preload="metadata" tabindex="-1" disablepictureinpicture width="540" height="720" poster="/media/${poster}.webp"><source src="/media/${clip}.mp4" type="video/mp4"><source src="/media/${clip}.webm" type="video/webm"></video></div>`;
};

/**
 * La riga di lettura (spia + parola, come «Letto il…» dello stile LED) e, sotto, le 5 aree.
 * `passo`: dove si è nel percorso, per la barra a segmenti (solo decorativa: la frase dice già dove si è).
 * `conScena`: la scena 3D a destra della lastra (su ogni schermata con la mappa): `scena(k)`.
 */
export function lastra(lettura: Lettura, sinistra: string, destra: string, aree: Html, passo: Passo | null = null, nome = 'La radiografia del tuo negozio', conScena: Html | false = false): Html {
  const i = passo === null ? -1 : PASSI.findIndex((x) => indirizzo(x) === indirizzo(passo));
  return html`<section class="lastra" data-lettura="${lettura}" aria-label="${nome}">
${conScena}
<p class="lettura"><span><span class="spia" aria-hidden="true"></span>${sinistra}</span><span>${destra}</span></p>
${i >= 0 && html`<div class="avanzamento" aria-hidden="true">${PASSI.map((_, k) => html`<i${k < i ? new Html(' class="fatto"') : k === i ? new Html(' class="qui"') : ''}></i>`)}</div>`}
${aree}
</section>`;
}
export const fatte = (r: Risposte, c: Conti) => ELENCO_AREE.filter((a) => statoArea(a, r, c) !== null).length;
const ARTICOLO: Record<Area, string> = { vendite: 'le vendite', magazzino: 'il magazzino', nuovi: 'i clienti nuovi', tornano: 'i clienti che tornano', numeri: 'i numeri' };

// ---------- i numeri dentro gli spunti: si accendono come un display ----------
const CIFRA = /(fra circa [\d.]+ e [\d.]+ €|fino a circa [\d.]+ €|più di circa [\d.]+ €|circa [\d.]+ €|meno di 100 €|fra [\d.]+ e [\d.]+ giorni|fino a [\d.]+ giorn[oi]|più di [\d.]+ giorn[oi]|circa [\d.]+ giorn[oi]|meno di un giorno|[\d.]+ occasioni|più di [\d.]+ €)/giu;
/** Il testo dello spunto con i numeri in grassetto «da display». Il testo resta quello: cambia solo come si vede. */
export function testoSpunto(testo: string): Html {
  const pezzi = testo.split(CIFRA);
  return html`${pezzi.map((t, k) => (k % 2 === 1 ? html`<b class="cifra">${t}</b>` : html`${t}`))}`;
}

/** Barre a segmenti sotto lo spunto del magazzino: pieno = sicuro, contorno = fin dove può arrivare. Decorative: i numeri sono nel testo. */
function barreMagazzino(c: Conti, giorni = true): Html | false {
  if (c.merce.tipo !== 'ok') return false;
  const m = c.merce;
  const seg = (n: number, pieni: number, forse: number) =>
    html`${Array.from({ length: n }, (_, k) => html`<i${k < pieni ? new Html(' class="si"') : k < pieni + forse ? new Html(' class="forse"') : ''}></i>`)}`;
  const da = m.daPct ?? 0;
  const a = m.aPct ?? 100;
  const merce = html`<div class="barra" aria-hidden="true">${seg(20, Math.round(da / 5), Math.round((a - da) / 5))}</div>
<p class="scala" aria-hidden="true"><span>0 €</span><span>${esatto(m.merceCent)} di merce</span></p>`;
  const r = c.rientro;
  if (!giorni || r.tipo !== 'ok' || r.a === null || r.a < 1) return merce;
  const fine = Math.max(10, Math.ceil(r.a / 10) * 10);
  const passo = Math.max(1, Math.ceil(fine / 15)); // al massimo 15 segmenti: a 390 px restano leggibili
  const n = Math.ceil(fine / passo);
  const pieni = Math.round((r.da ?? 0) / passo);
  return html`${merce}<div class="barra" aria-hidden="true">${seg(n, pieni, Math.max(1, Math.round(r.a / passo) - pieni))}</div>
<p class="scala" aria-hidden="true"><span>0</span><span>${fine} giorni</span></p>`;
}

// ---------- le 5 aree ----------
const STILE_STATO: Record<StatoArea, { classe: string; icona: NomeIcona; osso: NomeIcona }> = {
  'subito': { classe: 'av-stato--errore', icona: 'errore', osso: 'esclamativo' },
  'approfondire': { classe: 'av-stato--attesa', icona: 'lente', osso: 'lente' },
  forza: { classe: 'av-stato--ok', icona: 'ok', osso: 'ok' },
  'scoprire': { classe: '', icona: 'domanda', osso: 'puntoDomanda' },
};
/** Lo stato sempre con la sua scritta, mai solo il colore. */
export const statoScritto = (s: StatoArea) =>
  html`<span class="area-stato av-stato ${STILE_STATO[s].classe}">${icona(STILE_STATO[s].icona)}${STATI[s]}</span>`;

/**
 * La mappa delle 5 aree. `corrente`: l'area della schermata («ora» mentre si risponde, col suo stato su «Ecco cosa vedo»).
 * Le aree finite mostrano lo stato; quelle non ancora fatte («spento») non mostrano niente a vista.
 */
export function mappaAree(r: Risposte, o: { corrente?: Area | null; ecco?: boolean; priorita?: boolean; nota?: string; c?: Conti; ancore?: ReadonlySet<Area> } = {}): Html {
  const c = o.c ?? calcola(r);
  const p = o.priorita === true ? areaPriorita(r.priorita) : null;
  const dati = ELENCO_AREE.map((a) => {
    const qui = a === o.corrente;
    const st = qui && o.ecco !== true ? null : statoArea(a, r, c);
    return { a, qui, st, dato: qui && st === null ? 'ora' : (st ?? 'spento') };
  });
  // Il midollo della spina è acceso fino all'ultima area accesa (data-fin = indice, «no» se nessuna).
  const ultima = dati.findLastIndex((x) => x.dato !== 'spento');
  return html`<ol class="aree" aria-label="Le 5 aree del negozio" data-fin="${ultima < 0 ? 'no' : String(ultima)}">
${dati.map(({ a, qui, st, dato }) => html`<li class="area" data-area="${a}" data-stato="${dato}"${qui && new Html(' aria-current="step"')}${a === p && new Html(' data-priorita="si"')}>
<span class="osso" aria-hidden="true">${st !== null && icona(STILE_STATO[st].osso)}</span>
<span class="area-testi">${o.ancore?.has(a) === true ? html`<a class="area-nome area-link" href="#spunto-${a}">${AREE[a]}</a>` : html`<span class="area-nome">${AREE[a]}</span>`}
${st !== null ? html`<span class="area-stato">${STATI[st]}</span>` : qui ? html`<span class="area-stato">Adesso</span>` : html`<span class="area-stato av-solo-voce">ancora da fare</span>`}
${a === p && html`<span class="area-priorita">${icona('bandiera')}<span class="pri-testo">La tua priorità</span></span>`}</span>
</li>`)}
</ol>
${o.nota !== undefined && html`<p class="aree-nota">${o.nota}</p>`}`;
}

// ---------- apertura ----------
/** Oltre questa lunghezza il nome del negozio nel titolo dell'apertura si scrive più piccolo, così la schermata sta in 390×844. */
const NOME_LUNGO = 32;
/** `g` = radiografia già iniziata (lo dice il cookie); altrimenti la radiografia nascerà con «Inizia», che porta con sé da dove arriva il lead (`nascosti`). */
export function paginaApertura(a: { base: string; g: Radiografia } | { nascosti?: readonly [string, string][] }): Html {
  // Chi ha già finito (cookie ancora valido) torna alla sua radiografia, non a ricominciare (collaudo del 10/12/2026).
  const inizia = 'g' in a
    ? finita(a.g)
      ? html`<a class="av-btn av-btn--primario av-btn--grande" href="${a.base}/risultato">Rivedi la tua radiografia</a>`
      : html`<a class="av-btn av-btn--primario av-btn--grande" href="${a.base}/tipo">Inizia la radiografia</a>`
    : html`<form method="post" action="/r/nuova" class="av-fila">${(a.nascosti ?? []).map(([n, v]) => html`<input type="hidden" name="${n}" value="${v}">`)}
<button class="av-btn av-btn--primario av-btn--grande" data-attesa="Un momento…">Inizia la radiografia</button></form>`;
  const negozio = 'g' in a ? a.g.negozio : null;
  const r = 'g' in a ? a.g.risposte : NESSUNA;
  const accese = fatte(r, calcola(r));
  return guscio('Radiografia del tuo negozio', html`<div class="av-app">
${testa(html`<h1${negozio !== null && negozio.length > NOME_LUNGO && new Html(' class="nome-lungo"')}>${negozio === null ? 'La radiografia del tuo negozio' : `La radiografia di ${negozio}`}</h1>`)}
<main class="av-corpo av-pila apertura">
${lastra(accese === 0 ? 'pronta' : 'vista', accese === 0 ? 'Pronta' : 'Già iniziata', `${accese} di 5 aree`, mappaAree(r, { nota: 'Si accendono una alla volta, mentre rispondi.' }), null, undefined, scena(null))}
${!('g' in a && finita(a.g)) && html`<ol class="come" aria-label="Come funziona">
<li><span class="come-n" aria-hidden="true">1</span>Rispondi</li>
<li><span class="come-n" aria-hidden="true">2</span>Vedi le aree</li>
<li><span class="come-n" aria-hidden="true">3</span>Prenoti la call</li>
</ol>`}
<p>Al massimo ${MASSIMO_DOMANDE} domande, una alla volta: circa 3 minuti. Conti fatti solo con i numeri che scrivi tu. Se un numero non lo sai, premi «Non lo so»: va bene lo stesso.</p>
${firma()}
</main>
<div class="av-basso av-basso--azione">${inizia}</div>
</div>`, 'negozio');
}

const dove = (base: string, p: Passo | null) => (p === null ? `${base}/inizio` : `${base}/${indirizzo(p)}`);

// ---------- una domanda ----------
function campi(d: Domanda, v: URLSearchParams, errori: Errori, primo: string | undefined): Html {
  const titolo = html`<h1 class="d">${d.testo}</h1>`;
  const perche = html`<p class="perche"><b>Perché te lo chiedo:</b> ${d.perche}</p>`;
  const err = errori[d.nome];

  if (d.tipo === 'numero') {
    const nonSo = d.nonSo && v.get(`${d.nome}NonSo`) === '1';
    return html`<fieldset class="domanda" data-tipo="numero">
<legend>${titolo}</legend>
${perche}
<div class="av-campo numero"><label for="${d.nome}">${d.etichetta}</label>
<input id="${d.nome}" name="${d.nome}" type="text" inputmode="${d.tastiera}" maxlength="20" autocomplete="off" value="${nonSo ? '' : (v.get(d.nome) ?? '')}"${segniCampo(errori, primo, d.nome, true)}>
${sottoCampo(errori, d.nome, d.aiuto)}</div>
${d.nonSo && html`<label class="av-scelta non-so"><input type="checkbox" name="${d.nome}NonSo" value="1"${nonSo && new Html(' checked')}>Non lo so</label>`}
</fieldset>`;
  }

  const fuoco = (i: number) => d.nome === primo && i === 0 && new Html(' autofocus');
  const testa_ = html`<legend>${titolo}</legend>
${perche}
${d.tipo === 'piu' && html`<p class="av-aiuto">${d.aiuto}</p>`}
${err !== undefined && html`<span class="av-err" id="${d.nome}-err">${icona('errore')}${err}</span>`}`;
  const attributi = html` data-tipo="${d.tipo}"${err !== undefined && html` aria-describedby="${d.nome}-err"`}`;

  if (d.tipo === 'piu') {
    const scelti = new Set(v.getAll(d.nome));
    return html`<fieldset class="domanda"${attributi}>
${testa_}
<div class="scelte">
${Object.entries(d.scelte).map(([k, testo], i) => html`<label class="av-scelta"><input type="checkbox" name="${d.nome}" value="${k}"${scelti.has(k) && new Html(' checked')}${fuoco(i)}>${testo}</label>`)}
</div>
</fieldset>`;
  }

  // Scelta singola: ogni risposta è un bottone del modulo, un tocco salva e passa avanti, anche senza JavaScript.
  // «Altro» chiede prima il testo: il campo compare dopo averlo toccato, col suo «Avanti» per primo (così Invio salva «Altro»).
  const scelta = v.get(d.nome);
  const altro = d.altro !== undefined && (scelta === 'altro' || errori[d.altro.nome] !== undefined) ? d.altro : null;
  // Col campo chiuso, «Altro» non salva niente: apre il campo con un GET (…/tipo?tipo=altro), così Indietro del browser ci torna.
  const apreAltro = (k: string) => d.altro !== undefined && altro === null && k === 'altro';
  return html`<fieldset class="domanda"${attributi}>
${testa_}
${altro !== null && html`<div class="av-campo se-altro"><label for="${altro.nome}">${altro.etichetta}</label>
<input id="${altro.nome}" name="${altro.nome}" type="text" maxlength="${altro.massimo}" autocomplete="off" value="${v.get(altro.nome) ?? ''}"${segniCampo(errori, primo, altro.nome, false)}${primo === undefined && new Html(' autofocus')}>
${sottoCampo(errori, altro.nome, '')}
<button class="av-btn av-btn--primario scelta-altro" name="${d.nome}" value="altro" data-attesa="Salvo…">Avanti${icona('avanti')}</button></div>`}
<div class="scelte">
${Object.entries(d.scelte).map(([k, testo], i) => html`<button class="av-scelta scelta" name="${d.nome}" value="${k}" aria-pressed="${k === scelta ? 'true' : 'false'}"${apreAltro(k) && new Html(' formmethod="get"')}${fuoco(i)}>${testo}</button>`)}
</div>
</fieldset>`;
}

/** Un errore si mostra accanto al campo, che prende il fuoco: con una domanda sola non serve un avviso in cima (e così sta in 390×844). */
export function paginaDomanda(base: string, g: Radiografia, nome: NomeDomanda, v: URLSearchParams, errori: Errori): Html {
  const d = laDomanda(nome);
  const ordine = d.tipo === 'una' && d.altro ? [d.nome, d.altro.nome] : [d.nome];
  const primo = ordine.find((x) => Object.hasOwn(errori, x));
  const passo: Passo = { tipo: 'domanda', nome };
  const corrente = d.blocco === 'negozio' || d.blocco === 'priorita' ? null : d.blocco;
  const bottoni = d.tipo === 'una'; // le risposte sono già bottoni: «Avanti» serve solo a numeri e scelte multiple
  // «domanda 2 di 4» dentro il gruppo: il negozio e la priorità (1a-1c e 8) fanno un gruppo solo.
  const gruppo = DOMANDE.filter((x) => (corrente === null ? x.blocco === 'negozio' || x.blocco === 'priorita' : x.blocco === corrente));
  const dove_ = `domanda ${gruppo.findIndex((x) => x.nome === nome) + 1} di ${gruppo.length}`;
  const indietro = dove(base, passoVicino(passo, g.risposte, -1));
  return guscio(`${primo ? 'Da correggere: ' : ''}${d.testo}`, html`<div class="av-app">
${testa(lastra('leggo', corrente === null ? 'Prima conosco il negozio' : `Leggo ${ARTICOLO[corrente]}`, dove_, mappaAree(g.risposte, { corrente, priorita: true }), passo, undefined, scena(fatte(g.risposte, calcola(g.risposte)))), indietro)}
<main class="av-corpo av-pila schermata-domanda" data-domanda="${nome}">
<form id="f" method="post" action="${base}/${nome}" class="av-pila domande" autocomplete="off">
${campi(d, v, errori, primo)}
</form>
</main>
${!bottoni && html`<div class="av-basso av-basso--azione">
<button class="av-btn av-btn--primario" form="f" data-attesa="Salvo…">Avanti</button>
</div>`}
</div>`, 'negozio');
}

// ---------- «Ecco cosa vedo», dopo ogni area ----------
export function paginaEcco(base: string, g: Radiografia, area: Area): Html {
  const c = calcola(g.risposte);
  const st = statoArea(area, g.risposte, c);
  if (st === null) throw new Error(`Area ${area} non ancora finita`);
  const spunti = spuntiArea(area, g.risposte, c);
  const nota = notaArea(area, spunti);
  const passo: Passo = { tipo: 'ecco', area };
  const dopo = passoVicino(passo, g.risposte, 1);
  // Dopo l'ultima area: il risultato, oppure (da /r/nuova) prima i dati col consenso.
  const continua = dopo !== null ? { via: `${base}/${indirizzo(dopo)}`, testo: 'Continua' }
    : finita(g) ? { via: `${base}/risultato`, testo: 'Vedi la tua radiografia' } : { via: `${base}/dati`, testo: 'Continua' };
  return guscio(`Ecco cosa vedo: ${AREE[area]}`, html`<div class="av-app">
${testa(lastra('vista', 'Secondo le tue risposte', `${fatte(g.risposte, c)} di 5 aree`, mappaAree(g.risposte, { corrente: area, ecco: true, priorita: true, c }), passo, undefined, scena(fatte(g.risposte, c), fatte(g.risposte, c) - 1)), dove(base, passoVicino(passo, g.risposte, -1)))}
<main class="av-corpo av-pila schermata-spunto" data-area="${area}" data-stato="${st}">
<h1>Ecco cosa vedo</h1>
<p class="spunto-area"><b>${AREE[area]}</b> ${statoScritto(st)}</p>
${spunti.length === 0
    ? html`<p class="spunti-vuoto">${MANCANO}</p>`
    : html`<ul class="spunti">${spunti.map((s) => html`<li class="spunto" data-spunto="${s.id}">${testoSpunto(s.testo)}${s.id.startsWith('M1') && barreMagazzino(c, false)}</li>`)}</ul>`}
${nota !== null && html`<p class="nota">${nota}</p>`}
<p class="av-fonte">Conti fatti solo con i numeri che hai scritto tu, nessuna media di settore.</p>
</main>
<div class="av-basso av-basso--azione">
<a class="av-btn av-btn--primario" href="${continua.via}">${continua.testo}</a>
</div>
</div>`, 'negozio');
}

// ---------- dati di contatto, solo /r/nuova ----------
export function paginaDati(base: string, v: URLSearchParams, errori: Errori, r: Risposte): Html {
  const a = aspettoAttuale();
  const ordine = ['nome', 'negozio', 'citta', 'telefono', 'email', 'consenso'];
  const primo = ordine.find((c) => Object.hasOwn(errori, c));
  const campo = (nome: string, etichetta: string, massimo: number, extra: Html, aiuto = '', tipo = 'text') => html`<div class="av-campo"><label for="${nome}">${etichetta}</label>
<input id="${nome}" name="${nome}" type="${tipo}" maxlength="${massimo}" value="${v.get(nome) ?? ''}"${extra}${segniCampo(errori, primo, nome, aiuto !== '')}>
${sottoCampo(errori, nome, aiuto)}</div>`;
  return guscio(`${primo ? 'Da correggere: ' : ''}I tuoi dati`, html`<div class="av-app">
${testa(html`${lastra('vista', 'Quasi fatta', '5 di 5 aree', mappaAree(r, { priorita: true }), null, undefined, scena(5))}<h1>I tuoi dati</h1><p class="sotto">Ultimo passo, poi vedi la tua radiografia. Servono per prenotare la call con un consulente.</p>`, `${base}/ecco-numeri`)}
<main class="av-corpo av-pila">
${primo !== undefined && avviso('errore', 'Non ho salvato i tuoi dati', 'Guarda i campi segnati qui sotto.')}
<form id="f" method="post" action="${base}/dati" class="av-pila domande">
${campo('nome', 'Il tuo nome', 80, html` autocomplete="name"`)}
${campo('negozio', 'Nome del negozio', 80, html` autocomplete="organization"`)}
${campo('citta', 'Città', 60, html` autocomplete="address-level2"`)}
${campo('telefono', 'Telefono', 20, html` inputmode="tel" autocomplete="tel"`, 'Solo cifre, spazi e il + davanti. Da 8 a 16 cifre.')}
${campo('email', 'La tua email', 120, html` inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false"`, 'Serve per prenotare la call.', 'email')}
<div class="av-campo">
<label class="av-scelta"><input type="checkbox" name="consenso" value="1"${v.get('consenso') === '1' && new Html(' checked')}${errori['consenso'] !== undefined && html` aria-invalid="true" aria-describedby="consenso-err"`}${primo === 'consenso' && new Html(' autofocus')}><span>${a.consenso ?? html`Ho letto l’<a href="/privacy" target="_blank">informativa privacy</a> e chiedo di essere ricontattato per la call gratuita.`}</span></label>
${sottoCampo(errori, 'consenso', '')}
<details class="informativa"><summary>Leggi l’informativa qui</summary>${a.informativa ?? html`<p>L’informativa non è ancora configurata (contenuti/informativa.md).</p>`}</details>
</div>
<div class="trappola" aria-hidden="true"><label for="sito_web">Non scrivere qui</label><input id="sito_web" name="sito_web" type="text" tabindex="-1" autocomplete="off" value=""></div>
</form>
</main>
<div class="av-basso av-basso--azione">
<button class="av-btn av-btn--primario" form="f" data-attesa="Salvo…">Vedi la tua radiografia</button>
</div>
</div>`, 'negozio');
}

// ---------- «Come ho fatto i conti» ----------
const nonLoSo = (cose: string[]) => html`<span class="av-manca">Non lo so: ${manca(cose)}.</span>`;
const vendite = (n: number) => (n === 1 ? '1 vendita' : `${intero(n)} vendite`);

/** Tutte le formule coi numeri del lead, in un solo posto. Le stesse nella Regia. */
export function comeHoFattoIConti(g: Radiografia, c: Conti = calcola(g.risposte)): Html {
  const riga = (titolo: string, corpo: Html | string) => html`<div><dt>${titolo}</dt><dd>${corpo}</dd></div>`;
  const i = c.incasso;
  const incasso = i.tipo === 'manca'
    ? nonLoSo(i.manca)
    : html`${esatto(i.scontrinoCent)} a scontrino × ${vendite(i.vendite)} al giorno × ${i.giorni} giorni × 52 settimane ÷ 12 mesi = ${esatto(i.meseCent)} al mese.
${i.torna === true && ` Torna con quello che hai indicato (${FASCE[i.fascia ?? 'non_dico'].testo}): è fra il minimo della fascia × 0,8 e il massimo × 1,2.`}${i.torna === false && ` Non torna con quello che hai indicato (${FASCE[i.fascia ?? 'non_dico'].testo}): è fuori dal minimo della fascia × 0,8 e dal massimo × 1,2.`}`;
  const v = c.vendita;
  const m = c.merce;
  const merce = m.tipo === 'manca'
    ? nonLoSo(m.manca)
    : `${[{ p: m.daPct, c: m.daCent }, { p: m.aPct, c: m.aCent }].flatMap(({ p, c: x }) => (p === null || x === null ? [] : [`${esatto(m.merceCent)} di merce × ${p}% = ${esatto(x)}`])).join('; ')}. Quota di stagioni passate che hai scelto: ${VECCHIA[m.quota]}.`;
  const ri = c.rientro;
  const rientro = ri.tipo === 'manca'
    ? nonLoSo(ri.manca)
    : `${[{ x: ri.daCent, d: ri.da }, { x: ri.aCent, d: ri.a }].flatMap(({ x, d }) => (x === null || d === null ? [] : [`${esatto(x)} ÷ ${esatto(ri.giornoCent)} al giorno = ${decimale(d)} giorni`])).join('; ')}. Arrotondati: ${testoGiorni(ri.da, ri.a) ?? 'meno di un giorno'}.`;
  return html`<details class="come-conti"><summary>Come ho fatto i conti</summary>
<dl class="conti">
${riga('Il tuo incasso, ricostruito', incasso)}
${riga('Una vendita in più al giorno', v.tipo === 'manca' ? nonLoSo(v.manca) : `${esatto(v.scontrinoCent)} a scontrino × ${v.giorni} giorni × 52 settimane = ${esatto(v.annoCent)} di incasso in un anno.`)}
${riga('5 € in più a ogni cliente', c.cinque.tipo === 'manca' ? nonLoSo(c.cinque.manca) : `5 € × ${vendite(c.cinque.vendite)} al giorno × ${c.cinque.giorni} giorni × 52 settimane = ${esatto(c.cinque.annoCent)} in un anno.`)}
${riga('Incasso di un giorno', c.giorno.tipo === 'manca' ? nonLoSo(c.giorno.manca) : `${esatto(c.giorno.scontrinoCent)} a scontrino × ${vendite(c.giorno.vendite)} = ${esatto(c.giorno.giornoCent)}.`)}
${riga('Soldi fermi in merce di stagioni passate', merce)}
${riga('Giorni d’incasso per rientrarne', rientro)}
${riga('I clienti nei contatti', c.contatti === null ? html`<span class="av-manca">Non lo so: ${g.risposte.contatti === null ? manca(['la risposta sui contatti']) : g.risposte.contatti === 'no' ? 'non hai i contatti dei clienti' : 'il numero non l’hai scritto'}.</span>` : `${intero(c.contatti)} clienti × 12 messaggi l’anno = ${intero(c.contatti * 12)} occasioni.`)}
</dl>
${fonteConti(g)}
</details>`;
}

export const fonteConti = (g: Radiografia) =>
  html`<p class="av-fonte">Conti fatti solo con le risposte date in questa radiografia${g.aggiornataMs !== null && `, l’ultima il ${quando(g.aggiornataMs)}`}, ora di Roma. Nessuna media di settore. Euro arrotondati alle centinaia, giorni all’intero.</p>`;

// ---------- «La tua radiografia» ----------
/** I due «Prenota la call» del risultato portano a /r/prenota (il calendario). Senza calendario configurato non si mostrano. */
function prenota(base: string, dove: 'alto' | 'basso'): Html | false {
  if (!aspettoAttuale().prenotazione) return false;
  return html`<section class="prenota" data-dove="${dove}" aria-label="${dove === 'alto' ? 'Prenota la call' : 'Prenota la call, in fondo'}">
${dove === 'alto' && html`<p>Il quadro c’è già. Come intervenire, area per area, lo vediamo insieme in ${MINUTI_CALL} minuti.</p>`}
<a class="av-btn av-btn--primario av-btn--grande prenota-btn" href="${base}/prenota">${icona('calendario')}Prenota la call</a>
<p class="av-aiuto">${MINUTI_CALL} minuti, gratuita. Guardiamo insieme la tua radiografia.</p>
</section>`;
}

/** In una riga quante aree stanno in ogni stato: solo un conteggio di quello che la mappa già dice (lo stato resta anche scritto). */
const NOMI_STATO: Record<StatoArea, [string, string]> = {
  'subito': ['da guardare subito', 'da guardare subito'],
  'approfondire': ['da approfondire', 'da approfondire'],
  'scoprire': ['da scoprire', 'da scoprire'],
  forza: ['punto di forza', 'punti di forza'],
};
function riepilogo(r: Risposte, c: Conti): Html | false {
  const stati = ELENCO_AREE.flatMap((a) => statoArea(a, r, c) ?? []);
  const voci = (['subito', 'approfondire', 'scoprire', 'forza'] as const).flatMap((s) => {
    const n = stati.filter((x) => x === s).length;
    return n === 0 ? [] : [html`<li data-stato="${s}"><b class="n">${n}</b> ${NOMI_STATO[s][n === 1 ? 0 : 1]}</li>`];
  });
  return voci.length > 0 && html`<ul class="riepilogo" aria-label="In sintesi">${voci}</ul>`;
}

export function paginaRisultato(base: string, g: Radiografia): Html {
  const c = calcola(g.risposte);
  const titolo = g.negozio === null ? 'La radiografia del tuo negozio' : `La radiografia di ${g.negozio}`;
  const forti = spuntiForti(g.risposte, c);
  // Ogni vertebra con uno spunto qui sotto è un link vero al suo spunto (il primo di quell'area): funziona anche senza JavaScript.
  const ancore = new Set(forti.map((s) => s.area));
  const primi = new Set(ancore);
  return guscio('La tua radiografia', html`<div class="av-app">
${testa(html`<h1>${titolo}</h1>`)}
<main class="av-corpo av-pila risultato">
<div class="fermo">
<section class="mappa" aria-label="Le 5 aree">${lastra('ok', 'Completa, secondo le tue risposte', g.aggiornataMs === null ? '5 di 5 aree' : quando(g.aggiornataMs).split(' ')[0] ?? '', mappaAree(g.risposte, { priorita: true, c, ancore }), null, undefined, scena(5))}
${riepilogo(g.risposte, c)}</section>
${prenota(base, 'alto')}
</div>
<div class="scorre">
<section class="spunti-forti" aria-labelledby="t-spunti"><h2 id="t-spunti">Ecco cosa vedo</h2>
<ol class="spunti">${forti.map((s) => html`<li class="spunto"${primi.delete(s.area) && html` id="spunto-${s.area}"`} data-spunto="${s.id}" data-area="${s.area}"><span class="spunto-dove">${AREE[s.area]} ${statoScritto(statoArea(s.area, g.risposte, c) ?? 'scoprire')}</span><span class="spunto-testo">${testoSpunto(s.testo)}</span>${s.id.startsWith('M1') && barreMagazzino(c)}</li>`)}</ol>
${forti.some((s) => s.area === 'vendite') && html`<p class="nota">È incasso, non guadagno.</p>`}
</section>
<section class="in-call" aria-labelledby="t-call"><h2 id="t-call">Cosa vediamo insieme in call</h2>
<ul class="righe-call">${righeCall(g.risposte, c).map((x) => html`<li${x.area !== null && html` data-area="${x.area}" data-stato="${statoArea(x.area, g.risposte, c) ?? 'spento'}"`}>${x.area !== null && html`<b>${AREE[x.area]}</b>`}${x.testo}</li>`)}</ul>
</section>
${prenota(base, 'basso')}
${comeHoFattoIConti(g, c)}
${firma()}
</div>
</main>
</div>`, 'negozio');
}

// ---------- prenotazione: gli orari veri del calendario di GoHighLevel ----------
/** Cosa dire sopra gli orari: un orario preso da altri (409), che manca, un calendario che non risponde, una prenotazione non passata, i troppi tentativi, nessun orario libero. */
export type MessaggioPrenota = 'preso' | 'manca' | 'calendario' | 'errore' | 'limite' | 'vuoto';

/**
 * /r/prenota: gli orari liberi come li dice GoHighLevel in questo momento (`orari`, già filtrati dalle regole del calendario), giorno per giorno,
 * in pillole grandi. `orari` null = il calendario non si è potuto leggere: si dice, senza orari inventati, e c'è «Riprova».
 * `mio` è l'orario già prenotato dal lead (nel cookie): scegliendone un altro si sposta lo stesso appuntamento.
 */
export function paginaPrenota(base: string, r: Risposte, o: { configurata: boolean; orari: Temporal.PlainDateTime[] | null; mio: Temporal.PlainDateTime | null; messaggio: MessaggioPrenota | null }): Html {
  const { orari, mio, messaggio } = o;
  const scelto = mio === null ? null : mio.toString({ smallestUnit: 'minute' });
  const giorni = Map.groupBy(orari ?? [], (x) => x.toPlainDate().toString());
  const riprova = html`<a class="av-btn riprova" href="${base}/prenota">${icona('calendario')}Riprova</a>`;
  return guscio(messaggio !== null && messaggio !== 'vuoto' ? 'Da rifare: prenota la call' : 'Prenota la call', html`<div class="av-app av-prenota">
${testa(html`${lastra('ok', 'Radiografia pronta', '5 di 5 aree', mappaAree(r, { priorita: true }), null, undefined, scena(5))}<h1>Prenota la call</h1><p>${MINUTI_CALL} minuti, gratuita. Orari di Roma.</p>`, `${base}/risultato`)}
<main class="av-corpo av-pila prenota-pagina">
${!o.configurata && avviso('attesa', 'La prenotazione non è ancora attiva', 'Per fissare la call scrivi a info@abbigliamentovincente.com: la tua radiografia ce l’abbiamo già.')}
${messaggio === 'preso' && avviso('errore', 'Questo orario è appena stato preso', 'Scegline un altro qui sotto.')}
${messaggio === 'manca' && avviso('errore', 'Manca l’orario', 'Scegli un orario qui sotto.')}
${messaggio === 'errore' && avviso('errore', 'La prenotazione non è passata', 'Il calendario non ha risposto. Le tue risposte sono salvate: riprova.')}
${messaggio === 'limite' && avviso('attesa', 'Troppe richieste al calendario', 'Aspetta qualche secondo e riprova.')}
${messaggio === 'calendario' && html`${avviso('errore', 'Non riesco a leggere il calendario', 'Non ti mostro orari che non posso garantire: riprova fra un momento.')}${riprova}`}
${mio !== null && html`<p class="hai-prenotato"><span class="av-stato av-stato--ok">${icona('calendario')}Hai prenotato</span> ${orarioBreve(mio)}. Per cambiarlo, scegli un altro orario.</p>`}
${o.configurata && orari !== null && orari.length === 0 && html`<div class="av-vuoto"><h2>Nessun orario libero nei prossimi 14 giorni</h2><p>Riprova domani: ogni giorno se ne apre uno nuovo.</p></div>`}
${orari !== null && orari.length > 0 && html`<form id="f" method="post" action="${base}/prenota" class="av-pila orari">
${[...giorni].map(([chiave, elenco]) => {
    const giorno = giornoBreve(Temporal.PlainDate.from(chiave));
    return html`<fieldset class="giorno"><legend>${giorno}</legend><div class="ore">
${elenco.map((x) => html`<label class="av-scelta"><input type="radio" name="orario" value="${x.toString({ smallestUnit: 'minute' })}"${x.toString({ smallestUnit: 'minute' }) === scelto && new Html(' checked')}><span class="av-solo-voce">${giorno}, </span>${ora(x)}</label>`)}
</div></fieldset>`;
  })}
</form>`}
</main>
${orari !== null && orari.length > 0 && html`<div class="av-basso av-basso--azione"><button class="av-btn av-btn--primario" form="f" data-attesa="Prenoto…">${mio === null ? 'Prenota la call' : 'Cambia orario'}</button></div>`}
</div>`, 'negozio');
}

// ---------- ringraziamento ----------
/**
 * /grazie: dopo la prenotazione. L'orario lo sa il cookie (la call l'ha prenotata l'app); `?inizio=` valido è solo un ripiego per chi arriva senza cookie;
 * senza orario c'è la versione semplice. Giorno e ora grandi, il file per il calendario, e «Cambia orario» se la prenotazione è nel cookie. `g` serve a nominare l'area.
 */
export function paginaGrazie(o: { base: string; inizio: Temporal.PlainDateTime | null; g: Radiografia | null; cambia?: boolean }): Html {
  const { base, inizio, g } = o;
  const daPriorita = g === null ? null : areaPriorita(g.risposte.priorita);
  const area = g === null ? null : daPriorita ?? spuntiForti(g.risposte, calcola(g.risposte))[0]?.area ?? null;
  const [, giorno = '', mese = ''] = inizio === null ? [] : giornoBreve(inizio.toPlainDate()).split(' ');
  // L'ordine del testo è «Call prenotata» + «mer 9 dicembre, 11:00»: lo leggono anche le prove. Il foglietto col giorno è decorativo e viene dopo.
  return guscio('Call prenotata', html`<div class="av-app av-grazie">
${testa(false)}
<main class="av-corpo av-pila grazie">
<section class="biglietto" aria-labelledby="t-grazie">
<div class="b-alto">
<div class="coriandoli" aria-hidden="true">${Array.from({ length: 18 }, () => html`<i></i>`)}</div>
${scena(5)}
<svg class="spunta" viewBox="0 0 56 56" aria-hidden="true"><circle class="s-cerchio" cx="28" cy="28" r="25" pathLength="1"/><path class="s-segno" d="M17 29.5l8 8 15-17" pathLength="1"/></svg>
<h1 id="t-grazie">Call prenotata</h1>
<p class="quando">${inizio === null ? 'Controlla la conferma: ti arriva da noi con giorno e ora.' : orarioBreve(inizio)}</p>
${inizio !== null && html`<div class="foglietto" aria-hidden="true"><b>${mese.slice(0, 3)}</b><span>${giorno}</span></div>`}
</div>
<ul class="dettagli">
${inizio !== null && html`<li>${icona('orologio')}${ora(inizio)}–${ora(inizio.add({ minutes: MINUTI_CALL }))}</li>`}
<li>${MINUTI_CALL} minuti</li>
<li>Gratuita</li>
<li>Ora di Roma</li>
</ul>
</section>
<section class="e-adesso" aria-labelledby="t-adesso"><h2 id="t-adesso">E adesso?</h2>
<ol class="passi-grazie">
<li>${icona('busta')}<div><b>Ti arriva la conferma</b><span>Con il giorno e l’ora della call.</span></div></li>
<li>${icona('documento')}<div><b>Il consulente ha già la tua radiografia</b><span>Ha le tue risposte e i conti: non devi rifare niente.</span></div></li>
<li>${icona('bersaglio')}<div><b>${area === null ? 'In call la guardiamo insieme' : `Partiamo da ${AREE[area]}`}</b><span>${area === null ? 'Area per area, con calma.' : daPriorita !== null ? 'È la tua priorità: la guardiamo insieme, con calma.' : 'È l’area che pesa di più nelle tue risposte: la guardiamo insieme.'}</span></div></li>
</ol>
</section>
${(g !== null || o.cambia === true) && html`<div class="grazie-azioni">${g !== null && html`<a class="av-btn" href="${base}/risultato">${icona('documento')}Rivedi la tua radiografia</a>`}${o.cambia === true && html`<a class="av-btn av-btn--testo" href="${base}/prenota">${icona('matita')}Cambia orario</a>`}</div>`}
${firma()}
</main>
${inizio !== null && html`<div class="av-basso av-basso--azione">
<a class="av-btn av-btn--primario" href="/grazie.ics?inizio=${encodeURIComponent(inizio.toZonedDateTime(ROMA).toInstant().toString())}" download="call-abbigliamento-vincente.ics">${icona('scarica')}Aggiungi al calendario</a>
</div>`}
</div>`, 'negozio');
}

// ---------- link che non vale, pagina che non c'è, errori ----------
type Segno = 'domanda' | 'errore' | 'chiuso';
const ICONA_SEGNO: Record<Segno, NomeIcona> = { domanda: 'puntoDomanda', errore: 'esclamativo', chiuso: 'orologio' };
const MAIL = 'info@abbigliamentovincente.com';

/** Una vertebra spenta con il suo segno (decorativa), il titolo, due righe e, se serve, dove andare. */
function paginaMessaggio(titolo: string, corpo: Html | string, segno: Segno, azione: Html | false = false): Html {
  return guscio(titolo, html`<div class="av-app">
${testa(false)}
<main class="av-corpo av-pila messaggio" data-segno="${segno}">
<div class="mess-arte" aria-hidden="true"><span class="osso">${icona(ICONA_SEGNO[segno])}</span></div>
<h1>${titolo}</h1>
<p>${corpo}</p>
${azione}
</main>
</div>`, 'negozio');
}

export function paginaNonValido(): Html {
  return paginaMessaggio('Link non valido', 'Controlla di averlo copiato intero, oppure chiedi un link nuovo a chi te l’ha mandato.', 'domanda',
    html`<p class="mess-aiuto">Non te l’hanno mandato? Scrivi a <a href="mailto:${MAIL}">${MAIL}</a>.</p>`);
}

export function paginaErroreLead(titolo: string, testo: string): Html {
  const segno: Segno = /ancora aperta/i.test(titolo) ? 'chiuso' : /non c’è niente|indirizzo/i.test(titolo) ? 'domanda' : 'errore';
  return paginaMessaggio(titolo, testo, segno);
}

// ---------- informativa privacy (11/12/2026): il testo di contenuti/informativa.md ----------
export function paginaPrivacy(): Html {
  const a = aspettoAttuale();
  return guscio('Informativa privacy', html`<div class="av-app">
${testa(html`<h1>Informativa privacy</h1>`)}
<main class="av-corpo av-pila testo-legale">${a.informativa ?? html`<p>L’informativa non è ancora stata pubblicata. Finché non c’è, Radiografia non raccoglie dati personali.</p>`}</main>
${firma()}
</div>`, 'negozio');
}

/** Online senza informativa e titolare veri: niente dati personali, e lo si dice (blocco esplicito, mai silenzioso). */
export function paginaChiusa(): Html {
  return paginaErroreLead('Radiografia non è ancora aperta', 'Stiamo finendo di preparare l’informativa sulla privacy: finché non c’è, non possiamo ricevere i tuoi dati. Riprova fra qualche giorno, oppure scrivi a info@abbigliamentovincente.com.');
}
