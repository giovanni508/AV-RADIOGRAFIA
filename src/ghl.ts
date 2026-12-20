// Il confine verso GoHighLevel (10/12/2026): configurazione, chiamate con scadenza, risposte controllate.
// Documentazione letta l'11/12/2026: le specifiche OpenAPI ufficiali (github.com/GoHighLevel/highlevel-api-docs, apps/contacts.json,
// calendars.json, opportunities.json) e marketplace.gohighlevel.com/docs (limiti di frequenza, Private Integrations, doppioni).
// Ogni risposta passa da un controllo qui sotto: un campo che manca o ha un tipo diverso è un errore, mai un valore inventato.
import { ROMA } from './regole.ts';

export const API = 'https://services.leadconnectorhq.com';
/** Le versioni chieste dall'intestazione «Version»: contatti e opportunità 2021-07-28, calendari 2021-04-15. */
const V_CONTATTI = '2021-07-28';
const V_CALENDARI = '2021-04-15';
export const TAG = 'radiografia';
export const TAG_RITORNO = 'radiografia-ritorno';

// ================= configurazione =================

export interface ConfigGhl {
  token: string;
  locationId: string;
  calendarioId: string;
  pipelineId: string;
  faseId: string;
  campoLinkId: string;
  segretoWebhook: string;
  /** L'indirizzo pubblico di Radiografia, senza «/» in fondo: serve a scrivere i link nel CRM. */
  indirizzo: string;
}

const ID = /^[A-Za-z0-9]{8,64}$/;
const ID_FASE = /^[A-Za-z0-9-]{8,64}$/; // le fasi delle pipeline sono UUID
export const VARIABILI: Record<string, { valida: (v: string) => boolean; come: string }> = {
  GHL_TOKEN: { valida: (v) => /^[\x21-\x7e]{20,200}$/.test(v), come: 'il token di una Private Integration' },
  GHL_LOCATION_ID: { valida: (v) => ID.test(v), come: 'un id di sub-account' },
  GHL_CALENDARIO_CALL1_ID: { valida: (v) => ID.test(v), come: 'un id di calendario' },
  GHL_PIPELINE_ID: { valida: (v) => ID.test(v), come: 'un id di pipeline' },
  GHL_FASE_ID: { valida: (v) => ID_FASE.test(v), come: 'un id di fase della pipeline' },
  GHL_CAMPO_LINK_ID: { valida: (v) => ID.test(v), come: 'un id di campo personalizzato' },
  GHL_SEGRETO_WEBHOOK: { valida: (v) => /^[\x21-\x7e]{32,200}$/.test(v), come: 'almeno 32 caratteri senza spazi' },
  RADIOGRAFIA_INDIRIZZO: {
    valida: (v) => /^https:\/\/[a-z0-9.-]+(?::\d+)?$/.test(v) || /^http:\/\/127\.0\.0\.1:\d+$/.test(v),
    come: 'https://… senza «/» in fondo (http://127.0.0.1:porta solo per le prove sul Mac)',
  },
};

/**
 * Tutte le variabili GHL_ o nessuna (con RADIOGRAFIA_INDIRIZZO). Nessuna: GoHighLevel resta spento e l'app funziona come prima, con gli orari inventati.
 * A metà, o con un valore storto: l'app non parte, e il messaggio dice quali mancano, mai i valori.
 */
export function leggiConfig(env: Record<string, string | undefined>): ConfigGhl | null {
  const nomi = Object.keys(VARIABILI);
  const date = nomi.filter((n) => (env[n] ?? '').trim() !== '');
  // Acceso o spento lo decidono le variabili GHL_: RADIOGRAFIA_INDIRIZZO online c'è sempre (11/12/2026), anche con GoHighLevel spento.
  if (!date.some((n) => n.startsWith('GHL_'))) return null;
  const mancano = nomi.filter((n) => !date.includes(n));
  const storte = date.filter((n) => !(VARIABILI[n]?.valida((env[n] ?? '').trim()) ?? false));
  if (mancano.length > 0 || storte.length > 0) {
    const righe = [
      ...(mancano.length > 0 ? [`Mancano: ${mancano.join(', ')}.`] : []),
      ...storte.map((n) => `${n} non è ${VARIABILI[n]?.come ?? 'valida'}.`),
    ];
    throw new Error(`GoHighLevel è configurato a metà e Radiografia non parte. ${righe.join(' ')} Per spegnerlo togli tutte le variabili GHL_.`);
  }
  const v = (n: string) => (env[n] ?? '').trim();
  return {
    token: v('GHL_TOKEN'), locationId: v('GHL_LOCATION_ID'), calendarioId: v('GHL_CALENDARIO_CALL1_ID'), pipelineId: v('GHL_PIPELINE_ID'),
    faseId: v('GHL_FASE_ID'), campoLinkId: v('GHL_CAMPO_LINK_ID'), segretoWebhook: v('GHL_SEGRETO_WEBHOOK'), indirizzo: v('RADIOGRAFIA_INDIRIZZO'),
  };
}

// ================= errori =================

/**
 * Un errore di GoHighLevel. `ripetibile`: si può ritentare senza danni (rete, scadenza, troppe richieste, 5xx).
 * `incerto`: la richiesta può essere arrivata lo stesso, quindi prima di riscrivere si controlla cosa c'è già.
 */
export class ErroreGhl extends Error {
  readonly ripetibile: boolean;
  readonly incerto: boolean;
  readonly stato: number | null;
  readonly attesaMs: number;
  constructor(motivo: string, o: { ripetibile: boolean; incerto: boolean; stato?: number | null; attesaMs?: number }) {
    super(motivo.slice(0, 300));
    this.ripetibile = o.ripetibile;
    this.incerto = o.incerto;
    this.stato = o.stato ?? null;
    this.attesaMs = o.attesaMs ?? 0;
  }
}

// ================= controllo delle risposte =================

/** Un oggetto JSON già controllato: i campi si leggono solo con `campo()`, che li dà come `unknown`. */
type Oggetto = object;
const campo = (o: Oggetto, nome: string): unknown => (Object.hasOwn(o, nome) ? Reflect.get(o, nome) : undefined);
const STORTA = (dove: string) => new ErroreGhl(`GoHighLevel ha risposto in un formato che non conosco (${dove})`, { ripetibile: true, incerto: true });

function oggetto(x: unknown, dove: string): Oggetto {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) throw STORTA(dove);
  return x;
}
function lista(x: unknown, dove: string): unknown[] {
  if (!Array.isArray(x)) throw STORTA(dove);
  return x;
}
function testoObbligato(o: Oggetto, nome: string, dove: string): string {
  const v = campo(o, nome);
  if (typeof v !== 'string' || v === '') throw STORTA(`${dove}.${nome}`);
  return v;
}
function testoFacoltativo(o: Oggetto, nome: string, dove: string): string | null {
  const v = campo(o, nome);
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') throw STORTA(`${dove}.${nome}`);
  return v;
}
function idDi(o: Oggetto, nome: string, dove: string): string {
  const v = testoObbligato(o, nome, dove);
  if (!/^[A-Za-z0-9-]{1,64}$/.test(v)) throw STORTA(`${dove}.${nome}`);
  return v;
}

// ================= il cliente =================

export interface Contatto { id: string; locationId: string; nome: string | null; negozio: string | null; citta: string | null }
export interface Appuntamento { id: string; calendarioId: string | null; titolo: string | null; stato: string | null }

type Metodo = 'GET' | 'POST' | 'PUT';

export interface OpzioniCliente {
  /** Solo per le prove: l'indirizzo del finto GoHighLevel locale. */
  api?: string;
  scadenzaMs?: number;
  ora?: () => number;
}

/** Tutte le chiamate che Radiografia fa a GoHighLevel. Nessun'altra parte del codice parla con GoHighLevel. */
export class ClienteGhl {
  readonly config: ConfigGhl;
  readonly #api: string;
  readonly #scadenzaMs: number;
  readonly #ora: () => number;

  constructor(config: ConfigGhl, o: OpzioniCliente = {}) {
    this.config = config;
    this.#api = o.api ?? API;
    this.#scadenzaMs = o.scadenzaMs ?? 10_000;
    this.#ora = o.ora ?? Date.now;
  }

  /** Una chiamata, con scadenza. Torna il corpo JSON (o null se vuoto); ogni errore diventa un ErroreGhl. */
  async #chiama(metodo: Metodo, via: string, versione: string, o: { query?: Record<string, string>; corpo?: unknown } = {}): Promise<unknown> {
    const url = new URL(via, this.#api);
    for (const [k, v] of Object.entries(o.query ?? {})) url.searchParams.set(k, v);
    const scrive = metodo !== 'GET';
    let r: Response;
    try {
      r = await fetch(url, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${this.config.token}`,
          Version: versione,
          Accept: 'application/json',
          ...(o.corpo === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(o.corpo === undefined ? {} : { body: JSON.stringify(o.corpo) }),
        redirect: 'error',
        signal: AbortSignal.timeout(this.#scadenzaMs),
      });
    } catch (e) {
      const scaduta = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
      return Promise.reject(new ErroreGhl(scaduta ? `GoHighLevel non ha risposto entro ${(this.#scadenzaMs / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} secondi` : 'GoHighLevel non si raggiunge (rete)', { ripetibile: true, incerto: scrive }));
    }
    let testo: string;
    try {
      testo = await r.text();
    } catch {
      throw new ErroreGhl('La risposta di GoHighLevel si è interrotta', { ripetibile: true, incerto: scrive, stato: r.status });
    }
    if (r.status === 429) {
      throw new ErroreGhl('GoHighLevel: troppe richieste, riprovo più tardi', { ripetibile: true, incerto: false, stato: 429, attesaMs: this.#attesaLimite(r.headers) });
    }
    if (r.status >= 500) throw new ErroreGhl(`GoHighLevel ha un guasto (${r.status})`, { ripetibile: true, incerto: scrive, stato: r.status });
    if (r.status === 401 || r.status === 403) {
      throw new ErroreGhl(`GoHighLevel rifiuta il token (${r.status}): controlla la Private Integration e i suoi permessi`, { ripetibile: false, incerto: false, stato: r.status });
    }
    if (r.status >= 400) throw new ErroreGhl(`GoHighLevel ha rifiutato la richiesta (${r.status})${messaggio(testo)}`, { ripetibile: false, incerto: false, stato: r.status });
    if (r.status < 200 || r.status > 299) throw new ErroreGhl(`GoHighLevel ha risposto ${r.status}`, { ripetibile: true, incerto: scrive, stato: r.status });
    if (testo.trim() === '') return null;
    try {
      return JSON.parse(testo);
    } catch {
      throw STORTA('non è JSON');
    }
  }

  /** Quanto aspettare dopo un 429, dalle intestazioni documentate (la risposta non ha Retry-After). */
  #attesaLimite(h: Headers): number {
    const dieciSecondi = Number(h.get('x-ratelimit-interval-milliseconds')) || 10_000;
    if (h.get('x-ratelimit-daily-remaining') !== '0') return Math.min(Math.max(dieciSecondi, 1000), 60_000);
    const reset = Number(h.get('x-ratelimit-daily-reset'));
    if (!Number.isFinite(reset) || reset <= 0) return 3_600_000;
    const ms = reset > 1e12 ? reset - this.#ora() : reset; // un istante in millisecondi o un'attesa: la documentazione non è chiara
    return Math.min(Math.max(ms, 10_000), 86_400_000);
  }

  // ---------- contatti ----------

  /** Il contatto con questo telefono (E.164), secondo le regole dei doppioni del sub-account; null se non c'è. */
  async cercaDoppione(telefono: string): Promise<{ id: string; aggiuntoMs: number | null } | null> {
    const r = oggetto(await this.#chiama('GET', '/contacts/search/duplicate', V_CONTATTI, { query: { locationId: this.config.locationId, number: telefono } }), 'doppione');
    if (campo(r, 'contact') === null || campo(r, 'contact') === undefined) return null;
    const c = oggetto(campo(r, 'contact'), 'doppione.contact');
    const aggiunto = testoFacoltativo(c, 'dateAdded', 'doppione.contact');
    const ms = aggiunto === null ? NaN : Date.parse(aggiunto);
    return { id: idDi(c, 'id', 'doppione.contact'), aggiuntoMs: Number.isFinite(ms) ? ms : null };
  }

  async leggiContatto(id: string): Promise<Contatto> {
    const c = oggetto(campo(oggetto(await this.#chiama('GET', `/contacts/${encodeURIComponent(id)}`, V_CONTATTI), 'contatto'), 'contact'), 'contatto.contact');
    const nome = testoFacoltativo(c, 'name', 'contatto')
      ?? ([testoFacoltativo(c, 'firstName', 'contatto'), testoFacoltativo(c, 'lastName', 'contatto')].filter((x) => x !== null && x !== '').join(' ') || null);
    return {
      id: idDi(c, 'id', 'contatto'), locationId: testoObbligato(c, 'locationId', 'contatto'),
      nome, negozio: testoFacoltativo(c, 'companyName', 'contatto'), citta: testoFacoltativo(c, 'city', 'contatto'),
    };
  }

  /** Un contatto nuovo con il tag «radiografia» e il link nel campo personalizzato, in una chiamata sola. */
  async creaContatto(d: { nome: string; telefono: string; negozio: string; citta: string; link: string }): Promise<string> {
    const r = await this.#chiama('POST', '/contacts/', V_CONTATTI, {
      corpo: {
        locationId: this.config.locationId, name: d.nome, phone: d.telefono, companyName: d.negozio, city: d.citta,
        source: 'Radiografia', tags: [TAG], customFields: [{ id: this.config.campoLinkId, field_value: d.link }],
      },
    });
    return idDi(oggetto(campo(oggetto(r, 'nuovo contatto'), 'contact'), 'nuovo contatto.contact'), 'id', 'nuovo contatto');
  }

  /** Aggiunge i tag senza toccare quelli che ci sono già. */
  async aggiungiTag(id: string, tag: string[]): Promise<void> {
    await this.#chiama('POST', `/contacts/${encodeURIComponent(id)}/tags`, V_CONTATTI, { corpo: { tags: tag } });
  }

  /** Scrive il link nel campo personalizzato. Ripetuta, scrive lo stesso valore: si può ritentare. */
  async scriviLink(id: string, link: string): Promise<void> {
    await this.#chiama('PUT', `/contacts/${encodeURIComponent(id)}`, V_CONTATTI, { corpo: { customFields: [{ id: this.config.campoLinkId, field_value: link }] } });
  }

  async note(id: string): Promise<string[]> {
    const r = oggetto(await this.#chiama('GET', `/contacts/${encodeURIComponent(id)}/notes`, V_CONTATTI), 'note');
    return lista(campo(r, 'notes'), 'note.notes').map((n) => testoFacoltativo(oggetto(n, 'nota'), 'body', 'nota') ?? '');
  }

  async creaNota(id: string, testo: string): Promise<void> {
    await this.#chiama('POST', `/contacts/${encodeURIComponent(id)}/notes`, V_CONTATTI, { corpo: { body: testo } });
  }

  // ---------- opportunità ----------

  /** Quante opportunità ha già il contatto nella pipeline configurata. */
  async opportunita(contatto: string): Promise<number> {
    const r = oggetto(await this.#chiama('GET', '/opportunities/search', V_CONTATTI, {
      query: { location_id: this.config.locationId, contact_id: contatto, pipeline_id: this.config.pipelineId },
    }), 'opportunità');
    return lista(campo(r, 'opportunities'), 'opportunità.opportunities').length;
  }

  async creaOpportunita(contatto: string, nome: string): Promise<void> {
    const r = await this.#chiama('POST', '/opportunities/', V_CONTATTI, {
      corpo: { locationId: this.config.locationId, pipelineId: this.config.pipelineId, pipelineStageId: this.config.faseId, contactId: contatto, name: nome, status: 'open' },
    });
    idDi(oggetto(campo(oggetto(r, 'opportunità'), 'opportunity'), 'opportunità.opportunity'), 'id', 'opportunità');
  }

  // ---------- calendario della call 1 ----------

  /** Gli orari liberi da `dal` per `giorni` giorni, ora di Roma. GoHighLevel accetta al massimo 31 giorni. */
  async orariLiberi(dal: Temporal.PlainDate, giorni: number): Promise<Temporal.PlainDateTime[]> {
    const inizio = dal.toZonedDateTime(ROMA).epochMilliseconds;
    const fine = dal.add({ days: giorni }).toZonedDateTime(ROMA).epochMilliseconds - 1;
    const r = oggetto(await this.#chiama('GET', `/calendars/${encodeURIComponent(this.config.calendarioId)}/free-slots`, V_CALENDARI, {
      query: { startDate: String(inizio), endDate: String(fine), timezone: ROMA },
    }), 'orari');
    const tutti: Temporal.PlainDateTime[] = [];
    for (const chiave of Object.keys(r)) {
      const giorno = campo(r, chiave);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(chiave)) continue; // la risposta ha anche altre chiavi (per esempio «traceId»)
      for (const s of lista(campo(oggetto(giorno, `orari.${chiave}`), 'slots'), `orari.${chiave}.slots`)) {
        if (typeof s !== 'string') throw STORTA(`orari.${chiave}`);
        let istante: Temporal.Instant;
        try {
          istante = Temporal.Instant.from(s); // con lo scarto dall'UTC, per esempio 2026-12-14T10:00:00+01:00
        } catch {
          throw STORTA(`orari.${chiave}`);
        }
        tutti.push(istante.toZonedDateTimeISO(ROMA).toPlainDateTime());
      }
    }
    return tutti.toSorted((x, y) => Temporal.PlainDateTime.compare(x, y));
  }

  async appuntamenti(contatto: string): Promise<Appuntamento[]> {
    const r = oggetto(await this.#chiama('GET', `/contacts/${encodeURIComponent(contatto)}/appointments`, V_CONTATTI), 'appuntamenti');
    return lista(campo(r, 'events'), 'appuntamenti.events').map((x) => {
      const e = oggetto(x, 'appuntamento');
      return { id: idDi(e, 'id', 'appuntamento'), calendarioId: testoFacoltativo(e, 'calendarId', 'appuntamento'), titolo: testoFacoltativo(e, 'title', 'appuntamento'), stato: testoFacoltativo(e, 'appointmentStatus', 'appuntamento') };
    });
  }

  /** L'appuntamento di 45 minuti (MINUTI_CALL) nel calendario della call 1, legato al contatto. Torna l'id. */
  async creaAppuntamento(contatto: string, inizio: Temporal.PlainDateTime, minuti: number, titolo: string): Promise<string> {
    const r = oggetto(await this.#chiama('POST', '/calendars/events/appointments', V_CALENDARI, {
      corpo: { calendarId: this.config.calendarioId, locationId: this.config.locationId, contactId: contatto, title: titolo, appointmentStatus: 'confirmed', ...periodo(inizio, minuti) },
    }), 'appuntamento');
    return idDi(r, 'id', 'appuntamento');
  }

  async spostaAppuntamento(id: string, inizio: Temporal.PlainDateTime, minuti: number): Promise<void> {
    await this.#chiama('PUT', `/calendars/events/appointments/${encodeURIComponent(id)}`, V_CALENDARI, { corpo: { calendarId: this.config.calendarioId, ...periodo(inizio, minuti) } });
  }
}

/** Inizio e fine con lo scarto di Roma: «2026-12-14T10:00:00+01:00». */
function periodo(inizio: Temporal.PlainDateTime, minuti: number): { startTime: string; endTime: string } {
  const z = inizio.toZonedDateTime(ROMA);
  const scritto = (x: Temporal.ZonedDateTime) => x.toString({ timeZoneName: 'never', smallestUnit: 'second' });
  return { startTime: scritto(z), endTime: scritto(z.add({ minutes: minuti })) };
}

/** Il messaggio d'errore di GoHighLevel, corto e solo testo: finisce nella Regia (che lo mostra come testo). */
function messaggio(corpo: string): string {
  try {
    const j: unknown = JSON.parse(corpo);
    if (typeof j === 'object' && j !== null) {
      const m = campo(j, 'message');
      const t = Array.isArray(m) ? m.filter((x) => typeof x === 'string').join('; ') : typeof m === 'string' ? m : '';
      return t === '' ? '' : `: ${t.replace(/\s+/g, ' ').slice(0, 160)}`;
    }
  } catch { /* non è JSON: niente messaggio */ }
  return '';
}
