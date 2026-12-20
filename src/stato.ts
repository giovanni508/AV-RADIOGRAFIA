// Lo stato di una radiografia (20/12/2026, «senza database»): vive tutto in un cookie firmato, mai sul server.
// Il cookie ha le risposte, l'id della radiografia, i dati di contatto col consenso, da dove arriva il lead (utm, id del contatto del CRM),
// quando è iniziata e quando è finita, se i dati sono già partiti verso il CRM, e due appunti di servizio (la pagina appena servita per il
// doppio tocco, l'errore dell'ultimo modulo per il Post/Redirect/Get). Si legge a inizio richiesta e si riscrive nella risposta.
// Firma HMAC-SHA256 con una chiave derivata da GHL_TOKEN; un cookie toccato, scaduto o troppo grande non vale. Niente dati personali nell'indirizzo.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  ANNI, CANALI, CONTATTI, eDi, FASCE, MARGINE, prossimaDomanda, PRIORITA, PUBBLICITA, PUNTI, TIPI, VECCHIA,
  type Errori, type NumeroONonSo, type Risposte,
} from './domande.ts';
import { pulisci } from './regole.ts';

export const NOME_COOKIE_LOCALE = 'rx';
export const NOME_COOKIE_ONLINE = '__Host-rx';
/** Un cookie vale 30 giorni dall'ultima scrittura. */
export const DURATA_COOKIE_MS = 30 * 86_400_000;
/** Sotto i 4 KB che i browser accettano, con margine per le intestazioni. */
export const MASSIMO_COOKIE_BYTE = 3500;

export interface Radiografia {
  id: string;
  creataMs: number;
  nome: string | null;
  negozio: string | null;
  citta: string | null;
  telefono: string | null;
  email: string | null;
  /** Quando ha lasciato i dati col consenso. Senza, il risultato non si vede. */
  consensoMs: number | null;
  finitaMs: number | null;
  aggiornataMs: number | null;
  risposte: Risposte;
  /** L'id del contatto in GoHighLevel, se il lead arriva da un link del CRM (`?cid=`). */
  ghlContatto: string | null;
  /** Da quale campagna è arrivato (utm_source e utm_campaign della prima visita), se si sa. */
  campagna: { fonte: string | null; nome: string | null } | null;
  /** I dati sono già partiti verso il CRM. */
  inviata: boolean;
  /** La call prenotata nel calendario di GoHighLevel: l'orario (ora di Roma, «2026-12-22T11:00»), l'id dell'appuntamento e quello del contatto. */
  prenotazione: { inizio: string; eventoId: string; contattoId: string } | null;
}

/** Quello che nasce con il cookie: la radiografia più gli appunti di servizio. */
export interface Stato {
  g: Radiografia;
  /** Nome, negozio e città precompilati dall'indirizzo di ingresso (`?nome=&negozio=&citta=`), per la pagina dei dati. */
  precompilati: { nome: string | null; negozio: string | null; citta: string | null } | null;
  /** L'ultima pagina con un modulo servita al lead, e quando (orologio vero): per il doppio tocco senza JavaScript. */
  servita: { pagina: string; ms: number } | null;
  /** L'errore dell'ultimo modulo e quello che c'era scritto: si legge una volta sola, alla pagina dopo il rinvio. */
  messaggio: { dove: string; valori: string; errori: Errori } | null;
}

/** Il risultato si vede quando tutte le domande hanno risposta e il lead ha lasciato i dati col consenso. */
export const finita = (g: Pick<Radiografia, 'consensoMs' | 'risposte'>) => prossimaDomanda(g.risposte) === null && g.consensoMs !== null;

export const ID_CONTATTO = /^[A-Za-z0-9]{1,64}$/;
const ID_GHL = /^[A-Za-z0-9-]{1,64}$/;

export function nuovoStato(adessoMs: number, ingresso: { campagna: Radiografia['campagna']; ghlContatto: string | null; precompilati: Stato['precompilati'] } | null = null): Stato {
  return {
    g: {
      id: randomUUID(), creataMs: adessoMs, nome: null, negozio: null, citta: null, telefono: null, email: null, consensoMs: null, finitaMs: null, aggiornataMs: null,
      risposte: {
        tipo: null, tipoAltro: null, punti: null, anni: null, fascia: null, scontrino: null, vendite: null, giorni: null,
        merce: null, vecchia: null, canali: null, pubblicita: null, contatti: null, quanti: null, margine: null, priorita: null,
      },
      ghlContatto: ingresso?.ghlContatto ?? null, campagna: ingresso?.campagna ?? null, inviata: false, prenotazione: null,
    },
    precompilati: ingresso?.precompilati ?? null, servita: null, messaggio: null,
  };
}

// ---------- il formato compatto ----------
// Le risposte sono un elenco nell'ordine di RISPOSTE; «Non lo so» di un numero è la lettera «n».
const NON_SO = 'n';
const lungo = (v: unknown, massimo: number): string | null => (typeof v === 'string' && v !== '' && v.length <= massimo ? v : null);
const intero = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) ? v : null);
const sceltaDi = <T extends object>(scelte: T, v: unknown): Extract<keyof T, string> | null => (typeof v === 'string' && eDi(scelte, v) ? v : null);
const numeroONonSo = (v: unknown): NumeroONonSo | null => (v === NON_SO ? 'non_so' : intero(v));
const daNumero = (v: NumeroONonSo | null) => (v === 'non_so' ? NON_SO : v);

function risposteDa(a: unknown): Risposte | null {
  if (!Array.isArray(a) || a.length !== 16) return null;
  const [tipo, tipoAltro, punti, anni, fascia, scontrino, vendite, giorni, merce, vecchia, canali, pubblicita, contatti, quanti, margine, priorita] = a as unknown[];
  const g = intero(giorni);
  const elencoCanali = typeof canali === 'string' ? canali.split(',') : null;
  if (elencoCanali !== null && !elencoCanali.every((c) => eDi(CANALI, c))) return null;
  return {
    tipo: sceltaDi(TIPI, tipo), tipoAltro: lungo(tipoAltro, 60), punti: sceltaDi(PUNTI, punti), anni: sceltaDi(ANNI, anni), fascia: sceltaDi(FASCE, fascia),
    scontrino: numeroONonSo(scontrino), vendite: numeroONonSo(vendite), giorni: g === 5 || g === 6 || g === 7 ? g : null,
    merce: numeroONonSo(merce), vecchia: sceltaDi(VECCHIA, vecchia),
    canali: elencoCanali?.filter((c) => eDi(CANALI, c)) ?? null, pubblicita: sceltaDi(PUBBLICITA, pubblicita),
    contatti: sceltaDi(CONTATTI, contatti), quanti: intero(quanti), margine: sceltaDi(MARGINE, margine), priorita: sceltaDi(PRIORITA, priorita),
  };
}

function risposteA(r: Risposte): unknown[] {
  return [r.tipo, r.tipoAltro, r.punti, r.anni, r.fascia, daNumero(r.scontrino), daNumero(r.vendite), r.giorni, daNumero(r.merce), r.vecchia,
    r.canali?.join(',') ?? null, r.pubblicita, r.contatti, r.quanti, r.margine, r.priorita];
}

const base64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const firma = (chiave: Buffer, testo: string) => createHmac('sha256', chiave).update(testo).digest();

/** Il valore del cookie, firmato. Se è troppo grande togliamo prima gli appunti di servizio; se ancora non basta è un errore. */
export function codifica(s: Stato, chiave: Buffer, adessoMs: number): string {
  const g = s.g;
  const provaA = (conAppunti: boolean) => {
    const corpo = {
      i: g.id, c: g.creataMs, u: g.aggiornataMs, k: g.consensoMs, f: g.finitaMs, n: g.nome, s: g.negozio, t: g.citta, p: g.telefono, em: g.email,
      x: g.inviata ? 1 : 0, pn: g.prenotazione === null ? null : [g.prenotazione.inizio, g.prenotazione.eventoId, g.prenotazione.contattoId], m: g.campagna === null ? null : [g.campagna.fonte, g.campagna.nome], d: g.ghlContatto,
      r: risposteA(g.risposte),
      f2: s.precompilati === null ? null : [s.precompilati.nome, s.precompilati.negozio, s.precompilati.citta],
      sv: conAppunti && s.servita !== null ? [s.servita.pagina, s.servita.ms] : null,
      e: conAppunti && s.messaggio !== null ? [s.messaggio.dove, s.messaggio.valori, s.messaggio.errori] : null,
      s0: adessoMs + DURATA_COOKIE_MS,
    };
    const parte = base64(JSON.stringify(corpo));
    return `1.${parte}.${base64(firma(chiave, `1.${parte}`))}`;
  };
  let v = provaA(true);
  if (Buffer.byteLength(v) > MASSIMO_COOKIE_BYTE) v = provaA(false);
  if (Buffer.byteLength(v) > MASSIMO_COOKIE_BYTE) throw new RangeError('Lo stato della radiografia non entra in un cookie');
  return v;
}

const testoOpz = (v: unknown, massimo: number) => (v === null || v === undefined ? null : lungo(v, massimo));

/** Il contrario di `codifica`. null per ogni cookie che non è nostro, è stato toccato, è scaduto o non ha la forma giusta. */
export function decodifica(valore: string, chiave: Buffer, adessoMs: number): Stato | null {
  if (valore.length > MASSIMO_COOKIE_BYTE) return null;
  const pezzi = valore.split('.');
  if (pezzi.length !== 3 || pezzi[0] !== '1') return null;
  const [, parte = '', scritta = ''] = pezzi;
  const attesa = firma(chiave, `1.${parte}`);
  let data: Buffer;
  try {
    data = Buffer.from(scritta, 'base64url');
  } catch { // controllo:ok una firma che non è base64 è un cookie storto: non vale
    return null;
  }
  if (data.length !== attesa.length || !timingSafeEqual(data, attesa)) return null;
  let c: Record<string, unknown>;
  try {
    const j: unknown = JSON.parse(Buffer.from(parte, 'base64url').toString('utf8'));
    if (typeof j !== 'object' || j === null || Array.isArray(j)) return null;
    c = j as Record<string, unknown>;
  } catch { // controllo:ok firmato da noi ma illeggibile: non vale
    return null;
  }
  const scade = intero(c['s0']);
  if (scade === null || scade < adessoMs) return null;
  const r = risposteDa(c['r']);
  const id = typeof c['i'] === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(c['i']) ? c['i'] : null;
  const creata = intero(c['c']);
  if (r === null || id === null || creata === null) return null;
  const m = c['m'];
  const campagna = Array.isArray(m) ? { fonte: testoOpz(m[0], 200), nome: testoOpz(m[1], 200) } : null;
  const p = c['f2'];
  const precompilati = Array.isArray(p) ? { nome: testoOpz(p[0], 80), negozio: testoOpz(p[1], 80), citta: testoOpz(p[2], 60) } : null;
  const sv = c['sv'];
  const e = c['e'];
  const errori: Errori = {};
  if (Array.isArray(e) && typeof e[2] === 'object' && e[2] !== null) for (const [k, v] of Object.entries(e[2])) if (typeof v === 'string') errori[k] = v;
  const cid = typeof c['d'] === 'string' && ID_CONTATTO.test(c['d']) ? c['d'] : null;
  const pn = c['pn'];
  const prenotazione = Array.isArray(pn) && typeof pn[0] === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(pn[0]) && typeof pn[1] === 'string' && ID_GHL.test(pn[1]) && typeof pn[2] === 'string' && ID_GHL.test(pn[2])
    ? { inizio: pn[0], eventoId: pn[1], contattoId: pn[2] } : null;
  return {
    g: {
      id, creataMs: creata, nome: testoOpz(c['n'], 80), negozio: testoOpz(c['s'], 80), citta: testoOpz(c['t'], 60), telefono: testoOpz(c['p'], 20), email: testoOpz(c['em'], 120),
      consensoMs: intero(c['k']), finitaMs: intero(c['f']), aggiornataMs: intero(c['u']), risposte: r,
      ghlContatto: cid, campagna: campagna === null || (campagna.fonte === null && campagna.nome === null) ? null : campagna, inviata: c['x'] === 1, prenotazione,
    },
    precompilati,
    servita: Array.isArray(sv) && typeof sv[0] === 'string' && intero(sv[1]) !== null ? { pagina: sv[0].slice(0, 40), ms: sv[1] as number } : null,
    messaggio: Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string' ? { dove: e[0].slice(0, 40), valori: e[1].slice(0, 600), errori } : null,
  };
}

// ---------- dall'indirizzo di ingresso ----------
const pulito = (v: string | null, massimo: number): string | null => {
  if (v === null) return null;
  const t = pulisci(v).slice(0, massimo).trim();
  return /[\p{L}\p{N}]/u.test(t) ? t : null;
};

export interface Ingresso { campagna: Radiografia['campagna']; ghlContatto: string | null; precompilati: Stato['precompilati'] }

/**
 * Da dove arriva il lead e cosa sappiamo già: `?utm_source=&utm_campaign=`, `?cid=` (solo lettere e cifre, al massimo 64) e, per
 * precompilare i dati, `?nome=&negozio=&citta=`. Tutto quello che arriva dall'indirizzo è testo di altri: si pulisce, si accorcia, uno storto si butta.
 * `cerca` legge un parametro per nome (dall'indirizzo, oppure dai campi nascosti del modulo «Inizia», che hanno il prefisso «i_»).
 */
export function leggiIngresso(cerca: (nome: string) => string | null): Ingresso {
  const fonte = pulito(cerca('utm_source'), 100);
  const nomeCampagna = pulito(cerca('utm_campaign'), 100);
  const cid = cerca('cid');
  const nome = pulito(cerca('nome'), 80);
  const negozio = pulito(cerca('negozio'), 80);
  const citta = pulito(cerca('citta'), 60);
  return {
    campagna: fonte === null && nomeCampagna === null ? null : { fonte, nome: nomeCampagna },
    ghlContatto: cid !== null && ID_CONTATTO.test(cid) ? cid : null,
    precompilati: nome === null && negozio === null && citta === null ? null : { nome, negozio, citta },
  };
}

/** L'ingresso nei campi nascosti del modulo «Inizia» (la radiografia nasce alla richiesta dopo). */
export function campiNascosti(i: Ingresso): [string, string][] {
  const campi: [string, string | null][] = [
    ['i_utm_source', i.campagna?.fonte ?? null], ['i_utm_campaign', i.campagna?.nome ?? null], ['i_cid', i.ghlContatto],
    ['i_nome', i.precompilati?.nome ?? null], ['i_negozio', i.precompilati?.negozio ?? null], ['i_citta', i.precompilati?.citta ?? null],
  ];
  return campi.flatMap(([k, v]) => (v === null ? [] : [[k, v] as [string, string]]));
}
