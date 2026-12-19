// Senza questo file tutto funziona lo stesso. Qui ci sono solo comodità: niente doppio tocco (né sulla pagina dopo), il tasto Indietro di Safari e «Copia il link».
// Le scelte singole sono bottoni del modulo: passano avanti con un tocco anche senza JavaScript.
// Movimento (stile «LED chiaro», 10/12/2026): solo aspetto, mai conti. I numeri arrivano già scritti dal server.
// Con «riduci movimento» qui non si anima niente; senza JavaScript la pagina è identica, solo ferma.
const quiete = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Suoni (Riccardo, 10/12/2026: «mettiamo anche dei suoni per catturare l'attenzione in base al risultato») ----------
// Sintetizzati con la Web Audio API: niente file, niente licenze. Corti (sotto 0,4 s), morbidi, a basso volume, mai in loop.
// Solo nelle pagine del lead, solo se il bottone «Suoni» è acceso (di base sì; la scelta resta in localStorage, è solo una preferenza).
// Partono dopo un gesto: il clic sul tocco stesso; lo stato all'arrivo su «Ecco cosa vedo» e la sequenza del risultato se l'audio è attivo.
// Safari su iPhone blocca l'audio in ogni pagina nuova finché non la si tocca (Riccardo, 19/12/2026: suonava solo il clic): per questo le
// schermate del lead si cambiano senza ricaricare (vedi «Cambio di schermata»). Se l'audio non è attivo si sta zitti: mai un suono in ritardo.
const LEAD = document.body?.dataset.registro === 'negozio';
const CHIAVE_SUONI = 'radiografia-suoni';
function voglioSuoni() {
  try { return localStorage.getItem(CHIAVE_SUONI) !== 'no'; } catch { return true; }
}
const HZ = { re4: 293.66, fa4: 349.23, la4: 440, si4: 493.88, do5: 523.25, re5: 587.33, mi5: 659.25, sol5: 783.99 };
/** Una nota: attacco rapido, coda morbida, niente click. */
function tono(c, uscita, t, freq, durata, volume, forma = 'sine') {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = forma;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + durata);
  o.connect(g).connect(uscita);
  o.start(t);
  o.stop(t + durata + 0.03);
}
// Correzione del 10/12/2026 (Riccardo: «sia suoni arancioni che rossi devono essere negativi, alla fine comunque ci deve essere suono negativo
// se c'è almeno un punto negativo»). Negativo = note che scendono, campanelli gravi e morbidi, mai un cicalino da «sbagliato».
const SUONI = {
  clic: (c, u, t, v) => tono(c, u, t, 1800, 0.03, 0.02 * v, 'triangle'),
  // punto di forza (e l'area di adesso): positivo, tre note che salgono, luminose (spia verde)
  forza: (c, u, t, v) => { tono(c, u, t, HZ.do5, 0.22, 0.07 * v); tono(c, u, t + 0.06, HZ.mi5, 0.22, 0.07 * v); tono(c, u, t + 0.12, HZ.sol5, 0.24, 0.07 * v); },
  // da approfondire (arancione): negativo ma leggero, due note che scendono di poco, morbide
  approfondire: (c, u, t, v) => { tono(c, u, t, HZ.do5, 0.16, 0.055 * v); tono(c, u, t + 0.13, HZ.la4, 0.24, 0.055 * v); },
  // da guardare subito (rosso): il negativo più marcato, tre note che scendono, gravi, come un campanello
  subito: (c, u, t, v) => { tono(c, u, t, HZ.la4, 0.15, 0.075 * v, 'triangle'); tono(c, u, t + 0.11, HZ.fa4, 0.15, 0.075 * v, 'triangle'); tono(c, u, t + 0.22, HZ.re4, 0.16, 0.075 * v, 'triangle'); },
  // da scoprire («Non lo so»): una nota neutra, né positiva né negativa
  scoprire: (c, u, t, v) => tono(c, u, t, HZ.re5, 0.26, 0.045 * v),
  // nel risultato: una nota per vertebra, più piano, che scende col peso dello stato
  'v-forza': (c, u, t, v) => tono(c, u, t, HZ.sol5, 0.12, 0.035 * v),
  'v-scoprire': (c, u, t, v) => tono(c, u, t, HZ.re5, 0.12, 0.03 * v),
  'v-approfondire': (c, u, t, v) => tono(c, u, t, HZ.la4, 0.13, 0.04 * v),
  'v-subito': (c, u, t, v) => tono(c, u, t, HZ.fa4, 0.14, 0.045 * v, 'triangle'),
  // l'accordo che chiude: maggiore se è tutto a posto, minore e grave se c'è almeno un'area da guardare
  'chiusura-positiva': (c, u, t, v) => { for (const f of [HZ.do5, HZ.mi5, HZ.sol5]) tono(c, u, t, f, 0.38, 0.035 * v); },
  'chiusura-negativa': (c, u, t, v) => { for (const f of [HZ.re4, HZ.fa4, HZ.la4]) tono(c, u, t, f, 0.38, 0.04 * v, 'triangle'); },
};
const DELLO_STATO = { forza: 'forza', ora: 'forza', approfondire: 'approfondire', scoprire: 'scoprire', subito: 'subito' };
/** Le aree che fanno chiudere in negativo: rosso e arancione. «Da scoprire» no. */
const NEGATIVI = new Set(['subito', 'approfondire']);
/** Disegna un suono in un contesto qualsiasi (anche OfflineAudioContext, per le prove e per far sentire i suoni a Riccardo). */
function disegna(c, nome, t, volume = 1, uscita = c.destination) {
  const morbido = c.createBiquadFilter();
  morbido.type = 'lowpass';
  morbido.frequency.value = 3200;
  morbido.connect(uscita);
  SUONI[nome]?.(c, morbido, t, volume);
  // Avviso per chi ascolta la pagina (prove automatiche, video con l'audio): quale suono e fra quanti secondi.
  if (!(window.OfflineAudioContext && c instanceof window.OfflineAudioContext)) document.dispatchEvent(new CustomEvent('av-suono', { detail: { nome, tra: Math.max(0, t - c.currentTime) } }));
}
window.avSuoni = { disegna, nomi: Object.keys(SUONI) };

let audio = null;
function contesto() {
  if (!LEAD || !voglioSuoni()) return null;
  const C = window.AudioContext ?? window.webkitAudioContext;
  if (!C) return null;
  audio ??= new C();
  return audio;
}
/** Durante un gesto: il contesto può ripartire, il suono esce subito. */
function suonaSubito(nome) {
  const c = contesto();
  if (!c) return;
  c.resume?.().catch(() => null);
  disegna(c, nome, c.currentTime + 0.005);
}
/** All'arrivo: suona solo se l'audio riparte davvero entro un attimo; altrimenti niente, per non suonare fuori tempo. */
async function suonaAllArrivo(sequenza) {
  const c = contesto();
  if (!c) return;
  if (c.state !== 'running') await Promise.race([c.resume().catch(() => null), new Promise((ok) => { setTimeout(ok, 120); })]);
  if (c.state !== 'running') return;
  const zero = c.currentTime;
  for (const [nome, ms, volume] of sequenza) disegna(c, nome, zero + ms / 1000, volume);
}
/** Quello che va fatto su ogni schermata del lead, appena arriva (anche senza ricaricare): il bottone «Suoni» e i suoni dell'arrivo. */
function suoniDellaSchermata() {
  // Il bottone «Suoni» in testata: c'è solo con JavaScript, perché senza JavaScript non ci sono suoni.
  const riga = document.querySelector('.av-testa-riga');
  if (riga) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'av-btn suoni';
    b.setAttribute('aria-pressed', String(voglioSuoni()));
    // L'altoparlante: con le onde se acceso, barrato se spento. Costruito pezzo per pezzo, niente HTML scritto a mano.
    const SVG = 'http://www.w3.org/2000/svg';
    const ico = document.createElementNS(SVG, 'svg');
    ico.setAttribute('class', 'av-ico');
    ico.setAttribute('viewBox', '0 0 24 24');
    ico.setAttribute('aria-hidden', 'true');
    for (const [tag, attr] of [['polygon', { points: '4 9 8 9 13 5 13 19 8 15 4 15 4 9' }], ['path', { class: 'onde', d: 'M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12' }], ['path', { class: 'muto', d: 'M17 9.5l5 5M22 9.5l-5 5' }]]) {
      const pezzo = document.createElementNS(SVG, tag);
      for (const [k, v] of Object.entries(attr)) pezzo.setAttribute(k, v);
      ico.append(pezzo);
    }
    const testo = document.createElement('span');
    testo.className = 'suoni-testo';
    testo.textContent = 'Suoni';
    b.append(ico, testo);
    b.addEventListener('click', () => {
      const acceso = b.getAttribute('aria-pressed') !== 'true';
      try { localStorage.setItem(CHIAVE_SUONI, acceso ? 'si' : 'no'); } catch { /* senza memoria resta solo per questa pagina */ }
      b.setAttribute('aria-pressed', String(acceso));
      if (acceso) suonaSubito('clic');
    });
    riga.append(b);
  }
  // «Ecco cosa vedo»: il suono dello stato insieme alla spia che si accende (300 ms, come nel CSS).
  const ecco = document.querySelector('.schermata-spunto');
  const stato = DELLO_STATO[ecco?.dataset.stato ?? ''];
  if (stato) void suonaAllArrivo([[stato, 300, 1]]);
  // Il risultato: una nota per vertebra mentre si accendono (ogni 70 ms, come nel CSS), poi l'accordo. Con «riduci movimento» solo l'accordo.
  // Lo stato di ogni area si legge dal markup (data-stato): qui non si ricalcola niente.
  if (document.querySelector('.risultato')) {
    const aree = [...document.querySelectorAll('.risultato .area')];
    const note = quiete.matches ? [] : aree.flatMap((a, n) => {
      const s = DELLO_STATO[a.dataset.stato ?? ''];
      return s ? [[`v-${s}`, n * 70 + 60, 1]] : [];
    });
    const negativa = aree.some((a) => NEGATIVI.has(a.dataset.stato ?? ''));
    void suonaAllArrivo([...note, [negativa ? 'chiusura-negativa' : 'chiusura-positiva', quiete.matches ? 100 : aree.length * 70 + 260, 1]]);
  }
}
if (LEAD) {
  suoniDellaSchermata();
  // Le caselle (più risposte): un clic leggero quando si spuntano.
  document.addEventListener('change', (e) => {
    if (!quiete.matches && e.target instanceof HTMLInputElement && e.target.type === 'checkbox' && e.target.closest('.scelte')) suonaSubito('clic');
  });
}

// ---------- Doppio tocco (collaudo del 10/12/2026, due giri) ----------
// Due tocchi veloci salvavano anche la domanda dopo: la pagina nuova arriva in pochi millisecondi con un'altra risposta, una casella,
// «Avanti» o «Continua» nello stesso punto dello schermo. Il modello:
// 1. La pagina appena arrivata (anche da Indietro) non accetta tocchi per un attimo, e lo fa vedere: risposte, campi e bottoni sono più
//    chiari e non rispondono, poi si accendono. Vale per tutta la pagina. La finestra dura 600 ms dall'arrivo e comunque fino a 1 s dal
//    tocco che ha aperto la pagina: nel collaudo i secondi tocchi involontari arrivavano fino a 900 ms dopo il primo, quello voluto a 1,2 s.
//    Solo dito e mouse: un clic da tastiera (Invio, Spazio) ha detail 0 e passa sempre.
// 2. Dal primo invio, o dal primo link che cambia pagina, tutto resta fermo fino alla pagina nuova (al massimo 10 s, se il server non risponde).
// Senza JavaScript non c'è nessuna attesa: lì protegge il server, che non salva una risposta arrivata troppo presto.
const ARRIVO_MS = 600;
const DAL_TOCCO_MS = 1000;
const CHIAVE_TOCCO = 'radiografia-tocco'; // l'ora dell'ultimo tocco, per la pagina dopo: solo un numero, solo per questa scheda
const radice = document.documentElement;
let fine = 0; // fino a quando (ora del Mac, in ms) la pagina non accetta tocchi
let vivo = null;
let partita = false;
let fermo = null;
function apriFinestra() {
  if (!LEAD) return;
  let tocco = 0;
  try { tocco = Number(sessionStorage.getItem(CHIAVE_TOCCO)) || 0; } catch { /* senza memoria vale solo la finestra dall'arrivo */ }
  const ora = Date.now();
  // Solo un tocco degli ultimi 3 s: uno nel futuro (orologio del telefono tornato indietro) non conta, altrimenti bloccherebbe per minuti.
  const fa = ora - tocco;
  fine = Math.max(ora + ARRIVO_MS, fa >= 0 && fa < 3000 ? tocco + DAL_TOCCO_MS : 0);
  radice.classList.add('rx-attesa');
  clearTimeout(vivo);
  vivo = setTimeout(() => { radice.classList.remove('rx-attesa'); }, fine - ora);
}
function riparti() {
  clearTimeout(fermo);
  partita = false;
  radice.classList.remove('rx-partita');
}
function parti() {
  if (!LEAD || partita) return;
  partita = true;
  radice.classList.add('rx-partita');
  clearTimeout(fermo);
  fermo = setTimeout(riparti, 10000);
}
apriFinestra();
addEventListener('pageshow', (e) => { if (e.persisted) apriFinestra(); });
/** Per le prove automatiche: la pagina accetta già i tocchi. */
window.avPronta = () => Date.now() >= fine && !partita;
document.addEventListener('click', (e) => {
  // Ogni tocco sblocca l'audio: così è già attivo quando arriva la schermata dopo.
  const c = contesto();
  if (c && c.state !== 'running') c.resume?.().catch(() => null);
  if (!LEAD || e.detail === 0) return; // tastiera: passa sempre
  if (Date.now() < fine || partita) {
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  try { sessionStorage.setItem(CHIAVE_TOCCO, String(Date.now())); } catch { /* niente memoria: resta la finestra dall'arrivo */ }
  // Un link che cambia pagina (non un'ancora nella stessa pagina, come le vertebre del risultato): da qui la pagina resta ferma.
  const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (a && !(a.pathname === location.pathname && a.hash !== '') && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) parti();
}, true);

// Tocco su una risposta: la pillola si accende e la vertebra dell'area pulsa una volta, poi il modulo parte (al massimo 140 ms dopo).
//    Dal primo tocco in poi ogni altro tocco o invio su questa pagina si ignora: vale la prima risposta (punto 2 qui sopra).
let accesa = null;
let nostro = false; // l'invio che parte da qui dopo l'animazione
document.addEventListener('submit', (e) => {
  if (nostro) return;
  if (accesa) {
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  const b = e.submitter;
  if (quiete.matches || !b?.classList.contains('scelta') || e.defaultPrevented) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  accesa = b;
  parti();
  b.classList.add('acceso');
  suonaSubito('clic');
  document.querySelector('.area[aria-current] .osso')?.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }],
    { duration: 140, easing: 'ease-out' },
  );
  setTimeout(() => {
    nostro = true;
    try { b.form?.requestSubmit(b); } finally { nostro = false; }
  }, 140);
}, true);

// Le barre a segmenti si riempiono un segmento dopo l'altro (entro un terzo di secondo).
function riempiBarre() {
  if (quiete.matches) return;
  for (const barra of document.querySelectorAll('.barra')) {
    const segmenti = [...barra.children];
    const passo = Math.min(18, 320 / Math.max(1, segmenti.length));
    segmenti.forEach((s, k) => s.animate([{ opacity: 0, transform: 'scaleY(.3)' }, { opacity: 1, transform: 'none' }], { duration: 120, delay: 260 + k * passo, easing: 'ease-out', fill: 'backwards' }));
  }
}
riempiBarre();

let sblocca = null;
document.addEventListener('submit', (e) => {
  if (e.defaultPrevented) return;
  if (sblocca) return e.preventDefault();
  parti();
  // Il modulo parte da una pagina col JavaScript, che ha già fatto l'attesa all'arrivo: il server non frena (classe Fretta), così la
  // tastiera va sempre. Solo sui moduli POST del lead: «Altro» è un GET e nell'indirizzo non deve finire niente in più.
  const modulo = e.target;
  const metodo = (e.submitter?.getAttribute('formmethod') ?? modulo.getAttribute('method') ?? 'get').toLowerCase();
  if (LEAD && metodo === 'post' && !modulo.querySelector('input[name="js"]')) {
    const js = document.createElement('input');
    js.type = 'hidden';
    js.name = 'js';
    js.value = '1';
    modulo.append(js);
  }
  const b = e.submitter;
  const figli = b ? [...b.childNodes] : [];
  // Mentre salva: il bottone premuto (o la risposta toccata) è «occupato», anche per chi usa la voce.
  if (b?.dataset.attesa || b?.classList.contains('scelta')) b.setAttribute('aria-busy', 'true');
  if (b?.dataset.attesa) b.textContent = b.dataset.attesa;
  const mia = () => {
    if (sblocca !== mia) return; // la schermata è già cambiata: questo bottone non c'è più
    sblocca = null;
    b?.removeAttribute('aria-busy');
    if (b?.dataset.attesa) b.replaceChildren(...figli);
  };
  // Se la risposta tarda, dopo un po' il bottone torna: il server non salva due volte lo stesso modulo.
  sblocca = mia;
  setTimeout(mia, 10000);
  if (!LEAD || nativo) return;
  const dove = new URL(e.submitter?.getAttribute('formaction') ?? modulo.getAttribute('action') ?? location.href, location.href);
  if (!delLead(dove)) return;
  const dati = new URLSearchParams(new FormData(modulo, b));
  e.preventDefault();
  if (metodo === 'post') {
    // Se la rete cade, il modulo riparte nel modo normale: il server non salva due volte lo stesso modulo.
    void cambiaSchermata(dove, { method: 'POST', body: dati }, () => { mia(); nativo = nostro = true; try { modulo.requestSubmit(b); } finally { nativo = nostro = false; } });
  } else {
    dove.search = String(dati);
    void cambiaSchermata(dove, {}, () => { location.assign(dove); });
  }
});

// ---------- Cambio di schermata (19/12/2026) ----------
// Le schermate del lead (/r/…) si chiedono al server e si mettono al posto di quella di prima, senza ricaricare la pagina: così l'audio
// sbloccato dal tocco resta attivo anche su iPhone. Le pagine, i salvataggi e i controlli sono gli stessi, li fa sempre il server.
// Se qualcosa non va (rete, risposta che non è una schermata del lead) si torna al passaggio normale del browser.
let nativo = false;
let giro = 0;
let qui = location.pathname + location.search;
const delLead = (u) => u.origin === location.origin && u.pathname.startsWith('/r/');
async function cambiaSchermata(dove, opzioni, normale) {
  const mio = ++giro;
  let r, testo;
  try {
    r = await fetch(dove, { ...opzioni, credentials: 'same-origin', cache: 'no-store' });
    testo = await r.text();
  } catch {
    if (mio === giro) normale();
    return;
  }
  if (mio !== giro) return; // intanto è partita un'altra richiesta: vale l'ultima
  const arrivo = new URL(r.url);
  const nuova = (r.headers.get('content-type') ?? '').includes('text/html') ? new DOMParser().parseFromString(testo, 'text/html') : null;
  if (!nuova || !delLead(arrivo) || nuova.body.dataset.registro !== 'negozio') return location.assign(arrivo);
  const adesso = arrivo.pathname + arrivo.search;
  if (adesso === qui) history.replaceState(null, '', adesso);
  else history.pushState(null, '', adesso);
  qui = adesso;
  document.title = nuova.title;
  document.body.replaceWith(document.adoptNode(nuova.body));
  scrollTo({ top: 0, behavior: 'instant' });
  accesa = null;
  sblocca = null;
  riparti();
  apriFinestra();
  // Il fuoco: sul campo da correggere se c'è, altrimenti sul titolo, così chi usa la voce sente dov'è arrivato.
  const titolo = document.querySelector('h1');
  titolo?.setAttribute('tabindex', '-1');
  (document.querySelector('[autofocus]') ?? titolo)?.focus({ preventScroll: true });
  riempiBarre();
  suoniDellaSchermata();
}
document.addEventListener('click', (e) => {
  if (!LEAD || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (!a || a.target !== '' || a.hasAttribute('download') || a.hash !== '' || !delLead(a)) return;
  e.preventDefault();
  const dove = new URL(a.href);
  void cambiaSchermata(dove, {}, () => { location.assign(dove); });
});
// Indietro e Avanti del browser: la schermata si richiede al server, che ha le risposte salvate. Un'ancora nella stessa pagina non conta.
addEventListener('popstate', () => {
  if (LEAD && location.pathname + location.search !== qui) location.reload();
});

// Safari, col tasto Indietro, rimostra la pagina dalla memoria: si richiede al server, che ha le risposte salvate.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  document.body.hidden = true;
  location.reload();
});

// «Copia il link» compare solo dove il browser sa copiare.
for (const b of document.querySelectorAll('[data-copia]')) {
  if (!navigator.clipboard) continue;
  b.hidden = false;
  b.addEventListener('click', async () => {
    const campo = document.querySelector(b.dataset.copia);
    try {
      await navigator.clipboard.writeText(campo.value);
      window.avVolante?.('Link copiato');
    } catch {
      campo.select();
      window.avVolante?.('Non riesco a copiare: il link è selezionato, copialo tu');
    }
  });
}

