// La configurazione, solo da variabili d'ambiente, controllata all'avvio (11/12/2026, fetta «online»).
// Una variabile che manca o è storta ferma l'app con un messaggio che dice quale, mai il valore.
// Dove gira lo dice Vercel da sé: VERCEL=1 e VERCEL_ENV (production o preview). Senza, è il Mac (127.0.0.1).
import type { Contenuti } from './contenuti.ts';
import { leggiConfig, type ConfigGhl } from './ghl.ts';
import { leggiConfigCrm, type ConfigCrm } from './webhook.ts';

export type Ambiente = 'locale' | 'anteprima' | 'produzione';

/** Come si comporta il sito, secondo dove gira. Passato a server.ts. */
export interface Sito {
  ambiente: Ambiente;
  /** L'indirizzo pubblico (https://…, senza «/» in fondo). Sul Mac può mancare: allora si usa http://127.0.0.1:porta. */
  indirizzo: string | null;
  /** Gli Host a cui si risponde. null = sul Mac: solo 127.0.0.1:porta e localhost:porta. */
  host: string[] | null;
  /** La Regia (accesso col codice personale) risponde solo sul Mac: online quell'accesso non si usa (skill sviluppo, regola 4). */
  regia: boolean;
  /** I file di pubblico/ li serve l'app solo sul Mac; online li serve la rete di Vercel. */
  fissi: boolean;
  /** Da dove si legge l'indirizzo IP del visitatore: il socket sul Mac, l'intestazione che Vercel riscrive online. */
  ip: 'socket' | 'vercel';
  /** Il segreto con cui Vercel chiama il cron della coda (Authorization: Bearer …). null sul Mac. */
  segretoCron: string | null;
  contenuti: Contenuti;
  /** La striscia «Prototipo con dati inventati»: sul Mac e nelle anteprime sì, in produzione no. */
  prova: boolean;
}

export interface Configurazione {
  databaseUrl: string;
  ghl: ConfigGhl | null;
  /** Il webhook del workflow di GoHighLevel che riceve i dati della radiografia (CRM_WEBHOOK_URL). null = spento. */
  crm: ConfigCrm | null;
  sito: Sito;
}

const INDIRIZZO = /^https:\/\/[a-z0-9.-]+(?::\d+)?$/;
const LOCALE = /^http:\/\/127\.0\.0\.1:\d+$/;
const HOST_VERCEL = /^[a-z0-9.-]+\.vercel\.app$/;

/**
 * Legge e controlla tutto. Prima GoHighLevel (a metà = non si parte, come prima), poi il resto.
 * Online (VERCEL=1) servono anche RADIOGRAFIA_INDIRIZZO in https, CRON_SECRET e NODEJS_HELPERS=0.
 */
export function leggiConfigurazione(env: Record<string, string | undefined>, contenuti: Contenuti): Configurazione {
  const v = (n: string) => (env[n] ?? '').trim();
  const online = v('VERCEL') === '1';
  const ambiente: Ambiente = !online ? 'locale' : v('VERCEL_ENV') === 'production' ? 'produzione' : 'anteprima';
  const errori: string[] = [];

  const indirizzo = v('RADIOGRAFIA_INDIRIZZO') === '' ? null : v('RADIOGRAFIA_INDIRIZZO');
  // GoHighLevel a metà: si ferma qui col messaggio di sempre, da solo, perché è quello che si corregge per primo.
  const ghl = leggiConfig(env);
  const crm = leggiConfigCrm(env);

  const databaseUrl = v('DATABASE_URL');
  if (databaseUrl === '') errori.push('Manca DATABASE_URL (l’indirizzo del database, col ruolo radiografia_app).');
  else if (!/^postgres(ql)?:\/\/[^\s]+$/.test(databaseUrl)) errori.push('DATABASE_URL non è un indirizzo postgres://…');
  else if (online && !/[?&]sslmode=(require|verify-full)\b/.test(databaseUrl)) errori.push('DATABASE_URL online deve finire con ?sslmode=require (connessione cifrata).');

  if (online) {
    if (indirizzo === null) errori.push('Manca RADIOGRAFIA_INDIRIZZO (online: https://radiografia.abbigliamentovincente.com).');
    else if (!INDIRIZZO.test(indirizzo)) errori.push('RADIOGRAFIA_INDIRIZZO non è https://… senza «/» in fondo.');
    if (v('CRON_SECRET').length < 32 || /\s/.test(v('CRON_SECRET'))) errori.push('CRON_SECRET deve avere almeno 32 caratteri, senza spazi.');
    if (v('NODEJS_HELPERS') !== '0') errori.push('NODEJS_HELPERS deve valere 0: l’app legge da sé il corpo delle richieste.');
  } else if (indirizzo !== null && !INDIRIZZO.test(indirizzo) && !LOCALE.test(indirizzo)) {
    errori.push('RADIOGRAFIA_INDIRIZZO non è https://… senza «/» in fondo (o http://127.0.0.1:porta per una prova sul Mac).');
  }
  if (errori.length > 0) throw new Error(`Radiografia non parte. ${errori.join(' ')}`);

  // In anteprima si risponde anche agli indirizzi *.vercel.app di quel rilascio (Vercel li mette in VERCEL_URL e VERCEL_BRANCH_URL).
  const host = !online ? null : [
    ...(indirizzo === null ? [] : [new URL(indirizzo).host]),
    ...(ambiente === 'anteprima' ? [v('VERCEL_URL'), v('VERCEL_BRANCH_URL')].filter((h) => HOST_VERCEL.test(h)) : []),
  ];
  const sito: Sito = {
    ambiente,
    indirizzo,
    host,
    regia: !online,
    fissi: !online,
    ip: online ? 'vercel' : 'socket',
    segretoCron: online ? v('CRON_SECRET') : null,
    contenuti,
    prova: ambiente !== 'produzione',
  };
  return { databaseUrl, ghl, crm, sito };
}

/** Il sito sul Mac, per le prove e per l'avvio locale: tutto acceso, contenuti come sono. */
export function sitoLocale(contenuti: Contenuti, cambia: Partial<Sito> = {}): Sito {
  return { ambiente: 'locale', indirizzo: null, host: null, regia: true, fissi: true, ip: 'socket', segretoCron: null, contenuti, prova: true, ...cambia };
}

/** Si possono accettare dati personali? Sul Mac sempre (dati inventati); online solo con titolare, informativa e consenso veri. */
export const datiPersonaliAccettati = (s: Sito) => s.ambiente === 'locale' || s.contenuti.problemi.length === 0;
