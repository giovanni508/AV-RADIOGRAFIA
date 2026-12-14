// Un Postgres usa e getta per le prove: lo stesso motore della produzione (Postgres 17), mai un finto.
// Si accende una volta per tutto `npm test` (globalSetup, sotto), su TCP 127.0.0.1 con una porta libera, senza socket unix
// (il percorso della cartella temporanea sarebbe troppo lungo), e si butta alla fine. Ogni prova ha il suo database, copiato
// in un attimo da un modello con le migrazioni già applicate, e ci si collega col ruolo dell'app (radiografia_app), come online.
// Ci sono anche i ruoli anon e authenticated che Supabase crea da sé: servono a provare che con quelli non si legge niente.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';

const BIN = process.env['PG_BIN'] ?? '/opt/homebrew/opt/postgresql@17/bin';
const FILE_PORTA = join(tmpdir(), 'radiografia-prove-postgres.json');
export const PASSWORD_APP = 'password-solo-per-le-prove';
export const MODELLO = 'modello';

/** Le migrazioni in ordine, come le applica `npm run migra`. */
export function migrazioni(): { versione: string; nome: string; sql: string }[] {
  const cartella = new URL('../supabase/migrations/', import.meta.url);
  return readdirSync(cartella).filter((f) => /^\d{14}_.+\.sql$/.test(f)).toSorted().map((f) => ({
    versione: f.slice(0, 14), nome: f, sql: readFileSync(new URL(f, cartella), 'utf8'),
  }));
}

async function portaLibera(): Promise<number> {
  return new Promise((ok, no) => {
    const s = createServer();
    s.once('error', no);
    s.listen(0, '127.0.0.1', () => {
      const a = s.address();
      const porta = typeof a === 'object' && a !== null ? a.port : 0;
      s.close(() => { ok(porta); });
    });
  });
}

let processo: ReturnType<typeof spawn> | null = null;
let cartella = '';

/** Accende il Postgres delle prove e prepara il database modello. Lo chiama node --test una volta sola (--test-global-setup). */
export async function globalSetup(): Promise<void> {
  cartella = mkdtempSync(join(tmpdir(), 'radiografia-pg-'));
  const dati = join(cartella, 'dati');
  execFileSync(join(BIN, 'initdb'), ['-D', dati, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C', '--no-sync'], { stdio: 'ignore' });
  const porta = await portaLibera();
  processo = spawn(join(BIN, 'postgres'), [
    '-D', dati, '-p', String(porta), '-c', 'listen_addresses=127.0.0.1', '-c', "unix_socket_directories=", '-c', 'fsync=off',
    '-c', 'synchronous_commit=off', '-c', 'full_page_writes=off', '-c', 'max_connections=400', '-c', 'log_min_messages=fatal',
  ], { stdio: 'ignore' });
  const admin = postgres({ host: '127.0.0.1', port: porta, user: 'postgres', database: 'postgres', onnotice: () => {}, max: 1 });
  for (let i = 0; ; i++) {
    try {
      await admin.unsafe('select 1');
      break;
    } catch (e) {
      if (i > 100) throw e;
      await new Promise((ok) => { setTimeout(ok, 100); });
    }
  }
  await admin.unsafe('create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;').simple();
  await admin.unsafe(`create database ${MODELLO}`);
  await admin.end();
  const modello = postgres({ host: '127.0.0.1', port: porta, user: 'postgres', database: MODELLO, onnotice: () => {}, max: 1 });
  for (const m of migrazioni()) await modello.unsafe(m.sql).simple();
  // La password del ruolo dell'app si mette a mano anche online (docs/messa-online.md): qui è quella delle prove.
  await modello.unsafe(`alter role radiografia_app login password '${PASSWORD_APP}'`);
  await modello.end();
  // La porta passa ai processi delle prove (node --test li fa nascere da qui, con queste variabili): due «npm test» insieme
  // non si pestano i piedi. Il file resta come riserva per chi lancia un file di prova da solo mentre un altro giro è acceso.
  process.env['RADIOGRAFIA_PG_PORTA'] = String(porta);
  writeFileSync(FILE_PORTA, JSON.stringify({ porta, pid: process.pid }));
}

export async function globalTeardown(): Promise<void> {
  processo?.kill('SIGINT');
  await new Promise((ok) => { setTimeout(ok, 300); });
  rmSync(cartella, { recursive: true, force: true });
  // Il file della porta si toglie solo se è ancora il nostro.
  try {
    if (readFileSync(FILE_PORTA, 'utf8').includes(`"pid":${process.pid}`)) rmSync(FILE_PORTA, { force: true });
  } catch { /* già tolto */ }
}

export function portaProve(): number {
  const daEnv = Number(process.env['RADIOGRAFIA_PG_PORTA']);
  if (Number.isSafeInteger(daEnv) && daEnv > 0) return daEnv;
  try {
    const j: unknown = JSON.parse(readFileSync(FILE_PORTA, 'utf8'));
    const porta = typeof j === 'object' && j !== null ? Reflect.get(j, 'porta') : undefined;
    if (typeof porta === 'number') return porta;
  } catch { /* sotto */ }
  throw new Error('Il Postgres delle prove non è acceso: lancia le prove con «npm test»');
}

let numero = 0;
/** Un database nuovo per una prova, copiato dal modello. Torna gli indirizzi per l'app (radiografia_app) e per l'amministratore. */
export async function databaseNuovo(): Promise<{ nome: string; urlApp: string; urlAdmin: string }> {
  const porta = portaProve();
  const nome = `prova_${process.pid}_${++numero}_${Date.now().toString(36)}`;
  const admin = postgres({ host: '127.0.0.1', port: porta, user: 'postgres', database: 'postgres', onnotice: () => {}, max: 1 });
  try {
    await admin.unsafe(`create database ${nome} template ${MODELLO}`);
  } finally {
    await admin.end();
  }
  return {
    nome,
    urlApp: `postgres://radiografia_app:${PASSWORD_APP}@127.0.0.1:${porta}/${nome}`,
    urlAdmin: `postgres://postgres@127.0.0.1:${porta}/${nome}`,
  };
}

/** Un database vuoto, senza migrazioni (per provare `npm run migra`). */
export async function databaseVuoto(): Promise<{ nome: string; urlAdmin: string }> {
  const porta = portaProve();
  const nome = `vuoto_${process.pid}_${++numero}_${Date.now().toString(36)}`;
  const admin = postgres({ host: '127.0.0.1', port: porta, user: 'postgres', database: 'postgres', onnotice: () => {}, max: 1 });
  try {
    await admin.unsafe(`create database ${nome}`);
  } finally {
    await admin.end();
  }
  return { nome, urlAdmin: `postgres://postgres@127.0.0.1:${porta}/${nome}` };
}
