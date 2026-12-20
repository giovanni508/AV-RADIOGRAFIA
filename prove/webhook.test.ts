// Il webhook verso il CRM (20/12/2026). Il payload è una funzione pura: si guarda campo per campo con l'esempio di SPEC.md (Negozio Esempio Tre).
// L'invio gira con un finto CRM locale (prove/aiuti.ts); il flusso intero, col server, è in prove/server.test.ts. Dati inventati.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NESSUNA, type Risposte } from '../src/domande.ts';
import type { Radiografia } from '../src/stato.ts';
import { costruisciPayload, haContatto, inviaCrm, leggiConfigCrm } from '../src/webhook.ts';
import { fintoCrm } from './aiuti.ts';

const ESEMPIO_TRE: Risposte = {
  ...NESSUNA, tipo: 'misto', punti: 'uno', anni: 'oltre15', fascia: 'f10_25', scontrino: 4500, vendite: 10, giorni: 6,
  merce: 4_000_000, vecchia: 'f10_30', canali: ['passaggio', 'passaparola'], pubblicita: 'niente', contatti: 'lista', quanti: 350, margine: 'circa', priorita: 'magazzino',
};
const ADESSO = Date.parse('2026-12-20T09:15:00Z'); // 10:15 a Roma
function radiografia(o: Partial<Radiografia> = {}): Radiografia {
  return {
    id: '7b1c0e9a-2f4d-4c1e-9a55-0f3a1d2c8e11', creataMs: ADESSO - 600_000, ghlContatto: null, nome: 'Carla Maria Rossi', negozio: 'Negozio Esempio Tre',
    citta: 'Napoli', telefono: '333 123 4567', email: 'carla@esempio.test', consensoMs: ADESSO - 60_000, finitaMs: ADESSO, aggiornataMs: ADESSO, risposte: ESEMPIO_TRE,
    campagna: null, inviata: false, prenotazione: null, ...o,
  };
}

test('W1 configurazione: vuota = spento; https o 127.0.0.1 = acceso; storta = l’app non parte e non scrive il valore', () => {
  assert.equal(leggiConfigCrm({}), null);
  assert.equal(leggiConfigCrm({ CRM_WEBHOOK_URL: '  ' }), null);
  const url = 'https://services.leadconnectorhq.com/hooks/AbCdEf123456/webhook-trigger/0a1b2c3d-1111-2222-3333-444455556666';
  assert.deepEqual(leggiConfigCrm({ CRM_WEBHOOK_URL: url }), { url });
  assert.deepEqual(leggiConfigCrm({ CRM_WEBHOOK_URL: 'http://127.0.0.1:5555/hooks/prova' }), { url: 'http://127.0.0.1:5555/hooks/prova' });
  for (const storto of ['http://services.leadconnectorhq.com/hooks/AbCdEf123456/x', 'https://servizio.test', 'xyz-storto', 'https://a.test/ con spazi']) {
    assert.throws(() => leggiConfigCrm({ CRM_WEBHOOK_URL: storto }), (e: Error) => /CRM_WEBHOOK_URL/.test(e.message) && !e.message.includes(storto), storto);
  }
});

test('W2 payload dell’esempio di SPEC.md: nomi, telefono E.164, conti e stati come li ha visti il lead', () => {
  const p = costruisciPayload(radiografia());
  assert.equal(p.evento, 'radiografia_completata');
  assert.equal(p.radiografia_id, '7b1c0e9a-2f4d-4c1e-9a55-0f3a1d2c8e11');
  assert.deepEqual([p.first_name, p.last_name, p.full_name], ['Carla', 'Maria Rossi', 'Carla Maria Rossi']);
  assert.equal(p.phone, '+393331234567');
  assert.equal(p.email, 'carla@esempio.test');
  assert.deepEqual([p.negozio, p.citta, p.consenso], ['Negozio Esempio Tre', 'Napoli', true]);
  assert.equal(Object.hasOwn(p, 'link_radiografia'), false); // non esiste più un link per radiografia
  assert.equal(p.consenso_il, '2026-12-20T10:14:00+01:00');
  assert.equal(p.completata_il, '2026-12-20T10:15:00+01:00');
  assert.deepEqual([p.tipo_negozio, p.punti_vendita, p.anni_attivita, p.priorita], ['Abbigliamento misto', '1', 'più di 15', 'Svuotare il magazzino']);
  assert.deepEqual([p.fascia_incasso, p.scontrino_medio, p.vendite_al_giorno, p.giorni_apertura], ['10.000-25.000 €', 45, 10, 6]);
  assert.equal(p.incasso_mensile_calcolato, 11_700); // 45 × 10 × 6 × 52 / 12
  assert.deepEqual([p.valore_merce, p.quota_merce_vecchia, p.soldi_fermi_da, p.soldi_fermi_a], [40_000, '10-30%', 4_000, 12_000]);
  assert.deepEqual([p.canali_clienti_nuovi, p.spesa_pubblicita, p.contatti_clienti, p.numero_contatti, p.margine_noto], ['Passano davanti, Passaparola', 'Niente', 'Una lista WhatsApp o una carta fedeltà', 350, 'Più o meno']);
  assert.deepEqual([p.stato_vendite, p.stato_magazzino, p.stato_clienti_nuovi, p.stato_clienti_tornano, p.stato_numeri],
    ['Punto di forza', 'Da approfondire', 'Da guardare subito', 'Punto di forza', 'Da approfondire']);
  assert.match(p.spunti_principali ?? '', /^- /);
  assert.match(p.cosa_vediamo_in_call ?? '', /Magazzino: /);
  assert.equal(p.negozio_grande, false);
  assert.equal(Object.hasOwn(p, 'call_prenotata_il'), false); // la prenotazione la gestisce il calendario, non l'app
});

test('W3 «Non lo so» e risposte mancanti non diventano zero: le chiavi non ci sono. Negozio grande dalla fascia. Campagna', () => {
  const p = costruisciPayload(radiografia({
    risposte: { ...ESEMPIO_TRE, scontrino: 'non_so', merce: 'non_so', vecchia: 'non_so', quanti: null, fascia: 'oltre50' },
    campagna: { fonte: 'facebook', nome: 'quiz-inverno' },
  }));
  for (const k of ['scontrino_medio', 'incasso_mensile_calcolato', 'valore_merce', 'soldi_fermi_da', 'soldi_fermi_a', 'numero_contatti'] as const) {
    assert.equal(Object.hasOwn(p, k), false, k);
  }
  assert.equal(p.negozio_grande, true);
  assert.deepEqual([p.utm_source, p.utm_campaign], ['facebook', 'quiz-inverno']);
  assert.equal(p.stato_vendite, 'Da scoprire');
});

test('W4 senza telefono né contatto del CRM non si invia nulla; con il contatto del CRM sì', () => {
  assert.equal(haContatto(radiografia({ telefono: null, ghlContatto: null })), false);
  assert.equal(haContatto(radiografia({ telefono: null, ghlContatto: 'abc123XYZ' })), true);
  assert.equal(costruisciPayload(radiografia({ telefono: null, ghlContatto: 'abc123XYZ' })).contact_id, 'abc123XYZ');
});

// ---------- l'invio, con un finto CRM locale: nessuna prova chiama il CRM vero ----------
const CONFIG = (url: string) => ({ url });

test('W5 l’invio: un POST JSON al webhook; 2xx = fatto; un 5xx o la rete che cade si riprova una volta, un 4xx no; la scadenza vale; senza contatto non si invia', async (t) => {
  const crm = await fintoCrm(t);
  const veloce = { pausaMs: 5, scadenzaMs: 500 };
  assert.equal(await inviaCrm(CONFIG(crm.url), radiografia(), veloce), true);
  assert.equal(crm.richieste.length, 1);
  assert.equal(crm.richieste[0]?.metodo, 'POST');
  assert.equal(crm.richieste[0]?.via, '/hooks/prova-webhook');
  assert.equal(crm.richieste[0]?.intestazioni['content-type'], 'application/json');
  assert.equal(crm.richieste[0]?.corpo['evento'], 'radiografia_completata');
  // 503 poi 200: il secondo tentativo passa.
  crm.rispondi(503, 200);
  assert.equal(await inviaCrm(CONFIG(crm.url), radiografia(), veloce), true);
  assert.equal(crm.richieste.length, 2);
  // 503 due volte: non va, mai un'eccezione.
  crm.rispondi(503, 503);
  assert.equal(await inviaCrm(CONFIG(crm.url), radiografia(), veloce), false);
  assert.equal(crm.richieste.length, 2);
  // 429 è ripetibile; 400 e 404 no (un secondo colpo non cambia l'indirizzo).
  crm.rispondi(429, 200);
  assert.equal(await inviaCrm(CONFIG(crm.url), radiografia(), veloce), true);
  for (const codice of [400, 401, 404]) {
    crm.rispondi(codice, 200);
    assert.equal(await inviaCrm(CONFIG(crm.url), radiografia(), veloce), false, String(codice));
    assert.equal(crm.richieste.length, 1, `${codice}: un solo tentativo`);
  }
  // Un rinvio (redirect) non si segue: il dato non va altrove.
  // Scadenza: un CRM che tarda più della scadenza non blocca per sempre.
  crm.rispondi(200);
  crm.ritardo(400);
  const prima = performance.now();
  assert.equal(await inviaCrm(CONFIG(crm.url), radiografia(), { pausaMs: 5, scadenzaMs: 100 }), false);
  assert.ok(performance.now() - prima < 1500, 'la scadenza non ha tagliato');
  // Rete che non c'è (porta chiusa): false, mai un'eccezione.
  assert.equal(await inviaCrm(CONFIG('http://127.0.0.1:9/hooks/x'), radiografia(), veloce), false);
  // Senza telefono né contatto del CRM: niente da inviare.
  crm.rispondi(200);
  crm.ritardo(0);
  assert.equal(await inviaCrm(CONFIG(crm.url), radiografia({ telefono: null }), veloce), false);
  assert.equal(crm.richieste.length, 0);
});

test('W6 il registro non contiene l’indirizzo del webhook né dati del lead', async (t) => {
  const crm = await fintoCrm(t);
  crm.rispondi(500, 500);
  const scritti: string[] = [];
  const originale = console.warn;
  console.warn = (...a: unknown[]) => { scritti.push(a.map(String).join(' ')); };
  try {
    await inviaCrm(CONFIG(crm.url), radiografia(), { pausaMs: 5, scadenzaMs: 500 });
  } finally {
    console.warn = originale;
  }
  assert.ok(scritti.length > 0);
  for (const riga of scritti) assert.doesNotMatch(riga, /hooks|127\.0\.0\.1|Carla|333|Negozio/);
});
