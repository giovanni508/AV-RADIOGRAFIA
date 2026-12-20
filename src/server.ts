import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type RequestListener, type Server, type ServerResponse } from 'node:http';
import { extname } from 'node:path';
import { chiE, DURATA_MS, entra, esci, type Persona } from './accesso.ts';
import { campiNascosti, daCampiNascosti, leggiAttribuzione, provenienzaDa, salvaAttribuzione, segnaPasso } from './attribuzione.ts';
import { eventoIcs } from './calendario.ts';
import { datiPersonaliAccettati, type Sito } from './config.ts';
import { esegui, riga, testo, type Db, type Pool } from './database.ts';
import {
  indirizzo, leggiDati, leggiDomanda, leggiLead, passoDa, passoVicino, prossimaDomanda, raggiungibile, valoriDa, type Errori, type NomeDomanda, type Passo,
} from './domande.ts';
import type { Html } from './html.ts';
import { tuttiGliInvii, inviiDi, type Coda } from './invii.ts';
import { accodaCrm, haContatto, type EventoCrm, type WebhookCrm } from './webhook.ts';
import {
  paginaApertura, paginaChiusa, paginaDati, paginaDomanda, paginaEcco, paginaErroreLead, paginaNonValido, paginaPrenota, paginaPrenotata, paginaPrivacy,
  paginaRisultato, type MessaggioPrenota,
} from './pagine-lead.ts';
import { paginaElenco, paginaEntra, paginaErroreRegia, paginaLinkCreato, paginaNuovo, paginaScheda } from './pagine-regia.ts';
import { impostaAspetto } from './pezzi.ts';
import {
  apriDaGhl, creaLink, finita, GETTONE, nuovaDaGettone, nuovoGettone, perGettone, prenota, presi, salvaDati, salvaDomanda, segnaAperta, tutte, una,
  type Radiografia,
} from './radiografie.ts';
import { chiaveOrario, leggiOrario, leggiOrarioLibero, orari } from './regole.ts';

const COOKIE = 'rg_sessione';
const MASSIMO_BYTE = 10_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const INTESTAZIONI = {
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; media-src 'self'; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer', // l'indirizzo del lead contiene il suo gettone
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
/** Gettone sbagliato, scaduto o inventato: sempre la stessa risposta, che non dice se è esistito. */
class NonValido extends Error {}
/** Online senza informativa vera: niente dati personali (pagina esplicita, 503). */
class Chiuso extends Error {}

/**
 * Messaggi una tantum per il Post/Redirect/Get (collaudo del 10/12/2026): un modulo con un errore risponde con un rinvio 303 alla stessa
 * domanda; l'errore e quello che era scritto restano qui, legati al lead (o alla sessione della Regia), e si leggono una volta sola.
 * Online (11/12/2026) stanno nella tabella «messaggi», non in memoria: la pagina dopo il rinvio può arrivare a un'altra istanza.
 * Durano al massimo 10 minuti; gli scaduti si buttano a ogni scrittura e lettura. Uno solo per lead o per sessione (chiave primaria).
 */
export class UnaVolta {
  static readonly DURATA_MS = 10 * 60_000;
  readonly #db: Db;
  constructor(db: Db) {
    this.#db = db;
  }
  /** Quanti ce ne sono adesso (per le prove). */
  async quanti(): Promise<number> {
    return Number((await riga(this.#db, 'select count(*) as n from messaggi'))?.['n']);
  }
  async metti(chi: string, dove: string, valori: URLSearchParams, errori: Errori, adessoMs: number): Promise<void> {
    await esegui(this.#db, `with via as (delete from messaggi where scade_ms < $5)
      insert into messaggi (chi, dove, valori, errori, scade_ms) values ($1, $2, $3, $4::text::jsonb, $6)
      on conflict (chi) do update set dove = excluded.dove, valori = excluded.valori, errori = excluded.errori, scade_ms = excluded.scade_ms`,
    [chi, dove, valori.toString(), JSON.stringify(errori), adessoMs, adessoMs + UnaVolta.DURATA_MS]);
  }
  /** Lo legge e lo toglie, qualunque pagina chieda: vale solo se è per `dove` e non è scaduto. */
  async prendi(chi: string, dove: string, adessoMs: number): Promise<{ valori: URLSearchParams; errori: Errori } | null> {
    await esegui(this.#db, 'delete from messaggi where scade_ms < $1', [adessoMs]);
    const m = await riga(this.#db, 'delete from messaggi where chi = $1 returning dove, valori, errori, scade_ms', [chi]);
    if (m === undefined || testo(m, 'dove') !== dove || Number(m['scade_ms']) < adessoMs) return null;
    const e = m['errori'];
    const errori: Errori = {};
    if (typeof e === 'object' && e !== null) for (const [k, v] of Object.entries(e)) if (typeof v === 'string') errori[k] = v;
    return { valori: new URLSearchParams(testo(m, 'valori')), errori };
  }
}

/**
 * Difesa sul server contro il doppio tocco (collaudo del 10/12/2026), per chi non ha JavaScript o ce l'ha lento: una risposta che arriva
 * meno di 400 ms dopo che il server ha servito quella stessa pagina a quel lead non si salva, e si torna con un 303 alla stessa pagina.
 * Conta l'orologio vero della macchina (non quello dell'app, che nelle prove è fermo). Online (11/12/2026) le pagine servite stanno
 * nella tabella «pagine_servite», così vale anche se il modulo arriva a un'altra istanza; le righe durano 10 secondi.
 */
export class Fretta {
  static readonly MINIMO_MS = 400;
  static readonly DURATA_MS = 10_000;
  readonly #ora: () => number;
  constructor(ora: () => number = Date.now) {
    this.#ora = ora;
  }
  async quante(db: Db): Promise<number> {
    return Number((await riga(db, 'select count(*) as n from pagine_servite'))?.['n']);
  }
  /** La pagina col modulo è appena partita verso il lead. */
  async servita(db: Db, chiave: string): Promise<void> {
    const ora = this.#ora();
    await esegui(db, `with via as (delete from pagine_servite where servita_ms < $3)
      insert into pagine_servite (chiave, servita_ms) values ($1, $2) on conflict (chiave) do update set servita_ms = excluded.servita_ms`,
    [chiave, ora, ora - Fretta.DURATA_MS]);
  }
  /** Il modulo di quella pagina arriva troppo presto per essere un tocco voluto. */
  async troppoPresto(db: Db, chiave: string): Promise<boolean> {
    const r = await riga(db, 'select servita_ms from pagine_servite where chiave = $1', [chiave]);
    // Due istanze possono avere orologi un po' diversi: conta la distanza, in tutte e due le direzioni.
    return r !== undefined && Math.abs(this.#ora() - Number(r['servita_ms'])) < Fretta.MINIMO_MS;
  }
}

// ---------- limiti di frequenza (11/12/2026): nel database, perché online le istanze sono più d'una ----------
/** Quanti, in quale finestra. Per indirizzo IP i tetti sono larghi: sui telefoni molti utenti escono dallo stesso IP (CGNAT). */
export const LIMITI = {
  nuovaIp: { massimo: 30, finestraMs: 3_600_000 },
  nuovaTutti: { massimo: 1000, finestraMs: 3_600_000 },
  datiIp: { massimo: 10, finestraMs: 3_600_000 },
  datiTutti: { massimo: 200, finestraMs: 3_600_000 },
  webhookTutti: { massimo: 600, finestraMs: 3_600_000 },
} as const;
/** Nessun umano risponde a 15 domande in meno di così: i dati di /r/nuova arrivati prima sono di un robot. */
export const TEMPO_MINIMO_DATI_MS = 15_000;

const chiaviIp = new WeakMap<Db, Promise<string>>();
/** Impronta dell'IP con la chiave casuale del database (HMAC): nel database non resta mai l'indirizzo in chiaro. */
async function improntaIp(db: Db, ip: string): Promise<string> {
  let chiave = chiaviIp.get(db);
  if (!chiave) {
    chiave = riga(db, "select valore from impostazioni where nome = 'chiave_ip'").then((r) => testo(r, 'valore'));
    chiaviIp.set(db, chiave);
    // Un guasto passeggero non resta in memoria: la richiesta dopo rilegge la chiave.
    chiave.catch(() => { chiaviIp.delete(db); });
  }
  return createHmac('sha256', await chiave).update(ip).digest('base64url').slice(0, 22);
}

/** Conta un passaggio; false se il tetto della finestra è già superato. Finestre fisse, una riga per finestra. */
async function dentroIlLimite(db: Db, chiave: string, l: { massimo: number; finestraMs: number }, adessoMs: number): Promise<boolean> {
  const finestra = adessoMs - (adessoMs % l.finestraMs);
  const r = await riga(db, `with via as (delete from limiti where scade_ms < $4)
    insert into limiti (chiave, finestra_ms, quanti, scade_ms) values ($1, $2, 1, $3)
    on conflict (chiave, finestra_ms) do update set quanti = limiti.quanti + 1 returning quanti`, [chiave, finestra, finestra + l.finestraMs, adessoMs]);
  return Number(r?.['quanti']) <= l.massimo;
}

const TROPPE = () => new Rifiuto(429, 'Troppe richieste', 'Da questa connessione sono arrivate troppe radiografie in poco tempo. Riprova fra un’ora. Quello che avevi già salvato resta.', { 'Retry-After': '3600' });

/**
 * Il tetto per connessione. Si conta per primo: una connessione che lo supera non arriva al tetto per tutti, così un solo IP
 * non può chiudere Radiografia agli altri (revisione del 14/12/2026).
 */
async function limitaIp(db: Db, sito: Sito, req: IncomingMessage, cosa: 'nuova' | 'dati', adessoMs: number): Promise<void> {
  const ip = ipDi(req, sito);
  if (ip === null) return;
  if (!await dentroIlLimite(db, `${cosa}:${await improntaIp(db, ip)}`, cosa === 'nuova' ? LIMITI.nuovaIp : LIMITI.datiIp, adessoMs)) {
    console.warn(new Date().toISOString(), `limite di frequenza superato: ${cosa}, una connessione`);
    throw TROPPE();
  }
}

/** Il tetto per tutti: si conta solo quello che sta per essere salvato davvero (gettone giusto, dati senza errori). */
async function limitaTutti(db: Db, cosa: 'nuova' | 'dati', adessoMs: number): Promise<void> {
  if (!await dentroIlLimite(db, `${cosa}:tutti`, cosa === 'nuova' ? LIMITI.nuovaTutti : LIMITI.datiTutti, adessoMs)) {
    console.warn(new Date().toISOString(), `limite di frequenza superato: ${cosa}, tutti`);
    throw TROPPE();
  }
}

function ipDi(req: IncomingMessage, sito: Sito): string | null {
  if (sito.ip === 'socket') return req.socket.remoteAddress ?? null;
  // Su Vercel x-real-ip e x-forwarded-for li scrive la piattaforma (non arrivano dal visitatore).
  const reale = req.headers['x-real-ip'];
  if (typeof reale === 'string' && reale !== '') return reale;
  const inoltro = req.headers['x-forwarded-for'];
  return typeof inoltro === 'string' && inoltro !== '' ? (inoltro.split(',')[0] ?? '').trim() : null;
}

// I file pubblici, solo sul Mac: si leggono tutti alla prima richiesta e dall'indirizzo non si arriva mai al disco.
// Online li serve la rete di Vercel, con le intestazioni di vercel.json.
const TIPI: Record<string, string> = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8' };
let fissi: Map<string, { tipo: string; corpo: Buffer }> | null = null;
function fisso(via: string): { tipo: string; corpo: Buffer } | undefined {
  if (fissi === null) {
    const cartella = new URL('../pubblico/', import.meta.url);
    fissi = new Map(readdirSync(cartella, { recursive: true, encoding: 'utf8' }).flatMap((f) => {
      const tipo = TIPI[extname(f)];
      return tipo ? [[`/${f}`, { tipo, corpo: readFileSync(new URL(f, cartella)) }]] : [];
    }));
  }
  return fissi.get(via);
}

export interface OpzioniServer {
  sito: Sito;
  adesso?: () => Temporal.Instant;
  fretta?: Fretta;
  /** GoHighLevel acceso (10/12/2026). Senza, orari inventati, nessuna scrittura sul CRM, nessun webhook. */
  coda?: Coda | null;
  /** Il webhook verso il CRM (CRM_WEBHOOK_URL). Senza, nessun dato parte verso il CRM. */
  crm?: WebhookCrm | null;
}

interface Ambiente {
  db: Pool;
  sito: Sito;
  orologio: () => Temporal.Instant;
  messaggi: UnaVolta;
  fretta: Fretta;
  coda: Coda | null;
  crm: WebhookCrm | null;
}

/** Il gestore delle richieste, uguale sul Mac (dentro un http.Server) e su Vercel (funzione Node). */
export function gestore(db: Pool, o: OpzioniServer): RequestListener {
  const a: Ambiente = {
    db, sito: o.sito, orologio: o.adesso ?? (() => Temporal.Now.instant()), messaggi: new UnaVolta(db), fretta: o.fretta ?? new Fretta(), coda: o.coda ?? null, crm: o.crm ?? null,
  };
  impostaAspetto({ prova: o.sito.prova, titolare: o.sito.contenuti.titolare, informativa: o.sito.contenuti.informativa, consenso: o.sito.contenuti.consenso });
  return (req, res) => {
    const regia = (req.url ?? '').startsWith('/regia');
    const extra = a.sito.ambiente === 'locale' ? {} : HSTS;
    rispondi(a, req, res).catch((e: unknown) => {
      if (e instanceof RifiutoWebhook) return json(res, e.codice, { errore: e.message }, extra);
      if (e instanceof NonValido) return pagina(res, 404, paginaNonValido(), extra);
      if (e instanceof Chiuso) return pagina(res, 503, paginaChiusa(), { ...extra, 'Retry-After': '86400' });
      if (e instanceof Rifiuto) return pagina(res, e.codice, regia ? paginaErroreRegia(e.titolo, e.message) : paginaErroreLead(e.titolo, e.message), { ...extra, ...e.intestazioni });
      console.error(new Date().toISOString(), req.method, 'errore', e);
      if (res.headersSent) return void res.destroy();
      const testo = 'Non riesco a leggere o salvare. Riprova fra poco: quello che avevi già salvato resta.';
      return pagina(res, 500, regia ? paginaErroreRegia('Qualcosa non ha funzionato', testo) : paginaErroreLead('Qualcosa non ha funzionato', testo), extra);
    });
  };
}

/** Il server per il Mac e per le prove. */
export function creaServer(db: Pool, o: OpzioniServer): Server {
  return createServer(gestore(db, o));
}

/** Gli Host a cui si risponde: sul Mac 127.0.0.1 e localhost con la porta, online quelli della configurazione. */
function hostGiusto(sito: Sito, host: string, porta: number | undefined): boolean {
  if (sito.host === null) return host === `127.0.0.1:${porta ?? ''}` || host === `localhost:${porta ?? ''}`;
  return sito.host.includes(host);
}

async function rispondi(a: Ambiente, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const { sito } = a;
  // Un altro sito può far puntare il suo nome al nostro indirizzo: si risponde solo ai nostri nomi.
  const host = req.headers.host ?? '';
  const porta = req.socket.localPort;
  // Il cron di Vercel chiama l'indirizzo *.vercel.app del rilascio di produzione, non il dominio: passa prima del controllo dell'Host,
  // e ha il suo (CRON_SECRET, a tempo costante). Sul Mac risponde 404.
  if ((req.url ?? '').split('?')[0] === CRON) return cron(a, req, res);
  if (!hostGiusto(sito, host, porta)) throw new Rifiuto(421, 'Indirizzo sbagliato', sito.indirizzo === null ? `Apri http://127.0.0.1:${porta ?? ''}` : `Apri ${sito.indirizzo}`);
  const extra = sito.ambiente === 'locale' ? {} : HSTS;
  const [via = '/', ...domanda] = (req.url ?? '/').split('?');
  const cerca = new URLSearchParams(domanda.join('?')); // l'unico usato: «?tipo=altro» sulla prima domanda
  const metodo = req.method === 'HEAD' ? 'GET' : req.method;
  if (metodo !== 'GET' && metodo !== 'POST') throw new Rifiuto(405, 'Non si può fare', 'Questo indirizzo accetta solo pagine e moduli.');

  if (sito.fissi && metodo === 'GET') {
    const f = fisso(via);
    if (f) {
      res.writeHead(200, { ...INTESTAZIONI, 'Content-Type': f.tipo, 'Cache-Control': 'no-cache' }).end(f.corpo);
      return;
    }
  }

  // Il webhook dell'automazione di GoHighLevel: non è un modulo di una nostra pagina, ha il suo controllo (il segreto condiviso).
  if (via === WEBHOOK) return webhook(a, req, res);
  if (via === '/privacy' && metodo === 'GET') return pagina(res, 200, paginaPrivacy(), extra);

  // Prima si aspetta tutto il modulo, poi si guarda chi è: da lì alla scrittura non ci sono attese.
  let m = new URLSearchParams();
  if (metodo === 'POST') {
    controllaOrigine(req, host, sito);
    m = await modulo(req);
  }
  const adesso = a.orologio();
  // Il link del lead non si costruisce dall'intestazione Host.
  const base = sito.indirizzo ?? `http://127.0.0.1:${porta ?? ''}`;

  if (via === '/') return vai(res, sito.regia ? '/regia' : '/privacy', undefined, extra);
  if (via === '/regia' || via.startsWith('/regia/')) {
    // Online la Regia non risponde: il suo accesso col codice vale solo sul Mac (SPEC, fetta online).
    if (!sito.regia) throw new Rifiuto(404, 'Qui non c’è niente', 'La pagina non esiste.');
    return regia(a, adesso, req, res, via, metodo, m, base);
  }
  if (via.startsWith('/r/')) return lead(a, adesso, req, res, via, metodo, m, cerca, extra);
  throw new Rifiuto(404, 'Qui non c’è niente', 'La pagina non esiste.');
}

// ================= pagine del lead: si entra solo col gettone =================

/** Dove deve andare adesso il lead: la prima domanda senza risposta, i dati (solo /r/nuova) o il risultato. */
function prossima(g: Radiografia): NomeDomanda | 'dati' | 'risultato' {
  return prossimaDomanda(g.risposte) ?? (finita(g) ? 'risultato' : 'dati');
}

const FISSE = new Set(['', 'inizio', 'dati', 'risultato', 'prenota', 'prenotata', 'call.ics']);
/** I robot che scaricano l'anteprima di un link mandato in chat o pubblicato (nome nell'intestazione User-Agent). */
export const ANTEPRIMA = /WhatsApp|facebookexternalhit|Facebot|meta-externalagent|TelegramBot|Twitterbot|Slackbot|LinkedInBot|Discordbot|SkypeUriPreview|Applebot|Googlebot|bingbot|Pinterest|redditbot|Iframely|Embedly|vkShare|Viber|Snapchat/i;

async function lead(
  a: Ambiente, adesso: Temporal.Instant, req: IncomingMessage, res: ServerResponse, via: string, metodo: 'GET' | 'POST', m: URLSearchParams,
  cerca: URLSearchParams, extra: Record<string, string>,
): Promise<void> {
  const { db, sito, messaggi, fretta, coda } = a;
  const ms = adesso.epochMilliseconds;
  const pag = (codice: number, corpo: Html) => { pagina(res, codice, corpo, extra); };
  const va = (dove: string) => { vai(res, dove, undefined, extra); };
  if (via === '/r/nuova') {
    // Online, senza informativa e titolare veri, /r/nuova non apre: alla fine chiederebbe dati personali.
    if (!datiPersonaliAccettati(sito)) throw new Chiuso();
    // Da quale inserzione arriva: utm dell'indirizzo e sito di provenienza, portati nei campi nascosti del modulo «Inizia»
    // (la radiografia nasce alla richiesta dopo, magari su un'altra istanza).
    if (metodo === 'GET') {
      const a = leggiAttribuzione((n) => cerca.get(n), provenienzaDa(req.headers.referer, req.headers.host ?? ''), ms);
      return pag(200, paginaApertura({ nuovo: nuovoGettone(), nascosti: campiNascosti(a) }));
    }
    if (!GETTONE.test(m.get('gettone') ?? '')) throw new NonValido(); // un gettone storto non conta nemmeno nei tetti
    await limitaIp(db, sito, req, 'nuova', ms);
    await limitaTutti(db, 'nuova', ms);
    const g = await nuovaDaGettone(db, m.get('gettone') ?? '', ms);
    if (!g) throw new NonValido();
    await salvaAttribuzione(db, g.id, daCampiNascosti(m, ms));
    return va(`/r/${m.get('gettone') ?? ''}/tipo`);
  }

  const [, gettone = '', cosa = '', ...altro] = via.slice(1).split('/');
  const vecchio = /^[0-8]$/.test(cosa); // gli indirizzi della v1 (/r/<gettone>/3): si riparte da dove si era
  if (altro.length > 0 || !(FISSE.has(cosa) || vecchio || passoDa(cosa) !== null)) throw new NonValido();
  const g = await perGettone(db, gettone, ms);
  if (!g) throw new NonValido();
  const base = `/r/${gettone}`;
  const dove = prossima(g);
  // Un'anteprima del link (WhatsApp, Telegram, Facebook… la scaricano da soli appena arriva il messaggio) o una richiesta HEAD
  // non è il lead che apre: non si segna né l'apertura, né l'attribuzione, né i passi del funnel (revisione del 14/12/2026).
  const persona = req.method !== 'HEAD' && !ANTEPRIMA.test(req.headers['user-agent'] ?? '');
  if (persona) await segnaAperta(db, g, ms); // chi risponde ha aperto il link, anche se arriva diritto al modulo
  if (vecchio) return va(base);
  // Link personale aperto da un'inserzione o da un messaggio con gli utm: la prima attribuzione resta.
  if (metodo === 'GET' && persona) await salvaAttribuzione(db, g.id, leggiAttribuzione((n) => cerca.get(n), provenienzaDa(req.headers.referer, req.headers.host ?? ''), ms));
  // Il funnel: ogni pagina servita al lead segna la sua prima visita (tabella «passi»).
  const visto = async (nome: string) => { if (persona) await segnaPasso(db, g.id, nome, ms); };
  // L'errore dell'ultimo modulo si legge alla prima pagina che il lead chiede dopo il rinvio, e vale solo per quella pagina.
  const chi = `lead:${g.id}`;
  const errore = metodo === 'GET' ? await messaggi.prendi(chi, cosa, ms) : null;
  // Doppio tocco senza JavaScript: il modulo di una pagina servita da meno di 400 ms non si salva (classe Fretta).
  // I moduli mandati da una pagina col JavaScript hanno js=1: lì l'attesa la fa la pagina, e la tastiera deve passare subito.
  // Chi toglie il campo si fa solo frenare; chi lo aggiunge a mano non ottiene niente che non potesse già fare.
  const questaPagina = `${g.id}:${cosa}`;
  if (metodo === 'POST' && m.get('js') !== '1' && await fretta.troppoPresto(db, questaPagina)) return va(`${base}/${cosa}`);

  if (cosa === '' && metodo === 'GET') {
    if (dove === 'tipo') {
      await visto('apertura');
      return pag(200, paginaApertura({ base, g }));
    }
    // Se l'ultima area finita ha la sua «Ecco cosa vedo» subito prima, si riapre lì: gli spunti non si saltano.
    const prima: Passo | null = dove === 'risultato' ? null
      : dove === 'dati' ? { tipo: 'ecco', area: 'numeri' } : passoVicino({ tipo: 'domanda', nome: dove }, g.risposte, -1);
    return va(`${base}/${prima?.tipo === 'ecco' ? indirizzo(prima) : dove}`);
  }
  if (cosa === 'inizio' && metodo === 'GET') {
    await visto('apertura');
    return pag(200, paginaApertura({ base, g }));
  }

  const passo = passoDa(cosa);
  if (passo !== null) {
    // Avanti della prima domanda senza risposta non si va; la 6b senza contatti si salta.
    if (!raggiungibile(passo, g.risposte)) {
      const dopo = passoVicino(passo, g.risposte, 1);
      const saltata = passo.tipo === 'domanda' && passo.nome === 'quanti' && g.risposte.contatti === 'no' && dopo !== null;
      return va(`${base}/${saltata ? indirizzo(dopo) : dove}`);
    }
    if (passo.tipo === 'ecco') {
      if (metodo === 'GET') {
        await visto(cosa);
        return pag(200, paginaEcco(base, g, passo.area));
      }
      throw new NonValido();
    }
    const nome = passo.nome;
    if (metodo === 'GET') {
      await fretta.servita(db, questaPagina);
      await visto(nome);
      if (errore) return pag(200, paginaDomanda(base, g, nome, errore.valori, errore.errori));
      const v = valoriDa(g.risposte);
      // «Altro» toccato è un GET (il bottone ha formmethod="get"): mostra il campo per scriverlo, e Indietro ci torna.
      if (nome === 'tipo' && cerca.get('tipo') === 'altro') v.set('tipo', 'altro');
      return pag(200, paginaDomanda(base, g, nome, v, {}));
    }
    // Il primo tocco su «Altro» non è un errore (da una pagina rimasta aperta prima del GET): mostra il campo per scriverlo.
    if (nome === 'tipo' && m.get('tipo') === 'altro' && !m.has('tipoAltro')) return va(`${base}/tipo?tipo=altro`);
    const letto = leggiDomanda(nome, m);
    if ('errori' in letto) {
      await messaggi.metti(chi, nome, m, letto.errori, ms);
      return va(`${base}/${nome}`);
    }
    const salvata = await salvaDomanda(db, g, nome, letto.ok, ms);
    const dopo = passoVicino(passo, salvata.risposte, 1);
    return va(`${base}/${dopo === null ? prossima(salvata) : indirizzo(dopo)}`);
  }

  if (cosa === 'dati') {
    if (g.origine !== 'nuova' || g.consensoMs !== null) return va(`${base}/${dove}`);
    if (dove !== 'dati') return va(`${base}/${dove}`); // prima tutte le domande
    if (!datiPersonaliAccettati(sito)) throw new Chiuso();
    if (metodo === 'GET') {
      await fretta.servita(db, questaPagina);
      await visto('dati');
      return pag(200, paginaDati(base, errore?.valori ?? new URLSearchParams(), errore?.errori ?? {}));
    }
    // Contro i robot (11/12/2026): il campo trappola, invisibile alle persone, deve restare vuoto; 15 domande in meno di 15 secondi
    // non le fa nessuno; e c'è un tetto per connessione e uno per tutti. Non si salva niente e lo si dice.
    if ((m.get('sito_web') ?? '') !== '') {
      console.warn(new Date().toISOString(), 'dati di /r/nuova respinti: campo trappola pieno');
      throw new Rifiuto(400, 'Non ho salvato i tuoi dati', 'Qualcosa nel modulo non torna. Ricarica la pagina e riprova: le risposte sul negozio restano.');
    }
    if (ms - g.creataMs < TEMPO_MINIMO_DATI_MS) {
      console.warn(new Date().toISOString(), 'dati di /r/nuova respinti: troppo veloci');
      throw new Rifiuto(429, 'Troppo veloce', 'Aspetta qualche secondo e riprova: le risposte sul negozio restano.', { 'Retry-After': '15' });
    }
    await limitaIp(db, sito, req, 'dati', ms);
    const letto = leggiDati(m);
    // Senza consenso non si salva niente di personale nel database: si rimostra il modulo, e basta.
    // Quello che ha scritto resta nella tabella dei messaggi per la pagina dopo il rinvio (al massimo 10 minuti), come faceva la risposta di prima.
    if ('errori' in letto) {
      await messaggi.metti(chi, 'dati', m, letto.errori, ms);
      return va(`${base}/dati`);
    }
    await limitaTutti(db, 'dati', ms);
    // Col consenso, e con GoHighLevel acceso, parte l'invio del contatto (nella stessa transazione dei dati).
    await salvaDati(db, g, letto.ok, ms, coda ? { link: linkLead(coda, gettone) } : null);
    coda?.sveglia();
    return va(`${base}/risultato`);
  }

  // «Aggiungi al calendario» (pagina di ringraziamento): il file .ics della call prenotata, solo per chi ha il suo link.
  if (cosa === 'call.ics' && metodo === 'GET') {
    const p = g.prenotazione;
    if (!p) return va(`${base}/prenota`);
    res.writeHead(200, {
      ...INTESTAZIONI, ...extra, 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="call-abbigliamento-vincente.ics"', 'Cache-Control': 'no-store',
    }).end(eventoIcs(g.id, p.inizio, adesso));
    return;
  }

  if (cosa === 'risultato' || cosa === 'prenota' || cosa === 'prenotata') {
    if (dove !== 'risultato') return va(`${base}/${dove}`);
    if (metodo === 'GET') await visto(cosa);
    if (cosa === 'risultato' && metodo === 'GET') {
      await versoCrm(a, g, gettone, 'radiografia_completata', ms);
      return pag(200, paginaRisultato(base, g));
    }
    if (cosa === 'prenotata' && metodo === 'GET') {
      const p = g.prenotazione;
      return p ? pag(200, paginaPrenotata(base, { ...g, prenotazione: p })) : va(`${base}/prenota`);
    }
    if (cosa === 'prenota' && coda) return prenotaGhl(a, coda, adesso, res, gettone, g, metodo, m, errore?.errori['orario'] ?? null, extra);
    if (cosa === 'prenota') {
      if (metodo === 'GET') {
        await fretta.servita(db, questaPagina);
        const detto = errore?.errori['orario'];
        return paginaOrari(db, adesso, res, gettone, g, 200, detto === 'manca' || detto === 'scaduto' ? detto : null, extra);
      }
      const scritto = m.get('orario');
      const orario = scritto === null || scritto === '' ? null : leggiOrario(scritto, adesso);
      if (!orario) {
        await messaggi.metti(chi, 'prenota', new URLSearchParams(), { orario: scritto === null || scritto === '' ? 'manca' : 'scaduto' }, ms);
        return va(`${base}/prenota`);
      }
      // L'orario preso da un altro resta una risposta vera, 409, con gli orari rimasti.
      if (await prenota(db, g, orario, ms) === 'preso') return paginaOrari(db, adesso, res, gettone, g, 409, 'preso', extra);
      await versoCrm(a, g, gettone, 'call_prenotata', ms);
      return va(`${base}/prenotata`);
    }
  }
  throw new NonValido();
}

async function paginaOrari(db: Db, adesso: Temporal.Instant, res: ServerResponse, gettone: string, g: Radiografia, codice: number, messaggio: MessaggioPrenota, extra: Record<string, string>): Promise<void> {
  const base = `/r/${gettone}`;
  // Riletta dopo un eventuale «preso»: la lista mostra lo stato di adesso.
  const aggiornata = await perGettone(db, gettone, adesso.epochMilliseconds) ?? g;
  const occupati = await presi(db);
  const mio = aggiornata.prenotazione ? chiaveOrario(aggiornata.prenotazione.inizio) : null;
  const liberi = orari(adesso).filter((o) => !occupati.has(chiaveOrario(o)) || chiaveOrario(o) === mio);
  pagina(res, codice, paginaPrenota(base, aggiornata, liberi, messaggio), extra);
}

// ================= webhook verso il CRM: i dati della radiografia partono dalla coda, mai in linea =================

const INDIRIZZO_LOCALE = 'http://127.0.0.1:4791';

/**
 * Mette in coda un evento per il CRM (radiografia finita, call prenotata) e sveglia la coda. Mai fa fallire la pagina del lead:
 * se il database ha un intoppo, si scrive nel registro e il lead va avanti. Senza CRM_WEBHOOK_URL non fa niente.
 * La «prenotata» porta con sé anche la «completata» (se per un caso non fosse ancora partita): il CRM le vuole in quell'ordine.
 */
async function versoCrm(a: Ambiente, g: Radiografia, gettone: string, evento: EventoCrm, ms: number): Promise<void> {
  const { db, crm, sito } = a;
  if (crm === null || !haContatto(g)) return;
  try {
    const link = `${sito.indirizzo ?? INDIRIZZO_LOCALE}/r/${gettone}`;
    if (evento === 'call_prenotata') await accodaCrm(db, g.id, 'radiografia_completata', link, ms);
    await accodaCrm(db, g.id, evento, link, ms);
    crm.sveglia();
  } catch (e) {
    console.error(new Date().toISOString(), 'webhook CRM: non sono riuscito a mettere in coda', e);
  }
}

// ================= prenotazione con GoHighLevel acceso: orari e appuntamento dal calendario della call 1 =================

const linkLead = (coda: Coda, gettone: string) => `${coda.config.indirizzo}/r/${gettone}`;

async function prenotaGhl(
  a: Ambiente, coda: Coda, adesso: Temporal.Instant, res: ServerResponse,
  gettone: string, g: Radiografia, metodo: 'GET' | 'POST', m: URLSearchParams, detto: string | null, extra: Record<string, string>,
): Promise<void> {
  const { db, messaggi, fretta } = a;
  const base = `/r/${gettone}`;
  const chi = `lead:${g.id}`;
  const pag = (codice: number, corpo: Html) => { pagina(res, codice, corpo, extra); };
  // Un link della Regia non ha un contatto in GoHighLevel: l'appuntamento non si può legare a nessuno (SPEC, I34).
  if (g.origine === 'link') return pag(200, paginaPrenota(base, g, [], 'senza-contatto'));
  if (metodo === 'GET') {
    await fretta.servita(db, `${g.id}:prenota`);
    const liberi = await coda.orari(adesso);
    // GoHighLevel non risponde: si dice, e niente orari inventati.
    if (liberi === null) return pag(503, paginaPrenota(base, g, [], 'ghl-orari'));
    const messaggio = detto === 'manca' || detto === 'scaduto' || detto === 'ghl-prenota' ? detto : null;
    return pag(200, paginaPrenota(base, g, conIlMio(liberi, g), messaggio));
  }
  const scritto = m.get('orario');
  const orario = scritto === null || scritto === '' ? null : leggiOrarioLibero(scritto, adesso);
  if (!orario) {
    await messaggi.metti(chi, 'prenota', new URLSearchParams(), { orario: scritto === null || scritto === '' ? 'manca' : 'scaduto' }, adesso.epochMilliseconds);
    return vai(res, `${base}/prenota`, undefined, extra);
  }
  const esito = await coda.prenota(g, orario, linkLead(coda, gettone));
  switch (esito) {
    case 'fatto':
      await versoCrm(a, g, gettone, 'call_prenotata', adesso.epochMilliseconds);
      return vai(res, `${base}/prenotata`, undefined, extra);
    case 'senza-contatto': return pag(200, paginaPrenota(base, g, [], 'senza-contatto'));
    case 'non-risponde':
      // Post/Redirect/Get: la pagina dopo dice che non è passata, e rilegge gli orari (o dice che non si leggono).
      await messaggi.metti(chi, 'prenota', new URLSearchParams(), { orario: 'ghl-prenota' }, adesso.epochMilliseconds);
      return vai(res, `${base}/prenota`, undefined, extra);
    case 'preso': {
      const liberi = await coda.orari(adesso);
      const aggiornata = await perGettone(db, gettone, adesso.epochMilliseconds) ?? g;
      return pag(liberi === null ? 503 : 409, paginaPrenota(base, aggiornata, liberi === null ? [] : conIlMio(liberi, aggiornata), liberi === null ? 'ghl-orari' : 'preso'));
    }
    default: { const mai: never = esito; throw new Error(`Esito non gestito: ${String(mai)}`); }
  }
}

/** Il calendario non dà come libero l'orario che il lead ha già preso: si rimette in lista, segnato. */
function conIlMio(liberi: Temporal.PlainDateTime[], g: Radiografia): Temporal.PlainDateTime[] {
  const mio = g.prenotazione?.inizio;
  if (!mio || liberi.some((o) => o.equals(mio))) return liberi;
  return [...liberi, mio].toSorted((x, y) => Temporal.PlainDateTime.compare(x, y));
}

// ================= webhook dell'automazione di GoHighLevel =================

export const WEBHOOK = '/ghl/radiografia';
export const INTESTAZIONE_SEGRETO = 'x-radiografia-segreto';
const ID_CONTATTO = /^[A-Za-z0-9]{1,64}$/;

/** Risposta del webhook e del cron: JSON corto, mai una pagina. */
class RifiutoWebhook extends Error {
  readonly codice: number;
  constructor(codice: number, motivo: string) {
    super(motivo);
    this.codice = codice;
  }
}

/** Confronto a tempo costante: le impronte hanno sempre la stessa lunghezza, quindi la lunghezza del segreto non trapela. */
function stessoSegreto(scritto: string, giusto: string): boolean {
  const h = (t: string) => createHash('sha256').update(t).digest();
  return timingSafeEqual(h(scritto), h(giusto));
}

/**
 * GoHighLevel (azione «Custom Webhook» di un workflow, che permette intestazioni proprie) manda {"contact_id": "…"} con il segreto
 * nell'intestazione X-Radiografia-Segreto. GoHighLevel non firma le richieste dei workflow: il segreto condiviso è l'unica prova.
 * Si risponde subito: il link si scrive nel contatto dalla coda degli invii.
 */
async function webhook(a: Ambiente, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const { db, coda, sito } = a;
  const extra = sito.ambiente === 'locale' ? {} : HSTS;
  if (!coda) throw new RifiutoWebhook(404, 'GoHighLevel non è collegato');
  if (req.method !== 'POST') throw new RifiutoWebhook(405, 'Solo POST');
  const segreto = req.headers[INTESTAZIONE_SEGRETO];
  if (typeof segreto !== 'string' || !stessoSegreto(segreto, coda.config.segretoWebhook)) {
    console.warn(new Date().toISOString(), 'webhook GoHighLevel respinto: segreto mancante o sbagliato');
    throw new RifiutoWebhook(401, 'Segreto mancante o sbagliato');
  }
  // Il webhook porta dentro Radiografia nome, negozio e città di un contatto: online senza informativa vera non si accetta.
  if (!datiPersonaliAccettati(sito)) {
    console.error(new Date().toISOString(), `webhook GoHighLevel respinto: informativa non configurata (${sito.contenuti.problemi.join('; ')})`);
    throw new RifiutoWebhook(503, 'Informativa privacy non configurata: Radiografia non accetta dati personali');
  }
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new RifiutoWebhook(415, 'Serve application/json');
  let corpo: unknown;
  try {
    corpo = JSON.parse((await leggiCorpo(req)).toString('utf8'));
  } catch (e) {
    if (e instanceof Rifiuto) throw new RifiutoWebhook(413, 'Corpo troppo grande');
    throw new RifiutoWebhook(400, 'Il corpo non è JSON');
  }
  const contatto = typeof corpo === 'object' && corpo !== null && Object.hasOwn(corpo, 'contact_id') ? Reflect.get(corpo, 'contact_id') : undefined;
  if (typeof contatto !== 'string' || !ID_CONTATTO.test(contatto)) throw new RifiutoWebhook(400, 'Manca contact_id, o non è un id di contatto');
  const adessoMs = a.orologio().epochMilliseconds;
  if (!await dentroIlLimite(db, 'webhook:tutti', LIMITI.webhookTutti, adessoMs)) throw new RifiutoWebhook(429, 'Troppe richieste: riprova fra un’ora');
  const esito = await apriDaGhl(db, contatto, adessoMs, (gettone) => linkLead(coda, gettone));
  // Il workflow può mandare anche gli utm del contatto (campi utm_source, utm_campaign… nel corpo): valgono come arrivo.
  if (esito.esito === 'creata') {
    const valore = (n: string): unknown => (typeof corpo === 'object' && corpo !== null && Object.hasOwn(corpo, n) ? Reflect.get(corpo, n) : undefined);
    await salvaAttribuzione(db, esito.id, leggiAttribuzione(valore, null, adessoMs));
  }
  coda.sveglia();
  json(res, esito.esito === 'creata' ? 201 : 200, { esito: esito.esito }, extra);
}

// ================= cron di Vercel: la coda e le pulizie =================

export const CRON = '/cron/coda';
/** La coda non comincia invii nuovi dopo 40 s: la funzione ha 60 s in tutto (vercel.json). */
const CRON_ENTRO_MS = 40_000;

async function cron(a: Ambiente, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const { db, sito, coda, crm } = a;
  if (sito.segretoCron === null) throw new RifiutoWebhook(404, 'Il cron gira solo online');
  if (req.method !== 'GET') throw new RifiutoWebhook(405, 'Solo GET');
  const scritto = req.headers.authorization;
  if (typeof scritto !== 'string' || !stessoSegreto(scritto, `Bearer ${sito.segretoCron}`)) throw new RifiutoWebhook(401, 'Non autorizzato');
  const ms = a.orologio().epochMilliseconds;
  const invii = (coda === null ? 0 : await coda.giro(CRON_ENTRO_MS)) + (crm === null ? 0 : await crm.giro(CRON_ENTRO_MS));
  await pulizie(db, ms);
  json(res, 200, { esito: 'fatto', invii: String(invii) }, HSTS);
}

/**
 * Le righe di servizio scadute: messaggi letti mai, pagine servite, limiti delle finestre passate, sessioni della Regia vecchie.
 * E la conservazione promessa dall'informativa (24 mesi dall'ultimo contatto, id dei clic 90 giorni): su Supabase la fa pg_cron
 * ogni notte; questa chiamata è la riserva, se pg_cron non c'è.
 */
export async function pulizie(db: Db, adessoMs: number): Promise<void> {
  await riga(db, 'select pulizia_privacy($1) as via', [adessoMs]);
  await esegui(db, 'delete from messaggi where scade_ms < $1', [adessoMs]);
  await esegui(db, 'delete from pagine_servite where servita_ms < $1', [Date.now() - Fretta.DURATA_MS]);
  await esegui(db, 'delete from limiti where scade_ms < $1', [adessoMs]);
  await esegui(db, 'delete from sessioni where creata_ms <= $1', [adessoMs - DURATA_MS]);
}

// ================= Regia: solo col codice personale, solo sul Mac =================

async function regia(a: Ambiente, adesso: Temporal.Instant, req: IncomingMessage, res: ServerResponse, via: string, metodo: 'GET' | 'POST', m: URLSearchParams, base: string): Promise<void> {
  const { db, messaggi, coda } = a;
  const gettone = leggiCookie(req);
  const chi = gettone === null ? null : await chiE(db, gettone, adesso.epochMilliseconds);

  if (via === '/regia/entra') {
    if (metodo === 'GET') return chi ? vai(res, '/regia') : pagina(res, 200, paginaEntra(null));
    return accedi(db, adesso, gettone, m, res);
  }
  if (!chi) {
    if (metodo === 'GET') return vai(res, '/regia/entra');
    return pagina(res, 401, paginaEntra({ titolo: 'Non sei più collegato', testo: 'Quello che hai appena inviato non è stato salvato. Rientra e riprova.' }));
  }

  // Il messaggio una tantum della Regia è legato alla sessione (il cookie), non alla persona: un altro browser non lo vede.
  const sessione = `regia:${createHash('sha256').update(gettone ?? '').digest('base64url')}`;
  if (metodo === 'GET') {
    const errore = await messaggi.prendi(sessione, via, adesso.epochMilliseconds);
    if (via === '/regia') return pagina(res, 200, paginaElenco(await tutte(db, chi), adesso.epochMilliseconds, await tuttiGliInvii(db)));
    if (via === '/regia/nuovo') {
      const chiave = errore?.valori.get('chiave') ?? '';
      return pagina(res, 200, paginaNuovo(UUID.test(chiave) ? chiave : randomUUID(), errore?.valori ?? new URLSearchParams(), errore?.errori ?? {}, null, coda !== null));
    }
    const id = /^\/regia\/r\/([^/]+)$/.exec(via)?.[1] ?? '';
    const g = UUID.test(id) ? await una(db, chi, id) : null;
    if (!g) throw new Rifiuto(404, 'Qui non c’è niente', 'Questa radiografia non esiste.');
    return pagina(res, 200, paginaScheda(g, await inviiDi(db, g.id), coda !== null));
  }

  if (via === '/regia/esci') {
    if (gettone !== null) await esci(db, gettone);
    return vai(res, '/regia/entra', `${COOKIE}=; Path=/regia; HttpOnly; SameSite=Strict; Max-Age=0`);
  }
  if (via === '/regia/nuovo') return nuovoLink(db, chi, adesso, m, res, base, coda !== null, (errori) => messaggi.metti(sessione, '/regia/nuovo', m, errori, adesso.epochMilliseconds));
  throw new Rifiuto(404, 'Qui non c’è niente', 'La pagina non esiste.');
}

async function nuovoLink(db: Db, chi: Persona, adesso: Temporal.Instant, m: URLSearchParams, res: ServerResponse, base: string, ghl: boolean, ricorda: (errori: Errori) => Promise<void>): Promise<void> {
  const chiave = m.get('chiave') ?? '';
  if (!UUID.test(chiave)) throw new Rifiuto(400, 'Modulo non valido', 'Riapri «Crea un link» e compilalo di nuovo. Non è stato creato nulla.');
  const letto = leggiLead(m);
  if ('errori' in letto) {
    await ricorda(letto.errori); // Post/Redirect/Get: l'errore si rilegge una volta sola dopo il rinvio
    return vai(res, '/regia/nuovo');
  }
  const esito = await creaLink(db, chi, letto.ok, chiave, adesso.epochMilliseconds);
  if (esito.esito === 'gia') return pagina(res, 409, paginaNuovo(randomUUID(), m, {}, { id: esito.id }, ghl));
  // Il gettone compare solo in questa risposta: non va in un indirizzo né nella cronologia.
  return pagina(res, 200, paginaLinkCreato(letto.ok.negozio, `${base}/r/${esito.gettone}`, esito.id));
}

async function accedi(db: Db, adesso: Temporal.Instant, vecchio: string | null, m: URLSearchParams, res: ServerResponse): Promise<void> {
  const codice = m.get('codice') ?? '';
  const e = await entra(db, codice.slice(0, 100), adesso.epochMilliseconds);
  switch (e.esito) {
    case 'ok':
      if (vecchio !== null) await esci(db, vecchio);
      return vai(res, '/regia', `${COOKIE}=${e.gettone}; Path=/regia; HttpOnly; SameSite=Strict; Max-Age=${DURATA_MS / 1000}`);
    case 'sbagliato':
      console.warn(new Date().toISOString(), 'accesso negato: codice sbagliato');
      return pagina(res, 401, paginaEntra({ titolo: 'Codice non riconosciuto', testo: 'Ricontrollalo e scrivilo di nuovo. I codici non hanno mai 0, O, 1, I, L.' }));
    case 'fermo':
      console.warn(new Date().toISOString(), 'accesso negato: troppi tentativi');
      res.setHeader('Retry-After', String(e.minuti * 60));
      return pagina(res, 429, paginaEntra({ titolo: 'Troppi tentativi', testo: e.minuti === 1 ? 'Riprova fra un minuto.' : `Riprova fra ${e.minuti} minuti.` }));
    default: { const mai: never = e; throw new Error(`Esito non gestito: ${JSON.stringify(mai)}`); }
  }
}

// ---------- bordi HTTP ----------
function pagina(res: ServerResponse, codice: number, corpo: Html, extra: Record<string, string> = {}): void {
  res.writeHead(codice, { ...INTESTAZIONI, ...extra, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(corpo.testo);
}

function json(res: ServerResponse, codice: number, corpo: Record<string, string>, extra: Record<string, string> = {}): void {
  res.writeHead(codice, { ...INTESTAZIONI, ...extra, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(corpo));
}

function vai(res: ServerResponse, dove: string, cookie?: string, extra: Record<string, string> = {}): void {
  if (cookie) res.setHeader('Set-Cookie', cookie);
  res.writeHead(303, { ...INTESTAZIONI, ...extra, Location: dove, 'Cache-Control': 'no-store' }).end();
}

function controllaOrigine(req: IncomingMessage, host: string, sito: Sito): void {
  const sitoRichiesta = req.headers['sec-fetch-site'];
  const schema = sito.ambiente === 'locale' ? 'http' : 'https';
  const nostro = sitoRichiesta === undefined ? req.headers.origin === `${schema}://${host}` : sitoRichiesta === 'same-origin';
  if (!nostro) throw new Rifiuto(403, 'Richiesta respinta', 'Arriva da un altro sito. Non è stato salvato nulla.');
}

function leggiCookie(req: IncomingMessage): string | null {
  const trovato = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return trovato === undefined ? null : trovato.slice(COOKIE.length + 1);
}

async function modulo(req: IncomingMessage): Promise<URLSearchParams> {
  if (!/^application\/x-www-form-urlencoded\b/i.test(req.headers['content-type'] ?? '')) throw new Rifiuto(415, 'Modulo non valido', 'Non è stato salvato nulla.');
  return new URLSearchParams((await leggiCorpo(req)).toString('utf8'));
}

/** Il corpo di una richiesta, al massimo 10 KB. */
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
