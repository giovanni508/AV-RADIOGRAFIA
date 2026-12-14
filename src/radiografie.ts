// Unica porta verso radiografie, risposte e prenotazioni.
// Il lead arriva solo col suo gettone e tocca solo la sua riga; la Regia vuole sempre la persona collegata.
// Postgres (11/12/2026): dove SQLite chiudeva tutto il database con «begin immediate», qui si chiude solo la cosa contesa
// (lucchetti di transazione: l'orario, il contatto, la chiave del modulo); i vincoli unici restano la seconda barriera.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Persona } from './accesso.ts';
import { esegui, intero, riga, righe, testo, transazione, type Db, type Riga } from './database.ts';
import { accoda } from './invii.ts';
import {
  ANNI, CANALI, CONTATTI, eDi, FASCE, MARGINE, prossimaDomanda, PRIORITA, PUBBLICITA, PUNTI, TIPI, VECCHIA,
  type Dati, type NomeDomanda, type NumeroONonSo, type Risposte,
} from './domande.ts';
import { chiaveOrario, pulisci } from './regole.ts';

export const DURATA_LINK_MS = 30 * 86_400_000;
export const GETTONE = /^[A-Za-z0-9_-]{43}$/; // 32 byte casuali in base64url

/** «link» dalla Regia, «nuova» da /r/nuova, «ghl» dall'automazione di GoHighLevel (10/12/2026). */
export type Origine = 'link' | 'nuova' | 'ghl';
export interface Radiografia {
  id: string;
  origine: Origine;
  creataMs: number;
  /** Solo per «ghl»: l'id del contatto in GoHighLevel. */
  ghlContatto: string | null;
  nome: string | null;
  negozio: string | null;
  citta: string | null;
  telefono: string | null;
  consensoMs: number | null;
  apertaMs: number | null;
  finitaMs: number | null;
  aggiornataMs: number | null;
  risposte: Risposte;
  /** `ghlEvento`: l'id dell'appuntamento nel calendario di GoHighLevel, se è stato preso lì. */
  prenotazione: { inizio: Temporal.PlainDateTime; fattaMs: number; ghlEvento: string | null } | null;
  /** Da quale campagna è arrivato (utm_source e utm_campaign dell'attribuzione), se si sa. */
  campagna: { fonte: string | null; nome: string | null } | null;
}

export const nuovoGettone = () => randomBytes(32).toString('base64url');
const impronta = (gettone: string) => createHash('sha256').update(gettone).digest();

const LEGGI = `
  select g.id, g.origine, g.creata_ms, g.ghl_contatto, g.nome, g.negozio, g.citta, g.telefono, g.consenso_ms, g.aperta_ms, g.finita_ms,
         r.tipo, r.tipo_altro, r.punti, r.anni, r.fascia, r.scontrino_cent, r.scontrino_non_so, r.vendite, r.vendite_non_so,
         r.giorni, r.merce_cent, r.merce_non_so, r.vecchia, r.canali, r.pubblicita, r.contatti, r.quanti, r.margine, r.priorita,
         r.aggiornata_ms, p.inizio, p.fatta_ms, p.ghl_evento, a.utm_source, a.utm_campaign
  from radiografie g
  join risposte r on r.radiografia_id = g.id
  left join prenotazioni p on p.radiografia_id = g.id
  left join attribuzioni a on a.radiografia_id = g.id`;

const SQL = {
  perImpronta: `${LEGGI} where g.impronta = $1 and g.scade_ms > $2`,
  perId: `${LEGGI} where g.id = $1`,
  tutte: `${LEGGI} order by g.creata_ms desc, g.id`,
  // Una domanda alla volta (v2): i nomi delle colonne sono scritti qui, mai presi dal modulo.
  domande: {
    tipo: 'update risposte set tipo = $1, tipo_altro = $2, aggiornata_ms = $3 where radiografia_id = $4',
    punti: 'update risposte set punti = $1, aggiornata_ms = $2 where radiografia_id = $3',
    anni: 'update risposte set anni = $1, aggiornata_ms = $2 where radiografia_id = $3',
    fascia: 'update risposte set fascia = $1, aggiornata_ms = $2 where radiografia_id = $3',
    scontrino: 'update risposte set scontrino_cent = $1, scontrino_non_so = $2, aggiornata_ms = $3 where radiografia_id = $4',
    vendite: 'update risposte set vendite = $1, vendite_non_so = $2, aggiornata_ms = $3 where radiografia_id = $4',
    giorni: 'update risposte set giorni = $1, aggiornata_ms = $2 where radiografia_id = $3',
    merce: 'update risposte set merce_cent = $1, merce_non_so = $2, aggiornata_ms = $3 where radiografia_id = $4',
    vecchia: 'update risposte set vecchia = $1, aggiornata_ms = $2 where radiografia_id = $3',
    canali: 'update risposte set canali = $1, aggiornata_ms = $2 where radiografia_id = $3',
    pubblicita: 'update risposte set pubblicita = $1, aggiornata_ms = $2 where radiografia_id = $3',
    // Con «No» il numero dei contatti non ha più senso: si toglie insieme (lo pretende anche il database).
    contatti: "update risposte set contatti = $1, quanti = case when $1 = 'no' then null else quanti end, aggiornata_ms = $2 where radiografia_id = $3",
    quanti: "update risposte set quanti = $1, aggiornata_ms = $2 where radiografia_id = $3 and contatti is not null and contatti <> 'no'",
    margine: 'update risposte set margine = $1, aggiornata_ms = $2 where radiografia_id = $3',
    priorita: 'update risposte set priorita = $1, aggiornata_ms = $2 where radiografia_id = $3',
  } satisfies Record<NomeDomanda, string>,
};

// ---------- lettura: un valore diverso dal previsto è un errore, mai un vuoto ----------
const opzTesto = (r: Riga, c: string) => (r[c] === null ? null : testo(r, c));
const opzIntero = (r: Riga, c: string) => (r[c] === null ? null : intero(r, c));
function scelta<T extends object>(r: Riga, c: string, scelte: T): Extract<keyof T, string> | null {
  const v = opzTesto(r, c);
  if (v === null) return null;
  if (!eDi(scelte, v)) throw new Error(`«${c}» sconosciuto: ${v}`);
  return v;
}
function numero(r: Riga, c: string, nonSo: string): NumeroONonSo | null {
  return intero(r, nonSo) === 1 ? 'non_so' : opzIntero(r, c);
}

function leggi(r: Riga): Radiografia {
  const origine = testo(r, 'origine');
  if (origine !== 'link' && origine !== 'nuova' && origine !== 'ghl') throw new Error(`Origine sconosciuta: ${origine}`);
  const giorni = opzIntero(r, 'giorni');
  if (giorni !== null && giorni !== 5 && giorni !== 6 && giorni !== 7) throw new Error(`Giorni sconosciuti: ${giorni}`);
  const canali = opzTesto(r, 'canali')?.split(',').map((c) => {
    if (!eDi(CANALI, c)) throw new Error(`Canale sconosciuto: ${c}`);
    return c;
  }) ?? null;
  const inizio = opzTesto(r, 'inizio');
  return {
    id: testo(r, 'id'), origine, creataMs: intero(r, 'creata_ms'), ghlContatto: opzTesto(r, 'ghl_contatto'),
    nome: opzTesto(r, 'nome'), negozio: opzTesto(r, 'negozio'), citta: opzTesto(r, 'citta'), telefono: opzTesto(r, 'telefono'),
    consensoMs: opzIntero(r, 'consenso_ms'), apertaMs: opzIntero(r, 'aperta_ms'), finitaMs: opzIntero(r, 'finita_ms'),
    aggiornataMs: opzIntero(r, 'aggiornata_ms'),
    risposte: {
      tipo: scelta(r, 'tipo', TIPI), tipoAltro: opzTesto(r, 'tipo_altro'), punti: scelta(r, 'punti', PUNTI), anni: scelta(r, 'anni', ANNI),
      fascia: scelta(r, 'fascia', FASCE),
      scontrino: numero(r, 'scontrino_cent', 'scontrino_non_so'), vendite: numero(r, 'vendite', 'vendite_non_so'), giorni,
      merce: numero(r, 'merce_cent', 'merce_non_so'), vecchia: scelta(r, 'vecchia', VECCHIA),
      canali, pubblicita: scelta(r, 'pubblicita', PUBBLICITA),
      contatti: scelta(r, 'contatti', CONTATTI), quanti: opzIntero(r, 'quanti'),
      margine: scelta(r, 'margine', MARGINE), priorita: scelta(r, 'priorita', PRIORITA),
    },
    prenotazione: inizio === null ? null : { inizio: Temporal.PlainDateTime.from(inizio), fattaMs: intero(r, 'fatta_ms'), ghlEvento: opzTesto(r, 'ghl_evento') },
    campagna: r['utm_source'] === null && r['utm_campaign'] === null ? null : { fonte: opzTesto(r, 'utm_source'), nome: opzTesto(r, 'utm_campaign') },
  };
}

/** Il risultato si vede quando tutte le domande hanno risposta e, per /r/nuova, il lead ha lasciato i dati col consenso. */
export const finita = (g: Pick<Radiografia, 'origine' | 'consensoMs' | 'risposte'>) =>
  prossimaDomanda(g.risposte) === null && (g.origine !== 'nuova' || g.consensoMs !== null);

async function creaRiga(db: Db, g: { gettone: string; origine: Origine; adessoMs: number; creataDa?: number; chiave?: string; lead?: Omit<Dati, 'telefono'> }): Promise<string> {
  const id = randomUUID();
  await esegui(db, `insert into radiografie (id, impronta, origine, creata_ms, scade_ms, creata_da, chiave, nome, negozio, citta, aperta_ms)
    values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
  [id, impronta(g.gettone), g.origine, g.adessoMs, g.adessoMs + DURATA_LINK_MS, g.creataDa ?? null, g.chiave ?? null,
    g.lead?.nome ?? null, g.lead?.negozio ?? null, g.lead?.citta ?? null, g.origine === 'nuova' ? g.adessoMs : null]);
  await esegui(db, 'insert into risposte (radiografia_id) values ($1)', [id]);
  return id;
}

// ================= lato lead: solo col gettone =================

/** La radiografia di questo gettone, se esiste e non è scaduta. Un gettone storto non arriva nemmeno al database. */
export async function perGettone(db: Db, gettone: string, adessoMs: number): Promise<Radiografia | null> {
  if (!GETTONE.test(gettone)) return null;
  const r = await riga(db, SQL.perImpronta, [impronta(gettone), adessoMs]);
  return r ? leggi(r) : null;
}

/**
 * /r/nuova: il gettone nasce con la pagina d'apertura e arriva col modulo, così due invii fanno una radiografia sola.
 * Se il gettone c'è già si torna quella: chi lo conosce ne ha già la chiave.
 */
export async function nuovaDaGettone(db: Db, gettone: string, adessoMs: number): Promise<Radiografia | null> {
  if (!GETTONE.test(gettone)) return null;
  return transazione(db, async (tx) => {
    const esistente = await perGettone(tx, gettone, adessoMs);
    if (esistente) return esistente;
    if (await riga(tx, 'select 1 from radiografie where impronta = $1', [impronta(gettone)])) return null; // scaduta
    await creaRiga(tx, { gettone, origine: 'nuova', adessoMs });
    return perGettone(tx, gettone, adessoMs);
  }, [`gettone:${impronta(gettone).toString('hex')}`]);
}

export async function segnaAperta(db: Db, g: Radiografia, adessoMs: number): Promise<void> {
  if (g.apertaMs === null) await esegui(db, 'update radiografie set aperta_ms = $1 where id = $2 and aperta_ms is null', [adessoMs, g.id]);
}

const nonSo = (x: NumeroONonSo | null | undefined) => (x === 'non_so' ? 1 : 0);
const valore = (x: NumeroONonSo | null | undefined) => (typeof x === 'number' ? x : null);

/** Salva i campi di una domanda già passati dallo schema; se con questi la radiografia è finita, lo segna. */
export async function salvaDomanda(db: Db, g: Radiografia, nome: NomeDomanda, v: Partial<Risposte>, adessoMs: number): Promise<Radiografia> {
  const parametri: Record<NomeDomanda, (string | number | null)[]> = {
    tipo: [v.tipo ?? null, v.tipoAltro ?? null],
    punti: [v.punti ?? null],
    anni: [v.anni ?? null],
    fascia: [v.fascia ?? null],
    scontrino: [valore(v.scontrino), nonSo(v.scontrino)],
    vendite: [valore(v.vendite), nonSo(v.vendite)],
    giorni: [v.giorni ?? null],
    merce: [valore(v.merce), nonSo(v.merce)],
    vecchia: [v.vecchia ?? null],
    canali: [v.canali?.join(',') ?? null],
    pubblicita: [v.pubblicita ?? null],
    contatti: [v.contatti ?? null],
    quanti: [v.quanti ?? null],
    margine: [v.margine ?? null],
    priorita: [v.priorita ?? null],
  };
  return transazione(db, async (tx) => {
    await esegui(tx, SQL.domande[nome], [...parametri[nome], adessoMs, g.id]);
    return segnaSeFinita(tx, g.id, adessoMs);
  }, [`radiografia:${g.id}`]);
}

/**
 * /r/nuova: i dati personali entrano solo insieme al consenso, e una volta sola.
 * Con GoHighLevel acceso (`ghl` col link del lead) nella stessa transazione parte l'invio del contatto: o tutti e due, o nessuno.
 */
export async function salvaDati(db: Db, g: Radiografia, d: Dati, adessoMs: number, ghl: { link: string } | null = null): Promise<Radiografia> {
  if (g.origine !== 'nuova') throw new Error('I dati si lasciano solo da /r/nuova');
  return transazione(db, async (tx) => {
    const cambiate = await esegui(tx, 'update radiografie set nome = $1, negozio = $2, citta = $3, telefono = $4, consenso_ms = $5 where id = $6 and origine = \'nuova\' and consenso_ms is null',
      [d.nome, d.negozio, d.citta, d.telefono, adessoMs, g.id]);
    if (cambiate === 1 && ghl !== null) await accoda(tx, g.id, 'contatto', { link: ghl.link }, adessoMs);
    return segnaSeFinita(tx, g.id, adessoMs);
  }, [`radiografia:${g.id}`]);
}

async function segnaSeFinita(db: Db, id: string, adessoMs: number): Promise<Radiografia> {
  const r = await riga(db, SQL.perId, [id]);
  if (!r) throw new Error('Radiografia sparita durante il salvataggio');
  const g = leggi(r);
  if (g.finitaMs !== null || !finita(g)) return g;
  await esegui(db, 'update radiografie set finita_ms = $1 where id = $2 and finita_ms is null', [adessoMs, id]);
  return { ...g, finitaMs: adessoMs };
}

/** Gli orari già presi da qualcuno, senza dire da chi (solo quelli presi senza GoHighLevel). */
export async function presi(db: Db): Promise<Set<string>> {
  return new Set((await righe(db, 'select inizio from prenotazioni where ghl_evento is null')).map((r) => testo(r, 'inizio')));
}

/**
 * Prende un orario. Se la radiografia ne aveva già uno, lo cambia. Lo stesso modulo inviato due volte fa una prenotazione sola.
 * Fra il controllo e la scrittura nessun altro prende orari (lucchetto «orari»); il vincolo unico resta come seconda barriera.
 */
export async function prenota(db: Db, g: Radiografia, inizio: Temporal.PlainDateTime, adessoMs: number): Promise<'fatto' | 'preso'> {
  const chiave = chiaveOrario(inizio);
  return transazione(db, async (tx) => {
    const di = await riga(tx, 'select radiografia_id from prenotazioni where inizio = $1 and ghl_evento is null', [chiave]);
    if (di) return testo(di, 'radiografia_id') === g.id ? 'fatto' : 'preso';
    await esegui(tx, `insert into prenotazioni (radiografia_id, inizio, fatta_ms) values ($1, $2, $3)
      on conflict (radiografia_id) do update set inizio = excluded.inizio, fatta_ms = excluded.fatta_ms, ghl_evento = null`, [g.id, chiave, adessoMs]);
    return 'fatto';
  }, ['orari']);
}

// ================= lato GoHighLevel (10/12/2026): li chiama solo la coda degli invii =================

/** La radiografia per id, per la coda degli invii (che non ha né gettone né persona collegata). */
export async function perId(db: Db, id: string): Promise<Radiografia | null> {
  const r = await riga(db, SQL.perId, [id]);
  return r ? leggi(r) : null;
}

/**
 * Il webhook dell'automazione: una radiografia per un contatto già nel CRM, e l'invio che scrive il suo link nel contatto,
 * nella stessa transazione. Lo stesso contatto non ha due radiografie aperte (lucchetto sul contatto, e l'indice del database):
 * se ce n'è una aperta e non scaduta si torna quella, senza link nuovo; una scaduta si chiude prima di aprirne un'altra.
 */
export async function apriDaGhl(db: Db, contatto: string, adessoMs: number, link: (gettone: string) => string): Promise<{ esito: 'creata' | 'gia'; id: string }> {
  return transazione(db, async (tx) => {
    const aperta = await riga(tx, 'select id, scade_ms from radiografie where ghl_contatto = $1 and finita_ms is null and chiusa_ms is null', [contatto]);
    if (aperta && intero(aperta, 'scade_ms') > adessoMs) return { esito: 'gia' as const, id: testo(aperta, 'id') };
    if (aperta) await esegui(tx, 'update radiografie set chiusa_ms = $1 where id = $2', [adessoMs, testo(aperta, 'id')]);
    const gettone = nuovoGettone();
    const id = randomUUID();
    await esegui(tx, `insert into radiografie (id, impronta, origine, creata_ms, scade_ms, ghl_contatto) values ($1, $2, 'ghl', $3, $4, $5)`,
      [id, impronta(gettone), adessoMs, adessoMs + DURATA_LINK_MS, contatto]);
    await esegui(tx, 'insert into risposte (radiografia_id) values ($1)', [id]);
    await accoda(tx, id, 'link', { link: link(gettone) }, adessoMs);
    return { esito: 'creata' as const, id };
  }, [`contatto:${contatto}`]);
}

/** Nome, negozio e città letti dal contatto di GoHighLevel, puliti e accorciati ai limiti delle colonne. Solo per «ghl». */
export async function aggiornaDaGhl(db: Db, id: string, c: { nome: string | null; negozio: string | null; citta: string | null }): Promise<void> {
  const corto = (t: string | null, massimo: number) => {
    const p = pulisci(t ?? '').slice(0, massimo).trim();
    return /[\p{L}\p{N}]/u.test(p) ? p : null;
  };
  await esegui(db, `update radiografie set nome = $1, negozio = $2, citta = $3 where id = $4 and origine = 'ghl'`, [corto(c.nome, 80), corto(c.negozio, 80), corto(c.citta, 60), id]);
}

/** La prenotazione confermata dal calendario di GoHighLevel. Si chiama dentro una transazione. */
export async function salvaPrenotazioneGhl(db: Db, id: string, inizio: Temporal.PlainDateTime, evento: string, adessoMs: number): Promise<void> {
  await esegui(db, `insert into prenotazioni (radiografia_id, inizio, fatta_ms, ghl_evento) values ($1, $2, $3, $4)
    on conflict (radiografia_id) do update set inizio = excluded.inizio, fatta_ms = excluded.fatta_ms, ghl_evento = excluded.ghl_evento`,
  [id, chiaveOrario(inizio), adessoMs, evento]);
}

// ================= lato Regia: sempre con la persona collegata =================

/**
 * Un link nuovo per un lead già noto. Il gettone si vede solo qui, una volta.
 * `chiave` nasce col modulo: lo stesso modulo inviato due volte fa un link solo, e la seconda volta il gettone non c'è più.
 */
export async function creaLink(db: Db, chi: Persona, lead: Omit<Dati, 'telefono'>, chiave: string, adessoMs: number):
  Promise<{ esito: 'fatto'; gettone: string; id: string } | { esito: 'gia'; id: string }> {
  return transazione(db, async (tx) => {
    const prima = await riga(tx, 'select id from radiografie where chiave = $1', [chiave]);
    if (prima) return { esito: 'gia' as const, id: testo(prima, 'id') };
    const gettone = nuovoGettone();
    return { esito: 'fatto' as const, gettone, id: await creaRiga(tx, { gettone, origine: 'link', adessoMs, creataDa: chi.id, chiave, lead }) };
  }, [`chiave:${chiave}`]);
}

export async function tutte(db: Db, _chi: Persona): Promise<Radiografia[]> {
  return (await righe(db, SQL.tutte)).map(leggi);
}

export async function una(db: Db, _chi: Persona, id: string): Promise<Radiografia | null> {
  const r = await riga(db, SQL.perId, [id]);
  return r ? leggi(r) : null;
}
