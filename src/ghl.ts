// Il confine verso GoHighLevel, senza stato (20/12/2026): configurazione, chiamate con scadenza, risposte controllate.
// Radiografia usa l'API solo per il calendario della call 1: gli orari liberi in tempo reale, il contatto (upsert, per non fare doppioni) e
// l'appuntamento. Documentazione letta il 20/12/2026: le specifiche OpenAPI ufficiali (github.com/GoHighLevel/highlevel-api-docs,
// apps/contacts.json e calendars.json) e marketplace.gohighlevel.com/docs (Private Integrations, limiti di frequenza).
// Ogni risposta passa da un controllo qui sotto: un campo che manca o ha un tipo diverso è un errore, mai un valore inventato.
// Il token non finisce mai in un registro né in un messaggio d'errore: nessuna eccezione lo contiene.
import { MINUTI_CALL, ROMA } from './regole.ts';

export const API = 'https://services.leadconnectorhq.com';
/** Le versioni chieste dall'intestazione «Version»: contatti 2021-07-28, calendari 2021-04-15. */
const V_CONTATTI = '2021-07-28';
const V_CALENDARI = '2021-04-15';

// ================= configurazione =================

export interface ConfigGhl {
  /** Il token di una Private Integration (permessi: contacts.readonly, contacts.write, calendars.readonly, calendars/events.write). Solo GHL_TOKEN, mai nel repository. */
  token: string;
  /** Il sub-account e il calendario della call 1 (costanti di src/costanti.ts). */
  locationId: string;
  calendarioId: string;
  /** Facoltativo: l'utente a cui assegnare l'appuntamento, se il calendario lo richiede. */
  utenteId: string | null;
}

/** Il token di una Private Integration: caratteri stampabili, senza spazi. Si controlla la forma, mai il valore nei messaggi. */
export const tokenValido = (v: string) => /^[\x21-\x7e]{20,300}$/.test(v);

// ================= errori =================

/**
 * Un errore di GoHighLevel. `ripetibile`: si può ritentare senza danni (rete, scadenza, troppe richieste, 5xx).
 * `incerto`: la richiesta può essere arrivata lo stesso, quindi prima di riscrivere si controlla cosa c'è già.
 */
export class ErroreGhl extends Error {
  readonly ripetibile: boolean;
  readonly incerto: boolean;
  readonly stato: number | null;
  constructor(motivo: string, o: { ripetibile: boolean; incerto: boolean; stato?: number | null }) {
    super(motivo.slice(0, 300));
    this.ripetibile = o.ripetibile;
    this.incerto = o.incerto;
    this.stato = o.stato ?? null;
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
function testoFacoltativo(o: Oggetto, nome: string, dove: string): string | null {
  const v = campo(o, nome);
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') throw STORTA(`${dove}.${nome}`);
  return v;
}
function idDi(o: Oggetto, nome: string, dove: string): string {
  const v = campo(o, nome);
  if (typeof v !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(v)) throw STORTA(`${dove}.${nome}`);
  return v;
}

// ================= il cliente =================

export interface Appuntamento { id: string; calendarioId: string | null; titolo: string | null; inizio: string | null; stato: string | null }

export interface OpzioniCliente {
  /** Solo per le prove: l'indirizzo del finto GoHighLevel locale. */
  api?: string;
  scadenzaMs?: number;
}

/** Inizio e fine con lo scarto di Roma: «2026-12-14T10:00:00+01:00». */
function periodo(inizio: Temporal.PlainDateTime, minuti: number): { startTime: string; endTime: string } {
  const z = inizio.toZonedDateTime(ROMA);
  const scritto = (x: Temporal.ZonedDateTime) => x.toString({ timeZoneName: 'never', smallestUnit: 'second' });
  return { startTime: scritto(z), endTime: scritto(z.add({ minutes: minuti })) };
}

/** Il messaggio d'errore di GoHighLevel, corto e solo testo (può finire nel registro: mai il token, mai dati del lead). */
function messaggio(corpo: string): string {
  try {
    const j: unknown = JSON.parse(corpo);
    if (typeof j === 'object' && j !== null) {
      const m = campo(j, 'message');
      const t = Array.isArray(m) ? m.filter((x) => typeof x === 'string').join('; ') : typeof m === 'string' ? m : '';
      return t === '' ? '' : `: ${t.replace(/\s+/g, ' ').slice(0, 120)}`;
    }
  } catch { /* non è JSON: niente messaggio */ }
  return '';
}

/** Tutte le chiamate che Radiografia fa a GoHighLevel. Nessun'altra parte del codice parla con GoHighLevel. */
export class ClienteGhl {
  readonly #config: ConfigGhl;
  readonly #api: string;
  readonly #scadenzaMs: number;

  constructor(config: ConfigGhl, o: OpzioniCliente = {}) {
    this.#config = config;
    this.#api = o.api ?? API;
    this.#scadenzaMs = o.scadenzaMs ?? 10_000;
  }

  /** Una chiamata, con scadenza. Torna il corpo JSON (o null se vuoto); ogni errore diventa un ErroreGhl (senza il token). */
  async #chiama(metodo: 'GET' | 'POST' | 'PUT', via: string, versione: string, o: { query?: Record<string, string>; corpo?: unknown } = {}): Promise<unknown> {
    const url = new URL(via, this.#api);
    for (const [k, v] of Object.entries(o.query ?? {})) url.searchParams.set(k, v);
    const scrive = metodo !== 'GET';
    let r: Response;
    try {
      r = await fetch(url, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${this.#config.token}`, Version: versione, Accept: 'application/json',
          ...(o.corpo === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(o.corpo === undefined ? {} : { body: JSON.stringify(o.corpo) }),
        redirect: 'error',
        signal: AbortSignal.timeout(this.#scadenzaMs),
      });
    } catch (e) {
      const scaduta = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
      throw new ErroreGhl(scaduta ? 'GoHighLevel non ha risposto in tempo' : 'GoHighLevel non si raggiunge (rete)', { ripetibile: true, incerto: scrive });
    }
    let testo: string;
    try {
      testo = await r.text();
    } catch {
      throw new ErroreGhl('La risposta di GoHighLevel si è interrotta', { ripetibile: true, incerto: scrive, stato: r.status });
    }
    if (r.status === 429) throw new ErroreGhl('GoHighLevel: troppe richieste', { ripetibile: true, incerto: false, stato: 429 });
    if (r.status >= 500) throw new ErroreGhl(`GoHighLevel ha un guasto (${r.status})`, { ripetibile: true, incerto: scrive, stato: r.status });
    if (r.status === 401 || r.status === 403) throw new ErroreGhl(`GoHighLevel rifiuta il token (${r.status}): controlla la Private Integration e i suoi permessi`, { ripetibile: false, incerto: false, stato: r.status });
    if (r.status >= 400) throw new ErroreGhl(`GoHighLevel ha rifiutato la richiesta (${r.status})${messaggio(testo)}`, { ripetibile: false, incerto: false, stato: r.status });
    if (r.status < 200 || r.status > 299) throw new ErroreGhl(`GoHighLevel ha risposto ${r.status}`, { ripetibile: true, incerto: scrive, stato: r.status });
    if (testo.trim() === '') return null;
    try {
      return JSON.parse(testo);
    } catch { // controllo:ok un corpo che non è JSON è una risposta storta: errore, mai un valore
      throw STORTA('non è JSON');
    }
  }

  // ---------- contatto ----------

  /**
   * Crea il contatto o aggiorna quello che c'è già (stesso telefono o stessa email, secondo le regole dei doppioni del sub-account):
   * una chiamata sola, e si può ripetere senza danni. Torna l'id.
   */
  async upsertContatto(d: { nome: string; cognome: string; telefono: string; email: string; negozio: string; citta: string }): Promise<string> {
    const r = oggetto(await this.#chiama('POST', '/contacts/upsert', V_CONTATTI, {
      corpo: {
        locationId: this.#config.locationId, firstName: d.nome, ...(d.cognome === '' ? {} : { lastName: d.cognome }), email: d.email, phone: d.telefono,
        companyName: d.negozio, city: d.citta, source: 'Radiografia',
      },
    }), 'contatto');
    return idDi(oggetto(campo(r, 'contact'), 'contatto.contact'), 'id', 'contatto');
  }

  // ---------- calendario della call 1 ----------

  /** Gli orari liberi da `dal` per `giorni` giorni, ora di Roma, come li dice GoHighLevel (regole, preavviso e appuntamenti già presi compresi). Al massimo 31 giorni. */
  async orariLiberi(dal: Temporal.PlainDate, giorni: number): Promise<Temporal.PlainDateTime[]> {
    const inizio = dal.toZonedDateTime(ROMA).epochMilliseconds;
    const fine = dal.add({ days: giorni }).toZonedDateTime(ROMA).epochMilliseconds - 1;
    const r = oggetto(await this.#chiama('GET', `/calendars/${encodeURIComponent(this.#config.calendarioId)}/free-slots`, V_CALENDARI, {
      query: { startDate: String(inizio), endDate: String(fine), timezone: ROMA },
    }), 'orari');
    const tutti: Temporal.PlainDateTime[] = [];
    for (const chiave of Object.keys(r)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(chiave)) continue; // la risposta ha anche altre chiavi (per esempio «traceId»)
      for (const s of lista(campo(oggetto(campo(r, chiave), `orari.${chiave}`), 'slots'), `orari.${chiave}.slots`)) {
        if (typeof s !== 'string') throw STORTA(`orari.${chiave}`);
        let istante: Temporal.Instant;
        try {
          istante = Temporal.Instant.from(s); // con lo scarto dall'UTC, per esempio 2026-12-14T10:00:00+01:00
        } catch { // controllo:ok un orario che non esiste è una risposta storta: errore
          throw STORTA(`orari.${chiave}`);
        }
        tutti.push(istante.toZonedDateTimeISO(ROMA).toPlainDateTime());
      }
    }
    return tutti.toSorted((x, y) => Temporal.PlainDateTime.compare(x, y));
  }

  /** Gli appuntamenti del contatto (per controllare se la prenotazione è già nata, prima di scriverne un'altra). */
  async appuntamenti(contatto: string): Promise<Appuntamento[]> {
    const r = oggetto(await this.#chiama('GET', `/contacts/${encodeURIComponent(contatto)}/appointments`, V_CONTATTI), 'appuntamenti');
    return lista(campo(r, 'events'), 'appuntamenti.events').map((x) => {
      const e = oggetto(x, 'appuntamento');
      return {
        id: idDi(e, 'id', 'appuntamento'), calendarioId: testoFacoltativo(e, 'calendarId', 'appuntamento'), titolo: testoFacoltativo(e, 'title', 'appuntamento'),
        inizio: testoFacoltativo(e, 'startTime', 'appuntamento'), stato: testoFacoltativo(e, 'appointmentStatus', 'appuntamento'),
      };
    });
  }

  /**
   * L'appuntamento da `MINUTI_CALL` minuti nel calendario della call 1, confermato, legato al contatto, con la conferma per email al lead (`toNotify`).
   * Non si ripete alla cieca: se l'errore è `incerto` chi chiama controlla prima gli appuntamenti. Torna l'id.
   */
  async creaAppuntamento(contatto: string, inizio: Temporal.PlainDateTime, titolo: string): Promise<string> {
    const r = oggetto(await this.#chiama('POST', '/calendars/events/appointments', V_CALENDARI, {
      corpo: {
        calendarId: this.#config.calendarioId, locationId: this.#config.locationId, contactId: contatto, title: titolo, appointmentStatus: 'confirmed', toNotify: true,
        ...(this.#config.utenteId === null ? {} : { assignedUserId: this.#config.utenteId }), ...periodo(inizio, MINUTI_CALL),
      },
    }), 'appuntamento');
    return idDi(r, 'id', 'appuntamento');
  }

  /** Sposta lo stesso appuntamento a un altro orario (ripetuta, scrive lo stesso valore: si può ritentare). */
  async spostaAppuntamento(id: string, inizio: Temporal.PlainDateTime): Promise<void> {
    await this.#chiama('PUT', `/calendars/events/appointments/${encodeURIComponent(id)}`, V_CALENDARI, {
      corpo: { calendarId: this.#config.calendarioId, toNotify: true, ...periodo(inizio, MINUTI_CALL) },
    });
  }
}
