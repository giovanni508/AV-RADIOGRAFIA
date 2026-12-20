// Radiografia sul Mac: un server su 127.0.0.1, senza database (20/12/2026). Online gira src/vercel.ts, con lo stesso gestore delle richieste.
// Si accende con `node src/avvio.ts` (npm start): le variabili stanno in .env (vedi .env.example), tutte facoltative sul Mac.
import type { Server } from 'node:http';
import { leggiConfigurazione, type Configurazione } from './config.ts';
import { leggiContenuti } from './contenuti.ts';
import { ClienteGhl } from './ghl.ts';
import { creaServer, type OpzioniServer } from './server.ts';

export const PORTA = 4791;

/** Solo 127.0.0.1: dalla rete di casa o del negozio non si arriva qui. */
export function accendi(o: OpzioniServer, porta = PORTA): Server {
  return creaServer(o).listen(porta, '127.0.0.1');
}

export const opzioniDa = (c: Configurazione): OpzioniServer => ({ sito: c.sito, chiave: c.chiave, crm: c.crm, ghl: c.ghl === null ? null : new ClienteGhl(c.ghl) });

if (import.meta.main) {
  // Una variabile storta: si ferma qui, prima di aprire la porta, e dice quale.
  const config = leggiConfigurazione({ ...process.env }, leggiContenuti());
  const porta = Number(process.env['PORTA']) > 0 ? Number(process.env['PORTA']) : PORTA;
  const server = accendi(opzioniDa(config), porta);
  server.once('listening', () => {
    console.log(`Radiografia è accesa: http://127.0.0.1:${porta}/`);
    console.log(`  Invio al CRM: ${config.crm ? 'acceso (verso un CRM locale, CRM_WEBHOOK_URL)' : 'spento sul Mac (per provarlo metti in .env CRM_WEBHOOK_URL=http://127.0.0.1:<porta>/… di un finto CRM)'}`);
    console.log(`  Prenotazione: ${config.ghl ? 'calendario di GoHighLevel via API (GHL_TOKEN)' : 'non configurata (manca GHL_TOKEN: i tasti «Prenota la call» non si vedono)'}`);
    if (config.chiaveGenerata) console.log('  GHL_TOKEN non c’è: i cookie sono firmati con una chiave per questo avvio, valgono finché non spegni Radiografia.');
  });
  for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
    process.once(segnale, () => {
      server.close();
      server.closeAllConnections();
    });
  }
}
