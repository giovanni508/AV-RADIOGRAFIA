// Il webhook verso il CRM (20/12/2026): i dati della radiografia partono verso un Workflow di GoHighLevel col trigger «Inbound Webhook».
// Il workflow cerca o crea il contatto (per telefono), scrive i campi personalizzati e porta la persona nella pipeline «Radiografia».
// Un solo evento, `radiografia_completata`: il lead ha lasciato i dati col consenso e vede il risultato. La prenotazione la gestisce il
// calendario di GoHighLevel dentro il suo widget: l'app non la conosce.
// Senza database (20/12/2026) non c'è coda: si invia subito, prima di rispondere, con scadenza e un secondo tentativo; se non riesce il lead
// va avanti lo stesso e si riprova a ogni visita del risultato e quando apre la prenotazione (`inviata` nel cookie dice se è già andato).
// Niente nel registro contiene l'indirizzo del webhook (è un segreto: chi lo conosce può scrivere nel CRM) né dati del lead.
import { AREE, ANNI, CANALI, CONTATTI, ELENCO_AREE, FASCE, MARGINE, PRIORITA, PUBBLICITA, PUNTI, TIPI, VECCHIA, type Area } from './domande.ts';
import type { Radiografia } from './stato.ts';
import { calcola, e164, ROMA } from './regole.ts';
import { righeCall, spuntiForti, STATI, statoArea } from './spunti.ts';

export type EventoCrm = 'radiografia_completata';

// ================= configurazione =================

export interface ConfigCrm {
  /** L'indirizzo del webhook in ingresso del workflow. Segreto: solo variabile d'ambiente. */
  url: string;
}

/**
 * `CRM_WEBHOOK_URL`: vuota = spento, nessun invio. Piena: dev'essere un indirizzo https (http://127.0.0.1 solo per le prove).
 * Storta: l'app non parte e lo dice, senza mai scrivere il valore.
 */
export function leggiConfigCrm(env: Record<string, string | undefined>): ConfigCrm | null {
  const v = (env['CRM_WEBHOOK_URL'] ?? '').trim();
  if (v === '') return null;
  const buono = /^https:\/\/[a-z0-9.-]+(?::\d+)?\/[\x21-\x7e]{8,400}$/.test(v) || /^http:\/\/127\.0\.0\.1:\d+\/[\x21-\x7e]*$/.test(v);
  if (!buono) throw new Error('CRM_WEBHOOK_URL non è un indirizzo https:// completo del webhook del workflow di GoHighLevel. Per spegnere l’invio al CRM svuota la variabile.');
  return { url: v };
}

// ================= il payload =================

/** Il contratto con il workflow di GoHighLevel: ogni chiave è un campo da mappare. Le chiavi senza valore non ci sono. */
export interface PayloadCrm {
  evento: EventoCrm;
  radiografia_id: string;
  contact_id?: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  phone?: string;
  email?: string;
  negozio?: string;
  citta?: string;
  consenso?: boolean;
  consenso_il?: string;
  tipo_negozio?: string;
  punti_vendita?: string;
  anni_attivita?: string;
  priorita?: string;
  fascia_incasso?: string;
  scontrino_medio?: number;
  vendite_al_giorno?: number;
  giorni_apertura?: number;
  incasso_mensile_calcolato?: number;
  valore_merce?: number;
  quota_merce_vecchia?: string;
  soldi_fermi_da?: number;
  soldi_fermi_a?: number;
  canali_clienti_nuovi?: string;
  spesa_pubblicita?: string;
  contatti_clienti?: string;
  numero_contatti?: number;
  margine_noto?: string;
  stato_vendite?: string;
  stato_magazzino?: string;
  stato_clienti_nuovi?: string;
  stato_clienti_tornano?: string;
  stato_numeri?: string;
  spunti_principali?: string;
  cosa_vediamo_in_call?: string;
  negozio_grande: boolean;
  completata_il?: string;
  utm_source?: string;
  utm_campaign?: string;
}

const iso = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(ROMA).toString({ smallestUnit: 'second', timeZoneName: 'never' });
const euro = (cent: number) => Math.round(cent / 100);
const AREA_STATO: Record<Area, keyof PayloadCrm> = {
  vendite: 'stato_vendite', magazzino: 'stato_magazzino', nuovi: 'stato_clienti_nuovi', tornano: 'stato_clienti_tornano', numeri: 'stato_numeri',
};

/**
 * Il payload di una radiografia per un evento. Funzione pura (niente rete né database): le prove la guardano campo per campo.
 * Conti e stati sono quelli del risultato che il lead ha visto.
 */
export function costruisciPayload(g: Radiografia, evento: EventoCrm = 'radiografia_completata'): PayloadCrm {
  const r = g.risposte;
  const c = calcola(r);
  const nome = g.nome?.trim() ?? '';
  const spazio = nome.indexOf(' ');
  const telefono = g.telefono === null ? null : e164(g.telefono) ?? g.telefono;
  const spunti = spuntiForti(r, c);
  const call = righeCall(r, c);
  const p: PayloadCrm = { evento, radiografia_id: g.id, negozio_grande: r.fascia === 'f25_50' || r.fascia === 'oltre50' };
  const metti = <K extends keyof PayloadCrm>(k: K, v: PayloadCrm[K] | null | undefined) => { if (v !== null && v !== undefined && v !== '') p[k] = v; };

  metti('contact_id', g.ghlContatto);
  metti('full_name', nome);
  metti('first_name', spazio === -1 ? nome : nome.slice(0, spazio));
  metti('last_name', spazio === -1 ? '' : nome.slice(spazio + 1).trim());
  metti('phone', telefono);
  metti('email', g.email);
  metti('negozio', g.negozio);
  metti('citta', g.citta);
  if (g.consensoMs !== null) { p.consenso = true; p.consenso_il = iso(g.consensoMs); }
  metti('tipo_negozio', r.tipo === null ? null : r.tipo === 'altro' && r.tipoAltro !== null ? `Altro: ${r.tipoAltro}` : TIPI[r.tipo]);
  metti('punti_vendita', r.punti === null ? null : PUNTI[r.punti]);
  metti('anni_attivita', r.anni === null ? null : ANNI[r.anni]);
  metti('priorita', r.priorita === null ? null : PRIORITA[r.priorita]);
  metti('fascia_incasso', r.fascia === null ? null : FASCE[r.fascia].testo);
  // «Non lo so» resta fuori: nel CRM un campo vuoto vuol dire «non lo sa», mai zero.
  metti('scontrino_medio', typeof r.scontrino === 'number' ? euro(r.scontrino) : null);
  metti('vendite_al_giorno', typeof r.vendite === 'number' ? r.vendite : null);
  metti('giorni_apertura', r.giorni);
  metti('incasso_mensile_calcolato', c.incasso.tipo === 'ok' ? euro(c.incasso.meseCent) : null);
  metti('valore_merce', typeof r.merce === 'number' ? euro(r.merce) : null);
  metti('quota_merce_vecchia', r.vecchia === null ? null : VECCHIA[r.vecchia]);
  if (c.merce.tipo === 'ok') {
    metti('soldi_fermi_da', c.merce.daCent === null ? null : euro(c.merce.daCent));
    metti('soldi_fermi_a', c.merce.aCent === null ? null : euro(c.merce.aCent));
  }
  metti('canali_clienti_nuovi', r.canali === null ? null : r.canali.map((x) => CANALI[x]).join(', '));
  metti('spesa_pubblicita', r.pubblicita === null ? null : PUBBLICITA[r.pubblicita]);
  metti('contatti_clienti', r.contatti === null ? null : CONTATTI[r.contatti]);
  metti('numero_contatti', r.quanti);
  metti('margine_noto', r.margine === null ? null : MARGINE[r.margine]);
  for (const a of ELENCO_AREE) {
    const st = statoArea(a, r, c);
    metti(AREA_STATO[a] as 'stato_vendite', st === null ? null : STATI[st]);
  }
  metti('spunti_principali', spunti.map((s) => `- ${s.testo}`).join('\n'));
  metti('cosa_vediamo_in_call', call.map((x) => `- ${x.area === null ? '' : `${AREE[x.area]}: `}${x.testo}`).join('\n'));
  metti('completata_il', g.finitaMs === null ? null : iso(g.finitaMs));
  metti('utm_source', g.campagna?.fonte);
  metti('utm_campaign', g.campagna?.nome);
  return p;
}

/** Senza telefono né contatto del CRM il workflow non saprebbe di chi sono i dati: in quel caso non si invia nulla. */
export const haContatto = (g: Pick<Radiografia, 'telefono' | 'ghlContatto'>) => g.telefono !== null || g.ghlContatto !== null;

// ================= l'invio =================

export interface OpzioniInvio {
  /** La rete: nelle prove è finta. */
  fetch?: typeof fetch;
  /** Scadenza di ogni tentativo. */
  scadenzaMs?: number;
  /** Quanti tentativi in tutto (il secondo parte dopo `pausaMs`). */
  tentativi?: number;
  pausaMs?: number;
}

/** Perché un invio non è andato: serve al registro, mai il valore dell'indirizzo né dati del lead. */
export class ErroreInvio extends Error {
  readonly ripetibile: boolean;
  constructor(motivo: string, ripetibile: boolean) {
    super(motivo.slice(0, 300));
    this.ripetibile = ripetibile;
  }
}

async function unTentativo(config: ConfigCrm, payload: PayloadCrm, o: OpzioniInvio): Promise<void> {
  let risposta: Response;
  try {
    risposta = await (o.fetch ?? fetch)(config.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'Radiografia' },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(o.scadenzaMs ?? 6000),
    });
  } catch {
    throw new ErroreInvio('Il CRM non risponde (rete o scadenza)', true);
  }
  void risposta.body?.cancel();
  if (risposta.ok) return;
  const s = risposta.status;
  if (s === 429 || s >= 500) throw new ErroreInvio(`Il CRM ha risposto ${s}`, true);
  throw new ErroreInvio(`Il CRM ha rifiutato l’invio (${s}): controlla l’indirizzo del webhook e che il workflow sia pubblicato`, false);
}

/**
 * Manda la radiografia al CRM, adesso. Torna true se il CRM ha risposto 2xx. Mai un'eccezione: un invio che non va non ferma il lead.
 * Senza telefono né contatto del CRM non si invia nulla (il workflow non saprebbe di chi sono i dati) e si torna false.
 * Un rifiuto 4xx (tranne 429) non si ripete: l'indirizzo o il workflow sono sbagliati, un secondo colpo non li cambia.
 */
export async function inviaCrm(config: ConfigCrm, g: Radiografia, o: OpzioniInvio = {}): Promise<boolean> {
  if (!haContatto(g)) return false;
  const payload = costruisciPayload(g, 'radiografia_completata');
  const massimo = o.tentativi ?? 2;
  for (let n = 1; n <= massimo; n++) {
    try {
      await unTentativo(config, payload, o);
      return true;
    } catch (e) {
      const motivo = e instanceof ErroreInvio ? e.message : 'errore interno';
      console.warn(new Date().toISOString(), `invio CRM, tentativo ${n} di ${massimo}: ${motivo}`);
      if (!(e instanceof ErroreInvio) || !e.ripetibile || n === massimo) return false;
      await new Promise((ok) => { setTimeout(ok, o.pausaMs ?? 1000); });
    }
  }
  return false;
}
