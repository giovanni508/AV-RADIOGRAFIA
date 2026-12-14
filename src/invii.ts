// La coda degli invii verso GoHighLevel (10/12/2026). Ogni scrittura sul CRM è una riga di «invii»: una sola per radiografia e tipo,
// con tentativi, attesa crescente e il motivo dell'ultimo errore, che la Regia mostra.
// Tutto lo stato sta nel database, niente in memoria che un riavvio (o online una funzione che si spegne) farebbe perdere:
// - un invio si prende con una scrittura condizionata (in_corso, con l'ora): due processi non prendono lo stesso; uno rimasto
//   «in_corso» da più di 5 minuti (processo morto a metà) si riprende, quindi dopo un riavvio la coda riparte da sola;
// - il telefono di un contatto da cercare o creare si chiude con un lucchetto in `contatti_ghl`: due radiografie dello stesso numero,
//   anche in due processi insieme, non creano due contatti.
// In un processo gli invii vanno comunque uno alla volta (#inSerie): è solo per non fare richieste in parallelo, la correttezza no.
// Ogni passo si può rifare senza doppioni: i tag e il campo sono scritture che si ripetono uguali; contatto, nota, opportunità e
// appuntamento, se un tentativo prima è rimasto a metà, si cercano in GoHighLevel prima di crearli di nuovo.
import { esegui, intero, riga, righe, testo, transazione, type Db, type Pool, type Riga } from './database.ts';
import { AREE, ELENCO_AREE, PRIORITA } from './domande.ts';
import { ErroreGhl, TAG, TAG_RITORNO, type ClienteGhl, type ConfigGhl } from './ghl.ts';
import { aggiornaDaGhl, perId, salvaPrenotazioneGhl, type Radiografia } from './radiografie.ts';
import { calcola, e164, giornoARoma, GIORNI_AVANTI, MINUTI_CALL, quando } from './regole.ts';
import { areaPriorita, righeCall, spuntiForti, STATI, statoArea } from './spunti.ts';

export type TipoInvio = 'contatto' | 'link' | 'appuntamento';
export type StatoInvio = 'in_coda' | 'in_corso' | 'inviato' | 'errore';
const TIPI: readonly TipoInvio[] = ['contatto', 'link', 'appuntamento'];
const STATI_INVIO: readonly StatoInvio[] = ['in_coda', 'in_corso', 'inviato', 'errore'];

/** Quello che serve per riprendere a metà. Il link del lead (col suo gettone) resta solo finché l'invio non è fatto. */
export interface DatiInvio {
  link?: string;
  contatto?: string;
  nuovo?: boolean;
  /** Passi confermati da GoHighLevel. */
  fatti?: string[];
  /** Passi partiti almeno una volta: se non sono anche «fatti», prima di rifarli si guarda in GoHighLevel. */
  provati?: string[];
  /** Quando è partita la prima creazione del contatto: un doppione nato da lì in poi è il nostro. */
  creazioneMs?: number;
}

export interface Invio {
  id: number;
  radiografiaId: string;
  tipo: TipoInvio;
  stato: StatoInvio;
  tentativi: number;
  prossimoMs: number;
  aggiornatoMs: number;
  errore: string | null;
  dati: DatiInvio;
}

// ---------- lettura: un valore diverso dal previsto è un errore ----------
function leggiDati(j: unknown): DatiInvio {
  if (typeof j !== 'object' || j === null || Array.isArray(j)) throw new Error('«dati» di un invio non è un oggetto');
  const v = (k: string): unknown => (Object.hasOwn(j, k) ? Reflect.get(j, k) : undefined);
  const d: DatiInvio = {};
  const link = v('link'), contatto = v('contatto'), nuovo = v('nuovo'), fatti = v('fatti'), provati = v('provati'), creazioneMs = v('creazioneMs');
  if (typeof link === 'string') d.link = link;
  if (typeof contatto === 'string') d.contatto = contatto;
  if (typeof nuovo === 'boolean') d.nuovo = nuovo;
  if (Array.isArray(fatti)) d.fatti = fatti.filter((x) => typeof x === 'string');
  if (Array.isArray(provati)) d.provati = provati.filter((x) => typeof x === 'string');
  if (typeof creazioneMs === 'number') d.creazioneMs = creazioneMs;
  return d;
}

function leggiInvio(r: Riga): Invio {
  const tipo = TIPI.find((t) => t === testo(r, 'tipo'));
  const stato = STATI_INVIO.find((s) => s === testo(r, 'stato'));
  if (!tipo || !stato) throw new Error(`Invio sconosciuto: ${testo(r, 'tipo')} ${testo(r, 'stato')}`);
  return {
    id: intero(r, 'id'), radiografiaId: testo(r, 'radiografia_id'), tipo, stato, tentativi: intero(r, 'tentativi'),
    prossimoMs: intero(r, 'prossimo_ms'), aggiornatoMs: intero(r, 'aggiornato_ms'),
    errore: r['errore'] === null ? null : testo(r, 'errore'), dati: leggiDati(r['dati']),
  };
}

// ---------- scritture nel database (sincrone: si possono chiamare dentro una transazione) ----------

/** Mette in coda un invio. Se per questa radiografia e questo tipo c'è già, non fa niente: lo stesso invio non parte due volte. */
export async function accoda(db: Db, radiografiaId: string, tipo: TipoInvio, dati: DatiInvio, adessoMs: number): Promise<void> {
  await esegui(db, `insert into invii (radiografia_id, tipo, stato, prossimo_ms, creato_ms, aggiornato_ms, dati) values ($1, $2, 'in_coda', $3, $3, $3, $4::text::jsonb)
    on conflict (radiografia_id, tipo) do nothing`, [radiografiaId, tipo, adessoMs, JSON.stringify(dati)]);
}

export async function inviiDi(db: Db, radiografiaId: string): Promise<Invio[]> {
  return (await righe(db, 'select * from invii where radiografia_id = $1 order by id', [radiografiaId])).map(leggiInvio);
}

export async function tuttiGliInvii(db: Db): Promise<Map<string, Invio[]>> {
  return Map.groupBy((await righe(db, 'select * from invii order by id')).map(leggiInvio), (i) => i.radiografiaId);
}

/** Rimette in coda gli invii finiti in errore (dopo aver corretto il token, per esempio). Gli appuntamenti no: li rifà il lead. */
export async function riprovaErrori(db: Db, adessoMs: number): Promise<number> {
  return esegui(db, `update invii set stato = 'in_coda', tentativi = 0, prossimo_ms = $1, aggiornato_ms = $1 where stato = 'errore' and tipo <> 'appuntamento'`, [adessoMs]);
}

/**
 * Il riassunto per la nota sul contatto: le 5 aree, gli spunti principali, «Cosa vediamo insieme in call», la scheda nella Regia.
 * `regia`: l'indirizzo della Regia, se ce n'è una raggiungibile. Online la Regia non c'è (11/12/2026): la riga del link non si scrive.
 */
export function riassunto(g: Radiografia, regia: string | null): string {
  const r = g.risposte;
  const c = calcola(r);
  const p = areaPriorita(r.priorita);
  const spunti = spuntiForti(r, c);
  return [
    `Radiografia di ${g.negozio ?? 'un negozio senza nome'}${g.finitaMs === null ? '' : `, finita il ${quando(g.finitaMs)} (ora di Roma)`}`,
    '',
    'Le 5 aree, secondo le sue risposte:',
    ...ELENCO_AREE.map((a) => {
      const st = statoArea(a, r, c);
      return `- ${AREE[a]}: ${st === null ? 'non ancora risposto' : STATI[st]}${a === p ? ' (la sua priorità)' : ''}`;
    }),
    `Priorità: ${r.priorita === null ? 'non ancora risposto' : PRIORITA[r.priorita]}`,
    '',
    'Spunti principali:',
    ...(spunti.length === 0 ? ['- Nessuno: mancano dei numeri, li ricostruiamo in call.'] : spunti.map((s) => `- ${s.testo}`)),
    '',
    'Cosa vediamo insieme in call:',
    ...righeCall(r, c).map((x) => `- ${x.area === null ? '' : `${AREE[x.area]}: `}${x.testo}`),
    '',
    // Da quale inserzione è arrivato (utm_campaign e utm_source del suo primo arrivo), se si sa.
    ...(g.campagna?.nome == null ? [] : [`Campagna: ${g.campagna.nome}${g.campagna.fonte === null ? '' : ` (fonte: ${g.campagna.fonte})`}`]),
    ...(regia === null ? [] : [`Scheda completa nella Regia: ${regia}/regia/r/${g.id}`]),
    `rif. radiografia ${g.id}`,
  ].join('\n');
}

export type EsitoPrenota = 'fatto' | 'preso' | 'non-risponde' | 'senza-contatto';

export interface OpzioniCoda {
  /** L'orologio, in millisecondi: nelle prove è finto. */
  ora?: () => number;
  attesaBaseMs?: number;
  massimoTentativi?: number;
  giroMs?: number;
  /**
   * Come far partire un giro senza far aspettare chi ha fatto la richiesta. Sul Mac basta lanciarlo; online (Vercel) va dato alla
   * piattaforma (waitUntil), altrimenti la funzione si ferma appena ha risposto. Se online non c'è modo, lo fa il cron entro un minuto.
   */
  inSottofondo?: (lavoro: () => Promise<unknown>) => void;
  /** Dove si legge la scheda nella Regia, per il link nella nota. null = nessuna Regia raggiungibile (online). */
  regia?: string | null;
}

/** Chi spedisce. Sul Mac uno solo, col suo giro ogni 15 secondi; online lo stesso codice gira chiamato dal cron di Vercel ogni minuto. */
export class Coda {
  static readonly ATTESA_MASSIMA_MS = 3_600_000;
  /** Oltre questo, un invio «in_corso» è di un processo morto e si può riprendere. Le chiamate scadono a 10 s: ne bastano poche. */
  static readonly PRESA_MS = 5 * 60_000;
  /** Dopo una sveglia non si cominciano invii nuovi oltre questo tempo. */
  static readonly GIRO_SVEGLIA_MS = 12_000;
  readonly ghl: ClienteGhl;
  readonly #db: Pool;
  readonly #ora: () => number;
  readonly #baseMs: number;
  readonly #massimo: number;
  readonly #giroMs: number;
  #catena: Promise<void> = Promise.resolve();
  #timer: NodeJS.Timeout | null = null;
  #svegliata = false;
  readonly #inSottofondo: (lavoro: () => Promise<unknown>) => void;
  readonly regia: string | null;

  constructor(db: Pool, ghl: ClienteGhl, o: OpzioniCoda = {}) {
    this.#db = db;
    this.ghl = ghl;
    this.#ora = o.ora ?? Date.now;
    this.#baseMs = o.attesaBaseMs ?? 30_000;
    this.#massimo = o.massimoTentativi ?? 8;
    this.#giroMs = o.giroMs ?? 15_000;
    this.#inSottofondo = o.inSottofondo ?? ((lavoro) => { setImmediate(() => { void lavoro(); }); });
    this.regia = o.regia === undefined ? ghl.config.indirizzo : o.regia;
  }

  get config(): ConfigGhl {
    return this.ghl.config;
  }

  #inSerie<T>(lavoro: () => Promise<T>): Promise<T> {
    const p = this.#catena.then(lavoro);
    this.#catena = p.then(() => undefined, () => undefined);
    return p;
  }

  /** Controlla la coda a intervalli. Quello rimasto a metà da un riavvio si riprende da solo dopo PRESA_MS. */
  avvia(): void {
    this.#timer = setInterval(() => { this.sveglia(); }, this.#giroMs);
    this.#timer.unref();
    this.sveglia();
  }

  /** Si ferma dopo l'invio in corso. */
  async ferma(): Promise<void> {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
    await this.#catena;
  }

  /** Un giro della coda appena possibile (dopo una scrittura che ha messo qualcosa in coda). */
  sveglia(): void {
    if (this.#svegliata) return;
    this.#svegliata = true;
    this.#inSottofondo(async () => {
      this.#svegliata = false;
      // Un giro breve: una prenotazione arrivata intanto aspetta al massimo questo (revisione del 14/12/2026). Il resto lo fa il prossimo giro.
      await this.giro(Coda.GIRO_SVEGLIA_MS).catch((e: unknown) => { console.error(new Date().toISOString(), 'coda GoHighLevel: errore', e); });
    });
  }

  /** Aspetta che la coda abbia finito quello che sta facendo (per le prove e per lo spegnimento). */
  async quiete(): Promise<void> {
    await new Promise((ok) => { setImmediate(ok); });
    await this.#catena;
  }

  /**
   * Fa gli invii il cui momento è arrivato, uno alla volta. Torna quanti ne ha provati.
   * `entroMs`: non ne comincia di nuovi dopo questo tempo (online la funzione del cron ha un minuto in tutto).
   */
  giro(entroMs = Number.POSITIVE_INFINITY): Promise<number> {
    return this.#inSerie(async () => {
      let fatti = 0;
      const provati = new Set<number>();
      const inizio = performance.now();
      for (; fatti < 50 && performance.now() - inizio < entroMs; fatti++) {
        const ms = this.#ora();
        const r = await riga(this.#db, `select id from invii where tipo <> 'appuntamento'
          and ((stato = 'in_coda' and prossimo_ms <= $1) or (stato = 'in_corso' and aggiornato_ms < $2)) order by prossimo_ms, id limit 1`, [ms, ms - Coda.PRESA_MS]);
        if (!r || provati.has(intero(r, 'id'))) break;
        provati.add(intero(r, 'id'));
        const preso = await this.#prendi(intero(r, 'id'));
        if (preso) await this.#lavora(preso);
      }
      return fatti;
    });
  }

  // ---------- un tentativo ----------

  async #salva(id: number, dati: DatiInvio): Promise<void> {
    await esegui(this.#db, 'update invii set dati = $1::text::jsonb, aggiornato_ms = $2 where id = $3', [JSON.stringify(dati), this.#ora(), id]);
  }

  /**
   * Prende un invio per farlo: una sola scrittura condizionata, quindi lo prende un processo solo. Non si prende uno già inviato,
   * né uno «in_corso» da meno di PRESA_MS (lo sta facendo qualcun altro). null se non l'ha preso.
   */
  async #prendi(id: number): Promise<Invio | null> {
    const ms = this.#ora();
    const r = await riga(this.#db, `update invii set stato = 'in_corso', tentativi = tentativi + 1, aggiornato_ms = $1
      where id = $2 and stato <> 'inviato' and (stato <> 'in_corso' or aggiornato_ms < $3) returning *`, [ms, id, ms - Coda.PRESA_MS]);
    return r ? leggiInvio(r) : null;
  }

  /**
   * Il lucchetto sul telefono, nel database. Torna il contatto se è già noto, 'mio' se adesso il telefono è di questo invio;
   * se un altro invio lo tiene da meno di PRESA_MS, si riprova fra poco (errore ripetibile).
   */
  async #lucchetto(telefono: string, invio: number): Promise<{ contatto: string } | 'mio'> {
    const ms = this.#ora();
    // Lucchetto di transazione sul telefono: due istanze che leggono «nessuno» insieme non se lo prendono tutte e due.
    const esito = await transazione(this.#db, async (tx) => {
      const r = await riga(tx, 'select contatto_id, preso_da, preso_ms from contatti_ghl where telefono = $1', [telefono]);
      if (r && r['contatto_id'] !== null) return { contatto: testo(r, 'contatto_id') };
      if (r && r['preso_da'] !== invio && intero(r, 'preso_ms') >= ms - Coda.PRESA_MS) return 'occupato' as const;
      await esegui(tx, `insert into contatti_ghl (telefono, contatto_id, preso_da, preso_ms) values ($1, null, $2, $3)
        on conflict (telefono) do update set preso_da = excluded.preso_da, preso_ms = excluded.preso_ms where contatti_ghl.contatto_id is null`, [telefono, invio, ms]);
      return 'mio' as const;
    }, [`telefono:${telefono}`]);
    if (esito === 'occupato') throw new ErroreGhl('Un’altra radiografia sta cercando lo stesso contatto: riprovo fra poco', { ripetibile: true, incerto: false, attesaMs: 5000 });
    return esito;
  }

  async #riuscito(db: Db, id: number, dati: DatiInvio): Promise<void> {
    const { link: _link, ...senzaLink } = dati; // il gettone del lead non resta nel database oltre il necessario
    await esegui(db, `update invii set stato = 'inviato', errore = null, dati = $1::text::jsonb, aggiornato_ms = $2 where id = $3`, [JSON.stringify(senzaLink), this.#ora(), id]);
  }

  async #fallito(i: Invio, e: unknown): Promise<void> {
    const ms = this.#ora();
    if (!(e instanceof ErroreGhl)) {
      console.error(new Date().toISOString(), `invio ${i.id} (${i.tipo}): errore interno`, e);
      await esegui(this.#db, `update invii set stato = 'errore', errore = 'Errore interno di Radiografia: vedi il registro', aggiornato_ms = $1 where id = $2`, [ms, i.id]);
      return;
    }
    console.warn(new Date().toISOString(), `invio ${i.id} (${i.tipo}), tentativo ${i.tentativi}: ${e.message}`);
    if (!(e.ripetibile && i.tentativi < this.#massimo && i.tipo !== 'appuntamento')) {
      // Finito in errore: il lucchetto sul telefono, se lo teneva, si libera subito.
      await esegui(this.#db, 'delete from contatti_ghl where preso_da = $1 and contatto_id is null', [i.id]);
    }
    if (e.ripetibile && i.tentativi < this.#massimo && i.tipo !== 'appuntamento') {
      const attesa = Math.min(Math.max(e.attesaMs, this.#baseMs * 2 ** (i.tentativi - 1)), Coda.ATTESA_MASSIMA_MS);
      await esegui(this.#db, `update invii set stato = 'in_coda', errore = $1, prossimo_ms = $2, aggiornato_ms = $3 where id = $4`, [e.message, ms + attesa, ms, i.id]);
    } else {
      const motivo = i.tipo === 'appuntamento' && e.incerto ? `${e.message}. Esito incerto: se il lead riprova, prima si controlla il calendario` : e.message;
      await esegui(this.#db, `update invii set stato = 'errore', errore = $1, aggiornato_ms = $2 where id = $3`, [motivo.slice(0, 300), ms, i.id]);
    }
  }

  /** Un tentativo di un invio già preso con #prendi. */
  async #lavora(i: Invio): Promise<void> {
    try {
      const g = await perId(this.#db, i.radiografiaId);
      if (!g) throw new ErroreGhl('La radiografia non c’è più', { ripetibile: false, incerto: false });
      const dati = structuredClone(i.dati);
      if (i.tipo === 'contatto') await this.#contatto(i.id, g, dati);
      else if (i.tipo === 'link') await this.#link(i.id, g, dati);
      else throw new ErroreGhl('Gli appuntamenti partono solo dalla prenotazione', { ripetibile: false, incerto: false });
      await this.#riuscito(this.#db, i.id, dati);
    } catch (e) {
      await this.#fallito(i, e);
    }
  }

  /** Un passo che crea qualcosa: si segna «provato» prima di partire, «fatto» quando GoHighLevel lo conferma. */
  async #passo(id: number, dati: DatiInvio, nome: string, gia: () => Promise<boolean>, fai: () => Promise<void>): Promise<void> {
    if (dati.fatti?.includes(nome)) return;
    if (!(dati.provati?.includes(nome) && await gia())) {
      dati.provati = [...new Set([...(dati.provati ?? []), nome])];
      await this.#salva(id, dati);
      await fai();
    }
    dati.fatti = [...new Set([...(dati.fatti ?? []), nome])];
    await this.#salva(id, dati);
  }

  /**
   * Contatto, tag, campo, nota e (solo per un contatto nuovo) opportunità.
   * Da /r/nuova si cerca il contatto per telefono; dall'automazione di GoHighLevel il contatto è già noto.
   */
  async #contatto(id: number, g: Radiografia, dati: DatiInvio): Promise<void> {
    const ghl = this.ghl;
    if (dati.contatto === undefined) {
      if (g.origine === 'ghl' && g.ghlContatto !== null) {
        dati.contatto = g.ghlContatto;
        dati.nuovo = false;
      } else if (g.origine === 'nuova' && g.telefono !== null && g.nome !== null && g.negozio !== null && g.citta !== null) {
        const telefono = e164(g.telefono);
        if (telefono === null) throw new ErroreGhl('Il telefono non è un numero che GoHighLevel accetta', { ripetibile: false, incerto: false });
        const noto = await this.#lucchetto(telefono, id);
        if (noto !== 'mio') {
          dati.contatto = noto.contatto;
          dati.nuovo = false;
        } else {
          const doppione = await ghl.cercaDoppione(telefono);
          if (doppione) {
            // Se una creazione nostra è rimasta senza risposta, il contatto nato da allora in poi è quello: si va avanti come «nuovo».
            const nostro = dati.creazioneMs !== undefined && doppione.aggiuntoMs !== null && doppione.aggiuntoMs >= dati.creazioneMs - 300_000;
            dati.contatto = doppione.id;
            dati.nuovo = nostro;
          } else {
            dati.creazioneMs ??= this.#ora();
            dati.provati = [...new Set([...(dati.provati ?? []), 'crea'])];
            await this.#salva(id, dati);
            if (dati.link === undefined) throw new ErroreGhl('Manca il link da scrivere nel contatto', { ripetibile: false, incerto: false });
            dati.contatto = await ghl.creaContatto({ nome: g.nome, telefono, negozio: g.negozio, citta: g.citta, link: dati.link });
            dati.nuovo = true;
          }
          await esegui(this.#db, 'update contatti_ghl set contatto_id = $1, preso_da = null, preso_ms = $2 where telefono = $3 and preso_da = $4', [dati.contatto, this.#ora(), telefono, id]);
        }
        await this.#salva(id, dati);
      } else {
        throw new ErroreGhl('Questa radiografia non ha un contatto per GoHighLevel', { ripetibile: false, incerto: false });
      }
    }
    const contatto = dati.contatto;
    const rif = `rif. radiografia ${g.id}`;
    if (dati.nuovo === true) {
      // Tag e campo sono partiti con la creazione del contatto.
      await this.#passo(id, dati, 'nota', async () => (await ghl.note(contatto)).some((n) => n.includes(rif)), () => ghl.creaNota(contatto, riassunto(g, this.regia)));
      await this.#passo(id, dati, 'opportunita', async () => (await ghl.opportunita(contatto)) > 0, () => ghl.creaOpportunita(contatto, `Radiografia · ${g.negozio ?? 'negozio senza nome'}`));
    } else {
      await ghl.aggiungiTag(contatto, [TAG, TAG_RITORNO]);
      if (dati.link !== undefined) await ghl.scriviLink(contatto, dati.link);
      await this.#passo(id, dati, 'nota', async () => (await ghl.note(contatto)).some((n) => n.includes(rif)), () => ghl.creaNota(contatto, riassunto(g, this.regia)));
    }
  }

  /** Il link per un lead dell'automazione: si legge il contatto (deve essere del nostro sub-account) e si scrive il link nel campo. */
  async #link(_id: number, g: Radiografia, dati: DatiInvio): Promise<void> {
    if (g.ghlContatto === null || dati.link === undefined) throw new ErroreGhl('Manca il contatto o il link', { ripetibile: false, incerto: false });
    const c = await this.ghl.leggiContatto(g.ghlContatto);
    if (c.locationId !== this.config.locationId) throw new ErroreGhl('Il contatto è di un altro sub-account di GoHighLevel', { ripetibile: false, incerto: false });
    await aggiornaDaGhl(this.#db, g.id, c);
    await this.ghl.scriviLink(c.id, dati.link);
  }

  // ---------- prenotazione: si fa subito, mentre il lead aspetta ----------

  /** Gli orari liberi della call 1 dal giorno dopo, per 7 giorni. null = GoHighLevel non risponde: niente orari inventati. */
  async orari(adesso: Temporal.Instant): Promise<Temporal.PlainDateTime[] | null> {
    try {
      return await this.ghl.orariLiberi(giornoARoma(adesso).add({ days: 1 }), GIORNI_AVANTI);
    } catch (e) {
      if (!(e instanceof ErroreGhl)) throw e;
      console.warn(new Date().toISOString(), `orari della call 1: ${e.message}`);
      return null;
    }
  }

  /**
   * Prende l'orario nel calendario della call 1, legato al contatto. La prenotazione si salva qui solo se GoHighLevel la conferma.
   * `link` è il link del lead, per scriverlo nel contatto se non c'è ancora.
   */
  prenota(g: Radiografia, inizio: Temporal.PlainDateTime, link: string): Promise<EsitoPrenota> {
    return this.#inSerie(async () => {
      if (g.prenotazione?.ghlEvento && g.prenotazione.inizio.equals(inizio)) return 'fatto';
      const trovato = await this.#contattoPerPrenotare(g, link);
      if (trovato === 'senza') return 'senza-contatto';
      if (trovato === null) return 'non-risponde';
      const contatto = trovato.id;
      let liberi: Temporal.PlainDateTime[];
      try {
        liberi = await this.ghl.orariLiberi(inizio.toPlainDate(), 1);
      } catch (e) {
        if (!(e instanceof ErroreGhl)) throw e;
        console.warn(new Date().toISOString(), `prenotazione, orari: ${e.message}`);
        return 'non-risponde';
      }
      if (!liberi.some((o) => o.equals(inizio))) return 'preso';

      await accoda(this.#db, g.id, 'appuntamento', {}, this.#ora());
      const r = await riga(this.#db, `select id from invii where radiografia_id = $1 and tipo = 'appuntamento'`, [g.id]);
      if (!r) throw new Error('Invio dell’appuntamento sparito');
      // Un inviato si riprende per spostare l'orario: qui «inviato» non vale come fermo, quindi lo si rimette in coda prima di prenderlo.
      await esegui(this.#db, `update invii set stato = 'in_coda' where id = $1 and stato = 'inviato'`, [intero(r, 'id')]);
      const i = await this.#prendi(intero(r, 'id'));
      if (!i) return 'non-risponde'; // la sta facendo un'altra richiesta dello stesso lead in questo momento
      const dati = structuredClone(i.dati);
      try {
        const rif = `rif ${g.id.slice(0, 8)}`;
        let evento = g.prenotazione?.ghlEvento ?? null;
        if (evento === null && dati.provati?.includes('appuntamento')) {
          // Un tentativo prima è rimasto senza risposta: se l'appuntamento è nato lo stesso, si usa quello.
          const trovato = (await this.ghl.appuntamenti(contatto)).find((a) => a.calendarioId === this.config.calendarioId && a.titolo?.includes(rif) === true && a.stato !== 'cancelled');
          evento = trovato?.id ?? null;
        }
        if (evento === null) {
          dati.provati = [...new Set([...(dati.provati ?? []), 'appuntamento'])];
          await this.#salva(i.id, dati);
          evento = await this.ghl.creaAppuntamento(contatto, inizio, MINUTI_CALL, `Call 1 · Radiografia · ${g.negozio ?? 'negozio senza nome'} · ${rif}`);
        } else {
          await this.ghl.spostaAppuntamento(evento, inizio, MINUTI_CALL);
        }
        const fatto = evento;
        await transazione(this.#db, async (tx) => {
          await salvaPrenotazioneGhl(tx, g.id, inizio, fatto, this.#ora());
          await this.#riuscito(tx, i.id, { ...dati, contatto });
        });
        return 'fatto';
      } catch (e) {
        await this.#fallito(i, e);
        if (e instanceof ErroreGhl) return 'non-risponde';
        throw e;
      }
    });
  }

  /** L'id del contatto per l'appuntamento; 'senza' se la radiografia non ne ha uno (link della Regia); null se GoHighLevel non risponde. */
  async #contattoPerPrenotare(g: Radiografia, link: string): Promise<{ id: string } | 'senza' | null> {
    if (g.origine === 'ghl' && g.ghlContatto !== null) {
      // Lead dell'automazione (SPEC, I33): nota e tag partono quando prenota, non prima.
      await accoda(this.#db, g.id, 'contatto', {}, this.#ora());
      this.sveglia();
      return { id: g.ghlContatto };
    }
    if (g.origine !== 'nuova' || g.consensoMs === null) return 'senza';
    await accoda(this.#db, g.id, 'contatto', { link }, this.#ora()); // se il consenso è arrivato quando GoHighLevel era spento
    const r = await riga(this.#db, `select * from invii where radiografia_id = $1 and tipo = 'contatto'`, [g.id]);
    if (!r) throw new Error('Invio del contatto sparito');
    let i = leggiInvio(r);
    if (i.stato !== 'inviato') {
      const preso = await this.#prendi(i.id);
      if (!preso) return null; // lo sta facendo un altro processo: il lead riprova fra poco
      await this.#lavora(preso);
      const dopo = await riga(this.#db, 'select * from invii where id = $1', [i.id]);
      if (!dopo) throw new Error('Invio del contatto sparito');
      i = leggiInvio(dopo);
    }
    return i.stato === 'inviato' && i.dati.contatto !== undefined ? { id: i.dati.contatto } : null;
  }
}
