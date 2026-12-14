// La Regia del consulente della call 1: registro «lavoro», chiusa dal codice personale.
import {
  ANNI, AREE, CANALI, CONTATTI, domanda, DOMANDE, ELENCO_AREE, FASCE, GIORNI, MARGINE, prossimaDomanda, PRIORITA, PUBBLICITA, PUNTI, TIPI, VECCHIA,
  type Blocco, type Errori, type NumeroONonSo, type Risposte,
} from './domande.ts';
import { html, Html } from './html.ts';
import { comeHoFattoIConti, lastra, mappaAree, statoScritto, testoSpunto } from './pagine-lead.ts';
import { MANCANO, notaArea, righeCall, spuntiArea, spuntiForti, statoArea } from './spunti.ts';
import { avviso, guscio, icona, segniCampo, sottoCampo, type NomeIcona } from './pezzi.ts';
import type { Invio, StatoInvio, TipoInvio } from './invii.ts';
import { finita, type Radiografia } from './radiografie.ts';
import { calcola, domandeConsigliate, esatto, intero, orarioBreve, quando } from './regole.ts';

const NOMI_BLOCCHI: Record<Blocco, string> = { negozio: 'Il negozio', ...AREE, priorita: 'La priorità' };

const nomeNegozio = (g: Radiografia) => g.negozio ?? (g.origine === 'nuova' ? 'Senza nome, da /r/nuova' : g.origine === 'ghl' ? 'Senza nome, da GoHighLevel' : 'Senza nome');
const grande = (g: Radiografia) => g.risposte.fascia === 'f25_50' || g.risposte.fascia === 'oltre50';

function lato(attivo: 'elenco' | 'nuovo', corpo: Html): Html {
  const voce = (dove: string, nome: string, ico: NomeIcona, qui: boolean) =>
    html`<a class="av-scheda-nav" href="${dove}"${qui && new Html(' aria-current="page"')}>${icona(ico)}${nome}</a>`;
  return html`<div class="av-guscio">
<nav class="av-lato" aria-label="Regia">
<span class="av-marchio"><img src="/logo/segno-bianco.svg" alt="" width="40" height="36">Regia</span>
${voce('/regia', 'Radiografie', 'elenco', attivo === 'elenco')}
${voce('/regia/nuovo', 'Crea un link', 'piu', attivo === 'nuovo')}
<form method="post" action="/regia/esci" class="esci"><button class="av-scheda-nav">${icona('esci')}Esci</button></form>
</nav>
<main class="av-lavoro">${corpo}</main>
</div>`;
}

// ---------- accesso ----------
export function paginaEntra(messaggio: { titolo: string; testo: string } | null): Html {
  return guscio(messaggio ? 'Da correggere: accesso' : 'Accesso alla Regia', html`<div class="av-app">
<header class="av-testa"><div class="av-testa-riga"><img src="/logo/segno-bianco.svg" alt="Abbigliamento Vincente" width="40" height="36"><span>Radiografia · Regia</span></div>
<h1>Entra nella Regia</h1><p>Con il tuo codice personale.</p></header>
<main class="av-corpo av-pila">
${messaggio && avviso('errore', messaggio.titolo, messaggio.testo)}
<form method="post" action="/regia/entra" class="av-pila">
<div class="av-campo codice"><label for="codice">Codice personale</label>
<input id="codice" name="codice" type="text" autofocus maxlength="40" autocomplete="current-password" autocapitalize="characters" autocorrect="off" spellcheck="false" aria-describedby="codice-aiuto">
<span class="av-aiuto" id="codice-aiuto">9 fra lettere e numeri. Maiuscole, spazi e trattini non contano.</span></div>
<button class="av-btn av-btn--primario av-btn--grande av-btn--pieno" data-attesa="Entro…">Entra</button>
</form>
<p class="av-2 av-piccolo">Non lo trovi? Chiedine uno nuovo a chi ti ha dato lo strumento.</p>
</main></div>`, 'lavoro');
}

// ---------- stato di una radiografia ----------
export type Stato =
  | { tipo: 'prenotata'; inizio: Temporal.PlainDateTime }
  | { tipo: 'finita' }
  | { tipo: 'meta'; blocco: Blocco | 'dati' }
  | { tipo: 'aperto' }
  | { tipo: 'mandato' };

export function statoDi(g: Radiografia): Stato {
  if (g.prenotazione) return { tipo: 'prenotata', inizio: g.prenotazione.inizio };
  if (finita(g)) return { tipo: 'finita' };
  const n = prossimaDomanda(g.risposte);
  if (n === null) return { tipo: 'meta', blocco: 'dati' };
  if (n !== 'tipo') return { tipo: 'meta', blocco: domanda(n).blocco }; // le domande si fanno in ordine: la prima vuota vuol dire nessuna risposta
  return g.apertaMs === null ? { tipo: 'mandato' } : { tipo: 'aperto' };
}

function stato(s: Stato): Html {
  switch (s.tipo) {
    case 'prenotata': return html`<span class="av-stato av-stato--ok">${icona('calendario')}Prenotata il ${orarioBreve(s.inizio)}</span>`;
    case 'finita': return html`<span class="av-stato av-stato--ok">${icona('ok')}Finita</span>`;
    case 'meta': return html`<span class="av-stato av-stato--attesa">${icona('ora')}A metà: ${s.blocco === 'dati' ? 'dati di contatto' : NOMI_BLOCCHI[s.blocco]}</span>`;
    case 'aperto': return html`<span class="av-stato">${icona('ora')}Aperto</span>`;
    case 'mandato': return html`<span class="av-stato">${icona('avanti')}Link mandato</span>`;
    default: { const mai: never = s; throw new Error(`Stato non gestito: ${JSON.stringify(mai)}`); }
  }
}

// ---------- invii verso GoHighLevel (10/12/2026) ----------
const NOMI_INVII: Record<TipoInvio, string> = { contatto: 'Contatto, tag e nota', link: 'Link nel contatto', appuntamento: 'Appuntamento della call 1' };
const STATI_INVII: Record<StatoInvio, { testo: string; classe: string; ico: NomeIcona }> = {
  in_coda: { testo: 'In coda', classe: 'av-stato--attesa', ico: 'ora' },
  in_corso: { testo: 'In invio', classe: 'av-stato--attesa', ico: 'ora' },
  inviato: { testo: 'Inviato', classe: 'av-stato--ok', ico: 'ok' },
  errore: { testo: 'Errore', classe: 'av-stato--errore', ico: 'errore' },
};
const statoInvio = (s: StatoInvio, prefisso = '') => {
  const x = STATI_INVII[s];
  return html`<span class="av-stato ${x.classe}">${icona(x.ico)}${prefisso}${x.testo}</span>`;
};
/** Nell'elenco: lo stato peggiore fra gli invii della radiografia (errore, poi in coda, poi inviato). */
function riassuntoInvii(invii: readonly Invio[]): Html | false {
  if (invii.length === 0) return false;
  const peggiore = (['errore', 'in_corso', 'in_coda', 'inviato'] as const).find((s) => invii.some((i) => i.stato === s)) ?? 'inviato';
  return statoInvio(peggiore, 'GoHighLevel: ');
}

/** Prima le prenotate per data, poi le finite non prenotate (la più recente in cima), poi le altre (la più nuova in cima). */
export function ordina(tutte: Radiografia[]): Radiografia[] {
  const gruppo = (g: Radiografia) => (g.prenotazione ? 0 : finita(g) ? 1 : 2);
  return tutte.toSorted((a, b) => {
    const d = gruppo(a) - gruppo(b);
    if (d !== 0) return d;
    if (a.prenotazione && b.prenotazione) return Temporal.PlainDateTime.compare(a.prenotazione.inizio, b.prenotazione.inizio);
    if (gruppo(a) === 1) return (b.finitaMs ?? 0) - (a.finitaMs ?? 0);
    return b.creataMs - a.creataMs || a.id.localeCompare(b.id);
  });
}

// ---------- elenco ----------
export function paginaElenco(tutte: Radiografia[], adessoMs: number, invii: ReadonlyMap<string, readonly Invio[]> = new Map()): Html {
  const conta = (f: (g: Radiografia) => boolean) => tutte.filter(f).length;
  const numeri: [string, number][] = [
    ['Link creati', tutte.length],
    ['Aperti', conta((g) => g.apertaMs !== null)],
    ['Finiti', conta(finita)],
    ['Prenotati', conta((g) => g.prenotazione !== null)],
  ];
  const titolo = tutte.length === 0 ? 'Nessuna radiografia' : `${tutte.length === 1 ? '1 radiografia' : `${tutte.length} radiografie`}`;
  return guscio('Radiografie', lato('elenco', html`
<div class="av-capo"><div><h1>${titolo}</h1><p class="av-2">Prima le call prenotate, poi le radiografie finite da chiamare, poi le altre.</p></div>
<a class="av-btn av-btn--primario av-spinge" href="/regia/nuovo">${icona('piu')}Crea un link</a></div>
<section class="av-fascia contatori" aria-label="Contatori">
${numeri.map(([nome, n]) => html`<div class="av-numero"><span>${nome}</span><b>${intero(n)}</b></div>`)}
<p class="av-fonte"><span class="av-inventati">Dati inventati</span> Dalle radiografie di questo prototipo, dalla prima a oggi. «Link creati» conta anche quelle nate da /r/nuova. Letto il ${quando(adessoMs)}, ora di Roma.</p>
</section>
${tutte.length === 0
    ? html`<div class="av-vuoto"><h2>Ancora nessun link</h2><p>Crea il primo link per un lead e mandaglielo tu.</p></div>`
    : html`<div class="av-foglio av-foglio--nudo"><table class="av-tabella av-tabella--scelta">
<caption class="av-solo-voce">Radiografie, nell’ordine in cui chiamarle</caption>
<thead><tr><th scope="col">Negozio</th><th scope="col">Città</th><th scope="col">Fascia</th><th scope="col">Priorità</th><th scope="col">Stato</th></tr></thead>
<tbody>
${ordina(tutte).map((g) => html`<tr>
<td data-col="Negozio"><a class="apri" href="/regia/r/${g.id}">${nomeNegozio(g)}</a>${g.nome !== null && html`<span class="av-2 av-piccolo">${g.nome}</span>`}</td>
<td data-col="Città">${g.citta ?? html`<span class="av-2">Non lo so</span>`}</td>
<td data-col="Fascia"><span class="fascia">${g.risposte.fascia ? FASCE[g.risposte.fascia].testo : html`<span class="av-2">Non ancora risposto</span>`}${grande(g) && html`<span class="av-stato av-stato--attesa da-chiamare">${icona('stella')}negozio grande, da chiamare per primo</span>`}</span></td>
<td data-col="Priorità">${g.risposte.priorita ? PRIORITA[g.risposte.priorita] : html`<span class="av-2">Non ancora risposto</span>`}</td>
<td data-col="Stato"><span class="stato-con-ghl">${stato(statoDi(g))}${riassuntoInvii(invii.get(g.id) ?? [])}</span></td>
</tr>`)}
</tbody></table></div>`}`), 'lavoro');
}

// ---------- scheda ----------
const NON_RISPOSTO = html`<span class="av-2">Non ancora risposto</span>`;
const scelta = <T extends Record<string, string>>(scelte: T, v: keyof T | null) => (v === null ? NON_RISPOSTO : html`${scelte[v] ?? String(v)}`);
const numeroONonSo = (v: NumeroONonSo | null, euro: boolean) =>
  v === null ? NON_RISPOSTO : v === 'non_so' ? html`<b>Non lo so</b>` : html`${euro ? esatto(v) : intero(v)}`;

function risposta(r: Risposte, nome: string): Html {
  switch (nome) {
    case 'tipo': return r.tipo === 'altro' ? html`Altro: ${r.tipoAltro ?? ''}` : scelta(TIPI, r.tipo);
    case 'punti': return scelta(PUNTI, r.punti);
    case 'anni': return scelta(ANNI, r.anni);
    case 'fascia': return r.fascia === null ? NON_RISPOSTO : html`${FASCE[r.fascia].testo}`;
    case 'scontrino': return numeroONonSo(r.scontrino, true);
    case 'vendite': return numeroONonSo(r.vendite, false);
    case 'giorni': return r.giorni === null ? NON_RISPOSTO : html`${GIORNI[r.giorni]}`;
    case 'merce': return numeroONonSo(r.merce, true);
    case 'vecchia': return r.vecchia === 'non_so' ? html`<b>Non lo so</b>` : scelta(VECCHIA, r.vecchia);
    case 'canali': return r.canali === null ? NON_RISPOSTO : html`${r.canali.map((c) => CANALI[c]).join(', ')}`;
    case 'pubblicita': return scelta(PUBBLICITA, r.pubblicita);
    case 'contatti': return scelta(CONTATTI, r.contatti);
    case 'quanti':
      if (r.contatti === null) return NON_RISPOSTO;
      if (r.contatti === 'no') return html`<span class="av-2">Non chiesto: non ha i contatti</span>`;
      return r.quanti === null ? html`<span class="av-2">Non l’ha scritto (facoltativo)</span>` : html`${intero(r.quanti)}`;
    case 'margine': return scelta(MARGINE, r.margine);
    case 'priorita': return scelta(PRIORITA, r.priorita);
    default: throw new Error(`Domanda sconosciuta: ${nome}`);
  }
}

/** Le 5 aree e gli spunti che il lead ha visto, area per area; poi quelli del risultato, se l'ha visto. */
function radiografiaDelLead(g: Radiografia): Html {
  const r = g.risposte;
  const c = calcola(r);
  const fatte = ELENCO_AREE.filter((a) => statoArea(a, r, c) !== null);
  const n = fatte.length;
  return html`${lastra(n === 5 ? 'ok' : n === 0 ? 'pronta' : 'vista', 'Secondo le risposte del lead', `${n} di 5 aree`, mappaAree(r, { priorita: true, c }), null, 'La radiografia del lead')}
<p class="av-fonte">Ricalcolati dalle risposte: sono gli spunti delle sue schermate «Ecco cosa vedo». Le radiografie finite prima della v2 (09/12/2026) non li hanno visti.</p>
${fatte.length === 0
    ? html`<p class="av-2">Ancora nessuno spunto: arrivano con le risposte.</p>`
    : fatte.map((a) => {
      const st = statoArea(a, r, c);
      const spunti = spuntiArea(a, r, c);
      const nota = notaArea(a, spunti);
      return html`<section class="area-scheda" data-area="${a}"${st !== null && html` data-stato="${st}"`}>
<h3>${AREE[a]} ${st !== null && statoScritto(st)}</h3>
${spunti.length === 0 ? html`<p class="spunti-vuoto">${MANCANO}</p>` : html`<ul class="spunti">${spunti.map((s) => html`<li class="spunto" data-spunto="${s.id}">${testoSpunto(s.testo)}</li>`)}</ul>`}
${nota !== null && html`<p class="nota">${nota}</p>`}
</section>`;
    })}
${finita(g) && html`<section class="area-scheda"><h3>I 3 spunti più forti del risultato</h3>
<ol class="spunti">${spuntiForti(r, c).map((s) => html`<li class="spunto" data-spunto="${s.id}" data-area="${s.area}">${testoSpunto(s.testo)}</li>`)}</ol></section>
<section class="area-scheda in-call"><h3>Cosa vediamo insieme in call</h3>
<ul class="righe-call">${righeCall(r, c).map((x) => html`<li${x.area !== null && html` data-area="${x.area}"`}>${x.testo}</li>`)}</ul></section>`}
${comeHoFattoIConti(g, c)}`;
}

export function paginaScheda(g: Radiografia, invii: readonly Invio[] = [], ghlAcceso = false): Html {
  const domande = domandeConsigliate(g.risposte);
  const s = statoDi(g);
  const blocchi = [...new Set(DOMANDE.map((d) => d.blocco))];
  return guscio(nomeNegozio(g), lato('elenco', html`
<a class="av-btn av-btn--testo torna" href="/regia">${icona('indietro')}Tutte le radiografie</a>
<div class="av-capo"><div><h1>${nomeNegozio(g)}</h1><p class="av-fila">${stato(s)}${grande(g) && html`<span class="av-stato av-stato--attesa">${icona('stella')}negozio grande, da chiamare per primo</span>`}</p></div></div>
<div class="av-due">
<div class="av-pila sezioni">
<section class="av-foglio av-pila" aria-labelledby="t-radiografia"><h2 id="t-radiografia">La radiografia come la vede il lead</h2>
${radiografiaDelLead(g)}
</section>
<section class="av-foglio av-pila" aria-labelledby="t-domande"><h2 id="t-domande">3 domande consigliate per la call</h2>
${domande.length === 0
    ? html`<p class="av-2">Ancora nessuna: arrivano con le risposte.</p>`
    : html`<ol class="consigliate">${domande.map((d) => html`<li>${d}</li>`)}</ol>`}
</section>
</div>
<div class="av-pila sezioni">
<section class="av-foglio av-pila" aria-labelledby="t-lead"><h2 id="t-lead">Il lead</h2>
<dl class="dati">
<div><dt>Nome</dt><dd>${g.nome ?? html`<span class="av-2">Non lo so: non l’ha lasciato</span>`}</dd></div>
<div><dt>Città</dt><dd>${g.citta ?? html`<span class="av-2">Non lo so: non l’ha lasciata</span>`}</dd></div>
${g.origine === 'nuova' && html`<div><dt>Telefono</dt><dd>${g.telefono ?? html`<span class="av-2">Non lo so: non l’ha lasciato</span>`}</dd></div>`}
<div><dt>Da dove</dt><dd>${g.origine === 'link' ? 'Link personale creato dalla Regia' : g.origine === 'ghl' ? 'Link personale creato dall’automazione di GoHighLevel' : 'Pagina pubblica /r/nuova'} il ${quando(g.creataMs)}</dd></div>
${g.consensoMs !== null && html`<div><dt>Consenso</dt><dd>dato il ${quando(g.consensoMs)}</dd></div>`}
</dl>
</section>
${(ghlAcceso || invii.length > 0) && html`<section class="av-foglio av-pila" aria-labelledby="t-ghl"><h2 id="t-ghl">GoHighLevel</h2>
${invii.length === 0
    ? html`<p class="av-2">${g.origine === 'link' ? 'Questo link non è collegato a GoHighLevel: qui non si scrive niente sul CRM.' : g.origine === 'nuova' ? 'Niente da inviare finché il lead non lascia i dati col consenso.' : 'Niente da inviare per ora.'}</p>`
    : html`<dl class="dati invii">${invii.map((i) => html`<div data-invio="${i.tipo}"><dt>${NOMI_INVII[i.tipo]}</dt><dd>${statoInvio(i.stato)}
<span class="av-2 av-piccolo">${i.tentativi === 1 ? '1 tentativo' : `${i.tentativi} tentativi`}, aggiornato il ${quando(i.aggiornatoMs)}${i.stato === 'in_coda' && i.tentativi > 0 ? `, riprova il ${quando(i.prossimoMs)}` : ''}</span>
${i.errore !== null && html`<span class="av-piccolo motivo">${i.stato === 'errore' ? 'Motivo' : 'Ultimo errore'}: ${i.errore}</span>`}</dd></div>`)}</dl>`}
</section>`}
<section class="av-foglio av-pila" aria-labelledby="t-risposte"><h2 id="t-risposte">Le risposte</h2>
${blocchi.map((b) => html`<dl class="dati"><div class="numero-schermata"><dt>${NOMI_BLOCCHI[b]}</dt></div>
${DOMANDE.filter((d) => d.blocco === b).map((d) => html`<div><dt>${d.testo}</dt><dd>${risposta(g.risposte, d.nome)}</dd></div>`)}</dl>`)}
</section>
</div>
</div>`), 'lavoro');
}

// ---------- crea un link ----------
export function paginaNuovo(chiave: string, v: URLSearchParams, errori: Errori, gia: { id: string } | null, ghlAcceso = false): Html {
  const ordine = ['nome', 'negozio', 'citta'];
  const primo = ordine.find((c) => Object.hasOwn(errori, c));
  const campo = (nome: string, etichetta: string, massimo: number) => html`<div class="av-campo"><label for="${nome}">${etichetta}</label>
<input id="${nome}" name="${nome}" type="text" maxlength="${massimo}" autocomplete="off" value="${v.get(nome) ?? ''}"${segniCampo(errori, primo, nome, false)}>
${sottoCampo(errori, nome, '')}</div>`;
  return guscio(`${primo ? 'Da correggere: ' : ''}Crea un link`, lato('nuovo', html`
<div class="av-capo"><div><h1>Crea un link</h1><p class="av-2">Per un lead già nel CRM. Il link si vede una volta sola: lo copi e glielo mandi tu.</p></div></div>
<div class="av-foglio av-pila modulo-regia">
${gia && avviso('attesa', 'Questo link l’avevi già creato', html`Il link si vede una volta sola. Se non l’hai copiato, crea un link nuovo. <a href="/regia/r/${gia.id}">Apri la radiografia</a>`)}
${primo !== undefined && avviso('errore', 'Il link non è stato creato', 'Correggi i campi segnati qui sotto.')}
${ghlAcceso && avviso('attesa', 'Questo link non è collegato a GoHighLevel', 'Il lead fa la radiografia, ma non può prenotare da solo e sul CRM non si scrive niente: la call la fissi tu. I link collegati li crea l’automazione di GoHighLevel.')}
<form method="post" action="/regia/nuovo" class="av-pila">
<input type="hidden" name="chiave" value="${chiave}">
${campo('nome', 'Nome del lead', 80)}
${campo('negozio', 'Nome del negozio', 80)}
${campo('citta', 'Città', 60)}
<button class="av-btn av-btn--primario" data-attesa="Creo…">${icona('piu')}Crea il link</button>
</form>
</div>`), 'lavoro');
}

export function paginaLinkCreato(negozio: string, link: string, id: string): Html {
  return guscio('Link creato', lato('nuovo', html`
<div class="av-capo"><div><h1>Link creato per ${negozio}</h1><p class="av-2">Si vede solo adesso: copialo e mandalo tu al lead.</p></div></div>
<div class="av-foglio av-pila modulo-regia">
<div class="av-campo"><label for="link">Link personale</label>
<input id="link" type="text" readonly value="${link}" class="link" aria-describedby="link-aiuto">
<span class="av-aiuto" id="link-aiuto">Vale 30 giorni. Chi ce l’ha vede e modifica questa radiografia.</span></div>
<div class="av-fila">
<button type="button" class="av-btn av-btn--primario" data-copia="#link" hidden>Copia il link</button>
<a class="av-btn" href="/regia/r/${id}">Apri la radiografia</a>
</div>
</div>`), 'lavoro');
}

export function paginaErroreRegia(titolo: string, testo: string): Html {
  return guscio(titolo, html`<div class="av-app"><header class="av-testa"><div class="av-testa-riga"><img src="/logo/segno-bianco.svg" alt="" width="40" height="36"><span>Radiografia · Regia</span></div><h1>${titolo}</h1></header>
<main class="av-corpo av-pila"><p>${testo}</p><a class="av-btn" href="/regia">Vai alla Regia</a></main></div>`, 'lavoro');
}
