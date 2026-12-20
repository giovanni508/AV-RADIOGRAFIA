// Il webhook verso il CRM (20/12/2026). Il payload è una funzione pura: si guarda campo per campo con l'esempio di SPEC.md (Negozio Esempio Tre).
// La coda e le rotte girano col server vero e il database vero, con la rete finta: nessuna prova chiama il CRM vero. Dati inventati.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NESSUNA, type Risposte } from '../src/domande.ts';
import { righe } from '../src/database.ts';
import type { Radiografia } from '../src/radiografie.ts';
import { TEMPO_MINIMO_DATI_MS } from '../src/server.ts';
import { costruisciPayload, haContatto, inviiCrmDi, leggiConfigCrm } from '../src/webhook.ts';
import { banco, rispondi } from './aiuti.ts';

const ESEMPIO_TRE: Risposte = {
  ...NESSUNA, tipo: 'misto', punti: 'uno', anni: 'oltre15', fascia: 'f10_25', scontrino: 4500, vendite: 10, giorni: 6,
  merce: 4_000_000, vecchia: 'f10_30', canali: ['passaggio', 'passaparola'], pubblicita: 'niente', contatti: 'lista', quanti: 350, margine: 'circa', priorita: 'magazzino',
};
const ADESSO = Date.parse('2026-12-20T09:15:00Z'); // 10:15 a Roma
function radiografia(o: Partial<Radiografia> = {}): Radiografia {
  return {
    id: '7b1c0e9a-2f4d-4c1e-9a55-0f3a1d2c8e11', origine: 'nuova', creataMs: ADESSO - 600_000, ghlContatto: null, nome: 'Carla Maria Rossi', negozio: 'Negozio Esempio Tre',
    citta: 'Napoli', telefono: '333 123 4567', consensoMs: ADESSO - 60_000, apertaMs: ADESSO - 600_000, finitaMs: ADESSO, aggiornataMs: ADESSO, risposte: ESEMPIO_TRE,
    prenotazione: null, campagna: null, ...o,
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
  const p = costruisciPayload(radiografia(), 'radiografia_completata', 'https://radiografia.esempio.test/r/GETTONE');
  assert.equal(p.evento, 'radiografia_completata');
  assert.equal(p.radiografia_id, '7b1c0e9a-2f4d-4c1e-9a55-0f3a1d2c8e11');
  assert.deepEqual([p.first_name, p.last_name, p.full_name], ['Carla', 'Maria Rossi', 'Carla Maria Rossi']);
  assert.equal(p.phone, '+393331234567');
  assert.deepEqual([p.negozio, p.citta, p.consenso, p.link_radiografia], ['Negozio Esempio Tre', 'Napoli', true, 'https://radiografia.esempio.test/r/GETTONE']);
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
  assert.equal(p.call_prenotata_il, undefined);
});

test('W3 «Non lo so» e risposte mancanti non diventano zero: le chiavi non ci sono. Negozio grande dalla fascia. Prenotazione con ora di Roma', () => {
  const p = costruisciPayload(radiografia({
    risposte: { ...ESEMPIO_TRE, scontrino: 'non_so', merce: 'non_so', vecchia: 'non_so', quanti: null, fascia: 'oltre50' },
    prenotazione: { inizio: Temporal.PlainDateTime.from('2026-12-22T11:00'), fattaMs: ADESSO, ghlEvento: null },
    campagna: { fonte: 'facebook', nome: 'quiz-inverno' },
  }), 'call_prenotata', null);
  for (const k of ['scontrino_medio', 'incasso_mensile_calcolato', 'valore_merce', 'soldi_fermi_da', 'soldi_fermi_a', 'numero_contatti', 'link_radiografia'] as const) {
    assert.equal(Object.hasOwn(p, k), false, k);
  }
  assert.equal(p.negozio_grande, true);
  assert.equal(p.call_prenotata_il, '2026-12-22T11:00:00+01:00');
  assert.match(p.call_prenotata_testo ?? '', /11:00/);
  assert.deepEqual([p.utm_source, p.utm_campaign], ['facebook', 'quiz-inverno']);
  assert.equal(p.stato_vendite, 'Da scoprire');
});

test('W4 senza telefono né contatto del CRM non si invia nulla; con il contatto del CRM sì', () => {
  assert.equal(haContatto(radiografia({ telefono: null, ghlContatto: null })), false);
  assert.equal(haContatto(radiografia({ telefono: null, ghlContatto: 'abc123XYZ' })), true);
  assert.equal(costruisciPayload(radiografia({ telefono: null, ghlContatto: 'abc123XYZ' }), 'radiografia_completata', null).contact_id, 'abc123XYZ');
});

// ---------- la coda, col server e il database veri ----------
type Chiamata = { corpo: Record<string, unknown> };
function reteFinta(risposte: (number | 'rete')[]) {
  const chiamate: Chiamata[] = [];
  const finto = ((_url: string, init: RequestInit) => {
    chiamate.push({ corpo: JSON.parse(typeof init.body === 'string' ? init.body : '{}') as Record<string, unknown> });
    const r = risposte.shift() ?? 200;
    return r === 'rete' ? Promise.reject(new Error('rete')) : Promise.resolve(new Response('{}', { status: r }));
  }) as unknown as typeof fetch;
  return { chiamate, finto };
}

async function nuovaFinita(b: Awaited<ReturnType<typeof banco>>) {
  const c = b.cliente();
  const gettone = /name="gettone" value="([^"]+)"/.exec((await c.chiama('/r/nuova')).testo)?.[1] ?? '';
  await c.chiama('/r/nuova', { gettone });
  const via = `/r/${gettone}`;
  await rispondi(c, via);
  b.avanti(TEMPO_MINIMO_DATI_MS);
  const r = await c.chiama(`${via}/dati`, { nome: 'Titolare Prova', negozio: 'Negozio Esempio Crm', citta: 'Roma', telefono: '333 123 4567', consenso: '1' });
  assert.equal(r.verso, `${via}/risultato`);
  return { c, via };
}

test('W5 risultato visto: parte «radiografia_completata» una volta sola, col link; ritentata se il CRM è giù; il link non resta in tabella', async (t) => {
  const rete = reteFinta([503, 'rete', 200]);
  const b = await banco(t, undefined, { crm: rete.finto });
  const crm = b.crm;
  assert.ok(crm);
  const { c, via } = await nuovaFinita(b);
  assert.equal((await righe(b.db, 'select * from webhook_invii')).length, 0); // prima del risultato non parte niente
  assert.equal((await c.chiama(`${via}/risultato`)).codice, 200);
  assert.equal((await c.chiama(`${via}/risultato`)).codice, 200); // ricaricare non duplica
  const [riga1] = await righe(b.db, 'select radiografia_id from webhook_invii');
  assert.ok(riga1);
  const id = String(riga1['radiografia_id']);
  assert.equal(await crm.giro(), 1);
  assert.deepEqual((await inviiCrmDi(b.db, id)).map((i) => [i.evento, i.stato]), [['radiografia_completata', 'in_coda']]);
  b.avanti(3_600_000);
  await crm.giro();
  b.avanti(3_600_000);
  await crm.giro();
  assert.deepEqual((await inviiCrmDi(b.db, id)).map((i) => [i.evento, i.stato, i.tentativi]), [['radiografia_completata', 'inviato', 3]]);
  assert.equal(rete.chiamate.length, 3);
  const corpo = rete.chiamate[2]?.corpo;
  assert.equal(corpo?.['evento'], 'radiografia_completata');
  assert.equal(corpo?.['phone'], '+393331234567');
  assert.match(String(corpo?.['link_radiografia']), new RegExp(`${via}$`));
  assert.deepEqual((await righe(b.db, 'select dati from webhook_invii'))[0]?.['dati'], {});
});

test('W6 prenotazione: parte «call_prenotata» dopo il «completata»; un altro orario la rimanda; un rifiuto 4xx non si ritenta', async (t) => {
  const rete = reteFinta([200, 200, 200, 404]);
  const b = await banco(t, undefined, { crm: rete.finto });
  const crm = b.crm;
  assert.ok(crm);
  const { c, via } = await nuovaFinita(b);
  await c.chiama(`${via}/risultato`);
  await crm.giro();
  const orario = /name="orario"[^>]*value="([^"]+)"/.exec((await c.chiama(`${via}/prenota`)).testo)?.[1] ?? '';
  assert.notEqual(orario, '');
  assert.equal((await c.chiama(`${via}/prenota`, { orario })).verso, `${via}/prenotata`);
  await crm.giro();
  assert.deepEqual(rete.chiamate.map((x) => x.corpo['evento']), ['radiografia_completata', 'call_prenotata']);
  assert.equal(typeof rete.chiamate[1]?.corpo['call_prenotata_il'], 'string');
  // Cambia orario: riparte (e il CRM, che riceve lo stesso contatto, sposta la stessa opportunità).
  const altro = [...(await c.chiama(`${via}/prenota`)).testo.matchAll(/name="orario"[^>]*value="([^"]+)"/g)].map((m) => m[1]).find((v) => v !== orario) ?? '';
  assert.equal((await c.chiama(`${via}/prenota`, { orario: altro })).verso, `${via}/prenotata`);
  await crm.giro();
  assert.equal(rete.chiamate.length, 3);
  // 404: rifiutato, mai ritentato, motivo scritto senza l'indirizzo del webhook.
  const altro2 = [...(await c.chiama(`${via}/prenota`)).testo.matchAll(/name="orario"[^>]*value="([^"]+)"/g)].map((m) => m[1]).find((v) => v !== altro) ?? '';
  await c.chiama(`${via}/prenota`, { orario: altro2 });
  await crm.giro();
  const stato = (await righe(b.db, `select stato, errore from webhook_invii where evento = 'call_prenotata'`))[0];
  assert.equal(stato?.['stato'], 'errore');
  assert.doesNotMatch(String(stato?.['errore']), /127\.0\.0\.1|prova-webhook/);
  b.avanti(10 * 3_600_000);
  await crm.giro();
  assert.equal(rete.chiamate.length, 4);
});

test('W7 un lead da link della Regia (senza telefono né contatto del CRM) non invia nulla', async (t) => {
  const rete = reteFinta([]);
  const b = await banco(t, undefined, { crm: rete.finto });
  const l = await b.lead();
  const c = b.cliente();
  await rispondi(c, l.via);
  assert.equal((await c.chiama(`${l.via}/risultato`)).codice, 200);
  await b.crm?.giro();
  assert.equal(rete.chiamate.length, 0);
  assert.equal((await righe(b.db, 'select * from webhook_invii')).length, 0);
});
