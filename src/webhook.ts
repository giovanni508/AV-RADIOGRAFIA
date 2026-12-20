// Il webhook verso il CRM (20/12/2026): i dati della radiografia partono verso un Workflow di GoHighLevel col trigger «Inbound Webhook».
// Il workflow cerca o crea il contatto (per telefono), scrive i campi personalizzati e porta la persona nella pipeline «Radiografia».
// Due eventi: `radiografia_completata` (il lead ha visto il risultato) e `call_prenotata` (ha preso la call 1).
//
// Come l'altra coda (invii.ts) è affidabile: ogni invio è una riga in `webhook_invii`, con tentativi, attesa crescente e l'ultimo errore.
// Una riga per radiografia ed evento: lo stesso evento non parte due volte; una prenotazione cambiata (altro orario) riparte.
// Il payload si costruisce al momento dell'invio, dai dati di allora: è sempre quello più recente.
// Il link personale del lead (col suo gettone) sta nella riga solo finché l'invio non è fatto.
// Niente nel registro contiene l'indirizzo del webhook (è un segreto: chi lo conosce può scrivere nel CRM) né dati del lead.
import { AREE, ANNI, CANALI, CONTATTI, ELENCO_AREE, FASCE, MARGINE, PRIORITA, PUBBLICITA, PUNTI, TIPI, VECCHIA, type Area } from './domande.ts';
import { esegui, intero, riga, righe, testo, type Db, type Pool, type Riga } from './database.ts';
import { perId, type Radiografia } from './radiografie.ts';
import { calcola, e164, orarioBreve, ROMA } from './regole.ts';
import { righeCall, spuntiForti, STATI, statoArea } from './spunti.ts';

export type EventoCrm = 'radiografia_completata' | 'call_prenotata';
export const EVENTI_CRM: readonly EventoCrm[] = ['radiografia_completata', 'call_prenotata'];
type StatoInvioCrm = 'in_coda' | 'in_corso' | 'inviato' | 'errore';

// ================= configurazione =================

export interface ConfigCrm {
  /** L'indirizzo del webhook in ingresso del workflow. Segreto: solo variabile d'ambiente. */
  url: string;
}

/**
 * `CRM_WEBHOOK_URL`: vuota = spento, nessun invio. Piena: dev'essere un indirizzo https (http://127.0.0.1 solo per le prove).
 * Storta: l'app non parte e lo dice, senza mai scrivere il valore.
 */
export function leggiConfigCrm(env: Record<string, string | undefined>): ConfigCrm | null {
  const v = (env['CRM_WEBHOOK_URL'] ?? '').trim();
  if (v === '') return null;
  const buono = /^https:\/\/[a-z0-9.-]+(?::\d+)?\/[\x21-\x7e]{8,400}$/.test(v) || /^http:\/\/127\.0\.0\.1:\d+\/[\x21-\x7e]*$/.test(v);
  if (!buono) throw new Error('CRM_WEBHOOK_URL non è un indirizzo https:// completo del webhook del workflow di GoHighLevel. Per spegnere l’invio al CRM svuota la variabile.');
  return { url: v };
}

// ================= il payload =================

/** Il contratto con il workflow di GoHighLevel: ogni chiave è un campo da mappare. Le chiavi senza valore non ci sono. */
export interface PayloadCrm {
  evento: EventoCrm;
  radiografia_id: string;
  contact_id?: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  phone?: string;
  negozio?: string;
  citta?: string;
  consenso?: boolean;
  consenso_il?: string;
  link_radiografia?: string;
  tipo_negozio?: string;
  punti_vendita?: string;
  anni_attivita?: string;
  priorita?: string;
  fascia_incasso?: string;
  scontrino_medio?: number;
  vendite_al_giorno?: number;
  giorni_apertura?: number;
  incasso_mensile_calcolato?: number;
  valore_merce?: number;
  quota_merce_vecchia?: string;
  soldi_fermi_da?: number;
  soldi_fermi_a?: number;
  canali_clienti_nuovi?: string;
  spesa_pubblicita?: string;
  contatti_clienti?: string;
  numero_contatti?: number;
  margine_noto?: string;
  stato_vendite?: string;
  stato_magazzino?: string;
  stato_clienti_nuovi?: string;
  stato_clienti_tornano?: string;
  stato_numeri?: string;
  spunti_principali?: string;
  cosa_vediamo_in_call?: string;
  negozio_grande: boolean;
  completata_il?: string;
  call_prenotata_il?: string;
  call_prenotata_testo?: string;
  utm_source?: string;
  utm_campaign?: string;
}

const iso = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(ROMA).toString({ smallestUnit: 'second', timeZoneName: 'never' });
const euro = (cent: number) => Math.round(cent / 100);
const AREA_STATO: Record<Area, keyof PayloadCrm> = {
  vendite: 'stato_vendite', magazzino: 'stato_magazzino', nuovi: 'stato_clienti_nuovi', tornano: 'stato_clienti_tornano', numeri: 'stato_numeri',
};

/**
 * Il payload di una radiografia per un evento. Funzione pura (niente rete né database): le prove la guardano campo per campo.
 * `link`: il link personale del lead, se si conosce. Conti e stati sono quelli del risultato che il lead ha visto.
 */
export function costruisciPayload(g: Radiografia, evento: EventoCrm, link: string | null): PayloadCrm {
  const r = g.risposte;
  const c = calcola(r);
  const nome = g.nome?.trim() ?? '';
  const spazio = nome.indexOf(' ');
  const telefono = g.telefono === null ? null : e164(g.telefono) ?? g.telefono;
  const spunti = spuntiForti(r, c);
  const call = righeCall(r, c);
  const p: PayloadCrm = { evento, radiografia_id: g.id, negozio_grande: r.fascia === 'f25_50' || r.fascia === 'oltre50' };
  const metti = <K extends keyof PayloadCrm>(k: K, v: PayloadCrm[K] | null | undefined) => { if (v !== null && v !== undefined && v !== '') p[k] = v; };

  metti('contact_id', g.ghlContatto);
  metti('full_name', nome);
  metti('first_name', spazio === -1 ? nome : nome.slice(0, spazio));
  metti('last_name', spazio === -1 ? '' : nome.slice(spazio + 1).trim());
  metti('phone', telefono);
  metti('negozio', g.negozio);
  metti('citta', g.citta);
  if (g.consensoMs !== null) { p.consenso = true; p.consenso_il = iso(g.consensoMs); }
  metti('link_radiografia', link);
  metti('tipo_negozio', r.tipo === null ? null : r.tipo === 'altro' && r.tipoAltro !== null ? `Altro: ${r.tipoAltro}` : TIPI[r.tipo]);
  metti('punti_vendita', r.punti === null ? null : PUNTI[r.punti]);
  metti('anni_attivita', r.anni === null ? null : ANNI[r.anni]);
  metti('priorita', r.priorita === null ? null : PRIORITA[r.priorita]);
  metti('fascia_incasso', r.fascia === null ? null : FASCE[r.fascia].testo);
  // «Non lo so» resta fuori: nel CRM un campo vuoto vuol dire «non lo sa», mai zero.
  metti('scontrino_medio', typeof r.scontrino === 'number' ? euro(r.scontrino) : null);
  metti('vendite_al_giorno', typeof r.vendite === 'number' ? r.vendite : null);
  metti('giorni_apertura', r.giorni);
  metti('incasso_mensile_calcolato', c.incasso.tipo === 'ok' ? euro(c.incasso.meseCent) : null);
  metti('valore_merce', typeof r.merce === 'number' ? euro(r.merce) : null);
  metti('quota_merce_vecchia', r.vecchia === null ? null : VECCHIA[r.vecchia]);
  if (c.merce.tipo === 'ok') {
    metti('soldi_fermi_da', c.merce.daCent === null ? null : euro(c.merce.daCent));
    metti('soldi_fermi_a', c.merce.aCent === null ? null : euro(c.merce.aCent));
  }
  metti('canali_clienti_nuovi', r.canali === null ? null : r.canali.map((x) => CANALI[x]).join(', '));
  metti('spesa_pubblicita', r.pubblicita === null ? null : PUBBLICITA[r.pubblicita]);
  metti('contatti_clienti', r.contatti === null ? null : CONTATTI[r.contatti]);
  metti('numero_contatti', r.quanti);
  metti('margine_noto', r.margine === null ? null : MARGINE[r.margine]);
  for (const a of ELENCO_AREE) {
    const st = statoArea(a, r, c);
    metti(AREA_STATO[a] as 'stato_vendite', st === null ? null : STATI[st]);
  }
  metti('spunti_principali', spunti.map((s) => `- ${s.testo}`).join('\n'));
  metti('cosa_vediamo_in_call', call.map((x) => `- ${x.area === null ? '' : `${AREE[x.area]}: `}${x.testo}`).join('\n'));
  metti('completata_il', g.finitaMs === null ? null : iso(g.finitaMs));
  if (evento === 'call_prenotata' && g.prenotazione !== null) {
    p.call_prenotata_il = g.prenotazione.inizio.toZonedDateTime(ROMA).toString({ smallestUnit: 'second', timeZoneName: 'never' });
    p.call_prenotata_testo = orarioBreve(g.prenotazione.inizio);
  }
  metti('utm_source', g.campagna?.fonte);
  metti('utm_campaign', g.campagna?.nome);
  return p;
}

/** Senza telefono né contatto del CRM il workflow non saprebbe di chi sono i dati: in quel caso non si invia nulla. */
export const haContatto = (g: Pick<Radiografia, 'telefono' | 'ghlContatto'>) => g.telefono !== null || g.ghlContatto !== null;

// ================= la coda =================

export interface OpzioniCrm {
  /** L'orologio, in millisecondi: nelle prove è finto. */
  ora?: () => number;
  attesaBaseMs?: number;
  massimoTentativi?: number;
  /** La rete: nelle prove è finta. */
  fetch?: typeof fetch;
  scadenzaMs?: number;
  /** Come far partire un giro dopo la risposta al lead (online: waitUntil di Vercel). */
  inSottofondo?: (lavoro: () => Promise<unknown>) => void;
}

interface InvioCrm {
  id: number;
  radiografiaId: string;
  evento: EventoCrm;
  stato: StatoInvioCrm;
  tentativi: number;
  link: string | null;
}

function leggiInvioCrm(r: Riga): InvioCrm {
  const evento = EVENTI_CRM.find((e) => e === testo(r, 'evento'));
  if (!evento) throw new Error(`Evento del CRM sconosciuto: ${testo(r, 'evento')}`);
  const dati: unknown = r['dati'];
  const link = typeof dati === 'object' && dati !== null && Object.hasOwn(dati, 'link') ? Reflect.get(dati, 'link') : undefined;
  return {
    id: intero(r, 'id'), radiografiaId: testo(r, 'radiografia_id'), evento,
    stato: (['in_coda', 'in_corso', 'inviato', 'errore'] as const).find((s) => s === testo(r, 'stato')) ?? 'errore',
    tentativi: intero(r, 'tentativi'), link: typeof link === 'string' ? link : null,
  };
}

/** Mette in coda un evento. Il «completata» non riparte se c'è già; la «prenotata» sì (l'orario può essere cambiato). */
export async function accodaCrm(db: Db, radiografiaId: string, evento: EventoCrm, link: string | null, adessoMs: number): Promise<void> {
  const dati = JSON.stringify(link === null ? {} : { link });
  await esegui(db, evento === 'call_prenotata'
    ? `insert into webhook_invii (radiografia_id, evento, stato, prossimo_ms, creato_ms, aggiornato_ms, dati) values ($1, $2, 'in_coda', $3, $3, $3, $4::text::jsonb)
       on conflict (radiografia_id, evento) do update set stato = 'in_coda', tentativi = 0, errore = null, prossimo_ms = excluded.prossimo_ms,
         aggiornato_ms = excluded.aggiornato_ms, dati = excluded.dati where webhook_invii.stato <> 'in_corso'`
    : `insert into webhook_invii (radiografia_id, evento, stato, prossimo_ms, creato_ms, aggiornato_ms, dati) values ($1, $2, 'in_coda', $3, $3, $3, $4::text::jsonb)
       on conflict (radiografia_id, evento) do nothing`, [radiografiaId, evento, adessoMs, dati]);
}

/** Per la Regia e per le prove: gli invii di una radiografia. */
export async function inviiCrmDi(db: Db, radiografiaId: string): Promise<{ evento: EventoCrm; stato: StatoInvioCrm; tentativi: number; errore: string | null }[]> {
  return (await righe(db, 'select * from webhook_invii where radiografia_id = $1 order by id', [radiografiaId])).map((r) => ({
    ...leggiInvioCrm(r), errore: r['errore'] === null ? null : testo(r, 'errore'),
  })).map(({ evento, stato, tentativi, errore }) => ({ evento, stato, tentativi, errore }));
}

/** Rimette in coda gli invii finiti in errore (dopo aver sistemato l'indirizzo del webhook, per esempio). */
export async function riprovaErroriCrm(db: Db, adessoMs: number): Promise<number> {
  return esegui(db, `update webhook_invii set stato = 'in_coda', tentativi = 0, prossimo_ms = $1, aggiornato_ms = $1 where stato = 'errore'`, [adessoMs]);
}

export class ErroreInvio extends Error {
  readonly ripetibile: boolean;
  constructor(motivo: string, ripetibile: boolean) {
    super(motivo.slice(0, 300));
    this.ripetibile = ripetibile;
  }
}

/** Chi spedisce al CRM. Sul Mac ha il suo giro (con `sveglia`); online lo chiama il cron e, dopo ogni risposta, `sveglia`. */
export class WebhookCrm {
  static readonly ATTESA_MASSIMA_MS = 3_600_000;
  static readonly PRESA_MS = 5 * 60_000;
  readonly #db: Pool;
  readonly #url: string;
  readonly #ora: () => number;
  readonly #baseMs: number;
  readonly #massimo: number;
  readonly #fetch: typeof fetch;
  readonly #scadenzaMs: number;
  readonly #inSottofondo: (lavoro: () => Promise<unknown>) => void;
  #catena: Promise<void> = Promise.resolve();
  #svegliata = false;
  #timer: NodeJS.Timeout | null = null;

  constructor(db: Pool, config: ConfigCrm, o: OpzioniCrm = {}) {
    this.#db = db;
    this.#url = config.url;
    this.#ora = o.ora ?? Date.now;
    this.#baseMs = o.attesaBaseMs ?? 30_000;
    this.#massimo = o.massimoTentativi ?? 8;
    this.#fetch = o.fetch ?? fetch;
    this.#scadenzaMs = o.scadenzaMs ?? 10_000;
    this.#inSottofondo = o.inSottofondo ?? ((lavoro) => { setImmediate(() => { void lavoro(); }); });
  }

  /** Controlla la coda a intervalli (sul Mac). */
  avvia(giroMs = 15_000): void {
    this.#timer = setInterval(() => { this.sveglia(); }, giroMs);
    this.#timer.unref();
    this.sveglia();
  }

  async ferma(): Promise<void> {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
    await this.#catena;
  }

  /** Un giro appena possibile, senza far aspettare chi ha fatto la richiesta. */
  sveglia(): void {
    if (this.#svegliata) return;
    this.#svegliata = true;
    this.#inSottofondo(async () => {
      this.#svegliata = false;
      await this.giro(12_000).catch((e: unknown) => { console.error(new Date().toISOString(), 'coda CRM: errore', e); });
    });
  }

  async quiete(): Promise<void> {
    await new Promise((ok) => { setImmediate(ok); });
    await this.#catena;
  }

  /** Fa gli invii il cui momento è arrivato, uno alla volta. Torna quanti ne ha provati. */
  giro(entroMs = Number.POSITIVE_INFINITY): Promise<number> {
    const p = this.#catena.then(async () => {
      let fatti = 0;
      const provati = new Set<number>();
      const inizio = performance.now();
      for (; fatti < 30 && performance.now() - inizio < entroMs; fatti++) {
        const ms = this.#ora();
        // La prenotata aspetta il suo «completata»: se i due riprovassero in ordine inverso, l'opportunità tornerebbe indietro di fase.
        const r = await riga(this.#db, `select w.id from webhook_invii w
          where ((w.stato = 'in_coda' and w.prossimo_ms <= $1) or (w.stato = 'in_corso' and w.aggiornato_ms < $2))
            and (w.evento = 'radiografia_completata' or not exists (
              select 1 from webhook_invii c where c.radiografia_id = w.radiografia_id and c.evento = 'radiografia_completata' and c.stato <> 'inviato'))
          order by w.prossimo_ms, w.id limit 1`, [ms, ms - WebhookCrm.PRESA_MS]);
        if (!r || provati.has(intero(r, 'id'))) break;
        provati.add(intero(r, 'id'));
        const preso = await this.#prendi(intero(r, 'id'));
        if (preso) await this.#lavora(preso);
      }
      return fatti;
    });
    this.#catena = p.then(() => undefined, () => undefined);
    return p;
  }

  async #prendi(id: number): Promise<InvioCrm | null> {
    const ms = this.#ora();
    const r = await riga(this.#db, `update webhook_invii set stato = 'in_corso', tentativi = tentativi + 1, aggiornato_ms = $1
      where id = $2 and stato <> 'inviato' and (stato <> 'in_corso' or aggiornato_ms < $3) returning *`, [ms, id, ms - WebhookCrm.PRESA_MS]);
    return r ? leggiInvioCrm(r) : null;
  }

  async #lavora(i: InvioCrm): Promise<void> {
    try {
      const g = await perId(this.#db, i.radiografiaId);
      if (!g) throw new ErroreInvio('La radiografia non c’è più', false);
      if (!haContatto(g)) throw new ErroreInvio('Questa radiografia non ha né telefono né contatto: niente da inviare', false);
      await this.#invia(costruisciPayload(g, i.evento, i.link));
      // Il gettone del lead non resta nel database oltre il necessario.
      await esegui(this.#db, `update webhook_invii set stato = 'inviato', errore = null, dati = '{}'::jsonb, aggiornato_ms = $1 where id = $2`, [this.#ora(), i.id]);
    } catch (e) {
      await this.#fallito(i, e);
    }
  }

  async #invia(payload: PayloadCrm): Promise<void> {
    let risposta: Response;
    try {
      risposta = await this.#fetch(this.#url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'Radiografia' },
        body: JSON.stringify(payload),
        redirect: 'error',
        signal: AbortSignal.timeout(this.#scadenzaMs),
      });
    } catch {
      throw new ErroreInvio('Il CRM non risponde (rete o scadenza)', true);
    }
    void risposta.body?.cancel();
    if (risposta.ok) return;
    const s = risposta.status;
    if (s === 429 || s >= 500) throw new ErroreInvio(`Il CRM ha risposto ${s}: riprovo`, true);
    throw new ErroreInvio(`Il CRM ha rifiutato l’invio (${s}): controlla l’indirizzo del webhook e che il workflow sia pubblicato`, false);
  }

  async #fallito(i: InvioCrm, e: unknown): Promise<void> {
    const ms = this.#ora();
    if (!(e instanceof ErroreInvio)) {
      console.error(new Date().toISOString(), `invio CRM ${i.id}: errore interno`, e);
      await esegui(this.#db, `update webhook_invii set stato = 'errore', errore = 'Errore interno di Radiografia: vedi il registro', aggiornato_ms = $1 where id = $2`, [ms, i.id]);
      return;
    }
    console.warn(new Date().toISOString(), `invio CRM ${i.id} (${i.evento}), tentativo ${i.tentativi}: ${e.message}`);
    if (e.ripetibile && i.tentativi < this.#massimo) {
      const attesa = Math.min(this.#baseMs * 2 ** (i.tentativi - 1), WebhookCrm.ATTESA_MASSIMA_MS);
      await esegui(this.#db, `update webhook_invii set stato = 'in_coda', errore = $1, prossimo_ms = $2, aggiornato_ms = $3 where id = $4`, [e.message, ms + attesa, ms, i.id]);
    } else {
      await esegui(this.#db, `update webhook_invii set stato = 'errore', errore = $1, aggiornato_ms = $2 where id = $3`, [e.message, ms, i.id]);
    }
  }
}
