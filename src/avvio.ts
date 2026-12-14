// Radiografia sul Mac: un server su 127.0.0.1, col database di DATABASE_URL (senza, il Postgres del Mac: src/locale.ts).
// Online gira src/vercel.ts, con lo stesso gestore delle richieste.
import type { Server } from 'node:http';
import { leggiConfigurazione, sitoLocale, type Sito } from './config.ts';
import { leggiContenuti } from './contenuti.ts';
import { apri, controllaSchema, type Pool } from './database.ts';
import { ClienteGhl } from './ghl.ts';
import { Coda } from './invii.ts';
import { urlLocale } from './locale.ts';
import { creaServer, pulizie } from './server.ts';

export const PORTA = 4791;

/** Solo 127.0.0.1: dalla rete di casa o del negozio non si arriva qui. */
export function accendi(db: Pool, porta = PORTA, coda: Coda | null = null, sito: Sito = sitoLocale(leggiContenuti())): Server {
  return creaServer(db, { sito, coda }).listen(porta, '127.0.0.1');
}

if (import.meta.main) {
  const env = { ...process.env };
  if ((env['DATABASE_URL'] ?? '').trim() === '') {
    try {
      env['DATABASE_URL'] = urlLocale();
    } catch { /* manca il Postgres del Mac: lo dice leggiConfigurazione */ }
  }
  // GoHighLevel a metà, o una variabile storta: si ferma qui, prima di aprire il database o la porta, e dice quali.
  const config = leggiConfigurazione(env, leggiContenuti());
  const db = apri(config.databaseUrl);
  await controllaSchema(db);
  const coda = config.ghl === null ? null : new Coda(db, new ClienteGhl(config.ghl), { regia: `http://127.0.0.1:${PORTA}` });
  const server = accendi(db, PORTA, coda, config.sito);
  const pulisci = setInterval(() => { pulizie(db, Date.now()).catch((e: unknown) => { console.error(new Date().toISOString(), 'pulizie', e); }); }, 10 * 60_000);
  pulisci.unref();
  server.once('listening', () => {
    coda?.avvia();
    console.log(`Radiografia è accesa: http://127.0.0.1:${PORTA}/regia (GoHighLevel ${coda ? 'collegato' : 'spento: orari inventati, niente scritture sul CRM'})`);
  });
  for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
    process.once(segnale, () => {
      clearInterval(pulisci);
      server.close(() => {
        void (coda?.ferma() ?? Promise.resolve()).finally(() => { void db.end(); });
      });
      server.closeAllConnections();
    });
  }
}
