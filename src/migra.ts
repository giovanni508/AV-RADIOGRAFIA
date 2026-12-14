// Applica le migrazioni di supabase/migrations che mancano, in ordine, ognuna tutta o niente (ogni file ha il suo begin/commit).
// Uso: DATABASE_URL_ADMIN='postgres://…' npm run migra — con l'utente amministratore (su Supabase «postgres», dal pooler «session»,
// porta 5432). Ogni file registra la sua versione in radiografia.migrazioni: vale anche se lo si incolla nell'editor SQL di Supabase.
import { readdirSync, readFileSync } from 'node:fs';
import postgres from 'postgres';

const CARTELLA = new URL('../supabase/migrations/', import.meta.url);

export function fileMigrazioni(): { versione: string; nome: string; sql: string }[] {
  return readdirSync(CARTELLA).filter((f) => /^\d{14}_[a-z0-9_-]+\.sql$/.test(f)).toSorted().map((nome) => ({
    versione: nome.slice(0, 14), nome, sql: readFileSync(new URL(nome, CARTELLA), 'utf8'),
  }));
}

/** Torna i nomi dei file applicati adesso (vuoto = era già tutto a posto). */
export async function applicaMigrazioni(url: string): Promise<string[]> {
  const db = postgres(url, { max: 1, onnotice: () => {}, prepare: false, connect_timeout: 15 });
  const fatte: string[] = [];
  try {
    const c = await db.unsafe("select to_regclass('radiografia.migrazioni') is not null as c");
    const gia = new Set(c[0]?.['c'] === true ? (await db.unsafe('select versione from radiografia.migrazioni')).map((r) => String(r['versione'])) : []);
    for (const m of fileMigrazioni()) {
      if (gia.has(m.versione)) continue;
      try {
        await db.unsafe(m.sql).simple();
      } catch (e) {
        // Il file si è fermato a metà: la sua transazione resta aperta e annullata. Si chiude, e niente di quel file resta.
        await db.unsafe('rollback').catch(() => {});
        throw new Error(`${m.nome}: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
      }
      fatte.push(m.nome);
    }
  } finally {
    await db.end();
  }
  return fatte;
}

if (import.meta.main) {
  const url = (process.env['DATABASE_URL_ADMIN'] ?? '').trim();
  if (!/^postgres(ql)?:\/\//.test(url)) {
    console.error('Manca DATABASE_URL_ADMIN: l’indirizzo del database con l’utente amministratore (non quello dell’app).');
    process.exitCode = 1;
  } else {
    try {
      const fatte = await applicaMigrazioni(url);
      console.log(fatte.length === 0 ? 'Il database era già all’ultima versione.' : `Applicate: ${fatte.join(', ')}`);
    } catch (e) {
      // Il messaggio di Postgres, senza l'indirizzo (che contiene la password).
      console.error(`Migrazione fermata, niente è cambiato per il file in corso: ${e instanceof Error ? e.message : String(e)}`);
      process.exitCode = 1;
    }
  }
}
