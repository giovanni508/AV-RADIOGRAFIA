// Il Postgres del Mac (11/12/2026): un'istanza di Homebrew (Postgres 17) con i dati in dati/pg, su 127.0.0.1:54791, senza socket unix.
// La accende «Accendi Radiografia.command»; qui si prepara il database (migrazioni, password del ruolo dell'app) e si dà l'indirizzo.
// La password sta in dati/pg-password (solo per chi usa il Mac, 600), nata con l'istanza: mai negli appunti né in un file del codice.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { applicaMigrazioni } from './migra.ts';

export const PORTA_PG = 54791;
export const CARTELLA_DATI = fileURLToPath(new URL('../dati/', import.meta.url));

function password(): string {
  const p = readFileSync(`${CARTELLA_DATI}pg-password`, 'utf8').trim();
  if (!/^[0-9a-f]{32,}$/.test(p)) throw new Error('dati/pg-password non è come lo crea «Accendi Radiografia.command»');
  return p;
}

/** L'indirizzo del database del Mac, col ruolo dell'app. */
export const urlLocale = () => `postgres://radiografia_app:${password()}@127.0.0.1:${PORTA_PG}/radiografia`;
const urlAdmin = (database: string) => `postgres://postgres:${password()}@127.0.0.1:${PORTA_PG}/${database}`;

/** Crea il database se manca, applica le migrazioni che mancano, dà al ruolo dell'app la password del Mac. */
export async function prepara(): Promise<string[]> {
  const server = postgres(urlAdmin('postgres'), { max: 1, onnotice: () => {} });
  try {
    if ((await server.unsafe("select 1 from pg_database where datname = 'radiografia'")).length === 0) await server.unsafe('create database radiografia');
  } finally {
    await server.end();
  }
  const fatte = await applicaMigrazioni(urlAdmin('radiografia'));
  const db = postgres(urlAdmin('radiografia'), { max: 1, onnotice: () => {} });
  try {
    await db.unsafe(`alter role radiografia_app login password '${password()}'`); // controllo:ok alter role non accetta parametri; password solo esadecimale, controllata in password()
  } finally {
    await db.end();
  }
  return fatte;
}

if (import.meta.main) {
  const cosa = process.argv[2];
  if (cosa === 'prepara') {
    const fatte = await prepara();
    if (fatte.length > 0) console.log(`Migrazioni applicate: ${fatte.join(', ')}`);
  } else if (cosa === 'url') {
    process.stdout.write(urlLocale());
  } else {
    console.error('Uso: node src/locale.ts prepara | url');
    process.exitCode = 1;
  }
}
