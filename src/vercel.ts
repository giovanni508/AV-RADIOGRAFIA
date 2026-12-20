// Radiografia su Vercel (11/12/2026): una sola funzione Node (api/index.js) riceve tutte le richieste che non sono file di pubblico/.
// Si prepara una volta per istanza: configurazione controllata (una variabile storta = la funzione non parte e lo dice nel registro),
// pool verso il pooler di Supabase, controllo dello schema. Con Fluid compute un'istanza serve più richieste insieme.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { leggiConfigurazione } from './config.ts';
import { leggiContenuti } from './contenuti.ts';
import { apri, controllaSchema } from './database.ts';
import { ClienteGhl } from './ghl.ts';
import { Coda } from './invii.ts';
import { gestore } from './server.ts';
import { WebhookCrm } from './webhook.ts';

/**
 * Il contesto della richiesta che Vercel mette a disposizione della funzione: `waitUntil` tiene viva l'istanza finché un lavoro
 * non è finito, anche dopo la risposta. È quello che usa il pacchetto @vercel/functions (letto l'11/12/2026, versione 3.12.1,
 * file get-context.js): lo leggiamo da qui per non aggiungere un pacchetto. Se manca, il lavoro lo fa il cron.
 */
function waitUntil(lavoro: Promise<unknown>): boolean {
  const contesto: unknown = Reflect.get(globalThis, Symbol.for('@vercel/request-context'));
  const leggi = typeof contesto === 'object' && contesto !== null ? Reflect.get(contesto, 'get') : undefined;
  const c: unknown = typeof leggi === 'function' ? Reflect.apply(leggi, contesto, []) : undefined;
  const fn = typeof c === 'object' && c !== null ? Reflect.get(c, 'waitUntil') : undefined;
  if (typeof fn !== 'function') return false;
  Reflect.apply(fn, c, [lavoro.catch((e: unknown) => { console.error(new Date().toISOString(), 'lavoro dopo la risposta', e); })]);
  return true;
}

const INATTIVA_S = 5;
const contenuti = leggiContenuti();
const config = leggiConfigurazione(process.env, contenuti);
const db = apri(config.databaseUrl, { massimo: 3, inattivaS: INATTIVA_S });
const coda = config.ghl === null ? null : new Coda(db, new ClienteGhl(config.ghl), {
  // La coda parte dopo la risposta, finché l'istanza è viva; senza contesto ci pensa il cron.
  inSottofondo: (lavoro) => { waitUntil(lavoro()); },
  regia: null, // online la Regia non c'è: la nota in GoHighLevel non ha il link alla scheda
});
const crm = config.crm === null ? null : new WebhookCrm(db, config.crm, {
  inSottofondo: (lavoro) => { waitUntil(lavoro()); },
});
if (config.sito.contenuti.problemi.length > 0 && config.sito.ambiente !== 'locale') {
  console.error(`Radiografia NON accetta dati personali finché non si sistema: ${config.sito.contenuti.problemi.join('; ')}.`);
}
/**
 * Lo schema si controlla alla prima richiesta e, se va bene, non più. Se fallisce (pooler lento, progetto Supabase in pausa)
 * la richiesta dopo riprova: un guasto passeggero non lascia l'istanza rotta per sempre (revisione del 14/12/2026).
 */
let schema: Promise<void> | null = null;
function pronto(): Promise<void> {
  schema ??= controllaSchema(db).catch((e: unknown) => {
    schema = null;
    console.error(new Date().toISOString(), 'schema del database', e);
    throw e;
  });
  return schema;
}
const gestisci = gestore(db, { sito: config.sito, coda, crm });

export default async function radiografia(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    await pronto();
  } catch {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '60' }).end('Radiografia è in manutenzione: riprova fra un minuto.');
    return;
  }
  res.once('finish', () => {
    // Su Hobby il cron gira una volta al giorno: ogni modulo inviato dà anche un giro alla coda (gli invii da ritentare partono qui).
    if (req.method === 'POST') { coda?.sveglia(); crm?.sveglia(); }
    // Le connessioni ferme si chiudono dopo INATTIVA_S secondi: si tiene viva l'istanza quel tanto, così non restano appese al pooler
    // mentre l'istanza dorme (è quello che fa attachDatabasePool di @vercel/functions per i pool di pg).
    waitUntil(new Promise((ok) => { setTimeout(ok, INATTIVA_S * 1000 + 200); }));
  });
  gestisci(req, res);
}
