// Il server (20/12/2026, «senza database»): nessuno stato sul server. Lo stato di ogni lead sta in un cookie firmato (src/stato.ts), letto a inizio
// richiesta e riscritto nella risposta. I dati della radiografia partono verso il CRM subito, prima di rispondere (src/webhook.ts); la
// prenotazione è il widget del calendario di GoHighLevel, incorniciato nella pagina /r/prenota.
import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type RequestListener, type Server, type ServerResponse } from 'node:http';
import { extname } from 'node:path';
import { eventoIcs, leggiInizio } from './calendario.ts';
import { datiPersonaliAccettati, type Sito } from './config.ts';
import { ErroreGhl, type ClienteGhl } from './ghl.ts';
import {
  indirizzo, leggiDati, leggiDomanda, passoDa, passoVicino, prossimaDomanda, raggiungibile, valoriDa, type NomeDomanda, type Passo, type Risposte,
} from './domande.ts';
import type { Html } from './html.ts';
import {
  paginaApertura, paginaChiusa, paginaDati, paginaDomanda, paginaEcco, paginaErroreLead, paginaGrazie, paginaNonValido, paginaPrenota, paginaPrivacy, paginaRisultato, type MessaggioPrenota,
} from './pagine-lead.ts';
import { impostaAspetto } from './pezzi.ts';
import { e164, ROMA } from './regole.ts';
import {
  campiNascosti, codifica, decodifica, DURATA_COOKIE_MS, finita, leggiIngresso, NOME_COOKIE_LOCALE, NOME_COOKIE_ONLINE, nuovoStato, type Radiografia, type Stato,
} from './stato.ts';
import { inviaCrm, type ConfigCrm, type OpzioniInvio } from './webhook.ts';

const MASSIMO_BYTE = 10_000;
const BASE = '/r';
const CSP_BASE = "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; media-src 'self'; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const INTESTAZIONI = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'geolocation=(), camera=(), microphone=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
/** Online, solo HTTPS (Vercel lo dà già sul dominio; questa intestazione dice al browser di non provare mai http). */
const HSTS = { 'Strict-Transport-Security': 'max-age=63072000; includeSubDomains' };

class Rifiuto extends Error {
  readonly codice: number;
  readonly titolo: string;
  readonly intestazioni: Record<string, string>;
  constructor(codice: number, titolo: string, testo: string, intestazioni: Record<string, string> = {}) {
    super(testo);
    this.codice = codice;
    this.titolo = titolo;
    this.intestazioni = intestazioni;
  }
}
/** Pagina che non c'è. */
class NonValido extends Error {}
/** Online senza informativa vera: niente dati personali (pagina esplicita, 503). */
class Chiuso extends Error {}

// ---------- limiti di frequenza: in memoria, per istanza (best effort) ----------
// Senza database non c'è un posto comune: ogni istanza conta per sé. Serve contro il tamburellare banale; online va aggiunto anche il
// rate limit del Firewall di Vercel (docs/messa-online.md). Sui telefoni molti utenti escono dallo stesso IP (CGNAT): i tetti per IP sono larghi.
export const LIMITI = {
  nuovaIp: { massimo: 30, finestraMs: 3_600_000 },
  nuovaTutti: { massimo: 1000, finestraMs: 3_600_000 },
  datiIp: { massimo: 10, finestraMs: 3_600_000 },
  datiTutti: { massimo: 200, finestraMs: 3_600_000 },
  // Ogni visita di /r/prenota e ogni prenotazione chiama GoHighLevel (che ha i suoi limiti): tetti larghi, solo contro chi tamburella.
  prenotaIp: { massimo: 120, finestraMs: 3_600_000 },
  prenotaTutti: { massimo: 3000, finestraMs: 3_600_000 },
} as const;
/** Nessun umano risponde a 15 domande in meno di così: i dati arrivati prima sono di un robot. */
export const TEMPO_MINIMO_DATI_MS = 15_000;
/** Una risposta che arriva meno di 400 ms dopo la sua pagina non è un tocco voluto (doppio tocco senza JavaScript). */
export const MINIMO_FRETTA_MS = 400;

class Contatori {
  readonly #voci = new Map<string, { finestra: number; quanti: number }>();
  /** Conta un passaggio; false se il tetto della finestra è già superato. Finestre fisse. */
  dentro(chiave: string, l: { massimo: number; finestraMs: number }, adessoMs: number): boolean {
    const finestra = adessoMs - (adessoMs % l.finestraMs);
    if (this.#voci.size > 20_000) for (const [k, v] of this.#voci) if (v.finestra < adessoMs - 2 * l.finestraMs) this.#voci.delete(k);
    const v = this.#voci.get(chiave);
    if (v === undefined || v.finestra !== finestra) {
      this.#voci.set(chiave, { finestra, quanti: 1 });
      return 1 <= l.massimo;
    }
    v.quanti += 1;
    return v.quanti <= l.massimo;
  }
}
const TROPPE = () => new Rifiuto(429, 'Troppe richieste', 'Da questa connessione sono arrivate troppe radiografie in poco tempo. Riprova fra un’ora. Quello che avevi già salvato resta.', { 'Retry-After': '3600' });

function ipDi(req: IncomingMessage, sito: Sito): string | null {
  if (sito.ip === 'socket') return req.socket.remoteAddress ?? null;
  // Su Vercel x-real-ip e x-forwarded-for li scrive la piattaforma (non arrivano dal visitatore).
  const reale = req.headers['x-real-ip'];
  if (typeof reale === 'string' && reale !== '') return reale;
  const inoltro = req.headers['x-forwarded-for'];
  return typeof inoltro === 'string' && inoltro !== '' ? (inoltro.split(',')[0] ?? '').trim() : null;
}

// ---------- i file pubblici, solo sul Mac ----------
// Si leggono tutti alla prima richiesta e dall'indirizzo non si arriva mai al disco. Online li serve la rete di Vercel, con le intestazioni di vercel.json.
const TIPI: Record<string, string> = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8' };
let fissi: Map<string, { tipo: string; corpo: Buffer }> | null = null;
function fisso(via: string): { tipo: string; corpo: Buffer } | undefined {
  if (fissi === null) {
    const cartella = new URL('../pubblico/', import.meta.url);
    // Su Windows readdirSync dà i percorsi con la barra rovesciata: gli indirizzi hanno sempre «/».
    fissi = new Map(readdirSync(cartella, { recursive: true, encoding: 'utf8' }).flatMap((f) => {
      const nome = f.replaceAll('\\', '/');
      const tipo = TIPI[extname(nome)];
      return tipo ? [[`/${nome}`, { tipo, corpo: readFileSync(new URL(nome, cartella)) }]] : [];
    }));
  }
  return fissi.get(via);
}

export interface OpzioniServer {
  sito: Sito;
  /** La chiave che firma il cookie dello stato. */
  chiave: Buffer;
  /** Il webhook del CRM. Senza, nessun dato parte verso il CRM. */
  crm?: ConfigCrm | null;
  /** Scadenza, tentativi e rete dell'invio al CRM: nelle prove sono finti. */
  crmOpzioni?: OpzioniInvio;
  /** Il calendario della call 1 su GoHighLevel, via API. Senza, la prenotazione non c'è. */
  ghl?: ClienteGhl | null;
  adesso?: () => Temporal.Instant;
  /** L'orologio vero per il doppio tocco (nelle prove corre da sé). */
  fretta?: () => number;
}

interface Ambiente {
  sito: Sito;
  chiave: Buffer;
  crm: ConfigCrm | null;
  crmOpzioni: OpzioniInvio;
  ghl: ClienteGhl | null;
  orologio: () => Temporal.Instant;
  fretta: () => number;
  contatori: Contatori;
  csp: string;
}

/** La richiesta in corso: lo stato letto dal cookie e, se cambia, da riscrivere nella risposta. */
interface Ctx {
  a: Ambiente;
  req: IncomingMessage;
  res: ServerResponse;
  extra: Record<string, string>;
  ms: number;
  stato: Stato | null;
  cambiato: boolean;
}

const nomeCookie = (sito: Sito) => (sito.ambiente === 'locale' ? NOME_COOKIE_LOCALE : NOME_COOKIE_ONLINE);

function leggiStato(a: Ambiente, req: IncomingMessage, ms: number): Stato | null {
  const nome = nomeCookie(a.sito);
  const trovato = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${nome}=`));
  return trovato === undefined ? null : decodifica(trovato.slice(nome.length + 1), a.chiave, ms);
}
function scrivi(c: Ctx, s: Stato): void {
  c.stato = s;
  c.cambiato = true;
}
/** Il cookie: HttpOnly, SameSite=Lax, 30 giorni; online anche Secure e col prefisso __Host- (Path=/, niente Domain). */
function intestazioneCookie(c: Ctx): string | null {
  if (!c.cambiato || c.stato === null) return null;
  const online = c.a.sito.ambiente !== 'locale';
  return `${nomeCookie(c.a.sito)}=${codifica(c.stato, c.a.chiave, c.ms)}; Max-Age=${Math.floor(DURATA_COOKIE_MS / 1000)}; Path=/; HttpOnly; SameSite=Lax${online ? '; Secure' : ''}`;
}

/** Il gestore delle richieste, uguale sul Mac (dentro un http.Server) e su Vercel (funzione Node). */
export function gestore(o: OpzioniServer): RequestListener {
  const a: Ambiente = {
    sito: o.sito, chiave: o.chiave, crm: o.crm ?? null, crmOpzioni: o.crmOpzioni ?? {}, ghl: o.ghl ?? null,
    orologio: o.adesso ?? (() => Temporal.Now.instant()), fretta: o.fretta ?? Date.now, contatori: new Contatori(), csp: CSP_BASE,
  };
  impostaAspetto({ prova: o.sito.prova, titolare: o.sito.contenuti.titolare, informativa: o.sito.contenuti.informativa, consenso: o.sito.contenuti.consenso, prenotazione: a.ghl !== null });
  return (req, res) => {
    const extra: Record<string, string> = { 'Content-Security-Policy': a.csp, ...INTESTAZIONI, ...(a.sito.ambiente === 'locale' ? {} : HSTS) };
    rispondi(a, req, res, extra).catch((e: unknown) => {
      if (e instanceof NonValido) return pagina(res, 404, paginaNonValido(), extra);
      if (e instanceof Chiuso) return pagina(res, 503, paginaChiusa(), { ...extra, 'Retry-After': '86400' });
      if (e instanceof Rifiuto) return pagina(res, e.codice, paginaErroreLead(e.titolo, e.message), { ...extra, ...e.intestazioni });
      console.error(new Date().toISOString(), req.method, 'errore', e);
      if (res.headersSent) return void res.destroy();
      return pagina(res, 500, paginaErroreLead('Qualcosa non ha funzionato', 'Non riesco a leggere o salvare. Riprova fra poco.'), extra);
    });
  };
}

/** Il server per il Mac e per le prove. */
export function creaServer(o: OpzioniServer): Server {
  return createServer(gestore(o));
}

/**
 * Il nome con cui il visitatore ha chiamato il sito. Sul Mac solo 127.0.0.1 e localhost con la porta. Online l'indirizzo non è scritto da nessuna parte:
 * si prende dalla richiesta (l'intestazione che Vercel riscrive, o Host) e basta che abbia la forma di un nome (Vercel instrada già solo i domini
 * del progetto; la forma fa sì che un nome strano non finisca mai in un controllo dell'origine).
 */
function nomeDelSito(sito: Sito, req: IncomingMessage): string {
  if (sito.ambiente === 'locale') return req.headers.host ?? '';
  const inoltrato = req.headers['x-forwarded-host'];
  const scritto = (typeof inoltrato === 'string' && inoltrato !== '' ? inoltrato.split(',')[0] ?? '' : req.headers.host ?? '').trim().toLowerCase();
  return /^[a-z0-9.-]{1,253}(?::\d{1,5})?$/.test(scritto) ? scritto : '';
}
function hostGiusto(sito: Sito, host: string, porta: number | undefined): boolean {
  if (sito.ambiente === 'locale') return host === `127.0.0.1:${porta ?? ''}` || host === `localhost:${porta ?? ''}`;
  return host !== '';
}

async function rispondi(a: Ambiente, req: IncomingMessage, res: ServerResponse, extra: Record<string, string>): Promise<void> {
  const { sito } = a;
  // Un altro sito può far puntare il suo nome al nostro indirizzo: si risponde solo ai nostri nomi.
  const host = nomeDelSito(sito, req);
  const porta = req.socket.localPort;
  if (!hostGiusto(sito, host, porta)) throw new Rifiuto(421, 'Indirizzo sbagliato', sito.ambiente === 'locale' ? `Apri http://127.0.0.1:${porta ?? ''}` : 'Questo indirizzo non è quello giusto.');
  const [via = '/', ...domanda] = (req.url ?? '/').split('?');
  const cerca = new URLSearchParams(domanda.join('?'));
  const metodo = req.method === 'HEAD' ? 'GET' : req.method;
  if (metodo !== 'GET' && metodo !== 'POST') throw new Rifiuto(405, 'Non si può fare', 'Questo indirizzo accetta solo pagine e moduli.');

  if (sito.fissi && metodo === 'GET') {
    const f = fisso(via);
    if (f) {
      res.writeHead(200, { ...INTESTAZIONI, 'Content-Security-Policy': a.csp, 'Content-Type': f.tipo, 'Cache-Control': 'no-cache' }).end(f.corpo);
      return;
    }
  }
  if (via === '/privacy' && metodo === 'GET') return pagina(res, 200, paginaPrivacy(), extra);
  // Solo due sì/no, mai valori: serve a vedere da fuori se il rilascio ha il token del calendario e l'invio al CRM.
  if (via === '/stato' && metodo === 'GET') {
    res.writeHead(200, { ...INTESTAZIONI, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      .end(JSON.stringify({ prenotazione: a.ghl !== null, crm: a.crm !== null }));
    return;
  }

  // Prima si aspetta tutto il modulo, poi si guarda chi è.
  let m = new URLSearchParams();
  if (metodo === 'POST') {
    controllaOrigine(req, host, sito);
    m = await modulo(req);
  }
  const ms = a.orologio().epochMilliseconds;
  const c: Ctx = { a, req, res, extra, ms, stato: leggiStato(a, req, ms), cambiato: false };

  if (metodo === 'GET' && via === '/grazie') return grazie(c, cerca);
  if (metodo === 'GET' && via === '/grazie.ics') return grazieIcs(c, cerca);
  if (via === '/' || via === '/r' || via === '/r/' || via === '/r/nuova' || via === '/r/inizio') return apertura(c, via, metodo, m, cerca);
  if (via.startsWith('/r/')) return lead(c, via.slice(3), metodo, m, cerca);
  throw new Rifiuto(404, 'Qui non c’è niente', 'La pagina non esiste.');
}

// ================= le pagine del lead =================

/** Dove deve andare adesso il lead: la prima domanda senza risposta, i dati o il risultato. */
function prossima(g: Radiografia): NomeDomanda | 'dati' | 'risultato' {
  return prossimaDomanda(g.risposte) ?? (finita(g) ? 'risultato' : 'dati');
}

async function apertura(c: Ctx, via: string, metodo: 'GET' | 'POST', m: URLSearchParams, cerca: URLSearchParams): Promise<void> {
  const { a } = c;
  if (metodo === 'GET') {
    // Chi ha già iniziato ritrova il suo punto (il cookie); un lead nuovo porta con sé da dove arriva, nei campi nascosti di «Inizia».
    if (c.stato === null && !datiPersonaliAccettati(a.sito)) throw new Chiuso();
    if (c.stato !== null) return pag(c, 200, paginaApertura({ base: BASE, g: c.stato.g }));
    return pag(c, 200, paginaApertura({ nascosti: campiNascosti(leggiIngresso((n) => cerca.get(n))) }));
  }
  if (via !== '/r/nuova') throw new Rifiuto(405, 'Non si può fare', 'Questo indirizzo accetta solo pagine.');
  // «Inizia la radiografia»: nasce la radiografia (id e cookie), con da dove arriva.
  if (!datiPersonaliAccettati(a.sito)) throw new Chiuso();
  limitaIp(c, 'nuova');
  limita(c, 'nuovaTutti', 'nuova:tutti');
  scrivi(c, nuovoStato(c.ms, leggiIngresso((n) => m.get(`i_${n}`))));
  return va(c, `${BASE}/tipo`);
}

async function lead(c: Ctx, cosa: string, metodo: 'GET' | 'POST', m: URLSearchParams, cerca: URLSearchParams): Promise<void> {
  const passo = passoDa(cosa);
  if (passo === null && cosa !== 'dati' && cosa !== 'risultato' && cosa !== 'prenota') throw new Rifiuto(404, 'Qui non c’è niente', 'La pagina non esiste.');
  const stato = c.stato;
  // Senza cookie (scaduto, cancellato, altro telefono) si riparte dall'inizio: le risposte stavano lì.
  if (stato === null) return va(c, `${BASE}/nuova`);
  const g = stato.g;
  const dove = prossima(g);

  if (passo !== null) {
    // Avanti della prima domanda senza risposta non si va; la 6b senza contatti si salta.
    if (!raggiungibile(passo, g.risposte)) {
      const dopo = passoVicino(passo, g.risposte, 1);
      const saltata = passo.tipo === 'domanda' && passo.nome === 'quanti' && g.risposte.contatti === 'no' && dopo !== null;
      return va(c, `${BASE}/${saltata ? indirizzo(dopo) : dove}`);
    }
    if (passo.tipo === 'ecco') {
      if (metodo !== 'GET') throw new NonValido();
      return pag(c, 200, paginaEcco(BASE, g, passo.area));
    }
    return domandaLead(c, stato, passo.nome, metodo, m, cerca);
  }

  if (cosa === 'dati') return dati(c, stato, metodo, m);
  if (metodo !== 'GET' && cosa !== 'prenota') throw new NonValido();
  if (!finita(g)) return va(c, `${BASE}/${dove}`);

  // Risultato e prenotazione: i dati devono essere partiti verso il CRM. Se prima non è andata, si ritenta qui (una volta, mai bloccare).
  if (metodo === 'GET') await riprovaInvio(c, stato);
  if (cosa === 'risultato') return pag(c, 200, paginaRisultato(BASE, g));
  // La prenotazione: il form è il suo (POST); per il resto è una pagina.
  return prenota(c, stato, metodo, m);
}

async function domandaLead(c: Ctx, stato: Stato, nome: NomeDomanda, metodo: 'GET' | 'POST', m: URLSearchParams, cerca: URLSearchParams): Promise<void> {
  const g = stato.g;
  const passo: Passo = { tipo: 'domanda', nome };
  if (metodo === 'GET') {
    // L'errore dell'ultimo modulo si legge alla prima pagina che il lead chiede dopo il rinvio, e vale solo per quella pagina.
    const errore = stato.messaggio !== null && stato.messaggio.dove === nome ? stato.messaggio : null;
    scrivi(c, { ...stato, messaggio: null, servita: { pagina: nome, ms: c.a.fretta() } }); // per il doppio tocco senza JavaScript
    if (errore) return pag(c, 200, paginaDomanda(BASE, g, nome, new URLSearchParams(errore.valori), errore.errori));
    const v = valoriDa(g.risposte);
    // «Altro» toccato è un GET (il bottone ha formmethod="get"): mostra il campo per scriverlo, e Indietro ci torna.
    if (nome === 'tipo' && cerca.get('tipo') === 'altro') v.set('tipo', 'altro');
    return pag(c, 200, paginaDomanda(BASE, g, nome, v, {}));
  }
  // Doppio tocco senza JavaScript: il modulo di una pagina servita da meno di 400 ms non si salva. Chi ha JavaScript manda js=1:
  // l'attesa la fa già la pagina, e la tastiera deve passare subito.
  if (m.get('js') !== '1' && stato.servita !== null && stato.servita.pagina === nome && Math.abs(c.a.fretta() - stato.servita.ms) < MINIMO_FRETTA_MS) return va(c, `${BASE}/${nome}`);
  // Il primo tocco su «Altro» non è un errore (da una pagina rimasta aperta prima del GET): mostra il campo per scriverlo.
  if (nome === 'tipo' && m.get('tipo') === 'altro' && !m.has('tipoAltro')) return va(c, `${BASE}/tipo?tipo=altro`);
  const letto = leggiDomanda(nome, m);
  if ('errori' in letto) {
    scrivi(c, { ...stato, messaggio: { dove: nome, valori: m.toString().slice(0, 600), errori: letto.errori } });
    return va(c, `${BASE}/${nome}`);
  }
  const risposte: Risposte = { ...g.risposte, ...letto.ok };
  // Con «No» il numero dei contatti non ha più senso: si toglie insieme.
  if (nome === 'contatti' && risposte.contatti === 'no') risposte.quanti = null;
  if (nome === 'quanti' && (risposte.contatti === null || risposte.contatti === 'no')) risposte.quanti = g.risposte.quanti;
  const nuova: Radiografia = { ...g, risposte, aggiornataMs: c.ms };
  scrivi(c, { ...stato, g: nuova, messaggio: null });
  const dopo = passoVicino(passo, risposte, 1);
  return va(c, `${BASE}/${dopo === null ? prossima(nuova) : indirizzo(dopo)}`);
}

async function dati(c: Ctx, stato: Stato, metodo: 'GET' | 'POST', m: URLSearchParams): Promise<void> {
  const { a } = c;
  const g = stato.g;
  if (g.consensoMs !== null) return va(c, `${BASE}/${prossima(g)}`);
  if (prossima(g) !== 'dati') return va(c, `${BASE}/${prossima(g)}`); // prima tutte le domande
  if (!datiPersonaliAccettati(a.sito)) throw new Chiuso();
  if (metodo === 'GET') {
    const errore = stato.messaggio !== null && stato.messaggio.dove === 'dati' ? stato.messaggio : null;
    scrivi(c, { ...stato, messaggio: null, servita: { pagina: 'dati', ms: a.fretta() } });
    const p = stato.precompilati;
    const valori = errore !== null ? new URLSearchParams(errore.valori) : new URLSearchParams(Object.entries({ nome: p?.nome ?? null, negozio: p?.negozio ?? null, citta: p?.citta ?? null }).flatMap(([k, v]) => (v === null ? [] : [[k, v] as [string, string]])));
    return pag(c, 200, paginaDati(BASE, valori, errore?.errori ?? {}, g.risposte));
  }
  if (m.get('js') !== '1' && stato.servita !== null && stato.servita.pagina === 'dati' && Math.abs(a.fretta() - stato.servita.ms) < MINIMO_FRETTA_MS) return va(c, `${BASE}/dati`);
  // Contro i robot: il campo trappola, invisibile alle persone, deve restare vuoto; 15 domande in meno di 15 secondi non le fa nessuno;
  // e c'è un tetto per connessione e uno per tutti. Non si salva niente e lo si dice.
  if ((m.get('sito_web') ?? '') !== '') {
    console.warn(new Date().toISOString(), 'dati respinti: campo trappola pieno');
    throw new Rifiuto(400, 'Non ho salvato i tuoi dati', 'Qualcosa nel modulo non torna. Ricarica la pagina e riprova: le risposte sul negozio restano.');
  }
  if (c.ms - g.creataMs < TEMPO_MINIMO_DATI_MS) {
    console.warn(new Date().toISOString(), 'dati respinti: troppo veloci');
    throw new Rifiuto(429, 'Troppo veloce', 'Aspetta qualche secondo e riprova: le risposte sul negozio restano.', { 'Retry-After': '15' });
  }
  limitaIp(c, 'dati');
  const letto = leggiDati(m);
  // Senza consenso non si salva niente di personale: si rimostra il modulo, e basta. Quello che ha scritto resta nel cookie per la pagina dopo il rinvio.
  if ('errori' in letto) {
    scrivi(c, { ...stato, messaggio: { dove: 'dati', valori: m.toString().slice(0, 600), errori: letto.errori } });
    return va(c, `${BASE}/dati`);
  }
  limita(c, 'datiTutti', 'dati:tutti');
  const d = letto.ok;
  const nuova: Radiografia = { ...g, nome: d.nome, negozio: d.negozio, citta: d.citta, telefono: d.telefono, email: d.email, consensoMs: c.ms, finitaMs: c.ms, aggiornataMs: c.ms };
  // Subito, prima di rispondere: se il CRM risponde 2xx il cookie lo ricorda (`inviata`). Se no il lead va avanti lo stesso e si ritenta dopo.
  const inviata = a.crm !== null && await inviaCrm(a.crm, nuova, a.crmOpzioni);
  scrivi(c, { ...stato, g: { ...nuova, inviata }, messaggio: null });
  return va(c, `${BASE}/risultato`);
}

/** Se i dati non sono ancora partiti verso il CRM, un tentativo (senza attesa fra due): il lead non aspetta più di pochi secondi. */
async function riprovaInvio(c: Ctx, stato: Stato): Promise<void> {
  const { a } = c;
  if (a.crm === null || stato.g.inviata) return;
  if (await inviaCrm(a.crm, stato.g, { ...a.crmOpzioni, tentativi: 1, scadenzaMs: Math.min(a.crmOpzioni.scadenzaMs ?? 4000, 4000) })) scrivi(c, { ...stato, g: { ...stato.g, inviata: true } });
}

// ---------- prenotazione: il calendario di GoHighLevel via API, senza stato sul server ----------
/** Quanti giorni di orari si mostrano. Le regole (giorni, ore, durata, preavviso) sono quelle del calendario: l'app mostra quello che dice GoHighLevel. */
const GIORNI_AVANTI = 14;
const chiaveOrario = (o: Temporal.PlainDateTime) => o.toString({ smallestUnit: 'minute' });
const oggiRoma = (c: Ctx) => c.a.orologio().toZonedDateTimeISO(ROMA).toPlainDate();
const titoloCall = (g: Radiografia) => `Call 1 · Radiografia · ${g.negozio ?? ''} · rif ${g.id.slice(0, 8)}`;
const piuDi = (e: ErroreGhl) => e.stato !== null && e.stato >= 400 && e.stato < 500 && e.stato !== 401 && e.stato !== 403 && e.stato !== 429;
/** Nel registro solo il perché (mai il token, mai dati del lead). */
const registra = (dove: string, e: unknown) => { console.warn(new Date().toISOString(), `GoHighLevel, ${dove}: ${e instanceof ErroreGhl ? e.message : 'errore interno'}`); };

/** «2026-12-22T11:00» → l'orario, se esiste e cade fra oggi e fra `GIORNI_AVANTI` giorni (ora di Roma). */
function leggiOrario(testo: string, oggi: Temporal.PlainDate): Temporal.PlainDateTime | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(testo)) return null;
  let o: Temporal.PlainDateTime;
  try {
    o = Temporal.PlainDateTime.from(testo, { overflow: 'reject' });
  } catch { // controllo:ok un orario che non esiste (30 febbraio, ora 25) è un valore storto: si butta
    return null;
  }
  const giorno = o.toPlainDate();
  return Temporal.PlainDate.compare(giorno, oggi) >= 0 && Temporal.PlainDate.compare(giorno, oggi.add({ days: GIORNI_AVANTI })) < 0 ? o : null;
}

/** L'inizio di un appuntamento come lo scrive GoHighLevel («2026-12-22T11:00:00+01:00» o «2026-12-22 11:00:00»), in ora di Roma. */
function inizioDi(testo: string | null): Temporal.PlainDateTime | null {
  if (testo === null) return null;
  try {
    return /(?:Z|[+-]\d{2}:?\d{2})$/.test(testo) ? Temporal.Instant.from(testo).toZonedDateTimeISO(ROMA).toPlainDateTime() : Temporal.PlainDateTime.from(testo.replace(' ', 'T'));
  } catch { // controllo:ok un orario che non si legge: non si usa per riconoscere l'appuntamento
    return null;
  }
}

async function prenota(c: Ctx, stato: Stato, metodo: 'GET' | 'POST', m: URLSearchParams): Promise<void> {
  const { a } = c;
  const g = stato.g;
  const ghl = a.ghl;
  if (ghl === null) return pag(c, 200, paginaPrenota(BASE, g.risposte, { configurata: false, orari: null, mio: null, messaggio: null }));
  limitaIp(c, 'prenota');
  limita(c, 'prenotaTutti', 'prenota:tutti');
  const mio = g.prenotazione === null ? null : Temporal.PlainDateTime.from(g.prenotazione.inizio);
  const lista = async (codice: number, messaggio: MessaggioPrenota | null): Promise<void> => {
    try {
      const liberi = await ghl.orariLiberi(oggiRoma(c), GIORNI_AVANTI);
      // L'orario già prenotato dal lead per GoHighLevel non è più libero: lo si rimette in lista (selezionato) per poter scegliere di restarci o cambiare.
      const orari = mio !== null && !liberi.some((o) => Temporal.PlainDateTime.compare(o, mio) === 0) && leggiOrario(chiaveOrario(mio), oggiRoma(c)) !== null
        ? [...liberi, mio].toSorted((x, y) => Temporal.PlainDateTime.compare(x, y)) : liberi;
      return pag(c, codice, paginaPrenota(BASE, g.risposte, { configurata: true, orari, mio, messaggio: orari.length === 0 && messaggio === null ? 'vuoto' : messaggio }));
    } catch (e) {
      registra('orari liberi', e);
      c.res.setHeader('Retry-After', '5');
      return pag(c, 503, paginaPrenota(BASE, g.risposte, { configurata: true, orari: null, mio, messaggio: e instanceof ErroreGhl && e.stato === 429 ? 'limite' : 'calendario' }));
    }
  };
  if (metodo === 'GET') {
    // L'errore dell'ultimo modulo (orario che manca) si legge una volta sola, alla pagina dopo il rinvio.
    const errore = stato.messaggio !== null && stato.messaggio.dove === 'prenota' ? stato.messaggio : null;
    if (errore !== null) scrivi(c, { ...stato, messaggio: null });
    return lista(200, errore !== null ? 'manca' : null);
  }

  // L'orario scelto. Lo stesso modulo inviato due volte: la seconda trova la prenotazione già nel cookie e va al ringraziamento.
  const orario = leggiOrario(m.get('orario') ?? '', oggiRoma(c));
  if (orario === null) {
    scrivi(c, { ...stato, messaggio: { dove: 'prenota', valori: '', errori: { orario: 'manca' } } });
    return va(c, `${BASE}/prenota`);
  }
  if (g.prenotazione?.inizio === chiaveOrario(orario)) return va(c, '/grazie');
  const errore = async (messaggio: MessaggioPrenota): Promise<void> => lista(messaggio === 'preso' ? 409 : 200, messaggio);
  const limite = (e: unknown) => e instanceof ErroreGhl && e.stato === 429;
  const nome = (g.nome ?? '').trim();
  const spazio = nome.indexOf(' ');
  // 1. Il contatto (upsert: stesso telefono o stessa email = lo stesso contatto, nessun doppione).
  let contattoId: string;
  try {
    contattoId = await ghl.upsertContatto({
      nome: spazio === -1 ? nome : nome.slice(0, spazio), cognome: spazio === -1 ? '' : nome.slice(spazio + 1).trim(), telefono: e164(g.telefono ?? '') ?? g.telefono ?? '',
      email: g.email ?? '', negozio: g.negozio ?? '', citta: g.citta ?? '',
    });
  } catch (e) {
    registra('contatto', e);
    return errore(limite(e) ? 'limite' : 'errore');
  }
  const titolo = titoloCall(g);
  // Un appuntamento di questa radiografia già nato (doppio invio, cookie perso): si adotta, non se ne scrive un altro.
  const nato = async (): Promise<{ id: string; inizio: Temporal.PlainDateTime | null } | null> => {
    const esistenti = await ghl.appuntamenti(contattoId);
    const e = esistenti.find((x) => x.titolo === titolo && x.stato !== 'cancelled' && x.stato !== 'canceled');
    return e === undefined ? null : { id: e.id, inizio: inizioDi(e.inizio) };
  };
  let eventoId: string;
  try {
    const gia = g.prenotazione !== null ? { id: g.prenotazione.eventoId, inizio: mio } : await nato();
    if (gia !== null && gia.inizio !== null && Temporal.PlainDateTime.compare(gia.inizio, orario) === 0) {
      eventoId = gia.id; // già prenotato proprio a questo orario
    } else {
      // 2. Gli orari del giorno, riletti adesso: se quello scelto non c'è più, qualcuno l'ha preso.
      const liberi = await ghl.orariLiberi(orario.toPlainDate(), 1);
      if (!liberi.some((o) => Temporal.PlainDateTime.compare(o, orario) === 0)) return await errore('preso');
      // 3. L'appuntamento: se il lead ne ha già uno lo si sposta; altrimenti si crea. Una creazione dall'esito incerto (scadenza, 5xx, rete)
      // non si ripete alla cieca: si ricontrolla se è nato.
      if (gia !== null) {
        eventoId = gia.id;
        await ghl.spostaAppuntamento(gia.id, orario);
      } else {
        try {
          eventoId = await ghl.creaAppuntamento(contattoId, orario, titolo);
        } catch (e) {
          if (!(e instanceof ErroreGhl) || !e.incerto) throw e;
          const dopo = await nato();
          if (dopo === null) throw e;
          eventoId = dopo.id;
        }
      }
    }
  } catch (e) {
    registra('appuntamento', e);
    if (e instanceof ErroreGhl && piuDi(e)) return errore('preso'); // 4xx: l'orario non va più: si rimostrano gli orari veri
    return errore(limite(e) ? 'limite' : 'errore');
  }
  scrivi(c, { ...stato, g: { ...g, prenotazione: { inizio: chiaveOrario(orario), eventoId, contattoId } }, messaggio: null });
  return va(c, '/grazie');
}

const a_ghl = (c: Ctx) => c.a.ghl !== null;
// ---------- ringraziamento: la nostra pagina, con l'orario certo se c'è la prenotazione nel cookie ----------
function grazie(c: Ctx, cerca: URLSearchParams): void {
  const g = c.stato?.g ?? null;
  const prenotata = g?.prenotazione ?? null;
  // L'orario lo sa il cookie (la prenotazione l'ha fatta l'app); senza cookie, ?inizio= (ben formato e plausibile) come ripiego.
  const inizio = prenotata !== null ? Temporal.PlainDateTime.from(prenotata.inizio) : leggiInizio(cerca.get('inizio'), c.a.orologio());
  return pag(c, 200, paginaGrazie({ base: BASE, inizio, g: g !== null && finita(g) ? g : null, cambia: prenotata !== null && a_ghl(c) }));
}

function grazieIcs(c: Ctx, cerca: URLSearchParams): void {
  const inizio = leggiInizio(cerca.get('inizio'), c.a.orologio());
  if (inizio === null) return va(c, '/grazie');
  c.res.writeHead(200, {
    ...c.extra, 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="call-abbigliamento-vincente.ics"', 'Cache-Control': 'no-store',
  }).end(eventoIcs(inizio, c.a.orologio()));
}

// ---------- bordi HTTP ----------
function limitaIp(c: Ctx, cosa: 'nuova' | 'dati' | 'prenota'): void {
  const ip = ipDi(c.req, c.a.sito);
  if (ip === null) return;
  if (!c.a.contatori.dentro(`${cosa}:${ip}`, cosa === 'nuova' ? LIMITI.nuovaIp : cosa === 'dati' ? LIMITI.datiIp : LIMITI.prenotaIp, c.ms)) {
    console.warn(new Date().toISOString(), `limite di frequenza superato: ${cosa}, una connessione`);
    throw TROPPE();
  }
}
function limita(c: Ctx, limite: 'nuovaTutti' | 'datiTutti' | 'prenotaTutti', chiave: string): void {
  if (!c.a.contatori.dentro(chiave, LIMITI[limite], c.ms)) {
    console.warn(new Date().toISOString(), `limite di frequenza superato: ${chiave}`);
    throw TROPPE();
  }
}

function pagina(res: ServerResponse, codice: number, corpo: Html, extra: Record<string, string>, cookie: string | null = null): void {
  if (cookie !== null) res.setHeader('Set-Cookie', cookie);
  res.writeHead(codice, { ...extra, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(corpo.testo);
}
const pag = (c: Ctx, codice: number, corpo: Html) => { pagina(c.res, codice, corpo, c.extra, intestazioneCookie(c)); };

function va(c: Ctx, dove: string): void {
  const cookie = intestazioneCookie(c);
  if (cookie !== null) c.res.setHeader('Set-Cookie', cookie);
  c.res.writeHead(303, { ...c.extra, Location: dove, 'Cache-Control': 'no-store' }).end();
}

function controllaOrigine(req: IncomingMessage, host: string, sito: Sito): void {
  const sitoRichiesta = req.headers['sec-fetch-site'];
  const schema = sito.ambiente === 'locale' ? 'http' : 'https';
  const nostro = sitoRichiesta === undefined ? req.headers.origin === `${schema}://${host}` : sitoRichiesta === 'same-origin';
  if (!nostro) throw new Rifiuto(403, 'Richiesta respinta', 'Arriva da un altro sito. Non è stato salvato nulla.');
}

/**
 * Il modulo di una richiesta POST, al massimo 10 KB. Si legge dallo stream; se Vercel l'ha già letto (con le sue funzioni di aiuto) sta in `req.body`
 * come testo, Buffer o oggetto: l'app funziona in tutti e due i casi.
 */
async function modulo(req: IncomingMessage): Promise<URLSearchParams> {
  if (!/^application\/x-www-form-urlencoded\b/i.test(req.headers['content-type'] ?? '')) throw new Rifiuto(415, 'Modulo non valido', 'Non è stato salvato nulla.');
  const letto: unknown = Reflect.get(req, 'body');
  if (letto === undefined || letto === null) return new URLSearchParams((await leggiCorpo(req)).toString('utf8'));
  const TROPPO = new Rifiuto(413, 'Troppo testo', 'Accorcia quello che hai scritto. Non è stato salvato nulla.');
  if (typeof letto === 'string' || Buffer.isBuffer(letto)) {
    if (Buffer.byteLength(letto) > MASSIMO_BYTE) throw TROPPO;
    return new URLSearchParams(letto.toString('utf8'));
  }
  if (typeof letto === 'object' && !Array.isArray(letto)) {
    const p = new URLSearchParams();
    let byte = 0;
    for (const [k, v] of Object.entries(letto)) {
      for (const x of Array.isArray(v) ? v : [v]) {
        if (typeof x !== 'string') continue;
        byte += Buffer.byteLength(k) + Buffer.byteLength(x);
        if (byte > MASSIMO_BYTE) throw TROPPO;
        p.append(k, x);
      }
    }
    return p;
  }
  throw new Rifiuto(415, 'Modulo non valido', 'Non è stato salvato nulla.');
}

/** Il corpo di una richiesta letto dallo stream, al massimo 10 KB. */
async function leggiCorpo(req: IncomingMessage): Promise<Buffer> {
  const pezzi: Buffer[] = [];
  let byte = 0;
  for await (const p of req as AsyncIterable<Buffer>) {
    byte += p.length;
    if (byte <= MASSIMO_BYTE) pezzi.push(p); // il resto si legge e si butta: interrompendo, chi scrive non vedrebbe la risposta
  }
  if (byte > MASSIMO_BYTE) throw new Rifiuto(413, 'Troppo testo', 'Accorcia quello che hai scritto. Non è stato salvato nulla.');
  return Buffer.concat(pezzi);
}
