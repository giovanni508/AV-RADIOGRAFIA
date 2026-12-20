// Radiografia su Vercel: una sola funzione Node (api/index.js) riceve tutte le richieste che non sono file di pubblico/.
// Senza database (20/12/2026) l'istanza non ha niente da preparare: configurazione controllata una volta (una variabile storta = la
// funzione non parte e lo dice nel registro) e il gestore delle richieste. Lo stato dei lead sta nel loro cookie firmato.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { leggiConfigurazione } from './config.ts';
import { leggiContenuti } from './contenuti.ts';
import { ClienteGhl } from './ghl.ts';
import { gestore } from './server.ts';

const config = leggiConfigurazione(process.env, leggiContenuti());
if (config.sito.contenuti.problemi.length > 0 && config.sito.ambiente !== 'locale') {
  console.error(`Radiografia NON accetta dati personali finché non si sistema: ${config.sito.contenuti.problemi.join('; ')}.`);
}
if (config.ghl === null) console.warn('GHL_TOKEN non c’è: la prenotazione non è attiva (il quiz e l’invio al CRM funzionano lo stesso).');
const gestisci = gestore({ sito: config.sito, chiave: config.chiave, crm: config.crm, ghl: config.ghl === null ? null : new ClienteGhl(config.ghl) });

export default function radiografia(req: IncomingMessage, res: ServerResponse): void {
  gestisci(req, res);
}
