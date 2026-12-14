// Codici personali e sessioni. Perché è scritto qui e non preso da un servizio: docs/adr/0001-base-e-accesso.md
import { argon2, createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { byte, esegui, intero, riga, testo, transazione, type Db } from './database.ts';
import { attesaMs } from './regole.ts';

const argon2Async = promisify(argon2);
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // senza 0 O 1 I L
const SIGLA = 3;
const SEGRETO = 6;
const GIORNO_MS = 86_400_000;
const INATTIVA_MS = 7 * GIORNO_MS;
export const DURATA_MS = 30 * GIORNO_MS;

/** Chi è collegato alla Regia: un consulente della call 1, oppure Riccardo. */
export interface Persona {
  id: number;
  nome: string;
}

const aCaso = (n: number) => Array.from({ length: n }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
const improntaDi = (segreto: string, sale: Uint8Array) =>
  argon2Async('argon2id', { message: segreto, nonce: sale, parallelism: 1, tagLength: 32, memory: 19_456, passes: 2 });
const improntaSessione = (gettone: string) => createHash('sha256').update(gettone).digest();

export async function creaPersona(db: Db, nome: string): Promise<string> {
  const nuovo = await codiceNuovo(db);
  await esegui(db, 'insert into persone (nome, sigla, sale, impronta) values ($1, $2, $3, $4)', [nome, nuovo.sigla, nuovo.sale, nuovo.impronta]);
  return nuovo.daDare;
}

/** Codice nuovo: il vecchio smette di valere e chi era dentro con quello esce. */
export async function cambiaCodice(db: Db, personaId: number): Promise<string> {
  const nuovo = await codiceNuovo(db);
  await transazione(db, async (tx) => {
    await esegui(tx, 'update persone set sigla = $1, sale = $2, impronta = $3, attiva = 1 where id = $4', [nuovo.sigla, nuovo.sale, nuovo.impronta, personaId]);
    await esegui(tx, 'delete from sessioni where persona_id = $1', [personaId]);
  });
  return nuovo.daDare;
}

export async function spegni(db: Db, personaId: number): Promise<void> {
  await transazione(db, async (tx) => {
    await esegui(tx, 'update persone set attiva = 0 where id = $1', [personaId]);
    await esegui(tx, 'delete from sessioni where persona_id = $1', [personaId]);
  });
}

async function codiceNuovo(db: Db) {
  let sigla = aCaso(SIGLA);
  while (await riga(db, 'select 1 from persone where sigla = $1', [sigla])) sigla = aCaso(SIGLA);
  const segreto = aCaso(SEGRETO);
  const sale = randomBytes(16);
  const daDare = `${sigla}-${segreto.slice(0, 3)}-${segreto.slice(3)}`;
  return { sigla, sale, impronta: await improntaDi(segreto, sale), daDare };
}

export type Entrata = { esito: 'ok'; gettone: string } | { esito: 'sbagliato' } | { esito: 'fermo'; minuti: number };

export async function entra(db: Db, scritto: string, adessoMs: number): Promise<Entrata> {
  const codice = scritto.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[2-9A-HJKMNP-Z]{9}$/.test(codice)) return { esito: 'sbagliato' };
  const sigla = codice.slice(0, SIGLA);

  // L'errore si segna prima di controllare, sotto il lucchetto della sigla: cento richieste insieme non valgono cento tentativi.
  const fermo = await transazione(db, async (tx) => {
    const r = await riga(tx, 'select errori, fermo_fino_ms from tentativi where sigla = $1', [sigla]);
    const fino = r ? intero(r, 'fermo_fino_ms') : 0;
    if (fino > adessoMs) return fino - adessoMs;
    const errori = (r ? intero(r, 'errori') : 0) + 1;
    await esegui(tx, 'insert into tentativi (sigla, errori, fermo_fino_ms) values ($1, $2, $3) on conflict (sigla) do update set errori = excluded.errori, fermo_fino_ms = excluded.fermo_fino_ms',
      [sigla, errori, adessoMs + attesaMs(errori)]);
    return 0;
  }, [`sigla:${sigla}`]);
  if (fermo > 0) return { esito: 'fermo', minuti: Math.ceil(fermo / 60_000) };

  // Se la sigla non esiste si fa lo stesso conto, così il tempo di risposta non dice nulla.
  const r = await riga(db, 'select id, sale, impronta from persone where sigla = $1 and attiva = 1', [sigla]);
  const calcolata = await improntaDi(codice.slice(SIGLA), r ? byte(r, 'sale') : randomBytes(16));
  if (!r || !timingSafeEqual(calcolata, byte(r, 'impronta'))) return { esito: 'sbagliato' };

  const gettone = randomBytes(32).toString('base64url');
  const dentro = await transazione(db, async (tx) => {
    // Durante il conto il codice può essere stato cambiato o spento da «gestione»: si ricontrolla.
    const ancora = await riga(tx, 'select 1 from persone where id = $1 and attiva = 1 and impronta = $2', [intero(r, 'id'), byte(r, 'impronta')]);
    if (!ancora) return false;
    await esegui(tx, 'delete from tentativi where sigla = $1', [sigla]);
    await esegui(tx, 'delete from sessioni where creata_ms <= $1 or vista_ms <= $2', [adessoMs - DURATA_MS, adessoMs - INATTIVA_MS]);
    await esegui(tx, 'insert into sessioni (impronta, persona_id, creata_ms, vista_ms) values ($1, $2, $3, $4)', [improntaSessione(gettone), intero(r, 'id'), adessoMs, adessoMs]);
    return true;
  }, [`sigla:${sigla}`]);
  return dentro ? { esito: 'ok', gettone } : { esito: 'sbagliato' };
}

/** Chi è collegato, riletto dal database a ogni richiesta. null = nessuno. */
export async function chiE(db: Db, gettone: string, adessoMs: number): Promise<Persona | null> {
  const impronta = improntaSessione(gettone);
  const r = await riga(db, `
    select p.id, p.nome, s.vista_ms
    from sessioni s join persone p on p.id = s.persona_id
    where s.impronta = $1 and p.attiva = 1 and s.creata_ms > $2 and s.vista_ms > $3`,
  [impronta, adessoMs - DURATA_MS, adessoMs - INATTIVA_MS]);
  if (!r) return null;
  if (adessoMs - intero(r, 'vista_ms') > 3_600_000) {
    await esegui(db, 'update sessioni set vista_ms = $1 where impronta = $2', [adessoMs, impronta]);
  }
  return { id: intero(r, 'id'), nome: testo(r, 'nome') };
}

export async function esci(db: Db, gettone: string): Promise<void> {
  await esegui(db, 'delete from sessioni where impronta = $1', [improntaSessione(gettone)]);
}
