// La configurazione (20/12/2026): le costanti stanno in src/costanti.ts, l'unica variabile d'ambiente è GHL_TOKEN.
// Un valore storto ferma l'app con un messaggio che dice quale variabile, mai il valore.
// Dove gira lo dice Vercel da sé: VERCEL=1 e VERCEL_ENV (production o preview). Senza, è il Mac (127.0.0.1).
import { createHmac, randomBytes } from 'node:crypto';
import type { Contenuti } from './contenuti.ts';
import { CRM_WEBHOOK_URL, ETICHETTA_CHIAVE_COOKIE, GHL_CALENDARIO_CALL1_ID, GHL_LOCATION_ID, GHL_UTENTE_ID } from './costanti.ts';
import { tokenValido, type ConfigGhl } from './ghl.ts';
import { leggiConfigCrm, type ConfigCrm } from './webhook.ts';

export type Ambiente = 'locale' | 'anteprima' | 'produzione';

/** Come si comporta il sito, secondo dove gira. Passato a server.ts. */
export interface Sito {
  ambiente: Ambiente;
  /** I file di pubblico/ li serve l'app solo sul Mac; online li serve la rete di Vercel. */
  fissi: boolean;
  /** Da dove si legge l'indirizzo IP del visitatore: il socket sul Mac, l'intestazione che Vercel riscrive online. */
  ip: 'socket' | 'vercel';
  contenuti: Contenuti;
  /** La striscia «Prototipo con dati inventati»: sul Mac e nelle anteprime sì, in produzione no. */
  prova: boolean;
}

export interface Configurazione {
  /** La chiave con cui si firma il cookie dello stato: derivata da GHL_TOKEN (mai il token stesso). */
  chiave: Buffer;
  /** Senza GHL_TOKEN la chiave non è segreta (online: derivata dagli identificatori del rilascio; sul Mac: a caso per questo avvio). */
  chiaveGenerata: boolean;
  /** Il webhook del CRM. Online sempre quello di src/costanti.ts; sul Mac spento, salvo un CRM_WEBHOOK_URL locale (127.0.0.1) per le prove. */
  crm: ConfigCrm | null;
  /** Il calendario della call 1 su GoHighLevel, via API. null = senza GHL_TOKEN: la prenotazione non c'è, il resto funziona. */
  ghl: ConfigGhl | null;
  sito: Sito;
}

/** La chiave del cookie dal token: HMAC-SHA256 con un'etichetta fissa. */
export const chiaveDaToken = (token: string) => createHmac('sha256', token).update(ETICHETTA_CHIAVE_COOKIE).digest();

/**
 * Legge e controlla tutto. L'unica variabile è GHL_TOKEN (facoltativa: senza, niente prenotazione). Il resto sono costanti.
 * Sul Mac `CRM_WEBHOOK_URL` (solo http://127.0.0.1…) accende l'invio verso un finto CRM locale.
 */
export function leggiConfigurazione(env: Record<string, string | undefined>, contenuti: Contenuti): Configurazione {
  const v = (n: string) => (env[n] ?? '').trim();
  const online = v('VERCEL') === '1';
  const ambiente: Ambiente = !online ? 'locale' : v('VERCEL_ENV') === 'production' ? 'produzione' : 'anteprima';
  const errori: string[] = [];

  const token = v('GHL_TOKEN');
  if (token !== '' && !tokenValido(token)) errori.push('GHL_TOKEN non è il token di una Private Integration.');
  let crm: ConfigCrm | null = null;
  if (online) crm = { url: CRM_WEBHOOK_URL };
  else {
    try {
      crm = leggiConfigCrm(env);
    } catch (e) {
      errori.push(e instanceof Error ? e.message : 'CRM_WEBHOOK_URL non va bene.');
    }
  }
  if (errori.length > 0) throw new Error(`Radiografia non parte. ${errori.join(' ')}`);

  const ghl: ConfigGhl | null = token === '' ? null : { token, locationId: GHL_LOCATION_ID, calendarioId: GHL_CALENDARIO_CALL1_ID, utenteId: GHL_UTENTE_ID };
  // Senza token non c'è prenotazione e quindi niente di delicato nel cookie; ma online le istanze devono accordarsi sulla chiave, altrimenti
  // un lead arrivato su un'altra istanza ricomincerebbe: si usano gli identificatori del rilascio (non segreti).
  const rilascio = `${v('VERCEL_PROJECT_ID')}:${v('VERCEL_DEPLOYMENT_ID')}`;
  const chiave = token !== '' ? chiaveDaToken(token) : online && rilascio !== ':' ? chiaveDaToken(`senza-token:${rilascio}`) : randomBytes(32);
  const sito: Sito = { ambiente, fissi: !online, ip: online ? 'vercel' : 'socket', contenuti, prova: ambiente !== 'produzione' };
  return { chiave, chiaveGenerata: token === '', crm, ghl, sito };
}

/** Il sito sul Mac, per le prove e per l'avvio locale: tutto acceso, contenuti come sono. */
export function sitoLocale(contenuti: Contenuti, cambia: Partial<Sito> = {}): Sito {
  return { ambiente: 'locale', fissi: true, ip: 'socket', contenuti, prova: true, ...cambia };
}

/** Si possono accettare dati personali? Sul Mac sempre (dati inventati); online solo con titolare, informativa e consenso veri. */
export const datiPersonaliAccettati = (s: Sito) => s.ambiente === 'locale' || s.contenuti.problemi.length === 0;
