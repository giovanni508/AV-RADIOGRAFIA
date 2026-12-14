// GoHighLevel (10/12/2026): server vero, database vero, GoHighLevel finto (prove/finto-ghl.ts). I numeri G sono quelli di SPEC.md,
// sezione «GoHighLevel». Nessuna chiamata al GoHighLevel vero. Dati inventati.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { esegui, riga, righe } from '../src/database.ts';
import { ClienteGhl, leggiConfig, VARIABILI } from '../src/ghl.ts';
import { Coda, riassunto, riprovaErrori } from '../src/invii.ts';
import { perId, salvaDati } from '../src/radiografie.ts';
import { TEMPO_MINIMO_DATI_MS } from '../src/server.ts';
import { banco, respinto, rispondi } from './aiuti.ts';
import { CONFIG_PROVA } from './finto-ghl.ts';

type Banco = Awaited<ReturnType<typeof banco>>;
const testo = (pagina: string) => pagina.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const TELEFONO = '+393331234567'; // «333 123 4567» col +39: dati inventati
const ENV_PROVA: Record<string, string> = {
  GHL_TOKEN: CONFIG_PROVA.token, GHL_LOCATION_ID: CONFIG_PROVA.locationId, GHL_CALENDARIO_CALL1_ID: CONFIG_PROVA.calendarioId,
  GHL_PIPELINE_ID: CONFIG_PROVA.pipelineId, GHL_FASE_ID: CONFIG_PROVA.faseId, GHL_CAMPO_LINK_ID: CONFIG_PROVA.campoLinkId,
  GHL_SEGRETO_WEBHOOK: CONFIG_PROVA.segretoWebhook, RADIOGRAFIA_INDIRIZZO: CONFIG_PROVA.indirizzo,
};

function finto(b: Banco) {
  if (!b.ghl || !b.coda) throw new Error('Banco senza GoHighLevel');
  return { ghl: b.ghl, coda: b.coda };
}
const invii = async (b: Banco) => (await righe(b.db, 'select radiografia_id, tipo, stato, tentativi, prossimo_ms, errore, dati from invii order by id')).map((r) => ({ ...r }));
const conta = async (b: Banco, tabella: string) => Number((await riga(b.db, `select count(*) as n from ${tabella}`))?.['n']);

/** Un lead da /r/nuova che risponde a tutto (l'esempio di SPEC.md) e lascia i dati, col consenso se `consenso`. */
async function nuovaFinita(b: Banco, c: ReturnType<Banco['cliente']>, o: { telefono?: string; negozio?: string; consenso?: boolean } = {}) {
  const gettone = /name="gettone" value="([^"]+)"/.exec((await c.chiama('/r/nuova')).testo)?.[1] ?? '';
  assert.equal((await c.chiama('/r/nuova', { gettone })).codice, 303);
  const via = `/r/${gettone}`;
  await rispondi(c, via);
  b.avanti(TEMPO_MINIMO_DATI_MS); // contro i robot: i dati arrivati prima di così non si salvano
  const dati = { nome: 'Titolare Prova', negozio: o.negozio ?? 'Negozio Esempio Ghl', citta: 'Roma', telefono: o.telefono ?? '333 123 4567', ...(o.consenso === false ? {} : { consenso: '1' }) };
  if (o.consenso === false) await respinto(c, `${via}/dati`, dati);
  else assert.equal((await c.chiama(`${via}/dati`, dati)).verso, `${via}/risultato`);
  const id = String((await riga(b.db, 'select id from radiografie where impronta = $1', [createHash('sha256').update(gettone).digest()]))?.['id']);
  return { via, gettone, id, link: `${CONFIG_PROVA.indirizzo}/r/${gettone}` };
}

/** Il webhook dell'automazione, come lo manda GoHighLevel (azione «Custom Webhook»). */
function webhook(b: Banco, corpo: unknown, intestazioni: Record<string, string> = { 'x-radiografia-segreto': CONFIG_PROVA.segretoWebhook, 'content-type': 'application/json' }) {
  return fetch(`${b.base}/ghl/radiografia`, { method: 'POST', headers: intestazioni, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo), redirect: 'manual' })
    .then(async (r) => ({ codice: r.status, corpo: await r.text() }));
}

test('G1 configurazione: senza variabili spento, con tutte acceso; a metà o con un valore storto l’app non parte e non mostra i valori', () => {
  assert.equal(leggiConfig({}), null);
  assert.equal(leggiConfig({ PATH: '/usr/bin', GHL_TOKEN: '  ' }), null); // vuota = non data
  assert.deepEqual(leggiConfig(ENV_PROVA), CONFIG_PROVA);
  assert.deepEqual(Object.keys(VARIABILI).toSorted(), Object.keys(ENV_PROVA).toSorted());
  assert.throws(() => leggiConfig({ GHL_TOKEN: CONFIG_PROVA.token }), (e: Error) =>
    /Mancano: GHL_LOCATION_ID, GHL_CALENDARIO_CALL1_ID, GHL_PIPELINE_ID, GHL_FASE_ID, GHL_CAMPO_LINK_ID, GHL_SEGRETO_WEBHOOK, RADIOGRAFIA_INDIRIZZO\./.test(e.message) && !e.message.includes(CONFIG_PROVA.token));
  for (const [nome, storto] of [['GHL_SEGRETO_WEBHOOK', 'corto'], ['RADIOGRAFIA_INDIRIZZO', 'http://radiografia.esempio.test'], ['RADIOGRAFIA_INDIRIZZO', 'https://radiografia.esempio.test/'], ['GHL_LOCATION_ID', 'id con spazi'], ['GHL_TOKEN', 'pit con spazi dentro e basta']] as const) {
    assert.throws(() => leggiConfig({ ...ENV_PROVA, [nome]: storto }), (e: Error) => e.message.includes(`${nome} non è`) && !e.message.includes(storto), `${nome}=${storto}`);
  }
  // Il programma vero: con le variabili a metà si ferma prima di aprire il database o la porta.
  const r = spawnSync(process.execPath, ['src/avvio.ts'], { env: { PATH: process.env['PATH'] ?? '', GHL_TOKEN: CONFIG_PROVA.token }, encoding: 'utf8', timeout: 15_000 });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /GoHighLevel è configurato a metà e Radiografia non parte\. Mancano: GHL_LOCATION_ID/);
  assert.doesNotMatch(r.stderr + r.stdout, new RegExp(CONFIG_PROVA.token));
  assert.doesNotMatch(r.stdout, /è accesa/);
});

test('G2 contatto nuovo da /r/nuova col consenso: contatto con nome, telefono E.164, negozio, tag e link; poi la nota col riassunto e l’opportunità', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  const c = b.cliente();
  const n = await nuovaFinita(b, c);
  await coda.quiete();
  assert.deepEqual(ghl.scritture(), ['POST /contacts/', `POST /contacts/${[...ghl.contatti.keys()][0] ?? ''}/notes`, 'POST /opportunities/']);
  const cerca = ghl.richieste[0];
  assert.equal(cerca?.via, '/contacts/search/duplicate');
  assert.equal(cerca?.query.get('number'), TELEFONO);
  assert.equal(cerca?.query.get('locationId'), CONFIG_PROVA.locationId);
  const crea = ghl.richieste.find((r) => r.metodo === 'POST' && r.via === '/contacts/');
  assert.deepEqual(crea?.corpo, {
    locationId: CONFIG_PROVA.locationId, name: 'Titolare Prova', phone: TELEFONO, companyName: 'Negozio Esempio Ghl', city: 'Roma',
    source: 'Radiografia', tags: ['radiografia'], customFields: [{ id: CONFIG_PROVA.campoLinkId, field_value: n.link }],
  });
  assert.equal(crea?.intestazioni['version'], '2021-07-28');
  assert.equal(crea?.intestazioni.authorization, `Bearer ${CONFIG_PROVA.token}`);
  const [contatto] = [...ghl.contatti.values()];
  assert.ok(contatto);
  // La nota: calcolata a mano dall'esempio di SPEC.md (Negozio Esempio Tre, stesse risposte).
  const nota = ghl.note.get(contatto.id)?.[0]?.body ?? '';
  assert.equal(nota.split('\n').slice(0, 10).join('\n'), [
    'Radiografia di Negozio Esempio Ghl, finita il 8/12/2026 alle 13:00 (ora di Roma)',
    '',
    'Le 5 aree, secondo le sue risposte:',
    '- Vendite: Punto di forza',
    '- Magazzino: Da approfondire (la sua priorità)',
    '- Clienti nuovi: Da guardare subito',
    '- Clienti che tornano: Punto di forza',
    '- Numeri: Da approfondire',
    'Priorità: Svuotare il magazzino',
    '',
  ].join('\n'));
  assert.match(nota, /Spunti principali:\n- Fra circa 4\.000 e 12\.000 € della tua merce sono di stagioni passate: soldi già spesi che oggi non lavorano\. Per rientrare di quei soldi ti servono fra 9 e 27 giorni del tuo incasso\.\n- Oggi i clienti nuovi ti trovano solo se passano davanti .*\n- «Più o meno» vuol dire decidere a sensazione.*\n\n/);
  assert.match(nota, /Cosa vediamo insieme in call:\n- Magazzino: Come liberare fra circa 4\.000 e 12\.000 € senza svendere tutto\.\n- Clienti nuovi: Da dove possono arrivare clienti nuovi, oltre a chi passa\.\n- Numeri: I numeri da guardare ogni mese per sapere quanto ti resta\.\n\n/);
  assert.ok(nota.endsWith(`Scheda completa nella Regia: ${CONFIG_PROVA.indirizzo}/regia/r/${n.id}\nrif. radiografia ${n.id}`));
  assert.doesNotMatch(nota, new RegExp(n.gettone)); // il gettone del lead sta solo nel campo, non nella nota
  assert.deepEqual(ghl.opportunita.map((o) => ({ ...o, id: '' })), [{ id: '', contactId: contatto.id, pipelineId: CONFIG_PROVA.pipelineId, pipelineStageId: CONFIG_PROVA.faseId, name: 'Radiografia · Negozio Esempio Ghl', status: 'open' }]);
  // L'invio è fatto, e il link (col gettone) non resta nel database.
  const [i] = (await invii(b));
  assert.equal(i?.['stato'], 'inviato');
  assert.equal(i?.['tentativi'], 1);
  assert.doesNotMatch(JSON.stringify(i?.['dati']), /link|\/r\//);
  // Il link scritto nel campo apre la radiografia del lead.
  assert.equal((await c.chiama(new URL(contatto.campi.get(CONFIG_PROVA.campoLinkId) ?? '').pathname + '/risultato')).codice, 200);
  // Il riassunto è anche una funzione: la radiografia a metà dice «non ancora risposto», mai un numero inventato.
  const g = await perId(b.db, n.id);
  assert.ok(g);
  assert.match(riassunto({ ...g, risposte: { ...g.risposte, vecchia: null, priorita: null }, finitaMs: null }, CONFIG_PROVA.indirizzo), /- Magazzino: non ancora risposto\n.*\nPriorità: non ancora risposto/s);
});

test('G3 contatto già presente: niente contatto nuovo né opportunità; tag radiografia e radiografia-ritorno, link nel campo e nota sulla sua scheda', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  ghl.contatto({ id: 'cntGiaLavorato1', name: 'Titolare Vecchio', phone: TELEFONO, companyName: 'Negozio Esempio Vecchio', tags: ['call1-fatta'] });
  const n = await nuovaFinita(b, b.cliente(), { telefono: '0039 333 123 4567' });
  await coda.quiete();
  assert.deepEqual(ghl.scritture(), ['POST /contacts/cntGiaLavorato1/tags', 'PUT /contacts/cntGiaLavorato1', 'POST /contacts/cntGiaLavorato1/notes']);
  const vecchio = ghl.contatti.get('cntGiaLavorato1');
  assert.deepEqual(vecchio?.tags, ['call1-fatta', 'radiografia', 'radiografia-ritorno']); // i suoi tag restano
  assert.equal(vecchio?.name, 'Titolare Vecchio'); // i suoi dati non si toccano
  assert.equal(vecchio?.campi.get(CONFIG_PROVA.campoLinkId), n.link);
  assert.match(ghl.note.get('cntGiaLavorato1')?.[0]?.body ?? '', /^Radiografia di Negozio Esempio Ghl/);
  assert.equal(ghl.contatti.size, 1);
  assert.equal(ghl.opportunita.length, 0);
  assert.equal((await invii(b))[0]?.['stato'], 'inviato');
});

test('G4 due radiografie dello stesso telefono: un contatto solo, anche con due processi che spediscono insieme', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  // Due radiografie arrivate insieme, in coda prima che qualcuno spedisca (come online, con due funzioni accese).
  const c = b.cliente();
  const prima = await nuovaFinita(b, c, { negozio: 'Negozio Esempio Primo', consenso: false });
  const seconda = await nuovaFinita(b, c, { negozio: 'Negozio Esempio Secondo', consenso: false });
  for (const n of [prima, seconda]) {
    const g = await perId(b.db, n.id);
    assert.ok(g);
    await salvaDati(b.db, g, { nome: 'Titolare Prova', negozio: g.id === prima.id ? 'Negozio Esempio Primo' : 'Negozio Esempio Secondo', citta: 'Roma', telefono: TELEFONO }, b.orologio.adesso.epochMilliseconds, { link: n.link });
  }
  const altroProcesso = new Coda(b.db, new ClienteGhl(CONFIG_PROVA, { api: ghl.url, scadenzaMs: 300, ora: () => b.orologio.adesso.epochMilliseconds }), { ora: () => b.orologio.adesso.epochMilliseconds });
  // Il primo processo prende il telefono e resta fermo sulla ricerca in GoHighLevel: intanto il secondo trova il lucchetto chiuso.
  const ferma = ghl.trattieni('GET', /^\/contacts\/search\/duplicate$/);
  const primo = coda.giro();
  await ferma.arrivata;
  await altroProcesso.giro();
  ferma.lascia();
  await primo;
  assert.equal(ghl.scritture().filter((s) => s === 'POST /contacts/').length, 1);
  const stati = (await invii(b)).map((i) => i['stato']);
  assert.deepEqual(stati, ['inviato', 'in_coda']); // il secondo ha trovato il telefono chiuso dal primo: aspetta
  assert.match(String((await invii(b))[1]?.['errore']), /Un’altra radiografia sta cercando lo stesso contatto/);
  b.avanti(30_000);
  await altroProcesso.giro();
  assert.deepEqual((await invii(b)).map((i) => i['stato']), ['inviato', 'inviato']);
  assert.equal(ghl.contatti.size, 1);
  const [contatto] = [...ghl.contatti.values()];
  assert.deepEqual(contatto?.tags, ['radiografia', 'radiografia-ritorno']); // la seconda volta è un ritorno
  assert.equal(ghl.note.get(contatto?.id ?? '')?.length, 2); // una nota per radiografia
  assert.equal(ghl.opportunita.length, 1);
  assert.equal(contatto?.campi.get(CONFIG_PROVA.campoLinkId), seconda.link); // il campo ha il link dell'ultima
  assert.equal(await conta(b, 'contatti_ghl'), 1);
});

test('G5 senza consenso, o con GoHighLevel spento, non parte nessuna richiesta', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  await nuovaFinita(b, b.cliente(), { consenso: false });
  await coda.quiete();
  assert.equal(ghl.richieste.length, 0);
  assert.equal(await conta(b, 'invii'), 0);
  // Il link della Regia non è collegato: niente invii nemmeno quando finisce.
  const { via } = await b.lead();
  await rispondi(b.cliente(), via);
  await coda.quiete();
  assert.equal(ghl.richieste.length, 0);

  const spento = await banco(t);
  const c = spento.cliente();
  const n = await nuovaFinita(spento, c);
  assert.equal(await conta(spento, 'invii'), 0);
  assert.match((await c.chiama(`${n.via}/prenota`)).testo, /value="2026-12-09T10:00"/); // gli orari inventati di prima
  assert.equal((await webhook(spento, { contact_id: 'cntEsempio01' })).codice, 404);
});

test('G6 tentativi: guasto e scadenza si ritentano con attesa crescente, 401 no; troppe richieste aspetta; dopo un riavvio la coda riprende', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  const ms = () => b.orologio.adesso.epochMilliseconds;
  ghl.guasto('POST', /^\/contacts\/$/, 500);
  ghl.guasto('POST', /^\/contacts\/$/, 'scade');
  await nuovaFinita(b, b.cliente());
  await coda.quiete();
  let [i] = (await invii(b));
  assert.deepEqual({ stato: i?.['stato'], tentativi: i?.['tentativi'], prossimo: Number(i?.['prossimo_ms']) - ms() }, { stato: 'in_coda', tentativi: 1, prossimo: 30_000 });
  assert.match(String(i?.['errore']), /GoHighLevel ha un guasto \(500\)/);
  assert.equal(await coda.giro(), 0); // non è ancora il momento
  b.avanti(30_000);
  await coda.giro();
  [i] = (await invii(b));
  assert.deepEqual({ stato: i?.['stato'], tentativi: i?.['tentativi'], prossimo: Number(i?.['prossimo_ms']) - ms() }, { stato: 'in_coda', tentativi: 2, prossimo: 60_000 });
  assert.match(String(i?.['errore']), /GoHighLevel non ha risposto entro 0,3 secondi/);
  b.avanti(60_000);
  await coda.giro();
  assert.equal((await invii(b))[0]?.['stato'], 'inviato');
  assert.equal(ghl.contatti.size, 1); // la scadenza non ha creato niente (il finto non l'ha fatto): nessun doppione
  assert.equal(ghl.opportunita.length, 1);

  // 401: non si ritenta, il motivo dice cosa controllare; dopo aver sistemato il token si rimettono in coda.
  ghl.guasto('GET', /^\/contacts\/search\/duplicate$/, 401);
  await nuovaFinita(b, b.cliente(), { telefono: '333 765 4321' });
  await coda.quiete();
  [, i] = (await invii(b));
  assert.equal(i?.['stato'], 'errore');
  assert.match(String(i?.['errore']), /GoHighLevel rifiuta il token \(401\): controlla la Private Integration/);
  assert.equal(await conta(b, 'contatti_ghl'), 1); // il lucchetto del telefono si è liberato
  assert.equal(await riprovaErrori(b.db, ms()), 1);
  await coda.giro();
  assert.equal((await invii(b))[1]?.['stato'], 'inviato');

  // 429 col limite del giorno finito: si aspetta quanto dice GoHighLevel, al massimo un'ora.
  ghl.guasto('GET', /^\/contacts\/search\/duplicate$/, 429, 1, { 'x-ratelimit-daily-remaining': '0', 'x-ratelimit-daily-reset': '7200000' });
  await nuovaFinita(b, b.cliente(), { telefono: '333 111 2222' });
  await coda.quiete();
  [, , i] = (await invii(b));
  assert.deepEqual({ stato: i?.['stato'], prossimo: Number(i?.['prossimo_ms']) - ms() }, { stato: 'in_coda', prossimo: Coda.ATTESA_MASSIMA_MS });

  // Un processo morto a metà lascia l'invio «in_corso»: un altro lo riprende dopo 5 minuti, non prima.
  (await esegui(b.db, `update invii set stato = 'in_corso', aggiornato_ms = $1, prossimo_ms = $2 where id = 3`, [ms(), ms()]));
  const dopoIlRiavvio = new Coda(b.db, new ClienteGhl(CONFIG_PROVA, { api: ghl.url, scadenzaMs: 300, ora: ms }), { ora: ms });
  assert.equal(await dopoIlRiavvio.giro(), 0);
  b.avanti(Coda.PRESA_MS + 1);
  await dopoIlRiavvio.giro();
  assert.equal((await invii(b))[2]?.['stato'], 'inviato');
  assert.equal(ghl.contatti.size, 3);
});

test('G7 risposta persa dopo una scrittura: il contatto, la nota e l’opportunità nati lo stesso si riconoscono, niente doppioni', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  ghl.guasto('POST', /^\/contacts\/$/, 'fatto-poi-scade');
  ghl.guasto('POST', /\/notes$/, 'fatto-poi-scade');
  ghl.guasto('POST', /^\/opportunities\/$/, 'fatto-poi-scade');
  await nuovaFinita(b, b.cliente());
  for (let k = 0; k < 4; k++) {
    await coda.quiete();
    b.avanti(10 * 60_000);
    await coda.giro();
  }
  assert.equal((await invii(b))[0]?.['stato'], 'inviato');
  assert.equal(ghl.contatti.size, 1);
  const [contatto] = [...ghl.contatti.values()];
  assert.deepEqual(contatto?.tags, ['radiografia']); // riconosciuto come nato da noi: niente «radiografia-ritorno»
  assert.equal(ghl.note.get(contatto?.id ?? '')?.length, 1);
  assert.equal(ghl.opportunita.length, 1);
  assert.equal(ghl.scritture().filter((s) => s === 'POST /contacts/').length, 1);
});

test('G8 prenotazione: orari dal calendario della call 1 (anche alle :30), appuntamento legato al contatto, salvato solo se GoHighLevel conferma', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  ghl.liberi.push('2026-12-09T10:00:00+01:00', '2026-12-09T10:30:00+01:00', '2026-12-10T15:00:00+01:00', '2026-12-20T10:00:00+01:00');
  const c = b.cliente();
  const n = await nuovaFinita(b, c);
  await coda.quiete();
  const pagina = await c.chiama(`${n.via}/prenota`);
  assert.equal(pagina.codice, 200);
  assert.deepEqual([...pagina.testo.matchAll(/name="orario" value="([^"]+)"/g)].map((m) => m[1]), ['2026-12-09T10:00', '2026-12-09T10:30', '2026-12-10T15:00']); // il 20 è oltre i 7 giorni
  const orari = ghl.richieste.find((r) => r.via.endsWith('/free-slots'));
  assert.equal(orari?.via, `/calendars/${CONFIG_PROVA.calendarioId}/free-slots`);
  assert.equal(orari?.intestazioni['version'], '2021-04-15');
  assert.equal(orari?.query.get('timezone'), 'Europe/Rome');
  assert.equal(orari?.query.get('startDate'), String(Date.parse('2026-12-08T23:00:00Z'))); // mercoledì 9 alle 00:00 di Roma
  assert.equal(orari?.query.get('endDate'), String(Date.parse('2026-12-15T23:00:00Z') - 1));

  // Un orario che il calendario non dà: «appena preso», niente appuntamento.
  const preso = await c.chiama(`${n.via}/prenota`, { orario: '2026-12-09T11:00' });
  assert.equal(preso.codice, 409);
  assert.match(testo(preso.testo), /Questo orario è appena stato preso/);
  assert.equal(ghl.appuntamenti.length, 0);
  assert.equal(await conta(b, 'prenotazioni'), 0);

  assert.equal((await c.chiama(`${n.via}/prenota`, { orario: '2026-12-09T10:30' })).verso, `${n.via}/prenotata`);
  const [contatto] = [...ghl.contatti.values()];
  const crea = ghl.richieste.find((r) => r.metodo === 'POST' && r.via === '/calendars/events/appointments');
  assert.deepEqual(crea?.corpo, {
    calendarId: CONFIG_PROVA.calendarioId, locationId: CONFIG_PROVA.locationId, contactId: contatto?.id, appointmentStatus: 'confirmed',
    title: `Call 1 · Radiografia · Negozio Esempio Ghl · rif ${n.id.slice(0, 8)}`, startTime: '2026-12-09T10:30:00+01:00', endTime: '2026-12-09T11:00:00+01:00',
  });
  assert.equal(crea?.intestazioni['version'], '2021-04-15');
  const salvata = async () => ({ ...(await riga(b.db, 'select inizio, ghl_evento from prenotazioni')) });
  assert.deepEqual(await salvata(), { inizio: '2026-12-09T10:30', ghl_evento: ghl.appuntamenti[0]?.id });
  assert.match(testo((await c.chiama(`${n.via}/prenotata`)).testo), /Call prenotata mer 9 dicembre, 10:30/);
  // Il suo orario resta in lista, segnato; cambiarlo sposta lo stesso appuntamento.
  assert.match((await c.chiama(`${n.via}/prenota`)).testo, /value="2026-12-09T10:30" checked/);
  assert.equal((await c.chiama(`${n.via}/prenota`, { orario: '2026-12-10T15:00' })).verso, `${n.via}/prenotata`);
  assert.equal(ghl.appuntamenti.length, 1);
  assert.equal(ghl.appuntamenti[0]?.startTime, '2026-12-10T15:00:00+01:00');
  assert.deepEqual(await salvata(), { inizio: '2026-12-10T15:00', ghl_evento: ghl.appuntamenti[0]?.id });
  // Doppio invio dello stesso orario: nessuna chiamata in più.
  const prima = ghl.richieste.length;
  assert.equal((await c.chiama(`${n.via}/prenota`, { orario: '2026-12-10T15:00' })).verso, `${n.via}/prenotata`);
  assert.equal(ghl.richieste.length, prima);
  // Orari storti: fuori dai 7 giorni o inventati.
  for (const storto of ['2026-12-20T10:00', '2026-12-09T25:00', '2026-02-30T10:00', 'domani']) {
    assert.match(testo((await respinto(c, `${n.via}/prenota`, { orario: storto })).testo), /Questo orario non è più disponibile/, storto);
  }
  assert.equal(ghl.appuntamenti.length, 1);
});

test('G9 GoHighLevel non risponde: il lead lo vede, niente orari inventati, la prenotazione non risulta fatta; riprovando niente doppioni', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  ghl.liberi.push('2026-12-09T10:00:00+01:00', '2026-12-09T10:30:00+01:00');
  const c = b.cliente();
  const n = await nuovaFinita(b, c);
  await coda.quiete();
  ghl.guasto('GET', /free-slots$/, 'scade');
  const giu = await c.chiama(`${n.via}/prenota`);
  assert.equal(giu.codice, 503);
  assert.match(testo(giu.testo), /Non riesco a leggere il calendario.*Le tue risposte sono salvate/);
  assert.doesNotMatch(giu.testo, /name="orario"|Nessun orario libero/);

  ghl.guasto('POST', /^\/calendars\/events\/appointments$/, 500);
  const dopo = await respinto(c, `${n.via}/prenota`, { orario: '2026-12-09T10:00' });
  assert.match(testo(dopo.testo), /La prenotazione non è passata Il calendario non ha risposto/);
  assert.match(dopo.testo, /name="orario" value="2026-12-09T10:00"/); // gli orari, riletti
  assert.equal(await conta(b, 'prenotazioni'), 0);
  assert.equal(ghl.appuntamenti.length, 0);
  const appuntamento = async () => ({ ...(await riga(b.db, `select stato, errore from invii where tipo = 'appuntamento'`)) });
  assert.equal((await appuntamento())['stato'], 'errore');

  // L'appuntamento nasce ma la risposta si perde: il lead vede «non è passata»; riprova, e si usa quello nato, senza farne un altro.
  ghl.guasto('POST', /^\/calendars\/events\/appointments$/, 'fatto-poi-scade');
  await respinto(c, `${n.via}/prenota`, { orario: '2026-12-09T10:00' });
  assert.equal(await conta(b, 'prenotazioni'), 0);
  assert.match(String((await appuntamento())['errore']), /Esito incerto/);
  assert.equal(ghl.appuntamenti.length, 1);
  ghl.liberi.push('2026-12-09T11:00:00+01:00');
  assert.equal((await c.chiama(`${n.via}/prenota`, { orario: '2026-12-09T11:00' })).verso, `${n.via}/prenotata`);
  assert.equal(ghl.appuntamenti.length, 1);
  assert.equal(ghl.appuntamenti[0]?.startTime, '2026-12-09T11:00:00+01:00'); // quello nato, spostato all'orario scelto adesso
  assert.equal((await appuntamento())['stato'], 'inviato');

  // Il contatto non ancora creato perché GoHighLevel era giù: prenotando si riprova subito, e se non va il lead lo sa.
  const altro = b.cliente();
  ghl.guasto('GET', /^\/contacts\/search\/duplicate$/, 503, 2);
  const m = await nuovaFinita(b, altro, { telefono: '333 999 0000' });
  await coda.quiete();
  assert.match(testo((await respinto(altro, `${m.via}/prenota`, { orario: '2026-12-09T10:30' })).testo), /La prenotazione non è passata/);
  assert.equal(await conta(b, 'prenotazioni'), 1);
});

test('G10 webhook: senza segreto o col segreto sbagliato 401 e niente radiografia; col segreto giusto una radiografia e il link nel contatto; lo stesso contatto non ne apre due', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  ghl.contatto({ id: 'cntEsempioWebhook', name: 'Titolare Webhook Prova', companyName: 'Negozio Esempio Webhook <b>', city: 'Firenze' });
  const corpo = { contact_id: 'cntEsempioWebhook' };
  assert.equal((await webhook(b, corpo, { 'content-type': 'application/json' })).codice, 401);
  assert.equal((await webhook(b, corpo, { 'content-type': 'application/json', 'x-radiografia-segreto': `${CONFIG_PROVA.segretoWebhook}x` })).codice, 401);
  assert.equal((await webhook(b, corpo, { 'content-type': 'application/json', 'x-radiografia-segreto': CONFIG_PROVA.segretoWebhook.slice(0, -1) })).codice, 401);
  assert.equal((await webhook(b, 'contact_id=cntEsempioWebhook', { 'content-type': 'application/x-www-form-urlencoded', 'x-radiografia-segreto': CONFIG_PROVA.segretoWebhook })).codice, 415);
  for (const storto of ['{non json', { contact_id: '../x' }, { contactId: 'cntEsempioWebhook' }, { contact_id: 'a'.repeat(65) }, [corpo], 'null']) {
    assert.equal((await webhook(b, storto)).codice, 400, JSON.stringify(storto));
  }
  assert.equal((await webhook(b, { contact_id: 'x'.repeat(20_000) })).codice, 413);
  assert.equal(await conta(b, 'radiografie'), 0);
  assert.equal(ghl.richieste.length, 0);

  const r = await webhook(b, corpo);
  assert.deepEqual(r, { codice: 201, corpo: '{"esito":"creata"}' });
  await coda.quiete();
  assert.deepEqual(ghl.richieste.map((x) => `${x.metodo} ${x.via}`), ['GET /contacts/cntEsempioWebhook', 'PUT /contacts/cntEsempioWebhook']);
  const link = ghl.contatti.get('cntEsempioWebhook')?.campi.get(CONFIG_PROVA.campoLinkId) ?? '';
  assert.match(link, /^https:\/\/radiografia\.esempio\.test\/r\/[A-Za-z0-9_-]{43}$/);
  assert.deepEqual({ ...(await riga(b.db, 'select origine, ghl_contatto, nome, negozio, citta, telefono from radiografie')) },
    { origine: 'ghl', ghl_contatto: 'cntEsempioWebhook', nome: 'Titolare Webhook Prova', negozio: 'Negozio Esempio Webhook <b>', citta: 'Firenze', telefono: null });
  const apertura = await b.cliente().chiama(new URL(link).pathname);
  assert.equal(apertura.codice, 200);
  assert.match(apertura.testo, /Negozio Esempio Webhook &lt;b&gt;/); // il nome arriva da fuori: si mostra come testo
  assert.doesNotMatch(JSON.stringify((await invii(b))[0]?.['dati']), /\/r\//); // il gettone non resta nel database

  // Di nuovo, anche due insieme: la stessa radiografia aperta, nessun link nuovo.
  const doppi = await Promise.all([webhook(b, corpo), webhook(b, corpo)]);
  assert.deepEqual(doppi.map((d) => d.codice), [200, 200]);
  ghl.contatto({ id: 'cntEsempioInsieme', name: 'Titolare Insieme Prova' });
  const insieme = await Promise.all([webhook(b, { contact_id: 'cntEsempioInsieme' }), webhook(b, { contact_id: 'cntEsempioInsieme' })]);
  assert.deepEqual(insieme.map((d) => d.codice).toSorted((x, y) => x - y), [200, 201]);
  await coda.quiete();
  assert.equal(await conta(b, 'radiografie'), 2);
  await assert.rejects(esegui(b.db, `insert into radiografie (id, impronta, origine, creata_ms, scade_ms, ghl_contatto) values ('00000000-0000-4000-8000-000000000000', decode(repeat('00', 32), 'hex'), 'ghl', 1, 2, 'cntEsempioInsieme')`), /una_aperta_per_contatto/);
  // Scaduta (30 giorni) si chiude e se ne apre un'altra; finita, anche.
  b.avanti(31 * 86_400_000);
  assert.equal((await webhook(b, corpo)).codice, 201);
  assert.equal(await conta(b, 'radiografie'), 3);

  // Un contatto di un altro sub-account: errore col motivo, il campo non si scrive.
  ghl.contatto({ id: 'cntAltroAccount', locationId: 'LocDiUnAltro01' });
  await webhook(b, { contact_id: 'cntAltroAccount' });
  await coda.quiete();
  assert.match(String((await invii(b)).at(-1)?.['errore']), /altro sub-account/);
  assert.equal((await invii(b)).at(-1)?.['stato'], 'errore');
  assert.equal(ghl.contatti.get('cntAltroAccount')?.campi.size, 0);
});

test('G11 lead dal webhook: finito senza prenotare non scrive niente (I33); prenotando, tag e nota sulla sua scheda e appuntamento, nessun contatto nuovo né opportunità', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  ghl.liberi.push('2026-12-09T10:00:00+01:00');
  ghl.contatto({ id: 'cntEsempioWebhook', name: 'Titolare Webhook Prova', companyName: 'Negozio Esempio Webhook', tags: ['lead-fermo'] });
  await webhook(b, { contact_id: 'cntEsempioWebhook' });
  await coda.quiete();
  const via = new URL(ghl.contatti.get('cntEsempioWebhook')?.campi.get(CONFIG_PROVA.campoLinkId) ?? '').pathname;
  const c = b.cliente();
  await rispondi(c, via);
  assert.equal((await c.chiama(`${via}/risultato`)).codice, 200);
  await coda.quiete();
  assert.deepEqual(ghl.scritture(), ['PUT /contacts/cntEsempioWebhook']); // solo il link, prima

  assert.equal((await c.chiama(`${via}/prenota`, { orario: '2026-12-09T10:00' })).verso, `${via}/prenotata`);
  await coda.quiete();
  assert.deepEqual(ghl.scritture(), [
    'PUT /contacts/cntEsempioWebhook', 'POST /calendars/events/appointments',
    'POST /contacts/cntEsempioWebhook/tags', 'POST /contacts/cntEsempioWebhook/notes',
  ]);
  assert.equal(ghl.appuntamenti[0]?.contactId, 'cntEsempioWebhook');
  assert.deepEqual(ghl.contatti.get('cntEsempioWebhook')?.tags, ['lead-fermo', 'radiografia', 'radiografia-ritorno']);
  assert.match(ghl.note.get('cntEsempioWebhook')?.[0]?.body ?? '', /^Radiografia di Negozio Esempio Webhook/);
  assert.equal(ghl.contatti.size, 1);
  assert.equal(ghl.opportunita.length, 0);

  // Il link della Regia, con GoHighLevel acceso: non prenota da solo, e lo dice.
  const l = await b.lead();
  await rispondi(c, l.via);
  const senza = await c.chiama(`${l.via}/prenota`);
  assert.match(testo(senza.testo), /Da qui non si prenota.*ti chiamiamo noi/);
  assert.doesNotMatch(senza.testo, /name="orario"/);
});

test('G12 Regia: lo stato degli invii, in coda, inviato, errore col motivo', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  const ok = await nuovaFinita(b, b.cliente(), { negozio: 'Negozio Esempio Inviato' });
  await coda.quiete();
  ghl.guasto('GET', /^\/contacts\/search\/duplicate$/, 400);
  const ko = await nuovaFinita(b, b.cliente(), { negozio: 'Negozio Esempio Errore', telefono: '333 222 3333' });
  await coda.quiete();
  ghl.guasto('GET', /^\/contacts\/search\/duplicate$/, 502);
  await nuovaFinita(b, b.cliente(), { negozio: 'Negozio Esempio In Coda', telefono: '333 444 5555' });
  await coda.quiete();
  const regia = await b.regia();
  const elenco = testo((await regia.chiama('/regia')).testo);
  for (const [negozio, stato] of [['In Coda', 'In coda'], ['Errore', 'Errore'], ['Inviato', 'Inviato']]) {
    assert.match(elenco, new RegExp(`Negozio Esempio ${negozio} Titolare Prova Roma 10\\.000-25\\.000 € Svuotare il magazzino Finita GoHighLevel: ${stato} `));
  }
  const scheda = testo((await regia.chiama(`/regia/r/${ko.id}`)).testo);
  assert.match(scheda, /GoHighLevel Contatto, tag e nota Errore 1 tentativo, aggiornato il 8\/12\/2026 alle 13:00 Motivo: GoHighLevel ha rifiutato la richiesta \(400\): Guasto finto 400/);
  assert.match(testo((await regia.chiama(`/regia/r/${ok.id}`)).testo), /Contatto, tag e nota Inviato/);
  const l = await b.lead();
  assert.match(testo((await regia.chiama(`/regia/r/${l.id}`)).testo), /Questo link non è collegato a GoHighLevel/);
  assert.match(testo((await regia.chiama('/regia/nuovo')).testo), /Questo link non è collegato a GoHighLevel/);
});

test('G13 risposte storte di GoHighLevel: errore col motivo, mai un valore inventato', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  const { ghl, coda } = finto(b);
  ghl.guasto('GET', /^\/contacts\/search\/duplicate$/, 'storta');
  const n = await nuovaFinita(b, b.cliente());
  await coda.quiete();
  assert.equal((await invii(b))[0]?.['stato'], 'in_coda');
  assert.match(String((await invii(b))[0]?.['errore']), /formato che non conosco/);
  assert.equal(ghl.scritture().length, 0);
  ghl.guasto('GET', /free-slots$/, 'storta');
  const c = b.cliente();
  const giu = await c.chiama(`${n.via}/prenota`);
  assert.equal(giu.codice, 503);
  assert.doesNotMatch(giu.testo, /name="orario"/);
});

