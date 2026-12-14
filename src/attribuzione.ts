// Da dove arriva un lead, e fin dove arriva nel quiz (11/12/2026, migrazione 20261211170000_funnel.sql).
// - attribuzioni: utm_*, fbclid, gclid e il dominio del sito di provenienza, una volta per radiografia, all'arrivo. Mai l'indirizzo IP.
// - passi: la prima volta che il lead vede ogni schermata. Rivedere una schermata non conta due volte.
// Tutto quello che arriva dall'indirizzo o dal Referer è testo di altri: si pulisce, si accorcia, e un valore storto si butta.
import { esegui, type Db } from './database.ts';

export interface Attribuzione {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  fbclid: string | null;
  gclid: string | null;
  /** Solo il nome del sito da cui arriva (es. l.instagram.com), dal Referer. */
  provenienza: string | null;
  arrivataMs: number;
}

const CAMPI = [
  ['utm_source', 'utmSource', 200], ['utm_medium', 'utmMedium', 200], ['utm_campaign', 'utmCampaign', 200],
  ['utm_content', 'utmContent', 200], ['utm_term', 'utmTerm', 200], ['fbclid', 'fbclid', 500], ['gclid', 'gclid', 500],
] as const;
export const NOMI_UTM = CAMPI.map(([nome]) => nome);

/** Testo leggibile, senza caratteri di controllo, accorciato. Vuoto = non dato. */
function pulito(v: unknown, massimo: number): string | null {
  if (typeof v !== 'string') return null;
  const t = v.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, massimo).trim();
  return t === '' ? null : t;
}

/** Il nome del sito da un Referer, se è un indirizzo http(s) di un altro sito. */
export function provenienzaDa(referer: string | undefined, nostro: string): string | null {
  if (referer === undefined || referer === '') return null;
  try {
    const u = new URL(referer);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase();
    if (host === nostro.split(':')[0]?.toLowerCase() || !/^[a-z0-9.-]{1,253}$/.test(host)) return null;
    return host;
  } catch { // controllo:ok un Referer che non è un indirizzo è un valore storto: si butta, non diventa un dato
    return null;
  }
}

/**
 * Dai parametri (dell'indirizzo, di un modulo con i campi nascosti, o del corpo del webhook) a un'attribuzione.
 * null se non c'è niente da segnare: una visita senza utm né provenienza non scrive niente.
 */
export function leggiAttribuzione(valore: (nome: string) => unknown, provenienza: string | null, arrivataMs: number): Attribuzione | null {
  const a: Attribuzione = {
    utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null, utmTerm: null, fbclid: null, gclid: null, provenienza, arrivataMs,
  };
  for (const [nome, chiave, massimo] of CAMPI) a[chiave] = pulito(valore(nome), massimo);
  const qualcosa = CAMPI.some(([, chiave]) => a[chiave] !== null) || provenienza !== null;
  return qualcosa ? a : null;
}

/** /r/nuova: l'attribuzione viaggia nei campi nascosti del modulo «Inizia» (la radiografia nasce alla richiesta dopo). */
export function campiNascosti(a: Attribuzione | null): [string, string][] {
  if (a === null) return [];
  const campi: [string, string][] = CAMPI.flatMap(([nome, chiave]) => (a[chiave] === null ? [] : [[`a_${nome}`, a[chiave] ?? '']] as [string, string][]));
  if (a.provenienza !== null) campi.push(['a_provenienza', a.provenienza]);
  campi.push(['a_arrivo', String(a.arrivataMs)]);
  return campi;
}

/** Il contrario di campiNascosti. L'ora d'arrivo scritta nel modulo vale solo se è dell'ultimo giorno e non nel futuro. */
export function daCampiNascosti(m: URLSearchParams, adessoMs: number): Attribuzione | null {
  const arrivo = Number(m.get('a_arrivo'));
  const arrivataMs = Number.isSafeInteger(arrivo) && arrivo <= adessoMs && arrivo > adessoMs - 86_400_000 ? arrivo : adessoMs;
  const provenienza = m.get('a_provenienza');
  return leggiAttribuzione((nome) => m.get(`a_${nome}`), provenienza !== null && /^[a-z0-9.-]{1,253}$/.test(provenienza) ? provenienza : null, arrivataMs);
}

/** Si scrive una volta: la prima attribuzione vale, le visite dopo non la cambiano. */
export async function salvaAttribuzione(db: Db, radiografiaId: string, a: Attribuzione | null): Promise<void> {
  if (a === null) return;
  await esegui(db, `insert into attribuzioni (radiografia_id, utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid, gclid, provenienza, arrivata_ms)
    values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) on conflict (radiografia_id) do nothing`,
  [radiografiaId, a.utmSource, a.utmMedium, a.utmCampaign, a.utmContent, a.utmTerm, a.fbclid, a.gclid, a.provenienza, a.arrivataMs]);
}

/** La prima volta che il lead vede una schermata. `indirizzo` è quello della pagina («ecco-vendite» diventa «ecco_vendite»). */
export async function segnaPasso(db: Db, radiografiaId: string, indirizzo: string, adessoMs: number): Promise<void> {
  const passo = indirizzo.replaceAll('-', '_');
  if (!/^[a-z0-9_]{1,40}$/.test(passo)) return;
  await esegui(db, 'insert into passi (radiografia_id, passo, visto_ms) values ($1, $2, $3) on conflict do nothing', [radiografiaId, passo, adessoMs]);
}
