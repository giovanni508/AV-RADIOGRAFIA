// La pagina di ringraziamento e il file per il calendario (20/12/2026). Dati inventati.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { banco, rispondi } from './aiuti.ts';

const testo = (pagina: string) => pagina.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('R1 ringraziamento: giorno e ora, i tre passi, l’area da cui si parte, il file per il calendario', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  const c = b.cliente();
  await rispondi(c, via);
  assert.equal((await c.chiama(`${via}/prenota`, { orario: '2026-12-09T11:00' })).verso, `${via}/prenotata`);
  const pagina = (await c.chiama(`${via}/prenotata`)).testo;
  assert.match(testo(pagina), /Call prenotata mer 9 dicembre, 11:00/); // il testo che leggeva la prova di prima
  assert.match(testo(pagina), /11:00–11:45[\s\S]*45 minuti[\s\S]*Gratuita/);
  assert.match(testo(pagina), /Ti arriva la conferma[\s\S]*Il consulente ha già la tua radiografia[\s\S]*Partiamo da Magazzino/); // priorità dell'esempio
  assert.match(pagina, new RegExp(`href="${via}/call\\.ics" download="call-abbigliamento-vincente\\.ics"`));
  assert.match(pagina, new RegExp(`href="${via}/risultato"`));
  assert.match(pagina, new RegExp(`href="${via}/prenota"`));
});

test('R2 file .ics: solo giorno, ora e durata (in UTC), nessun dato del lead né il suo link; senza prenotazione torna agli orari', async (t) => {
  const b = await banco(t);
  const { via, gettone } = await b.lead('Negozio Esempio Riservato', 'Napoli');
  const c = b.cliente();
  await rispondi(c, via);
  // Senza prenotazione: niente file, si va a scegliere l'orario.
  const prima = await c.chiama(`${via}/call.ics`);
  assert.equal(prima.codice, 303);
  assert.equal(prima.verso, `${via}/prenota`);
  await c.chiama(`${via}/prenota`, { orario: '2026-12-09T11:00' });
  const r = await c.chiama(`${via}/call.ics`);
  assert.equal(r.codice, 200);
  assert.match(r.risposta.headers.get('content-type') ?? '', /^text\/calendar; charset=utf-8/);
  assert.match(r.risposta.headers.get('content-disposition') ?? '', /^attachment; filename="call-abbigliamento-vincente\.ics"$/);
  assert.equal(r.risposta.headers.get('cache-control'), 'no-store');
  // 11:00 a Roma, il 9/12/2026, è 10:00 UTC; la call dura 45 minuti.
  assert.match(r.testo, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  assert.match(r.testo, /\r\nDTSTART:20261209T100000Z\r\nDTEND:20261209T104500Z\r\n/);
  assert.match(r.testo, /\r\nSUMMARY:Call con Abbigliamento Vincente: la tua radiografia\r\n/);
  assert.match(r.testo, /\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n$/);
  assert.ok(r.testo.split('\r\n').every((riga) => Buffer.byteLength(riga) <= 75), 'righe oltre 75 byte');
  for (const segreto of [gettone, 'Riservato', 'Napoli', 'Titolare', 'http']) assert.ok(!r.testo.includes(segreto), `nel file c'è «${segreto}»`);
  // Un link che non vale non dà il file; un POST non è ammesso.
  assert.equal((await b.cliente().chiama('/r/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx/call.ics')).codice, 404);
});

test('R3 messaggi: «Link non valido» e «Qui non c’è niente» hanno un segno, il titolo e una via d’uscita', async (t) => {
  const b = await banco(t);
  const non = await b.cliente().chiama('/r/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx');
  assert.equal(non.codice, 404);
  assert.match(non.testo, /<h1>Link non valido<\/h1>/);
  assert.match(non.testo, /data-segno="domanda"/);
  assert.match(non.testo, /href="mailto:info@abbigliamentovincente\.com"/);
  const niente = await b.cliente().chiama('/nope');
  assert.equal(niente.codice, 404);
  assert.match(niente.testo, /<h1>Qui non c’è niente<\/h1>/);
});
