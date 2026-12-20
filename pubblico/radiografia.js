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
  if (stato) {
    void suonaAllArrivo([[stato, 300, 1]]);
    if (!quiete.matches && navigator.userActivation?.hasBeenActive) navigator.vibrate?.([10, 30, 16]); // dove c'è (Android): la vertebra «scatta» anche sotto il dito
  }
  // Il risultato: una nota per vertebra mentre si accendono (ogni 110 ms, come nel CSS), poi l'accordo. Con «riduci movimento» solo l'accordo.
  // Lo stato di ogni area si legge dal markup (data-stato): qui non si ricalcola niente.
  if (document.querySelector('.risultato')) {
    const aree = [...document.querySelectorAll('.risultato .area')];
    const note = quiete.matches ? [] : aree.flatMap((a, n) => {
      const s = DELLO_STATO[a.dataset.stato ?? ''];
      return s ? [[`v-${s}`, n * 110 + 60, 1]] : [];
    });
    const negativa = aree.some((a) => NEGATIVI.has(a.dataset.stato ?? ''));
    void suonaAllArrivo([...note, [negativa ? 'chiusura-negativa' : 'chiusura-positiva', quiete.matches ? 100 : aree.length * 110 + 260, 1]]);
  }
}
if (LEAD) {
  suoniDellaSchermata();
  // Le caselle (più risposte): un clic leggero quando si spuntano.
  document.addEventListener('change', (e) => {
    if (!quiete.matches && e.target instanceof HTMLInputElement && e.target.type === 'checkbox' && e.target.closest('.scelte')) suonaSubito('clic');
  });
}

// ---------- Thinking orbs (20/12/2026): i pallini animati dell'attesa ----------
// Solo dove sta succedendo qualcosa e ci mette un momento: il bottone che salva (Avanti, Prenota la call…) e il passaggio verso «La tua radiografia».
// Il pacchetto (pubblico/vendor/thinking-orbs, MIT, 8 kB compressi) si scarica alla prima occasione e non prima; un'attesa sotto i 300 ms non mostra niente,
// e un'orb comparsa resta almeno mezzo secondo (niente lampi). Con «riduci movimento» l'orb è ferma (lo fa il pacchetto) e le parole restano.
// Senza JavaScript, o se il pacchetto non arriva, il percorso è identico: bottone «Salvo…» senza pallini.
const PACCHETTO_ORB = '/vendor/thinking-orbs/thinking-orbs.standalone.js';
let pacchetto = null;
const orbs = () => { pacchetto ??= import(PACCHETTO_ORB).catch(() => null); return pacchetto; };
addEventListener('pointerdown', () => { if (LEAD) void orbs(); }, { once: true, passive: true }); // scaldato al primo tocco: all'attesa è già qui
/** Monta un'orb in `dove` se l'attesa dura più di `ritardo` ms. Torna `ferma()`: sicura da chiamare sempre, anche due volte. */
function orbAttesa(dove, opzioni, ritardo = 300) {
  let orb = null;
  let finita = false;
  let dalle = 0;
  const t = setTimeout(async () => {
    const p = await orbs();
    if (finita || !p) return;
    orb = p.mountOrb(dove, { ink: 'currentColor', label: false, ...opzioni });
    dalle = Date.now();
  }, ritardo);
  return () => {
    if (finita) return;
    finita = true;
    clearTimeout(t);
    if (orb) {
      const o = orb;
      orb = null;
      setTimeout(() => { o.destroy(); }, Math.max(0, 500 - (Date.now() - dalle)));
    }
  };
}
let fermaBottone = null;
/** Il bottone che salva: uno spazio fisso davanti alla parola (niente salti) e, se tarda, l'orb «working» al suo posto. */
function orbSulBottone(b) {
  const spazio = document.createElement('span');
  spazio.className = 'orb-spazio';
  spazio.setAttribute('aria-hidden', 'true');
  b.prepend(spazio);
  fermaBottone?.();
  fermaBottone = orbAttesa(spazio, { state: 'working', size: 20, box: 26 });
}
// ---------- Il loader dopo le risposte (20/12/2026) ----------
// Dopo OGNI risposta (una pillola, «Avanti», «Continua», i dati, l'orario) la pagina si vela subito (entro 80 ms dal tocco) con il colore della lastra,
// un'orb grande al centro e una frase di una riga che dice cosa sta succedendo. Resta almeno 550 ms (900-1200 ms verso «Ecco cosa vedo» e verso
// il risultato, il momento «wow») e poi, appena la schermata nuova è al suo posto, si dissolve in 180 ms. È un solo velo sull'elemento <html>:
// sopravvive al cambio di schermata, non sposta niente (position: fixed) e blocca i tocchi finché è aperto (il doppio tocco non passa).
// Senza JavaScript, con «riduci movimento», «risparmio dati» o rete 2G non c'è velo e non c'è nessuna attesa in più: la schermata arriva appena è pronta.
const FRASI = {
  inizio: 'Preparo le tue domande…', risposta: 'Leggo la tua risposta…', domanda: 'Preparo la prossima domanda…', ultimo: 'Preparo l’ultimo passo…',
  conti: 'Calcolo i conti del tuo negozio…', radiografia: 'Metto insieme la tua radiografia…', apro: 'Apro la tua radiografia…',
  orari: 'Controllo gli orari liberi…', call: 'Fisso la tua call…', spunti: 'Metto insieme gli spunti…',
};
const senzaVelo = () => quiete.matches || navigator.connection?.saveData === true || /(^|-)2g$/.test(navigator.connection?.effectiveType ?? '');
const CHIAVE_VELO = 'radiografia-velo'; // la frase del velo che passa alla pagina dopo (il ringraziamento): solo testo, solo per questa scheda
let cappa = null;
let cappaTesto = null;
let carico = null; // il velo aperto adesso
function preparaCappa() {
  if (cappa?.isConnected) return;
  cappa = document.createElement('div');
  cappa.className = 'rx-carico';
  cappa.setAttribute('role', 'status'); // la frase si legge a voce quando compare e quando cambia; chiuso, il velo è nascosto (visibility)
  cappa.setAttribute('aria-live', 'polite');
  cappaTesto = document.createElement('p');
  cappaTesto.className = 'rx-carico-testo';
  cappa.append(cappaTesto);
  document.documentElement.append(cappa);
}
if (LEAD) {
  // Pronto prima del primo tocco: il velo e il pacchetto delle orb si preparano quando il telefono è fermo.
  (window.requestIdleCallback ?? ((f) => setTimeout(f, 200)))(() => { if (!senzaVelo()) { preparaCappa(); void orbs(); } });
}
if (LEAD && !senzaVelo()) {
  // Un velo passato dalla pagina di prima: ricompare senza stacchi, poi si dissolve.
  try {
    const frase = sessionStorage.getItem(CHIAVE_VELO);
    if (frase) {
      sessionStorage.removeItem(CHIAVE_VELO);
      preparaCappa();
      cappa.style.transition = 'none';
      const velo = caricamento([frase, 0, 'working']);
      requestAnimationFrame(() => { requestAnimationFrame(() => { cappa.style.transition = ''; setTimeout(() => { velo?.chiudi(); }, 260); }); });
    }
  } catch { /* senza memoria: nessun velo */ }
}
/** La frase e il tempo minimo per l'inizio di un passaggio, dall'indirizzo che si chiede e dal metodo. [frase, minimo in ms, stato dell'orb] */
function iniziale(dove, metodo) {
  const via = dove.pathname;
  if (metodo === 'POST') {
    if (via.endsWith('/nuova')) return [FRASI.inizio, 550, 'working'];
    if (via.endsWith('/dati')) return [FRASI.conti, 550, 'solving'];
    if (via.endsWith('/prenota')) return [FRASI.call, 800, 'working'];
    return [FRASI.risposta, 550, 'working'];
  }
  if (via.endsWith('/prenota')) return [FRASI.orari, 700, 'working'];
  if (via.endsWith('/risultato')) return [FRASI.apro, 550, 'solving'];
  return [via.endsWith('/dati') ? FRASI.ultimo : FRASI.domanda, 550, 'working'];
}
/** Apre il velo (o, se è già aperto, ne cambia la frase). Torna null dove il velo non c'è. */
function caricamento([frase, minimo, stato]) {
  if (carico) return carico.cambia(frase, minimo, stato);
  if (!LEAD || senzaVelo()) return null;
  preparaCappa();
  const t0 = performance.now();
  let min = minimo;
  let orb = null;
  let chiuso = false;
  const posto = document.createElement('div');
  posto.className = 'rx-carico-orb';
  posto.setAttribute('aria-hidden', 'true');
  cappa.prepend(posto);
  cappaTesto.textContent = frase;
  cappa.classList.add('dentro');
  document.documentElement.classList.add('rx-velo'); // le animazioni della pagina nuova aspettano che il velo si dissolva
  void orbs().then((p) => { if (!chiuso && p) orb = p.mountOrb(posto, { state: stato, size: 64, box: 72, ink: 'currentColor', label: false }); });
  const guasto = setTimeout(() => { velo.chiudi(); }, 20000); // mai un velo rimasto lì
  const velo = {
    cambia(nuova, m, s) {
      if (chiuso) return velo;
      if (cappaTesto.textContent !== nuova) {
        cappaTesto.textContent = nuova;
        cappaTesto.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
      min = Math.max(min, m);
      if (s) orb?.update({ state: s });
      return velo;
    },
    /** Aspetta che il velo sia aperto da almeno `ms`. */
    async attendi(ms) {
      const resta = ms - (performance.now() - t0);
      if (resta > 0) await new Promise((ok) => { setTimeout(ok, resta); });
    },
    /** Aspetta il tempo minimo (contato da quando il velo è comparso). */
    async minimo() {
      const resta = min - (performance.now() - t0);
      if (resta > 0) await new Promise((ok) => { setTimeout(ok, resta); });
    },
    chiudi() {
      if (chiuso) return;
      chiuso = true;
      clearTimeout(guasto);
      if (carico === velo) carico = null;
      cappa.classList.remove('dentro');
      setTimeout(() => { document.documentElement.classList.remove('rx-velo'); }, 90); // partono quando il velo è già a metà
      setTimeout(() => { orb?.destroy(); orb = null; posto.remove(); }, 220);
    },
  };
  carico = velo;
  return velo;
}
/** Il velo dice dove si arriva: le aree che si accendono, il risultato che si mette insieme. Si sa solo a risposta arrivata. */
function fraseDiArrivo(arrivo, nuova, metodo) {
  const via = arrivo.pathname;
  if (via.includes('/ecco-')) {
    const nome = nuova.querySelector('.area[aria-current] .area-nome')?.textContent?.trim();
    return [nome ? `Accendo l’area ${nome}…` : FRASI.spunti, 1000, 'solving'];
  }
  if (via.endsWith('/risultato') && metodo === 'POST') return [FRASI.radiografia, 1200, 'solving'];
  if (via.endsWith('/dati')) return [FRASI.ultimo, 550, 'working'];
  return null;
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
  // (un link che scarica un file, come «Aggiungi al calendario», non cambia pagina: la pagina non si ferma)
  if (a && !a.hasAttribute('download') && !a.href.startsWith('mailto:') && !(a.pathname === location.pathname && a.hash !== '') && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) parti();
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
  try { const dove = new URL(b.formAction || b.form?.action || '', location.href); if (delLead(dove)) caricamento(iniziale(dove, 'POST')); } catch { /* senza velo: la pillola si accende lo stesso */ }
  suonaSubito('clic');
  navigator.vibrate?.(12); // dove c'è (Android): un colpetto, come un tasto vero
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

// Nel risultato le cifre degli spunti si accendono contando, una volta, quando arrivano sullo schermo (restauro 20/12/2026).
// Il testo vero è quello del server e resta nella pagina tutto il tempo: qui si scrive solo un numero che sale, e alla fine si rimette il testo
// com'era. Niente conti: nessun valore nasce qui. Una cifra spezzata su due righe non si anima (cambierebbe l'a capo mentre si legge).
const gruppi = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
let osservatore = null;
function contaLeCifre() {
  osservatore?.disconnect();
  osservatore = null;
  if (quiete.matches || !LEAD || !document.querySelector('.risultato') || !('IntersectionObserver' in window)) return;
  osservatore = new IntersectionObserver((voci) => {
    for (const v of voci) {
      if (!v.isIntersecting) continue;
      osservatore?.unobserve(v.target);
      anima(v.target);
    }
  }, { threshold: 0.9 });
  for (const el of document.querySelectorAll('.risultato .cifra')) osservatore.observe(el);
}
function anima(el) {
  const finale = el.textContent ?? '';
  const numeri = [...finale.matchAll(/\d[\d.]*/g)].map((m) => ({ da: m.index, testo: m[0], valore: Number(m[0].replaceAll('.', '')) }));
  if (numeri.length === 0 || el.getClientRects().length !== 1) return;
  const larghezza = el.getBoundingClientRect().width;
  el.style.display = 'inline-block'; // la larghezza finale è già riservata: il testo intorno non si muove
  el.style.minWidth = `${larghezza}px`;
  const parte = performance.now() + 120;
  const passo = (t) => {
    const k = Math.min(1, Math.max(0, (t - parte) / 800));
    const e = 1 - (1 - k) ** 3;
    let testo = '';
    let da = 0;
    for (const n of numeri) {
      testo += finale.slice(da, n.da) + gruppi(Math.round(n.valore * e));
      da = n.da + n.testo.length;
    }
    el.textContent = testo + finale.slice(da);
    if (k < 1) requestAnimationFrame(passo);
    else {
      el.textContent = finale;
      el.style.display = '';
      el.style.minWidth = '';
    }
  };
  requestAnimationFrame(passo);
}
contaLeCifre();

// ---------- La scena 3D dietro le aree (loop di Blender in /media, 20/12/2026) ----------
// Il markup lo scrive il server solo nell'apertura e nel risultato, e solo se i file ci sono. Qui: il video parte quando la lastra è sullo schermo,
// si ferma quando ne esce o quando la scheda è nascosta (batteria). Con «riduci movimento», «risparmio dati» o rete 2G resta il poster.
let osservatoreScena = null;
function scene() {
  osservatoreScena?.disconnect();
  osservatoreScena = null;
  const video = [...document.querySelectorAll('.scena video')];
  const rete = navigator.connection;
  if (video.length === 0 || quiete.matches || rete?.saveData || /(^|-)2g$/.test(rete?.effectiveType ?? '') || !('IntersectionObserver' in window)) return;
  osservatoreScena = new IntersectionObserver((voci) => {
    for (const v of voci) {
      if (v.isIntersecting && !document.hidden) v.target.play().catch(() => null);
      else v.target.pause();
    }
  }, { threshold: 0.25 });
  for (const v of video) osservatoreScena.observe(v);
}
scene();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) for (const v of document.querySelectorAll('.scena video')) v.pause();
  else scene();
});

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
  modulo.setAttribute('aria-busy', 'true');
  if (b?.dataset.attesa) {
    b.textContent = b.dataset.attesa;
    orbSulBottone(b);
  }
  const mia = () => {
    if (sblocca !== mia) return; // la schermata è già cambiata: questo bottone non c'è più
    sblocca = null;
    fermaBottone?.();
    b?.removeAttribute('aria-busy');
    modulo.removeAttribute('aria-busy');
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
async function cambiaSchermata(dove, opzioni, normale, conVelo = true) {
  const mio = ++giro;
  const metodo = opzioni.method ?? 'GET';
  const velo = conVelo ? caricamento(iniziale(dove, metodo)) : null;
  let r, testo;
  try {
    r = await fetch(dove, { ...opzioni, credentials: 'same-origin', cache: 'no-store' });
    testo = await r.text();
  } catch {
    velo?.chiudi(); // la rete non risponde: il velo sparisce e la pagina fa da sé (modulo normale, errore già previsto)
    if (mio === giro) normale();
    return;
  }
  if (mio !== giro) return; // intanto è partita un'altra richiesta: vale l'ultima
  const arrivo = new URL(r.url);
  const nuova = (r.headers.get('content-type') ?? '').includes('text/html') ? new DOMParser().parseFromString(testo, 'text/html') : null;
  if (!nuova || !delLead(arrivo) || nuova.body.dataset.registro !== 'negozio') {
    // Una pagina che non è una schermata (il ringraziamento): il velo tiene fino al minimo e la pagina nuova lo riprende e lo toglie, senza stacchi.
    if (velo) {
      await velo.minimo();
      try { sessionStorage.setItem(CHIAVE_VELO, cappaTesto?.textContent ?? ''); } catch { /* senza memoria: nessun velo sulla pagina nuova */ }
    }
    return location.assign(arrivo);
  }
  if (velo) {
    const arriva = fraseDiArrivo(arrivo, nuova, metodo);
    if (arriva) {
      if (arriva[1] >= 1200) await velo.attendi(550); // «Calcolo i conti…» si legge prima di «Metto insieme…»
      velo.cambia(...arriva);
    }
    await velo.minimo();
    if (mio !== giro) return;
  }
  const adesso = arrivo.pathname + arrivo.search;
  if (adesso === qui) history.replaceState(null, '', adesso);
  else history.pushState(null, '', adesso);
  qui = adesso;
  document.title = nuova.title;
  document.body.replaceWith(document.adoptNode(nuova.body));
  scrollTo({ top: 0, behavior: 'instant' });
  accesa = null;
  sblocca = null;
  fermaBottone?.();
  riparti();
  apriFinestra();
  // Il fuoco: sul campo da correggere se c'è, altrimenti sul titolo, così chi usa la voce sente dov'è arrivato.
  const titolo = document.querySelector('h1');
  titolo?.setAttribute('tabindex', '-1');
  (document.querySelector('[autofocus]') ?? titolo)?.focus({ preventScroll: true });
  riempiBarre();
  contaLeCifre();
  scene();
  suoniDellaSchermata();
  velo?.chiudi(); // la schermata nuova è al suo posto: il velo si dissolve
}
document.addEventListener('click', (e) => {
  if (!LEAD || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (!a || a.target !== '' || a.hasAttribute('download') || a.hash !== '' || !delLead(a)) return;
  e.preventDefault();
  const dove = new URL(a.href);
  void cambiaSchermata(dove, {}, () => { location.assign(dove); }, !a.classList.contains('indietro'));
});
// Indietro e Avanti del browser: la schermata si richiede al server, che ha le risposte salvate. Un'ancora nella stessa pagina non conta.
addEventListener('popstate', () => {
  if (LEAD && location.pathname + location.search !== qui) location.reload();
});

// Safari, col tasto Indietro, rimostra la pagina dalla memoria: si richiede al server, che ha le risposte salvate.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  carico?.chiudi();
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

