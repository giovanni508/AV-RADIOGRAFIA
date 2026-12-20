// Il database: Postgres 17 (Supabase in produzione, un Postgres di Homebrew sul Mac e nelle prove). Perché: docs/adr/0003-postgres-e-vercel.md
// Lo schema sta in supabase/migrations: si applica con `npm run migra` (o dall'editor SQL di Supabase), mai all'avvio dell'app.
import postgres from 'postgres';

/** L'ultima migrazione che questo programma conosce. Una prova controlla che sia l'ultimo file di supabase/migrations. */
export const VERSIONE_SCHEMA = '20261220120000';

/** I bigint (millisecondi, conteggi) arrivano come numeri; uno fuori dagli interi sicuri è un errore, mai un valore storpiato. */
const TIPI = {
  bigint: {
    to: 20,
    from: [20],
    serialize: (x: number) => String(x),
    parse: (x: string) => {
      const n = Number(x);
      if (!Number.isSafeInteger(n)) throw new Error(`Un bigint del database non sta in un numero: ${x}`);
      return n;
    },
  },
};
type Tipi = { bigint: number };
export type Pool = postgres.Sql<Tipi>;
export type Tx = postgres.TransactionSql<Tipi>;
/** Il pool o una transazione aperta: le funzioni che leggono e scrivono accettano tutte e due. */
export type Db = Pool | Tx;
export type Riga = Record<string, unknown>;

export interface OpzioniDb {
  /** Connessioni al massimo per questo processo. Online poche: il pooler di Supabase tiene le vere. */
  massimo?: number;
  /** Secondi dopo cui una connessione ferma si chiude. */
  inattivaS?: number;
}

/**
 * Apre il pool. `url` viene dalla variabile DATABASE_URL: online è il pooler di Supabase in modalità «transaction» (porta 6543),
 * che non tiene istruzioni preparate fra una transazione e l'altra, quindi `prepare: false`.
 */
export function apri(url: string, o: OpzioniDb = {}): Pool {
  return postgres(url, {
    prepare: false,
    max: o.massimo ?? 3,
    idle_timeout: o.inattivaS ?? 5,
    connect_timeout: 10,
    types: TIPI,
    onnotice: () => {},
    connection: { application_name: 'radiografia' },
  });
}

/** All'avvio: lo schema è quello che questo programma conosce? Altrimenti non si parte (e il messaggio dice cosa fare). */
export async function controllaSchema(db: Db): Promise<void> {
  let ultima: string | null;
  try {
    const r = await riga(db, 'select max(versione) as v from migrazioni');
    ultima = r?.['v'] === null || r === undefined ? null : testo(r, 'v');
  } catch (e) {
    throw new Error(`Non trovo le tabelle di Radiografia (${e instanceof Error ? e.message : String(e)}). Applica supabase/migrations con «npm run migra» e controlla che l'app si colleghi col ruolo radiografia_app.`, { cause: e });
  }
  if (ultima !== VERSIONE_SCHEMA) throw new Error(`Il database è alla versione ${ultima ?? 'nessuna'}, questo programma vuole la ${VERSIONE_SCHEMA}: applica le migrazioni che mancano.`);
}

// ---------- query: testo SQL con $1, $2… e i valori a parte. Mai valori incollati nel testo ----------
type Valore = string | number | boolean | null | Uint8Array;

export async function righe(db: Db, sql: string, valori: readonly Valore[] = []): Promise<Riga[]> {
  const r: Iterable<Riga> = await db.unsafe(sql, valori as Valore[]);
  return [...r];
}
export async function riga(db: Db, sql: string, valori: readonly Valore[] = []): Promise<Riga | undefined> {
  return (await righe(db, sql, valori))[0];
}
/** Esegue e dice quante righe ha toccato. */
export async function esegui(db: Db, sql: string, valori: readonly Valore[] = []): Promise<number> {
  return (await db.unsafe(sql, valori as Valore[])).count;
}

/**
 * Tutto o niente. `lucchetti`: chiavi da chiudere per tutta la transazione (pg_advisory_xact_lock), così due richieste sulla stessa cosa,
 * anche da due istanze, passano una alla volta. Sostituiscono il «begin immediate» di SQLite, che chiudeva tutto il database.
 * Dentro una transazione già aperta diventa un punto di salvataggio.
 */
export async function transazione<T>(db: Db, lavoro: (tx: Tx) => Promise<T>, lucchetti: readonly string[] = []): Promise<T> {
  const corpo = async (tx: Tx): Promise<T> => {
    for (const chiave of [...new Set(lucchetti)].toSorted()) await tx.unsafe('select pg_advisory_xact_lock(hashtextextended($1, 0))', [chiave]);
    return lavoro(tx);
  };
  // Il tipo di begin() arrotola gli array: qui torna esattamente quello che torna `lavoro`.
  return (await (db as Pool).begin(corpo)) as T;
}

/** Un vincolo unico violato (codice 23505), per riconoscere chi è arrivato secondo. */
export const eDoppione = (e: unknown) => e instanceof postgres.PostgresError && e.code === '23505';

// Le righe si leggono da qui: un tipo diverso dal previsto è un errore, non un valore vuoto.
export function intero(r: Riga | undefined, campo: string): number {
  const v = r?.[campo];
  if (typeof v !== 'number' || !Number.isSafeInteger(v)) throw new Error(`«${campo}» non è un intero`);
  return v;
}
export function testo(r: Riga | undefined, campo: string): string {
  const v = r?.[campo];
  if (typeof v !== 'string') throw new Error(`«${campo}» non è un testo`);
  return v;
}
export function byte(r: Riga | undefined, campo: string): Uint8Array {
  const v = r?.[campo];
  if (!(v instanceof Uint8Array)) throw new Error(`«${campo}» non è binario`);
  return v;
}
