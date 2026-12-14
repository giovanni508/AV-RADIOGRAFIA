// I valori attesi sono quelli calcolati a mano in SPEC.md. Dati inventati.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leggiDomanda, NESSUNA, PASSI, indirizzo, passoVicino, prossimaDomanda, raggiungibile, type NomeDomanda, type Risposte } from '../src/domande.ts';
import { html } from '../src/html.ts';
import {
  attesaMs, calcola, circa, domandeConsigliate, e164, esatto, leggiEuro, leggiIntero, leggiOrario, leggiOrarioLibero, leggiTelefono, manca, orarioBreve, orari,
  pulisci, testoMerce, torna,
} from '../src/regole.ts';

/** Negozio Esempio Tre: scontrino 45 €, 10 vendite, 6 giorni, fascia 10.000-25.000 €, merce 40.000 €, 10-30%. */
const TRE: Risposte = {
  ...NESSUNA, tipo: 'misto', punti: 'uno', anni: 'oltre15', fascia: 'f10_25', scontrino: 4500, vendite: 10, giorni: 6,
  merce: 4_000_000, vecchia: 'f10_30', canali: ['passaggio', 'passaparola'], pubblicita: 'niente', contatti: 'lista', quanti: 350,
  margine: 'circa', priorita: 'magazzino',
};

test('C1 l’esempio calcolato a mano', () => {
  const c = calcola(TRE);
  assert.ok(c.merce.tipo === 'ok' && c.incasso.tipo === 'ok' && c.vendita.tipo === 'ok');
  assert.equal(c.merce.daCent, 400_000);
  assert.equal(c.merce.aCent, 1_200_000);
  assert.equal(testoMerce(c.merce.daCent, c.merce.aCent), 'fra circa 4.000 e 12.000 €');
  assert.equal(c.incasso.meseCent, 1_170_000); // 45 × 10 × 6 × 52 / 12
  assert.equal(circa(c.incasso.meseCent), 'circa 11.700 €');
  assert.equal(c.incasso.torna, true);
  assert.equal(c.vendita.annoCent, 1_404_000); // 45 × 6 × 52
  assert.equal(esatto(c.vendita.annoCent), '14.040 €');
  assert.equal(circa(c.vendita.annoCent), 'circa 14.000 €');
  assert.equal(c.contatti, 350);
});

test('merce vecchia: le quattro quote', () => {
  const con = (vecchia: Risposte['vecchia']) => {
    const m = calcola({ ...TRE, vecchia }).merce;
    assert.ok(m.tipo === 'ok');
    return testoMerce(m.daCent, m.aCent);
  };
  assert.equal(con('meno10'), 'fino a circa 4.000 €');
  assert.equal(con('f10_30'), 'fra circa 4.000 e 12.000 €');
  assert.equal(con('f30_50'), 'fra circa 12.000 e 20.000 €');
  assert.equal(con('oltre50'), 'più di circa 20.000 €');
  // Merce piccola: mai uno 0 e mai una frase rotta.
  const piccola = (merce: number, vecchia: Risposte['vecchia']) => {
    const m = calcola({ ...TRE, merce, vecchia }).merce;
    assert.ok(m.tipo === 'ok');
    return testoMerce(m.daCent, m.aCent);
  };
  assert.equal(piccola(30_000, 'meno10'), 'meno di 100 €'); // 300 € × 10% = 30 €
  assert.equal(piccola(10_000, 'oltre50'), 'più di circa 100 €'); // 100 € × 50% = 50 €
  assert.equal(piccola(19_900, 'oltre50'), 'più di circa 100 €');
  assert.equal(piccola(10_000, 'f10_30'), 'meno di 100 €'); // 10 € e 30 €
  assert.equal(piccola(40_000, 'f10_30'), 'fino a circa 100 €'); // 40 € e 120 €
  assert.equal(piccola(20_000, 'f30_50'), 'circa 100 €'); // 60 € e 100 €
  assert.equal(piccola(100_000, 'f30_50'), 'fra circa 300 e 500 €');
  for (const merce of [10_000, 15_000, 19_900, 33_300, 40_000, 49_900, 100_000]) {
    for (const v of ['meno10', 'f10_30', 'f30_50', 'oltre50'] as const) assert.doesNotMatch(piccola(merce, v), /circa 0 |di meno|e 0 €/, `${merce} ${v}`);
  }
});

test('C2 ogni «Non lo so» toglie solo i conti che ne dipendono', () => {
  const s = calcola({ ...TRE, scontrino: 'non_so' });
  assert.deepEqual(s.incasso, { tipo: 'manca', manca: ['lo scontrino medio'] });
  assert.deepEqual(s.vendita, { tipo: 'manca', manca: ['lo scontrino medio'] });
  assert.equal(s.merce.tipo, 'ok');

  const v = calcola({ ...TRE, vendite: 'non_so' });
  assert.deepEqual(v.incasso, { tipo: 'manca', manca: ['le vendite al giorno'] });
  assert.equal(v.vendita.tipo, 'ok');

  const m = calcola({ ...TRE, merce: 'non_so', vecchia: 'non_so' });
  assert.deepEqual(m.merce, { tipo: 'manca', manca: ['il valore della merce', 'la quota di merce di stagioni passate'] });
  assert.equal(m.incasso.tipo, 'ok');
  assert.equal(manca(['il valore della merce', 'la quota di merce di stagioni passate']), 'mancano il valore della merce e la quota di merce di stagioni passate');
  assert.equal(manca(['lo scontrino medio']), 'manca lo scontrino medio');
  assert.equal(manca(['le vendite al giorno']), 'mancano le vendite al giorno');
  assert.equal(manca(['i giorni di apertura']), 'mancano i giorni di apertura');
  assert.equal(calcola({ ...TRE, vecchia: 'non_so' }).merce.tipo, 'manca');

  // Fascia non detta: il conto c'è, il confronto no.
  const f = calcola({ ...TRE, fascia: 'non_dico' }).incasso;
  assert.ok(f.tipo === 'ok');
  assert.equal(f.torna, null);
  // Contatti: la scheda c'è solo se il numero è stato scritto.
  assert.equal(calcola({ ...TRE, quanti: null }).contatti, null);
  assert.equal(calcola({ ...TRE, contatti: 'no', quanti: null }).contatti, null);
  // Niente risposto: niente numeri.
  const vuoto = calcola(NESSUNA);
  assert.deepEqual([vuoto.merce.tipo, vuoto.incasso.tipo, vuoto.vendita.tipo, vuoto.contatti], ['manca', 'manca', 'manca', null]);
});

test('«torna»: almeno il minimo × 0,8 e non oltre il massimo × 1,2', () => {
  assert.equal(torna(800_000, 'f10_25'), true);
  assert.equal(torna(799_999, 'f10_25'), false);
  assert.equal(torna(3_000_000, 'f10_25'), true);
  assert.equal(torna(3_000_001, 'f10_25'), false);
  assert.equal(torna(100_000_000, 'oltre50'), true); // senza massimo
  assert.equal(torna(3_999_999, 'oltre50'), false);
  assert.equal(torna(100, 'meno5'), true);
  assert.equal(torna(600_001, 'meno5'), false);
});

test('importi, numeri e telefono scritti dal lead', () => {
  for (const [t, c] of [['45', 4500], ['45,50', 4550], ['45.50', 4550], ['45,5', 4550], ['€ 45', 4500], ['1.234,50', 123450], ['5000', 500000], ['5.000', 500000], ['1', 100]] as const) {
    assert.equal(leggiEuro(t, 100, 500_000), c, t);
  }
  for (const t of ['', '0', '0,99', '5.000,01', '-5', 'abc', '1e3', '45,555', '1.2345', '12€50', '4 5', '٤٥']) assert.equal(leggiEuro(t, 100, 500_000), null, t);
  assert.equal(leggiEuro('40.000', 10_000, 1_000_000_000), 4_000_000);
  assert.equal(leggiEuro('10.000.000', 10_000, 1_000_000_000), 1_000_000_000);
  assert.equal(leggiEuro('10.000.001', 10_000, 1_000_000_000), null);
  assert.equal(leggiEuro('99', 10_000, 1_000_000_000), null);

  for (const [t, n] of [['10', 10], ['1.000', 1000], [' 7 ', 7], ['100.000', 100_000]] as const) assert.equal(leggiIntero(t, 1, 100_000), n, t);
  for (const t of ['0', '1,5', '-1', '100.001', '1e2', 'dieci', '']) assert.equal(leggiIntero(t, 1, 100_000), null, t);

  assert.equal(leggiTelefono('+39 333 123 4567'), '+393331234567');
  assert.equal(leggiTelefono('06 1234 5678'), '0612345678');
  for (const t of ['3331234', '12345678901234567', '333-1234567', '39+3331234567', '', '+', 'tre tre tre']) assert.equal(leggiTelefono(t), null, t);
});

test('una domanda per schermata, in ordine; dopo ogni area «Ecco cosa vedo»; la 6b solo senza «No»', () => {
  assert.deepEqual(PASSI.map(indirizzo), [
    'tipo', 'punti', 'anni', 'priorita', 'fascia', 'scontrino', 'vendite', 'giorni', 'ecco-vendite', 'merce', 'vecchia', 'ecco-magazzino',
    'canali', 'pubblicita', 'ecco-nuovi', 'contatti', 'quanti', 'ecco-tornano', 'margine', 'ecco-numeri',
  ]); // 15 domande + 5 schermate spunto (C15); la 8 subito dopo la 1c (Correzione v2)
  assert.equal(prossimaDomanda(NESSUNA), 'tipo');
  assert.equal(prossimaDomanda({ ...NESSUNA, tipo: 'donna', punti: 'uno', anni: 'meno2' }), 'priorita');
  assert.equal(prossimaDomanda({ ...NESSUNA, tipo: 'donna', punti: 'uno', anni: 'meno2', priorita: 'ore', fascia: 'meno5' }), 'scontrino');
  assert.equal(prossimaDomanda(TRE), null);
  assert.equal(prossimaDomanda({ ...TRE, quanti: null }), null); // facoltativa
  assert.equal(prossimaDomanda({ ...TRE, quanti: null, margine: null }), 'margine');
  assert.equal(prossimaDomanda({ ...TRE, priorita: null }), 'priorita');
  // Avanti della prima senza risposta non si va; «Ecco cosa vedo» solo a area finita.
  const aMeta: Risposte = { ...TRE, merce: null, vecchia: null, canali: null, pubblicita: null, contatti: null, quanti: null, margine: null };
  assert.equal(raggiungibile({ tipo: 'ecco', area: 'vendite' }, aMeta), true);
  assert.equal(raggiungibile({ tipo: 'domanda', nome: 'merce' }, aMeta), true);
  assert.equal(raggiungibile({ tipo: 'domanda', nome: 'vecchia' }, aMeta), false);
  assert.equal(raggiungibile({ tipo: 'ecco', area: 'magazzino' }, aMeta), false);
  assert.equal(raggiungibile({ tipo: 'domanda', nome: 'fascia' }, { ...aMeta, priorita: null }), false); // la priorità viene prima
  assert.equal(raggiungibile({ tipo: 'domanda', nome: 'scontrino' }, aMeta), true); // indietro si va sempre
  // La 6b: dopo «No» si salta, avanti e indietro.
  const no: Risposte = { ...TRE, contatti: 'no', quanti: null };
  assert.equal(raggiungibile({ tipo: 'domanda', nome: 'quanti' }, no), false);
  assert.deepEqual(passoVicino({ tipo: 'domanda', nome: 'contatti' }, no, 1), { tipo: 'ecco', area: 'tornano' });
  assert.deepEqual(passoVicino({ tipo: 'ecco', area: 'tornano' }, no, -1), { tipo: 'domanda', nome: 'contatti' });
  assert.deepEqual(passoVicino({ tipo: 'domanda', nome: 'contatti' }, TRE, 1), { tipo: 'domanda', nome: 'quanti' });
  assert.equal(passoVicino({ tipo: 'domanda', nome: 'tipo' }, TRE, -1), null);
  assert.equal(passoVicino({ tipo: 'ecco', area: 'numeri' }, TRE, 1), null);
  assert.deepEqual(passoVicino({ tipo: 'domanda', nome: 'priorita' }, TRE, 1), { tipo: 'domanda', nome: 'fascia' });

  const legge = (n: NomeDomanda, campi: [string, string][]) => leggiDomanda(n, new URLSearchParams(campi));
  assert.deepEqual(legge('vendite', [['vendite', ''], ['venditeNonSo', '1']]), { ok: { vendite: 'non_so' } });
  assert.deepEqual(legge('scontrino', [['scontrino', '45'], ['scontrinoNonSo', '1']]), { ok: { scontrino: 'non_so' } });
  assert.deepEqual(legge('scontrino', [['scontrino', '45,50'], ['vendite', '999']]), { ok: { scontrino: 4550 } }); // solo il suo campo
  assert.ok('errori' in legge('scontrino', [['scontrino', '']]));
  assert.deepEqual(legge('giorni', [['giorni', '5']]), { ok: { giorni: 5 } });
  assert.ok('errori' in legge('tipo', [['tipo', 'toString']]));
  assert.ok('errori' in legge('tipo', [['tipo', 'altro'], ['tipoAltro', ' ']]));
  assert.ok('errori' in legge('tipo', [['tipo', 'altro'], ['tipoAltro', 'x'.repeat(61)]]));
  assert.deepEqual(legge('tipo', [['tipo', 'donna'], ['tipoAltro', 'ignorato']]), { ok: { tipo: 'donna', tipoAltro: null } });
  assert.ok('errori' in legge('punti', [['punti', 'cinque']]));
  assert.ok('errori' in legge('canali', [['canali', 'non_so'], ['canali', 'google']]));
  assert.ok('errori' in legge('canali', [['canali', 'tv']]));
  assert.ok('errori' in legge('canali', []));
  assert.deepEqual(legge('canali', [['canali', 'google'], ['canali', 'passaggio'], ['canali', 'google']]), { ok: { canali: ['passaggio', 'google'] } });
  assert.deepEqual(legge('quanti', [['quanti', '']]), { ok: { quanti: null } });
  assert.deepEqual(legge('quanti', [['quanti', '1.200']]), { ok: { quanti: 1200 } });
  assert.ok('errori' in legge('quanti', [['quanti', '100.001']]));
  assert.ok('errori' in legge('priorita', [['priorita', 'tutto']]));
});

test('C8 le 3 domande consigliate seguono l’ordine della specifica', () => {
  const tutte: Risposte = { ...TRE, vecchia: 'oltre50', scontrino: 1000, vendite: 1, margine: 'no', canali: ['passaggio'], pubblicita: 'niente' };
  assert.deepEqual(domandeConsigliate(tutte), [
    'Come ti liberi oggi della merce di stagioni passate?',
    'Dai tuoi numeri l’incasso è circa 300 €, hai indicato 10.000-25.000 €: quale è più vicino?', // 10 × 1 × 6 × 52 / 12 = 260 €
    'Quanto ti costano ogni mese affitto e personale?',
  ]);
  // Togliendo le prime tre vengono la 4, la 5 e la 6.
  assert.deepEqual(domandeConsigliate({ ...tutte, vecchia: 'f10_30', scontrino: 4500, vendite: 10, margine: 'si' }), [
    'Se domani passasse meno gente, da dove arriverebbero i clienti?',
    'Quando hai scritto l’ultima volta ai tuoi clienti?',
    'Quale merce ti resta di più a fine stagione, e perché?',
  ]);
  // L'esempio a mano: 3 (Più o meno), 5 (lista), 6 (magazzino). La 4 no: c'è anche il passaparola.
  assert.deepEqual(domandeConsigliate(TRE), [
    'Quanto ti costano ogni mese affitto e personale?', 'Quando hai scritto l’ultima volta ai tuoi clienti?', 'Quale merce ti resta di più a fine stagione, e perché?',
  ]);
  assert.deepEqual(domandeConsigliate(NESSUNA), []);
  assert.deepEqual(domandeConsigliate({ ...NESSUNA, priorita: 'ore' }), ['Quali lavori fai tu in negozio che potrebbe fare qualcun altro?']);
});

test('orari: dal giorno dopo, 7 giorni, lunedì-sabato, 10-17, ora di Roma', () => {
  const tutti = orari(Temporal.Instant.from('2026-12-08T12:00:00Z')).map(String);
  assert.equal(tutti.length, 48); // 9-15 dicembre senza domenica 13: 6 giorni × 8
  assert.equal(tutti[0], '2026-12-09T10:00:00');
  assert.equal(tutti.at(-1), '2026-12-15T17:00:00');
  assert.ok(!tutti.some((o) => o.startsWith('2026-12-13')));
  // Alle 23:30 UTC dell'8 a Roma è già il 9: si parte dal 10.
  assert.equal(String(orari(Temporal.Instant.from('2026-12-08T23:30:00Z'))[0]), '2026-12-10T10:00:00');
  assert.equal(orarioBreve(Temporal.PlainDateTime.from('2026-12-09T11:00')), 'mer 9 dicembre, 11:00');
  const adesso = Temporal.Instant.from('2026-12-08T12:00:00Z');
  assert.equal(String(leggiOrario('2026-12-09T11:00', adesso)), '2026-12-09T11:00:00');
  for (const t of ['2026-12-13T10:00', '2026-12-09T18:00', '2026-12-09T09:00', '2026-12-08T15:00', '2026-12-16T10:00', '2026-12-09T10:30', 'domani']) assert.equal(leggiOrario(t, adesso), null, t);
});

test('testo: caratteri invisibili via, accenti salvi; nella pagina diventa innocuo; attese dopo gli errori', () => {
  assert.equal(pulisci('  Boutique\u0000 Rosa\n\t‮città  '), 'Boutique Rosa città');
  assert.equal(html`<b a="${'"><script>'}">${"l'<i>"}</b>`.testo, '<b a="&quot;&gt;&lt;script&gt;">l&#39;&lt;i&gt;</b>');
  assert.deepEqual([1, 4, 5, 6, 7, 10, 11, 12].map((n) => attesaMs(n) / 60_000), [0, 0, 1, 2, 4, 32, 60, 60]);
});

test('telefono E.164 per i doppioni di GoHighLevel: senza prefisso vale +39, lo zero dei fissi resta', () => {
  const casi: [string, string | null][] = [
    ['333 123 4567', '+393331234567'], ['3331234567', '+393331234567'], ['+39 333 123 4567', '+393331234567'], ['0039 333 123 4567', '+393331234567'],
    ['06 1234 5678', '+390612345678'], ['393 123 4567', '+393931234567'], // un cellulare che comincia per 39: senza + resta italiano
    ['+41 79 123 45 67', '+41791234567'], ['0041 79 123 45 67', '+41791234567'], ['333-123.45/67', '+393331234567'],
    ['+0 333 1234567', null], ['abc', null], ['', null], ['+39 333 12345678901234', null], ['1234', null], ['++39333', null],
  ];
  for (const [scritto, atteso] of casi) assert.equal(e164(scritto), atteso, scritto);
});

test('orari di GoHighLevel: anche alle :30, solo dal giorno dopo per 7 giorni, mai date inventate', () => {
  const adesso = Temporal.Instant.from('2026-12-08T12:00:00Z'); // martedì 8, ora di Roma 13:00
  assert.equal(leggiOrarioLibero('2026-12-09T10:30', adesso)?.toString(), '2026-12-09T10:30:00');
  assert.equal(leggiOrarioLibero('2026-12-15T17:45', adesso)?.toString(), '2026-12-15T17:45:00'); // il settimo giorno
  for (const storto of ['2026-12-08T18:00', '2026-12-16T10:00', '2026-12-09T24:00', '2026-02-30T10:00', '2026-12-09T10:30:00', '2026-12-09 10:30', '']) {
    assert.equal(leggiOrarioLibero(storto, adesso), null, storto);
  }
});
