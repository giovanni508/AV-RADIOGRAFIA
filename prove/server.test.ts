// Il server vero col database vero. I numeri dei criteri sono quelli di SPEC.md. Dati inventati.
import assert from 'node:assert/strict';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { esegui, riga, righe } from '../src/database.ts';
import { accendi } from '../src/avvio.ts';
import { Fretta, TEMPO_MINIMO_DATI_MS, UnaVolta } from '../src/server.ts';
import { datiDiProva } from '../src/esempio.ts';
import { prenota, perGettone } from '../src/radiografie.ts';
import { banco, ESEMPIO, respinto, rispondi } from './aiuti.ts';

const conta = async (b: Awaited<ReturnType<typeof banco>>, tabella: 'radiografie' | 'prenotazioni') =>
  Number((await riga(b.db, `select count(*) as n from ${tabella}`))?.['n']);
const testo = (pagina: string) => pagina.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('C1 il lead risponde una domanda per schermata, vede «Ecco cosa vedo» dopo ogni area e la radiografia coi conti fatti a mano', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  const c = b.cliente();
  const apertura = await c.chiama(via);
  assert.equal(apertura.codice, 200);
  assert.match(testo(apertura.testo), /Al massimo 15 domande, una alla volta: circa 3 minuti/);
  assert.match(testo(apertura.testo), /Se un numero non lo sai, premi «Non lo so»: va bene lo stesso/);
  // Ogni risposta porta alla schermata dopo; dopo l'ultima domanda di un'area, «Ecco cosa vedo».
  assert.equal(await rispondi(c, via, 'tipo'), `${via}/punti`);
  assert.equal(await rispondi(c, via, 'anni'), `${via}/priorita`); // la 8 subito dopo la 1c
  assert.equal(await rispondi(c, via, 'priorita'), `${via}/fascia`);
  assert.equal(await rispondi(c, via, 'giorni'), `${via}/ecco-vendite`);
  const vendite = testo((await c.chiama(`${via}/ecco-vendite`)).testo);
  assert.match(vendite, /Ecco cosa vedo Vendite Punto di forza Una vendita in più al giorno vale circa 14\.000 € di incasso in un anno\. Se ogni cliente spendesse 5 € in più, sarebbero circa 15\.600 € in un anno, senza un cliente in più\. È incasso, non guadagno\./);
  assert.match(vendite, /Secondo le tue risposte/);
  assert.match(vendite, /Magazzino ancora da fare La tua priorità/); // la priorità, chiesta dopo la 1c, è già segnata
  assert.match((await c.chiama(`${via}/ecco-vendite`)).testo, /href="\/r\/[^"]+\/merce">Continua/);
  assert.equal(await rispondi(c, via, 'vecchia'), `${via}/ecco-magazzino`);
  assert.match(testo((await c.chiama(`${via}/ecco-magazzino`)).testo), /Magazzino Da approfondire Fra circa 4\.000 e 12\.000 € della tua merce sono di stagioni passate: soldi già spesi che oggi non lavorano\. Per rientrare di quei soldi ti servono fra 9 e 27 giorni del tuo incasso\./);
  assert.equal(await rispondi(c, via, 'pubblicita'), `${via}/ecco-nuovi`);
  assert.match(testo((await c.chiama(`${via}/ecco-nuovi`)).testo), /Clienti nuovi Da guardare subito Oggi i clienti nuovi ti trovano solo se passano davanti/);
  assert.equal(await rispondi(c, via, 'contatti'), `${via}/quanti`);
  assert.equal(await rispondi(c, via, 'quanti'), `${via}/ecco-tornano`);
  assert.match(testo((await c.chiama(`${via}/ecco-tornano`)).testo), /Clienti che tornano Punto di forza Hai circa 350 clienti nei contatti\. Un messaggio al mese a ciascuno sono 4\.200 occasioni l’anno/);
  assert.equal(await rispondi(c, via, 'margine'), `${via}/ecco-numeri`);
  const numeri = (await c.chiama(`${via}/ecco-numeri`)).testo;
  assert.match(testo(numeri), /Numeri Da approfondire «Più o meno» vuol dire decidere a sensazione/);
  assert.match(numeri, /href="\/r\/[^"]+\/risultato">Vedi la tua radiografia/); // l'ultima area porta al risultato

  const pagina = (await c.chiama(`${via}/risultato`)).testo;
  const r = testo(pagina);
  assert.match(r, /La radiografia di Negozio Esempio Tre/);
  assert.match(r, /Completa, secondo le tue risposte (?:[\d/]+|5 di 5 aree) Vendite Punto di forza Magazzino Da approfondire La tua priorità Clienti nuovi Da guardare subito Clienti che tornano Punto di forza Numeri Da approfondire/);
  assert.match(r, /Ecco cosa vedo Magazzino Da approfondire Fra circa 4\.000 e 12\.000 € della tua merce .* fra 9 e 27 giorni del tuo incasso\..* Clienti nuovi Da guardare subito Oggi i clienti nuovi ti trovano .* Numeri Da approfondire «Più o meno» vuol dire decidere a sensazione/);
  assert.match(r, /Cosa vediamo insieme in call Magazzino Come liberare fra circa 4\.000 e 12\.000 € senza svendere tutto\. Clienti nuovi Da dove possono arrivare clienti nuovi, oltre a chi passa\. Numeri I numeri da guardare ogni mese per sapere quanto ti resta\./);
  assert.equal((pagina.match(/class="av-btn av-btn--primario av-btn--grande prenota-btn" href="\/r\/[^"]+\/prenota"/g) ?? []).length, 2); // in alto e in fondo
  assert.match(r, /Il quadro c’è già\. Come intervenire, area per area, lo vediamo insieme in 30 minuti\./);
  assert.match(r, /30 minuti, gratuita\. Guardiamo insieme la tua radiografia\./);
  // Un solo «Come ho fatto i conti», chiuso, con tutte le formule.
  assert.equal((pagina.match(/<details class="come-conti">/g) ?? []).length, 1);
  for (const formula of [
    /45 € a scontrino × 10 vendite al giorno × 6 giorni × 52 settimane ÷ 12 mesi = 11\.700 € al mese\. Torna con quello che hai indicato \(10\.000-25\.000 €\)/,
    /45 € a scontrino × 6 giorni × 52 settimane = 14\.040 € di incasso in un anno/,
    /5 € × 10 vendite al giorno × 6 giorni × 52 settimane = 15\.600 € in un anno/,
    /45 € a scontrino × 10 vendite = 450 €/,
    /40\.000 € di merce × 10% = 4\.000 €; 40\.000 € di merce × 30% = 12\.000 €/,
    /4\.000 € ÷ 450 € al giorno = 8,9 giorni; 12\.000 € ÷ 450 € al giorno = 26,7 giorni\. Arrotondati: fra 9 e 27 giorni/,
    /350 clienti × 12 messaggi l’anno = 4\.200 occasioni/,
    /Nessuna media di settore/,
  ]) assert.match(r, formula);
  assert.equal((await riga(b.db, 'select finita_ms from radiografie'))?.['finita_ms'], b.orologio.adesso.epochMilliseconds);
  // Gli spunti si possono rivedere: «Indietro» da una domanda porta a «Ecco cosa vedo».
  assert.match((await c.chiama(`${via}/merce`)).testo, /href="\/r\/[^"]+\/ecco-vendite">/);
});

test('C2 C13 «Non lo so» toglie solo gli spunti e i conti che ne dipendono, e non diventa zero', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  const c = b.cliente();
  await rispondi(c, via, 'margine', { scontrino: [['scontrino', '45'], ['scontrinoNonSo', '1']] });
  const ecco = testo((await c.chiama(`${via}/ecco-vendite`)).testo);
  assert.match(ecco, /Vendite Da scoprire Qui mi mancano dei numeri: li ricostruiamo insieme in call\./);
  assert.doesNotMatch(ecco, /€|incasso, non guadagno/);
  assert.doesNotMatch(testo((await c.chiama(`${via}/ecco-magazzino`)).testo), /giorni del tuo incasso/); // M2 vuole lo scontrino
  const r = testo((await c.chiama(`${via}/risultato`)).testo);
  assert.equal((r.match(/Non lo so: manca lo scontrino medio\./g) ?? []).length, 4); // incasso, vendita in più, incasso di un giorno, giorni per rientrare
  assert.doesNotMatch(r, /di incasso in un anno|al mese\./);
  assert.match(r, /Vendite Da scoprire/);
  assert.match(r, /40\.000 € di merce × 10% = 4\.000 €/); // la merce non dipende dallo scontrino
  const salvate = (await riga(b.db, 'select scontrino_cent, scontrino_non_so from risposte'));
  assert.deepEqual({ ...salvate }, { scontrino_cent: null, scontrino_non_so: 1 });

  const { via: altra } = await b.lead('Negozio Esempio Due');
  await rispondi(c, altra, 'margine', { merce: [['merceNonSo', '1']], vecchia: [['vecchia', 'non_so']] });
  assert.match(testo((await c.chiama(`${altra}/ecco-magazzino`)).testo), /Magazzino Da scoprire Qui mi mancano dei numeri/);
  const m = testo((await c.chiama(`${altra}/risultato`)).testo);
  assert.match(m, /Non lo so: mancano il valore della merce e la quota di merce di stagioni passate\./);
  assert.match(m, /Magazzino Da scoprire La tua priorità/);
  assert.doesNotMatch(m, /Come liberare/); // «Da scoprire» non è «Da guardare subito» né «Da approfondire»: niente riga in call
  assert.match(m, /11\.700 € al mese/);

  const { via: terza } = await b.lead('Negozio Esempio Sei');
  await rispondi(c, terza, 'margine', { vendite: [['venditeNonSo', '1']] });
  assert.match(testo((await c.chiama(`${terza}/ecco-vendite`)).testo), /Vendite Da scoprire Una vendita in più al giorno vale circa 14\.000 €/); // non usa le vendite
  assert.match(testo((await c.chiama(`${terza}/risultato`)).testo), /Non lo so: mancano le vendite al giorno\./);
});

test('C3 chi chiude a metà e riapre torna alla prima domanda senza risposta, con le risposte date', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  await rispondi(b.cliente(), via, 'giorni');
  const altro = b.cliente(); // un altro giorno, un altro browser: solo il link
  const r = await altro.chiama(via);
  assert.equal(r.codice, 303);
  assert.equal(r.verso, `${via}/ecco-vendite`); // l'area appena finita: prima i suoi spunti, poi la prima domanda vuota
  assert.match((await altro.chiama(`${via}/ecco-vendite`)).testo, /href="\/r\/[^"]+\/merce">Continua/);
  assert.match((await altro.chiama(`${via}/scontrino`)).testo, /name="scontrino"[^>]*value="45"/);
  assert.match((await altro.chiama(`${via}/giorni`)).testo, /value="6" aria-pressed="true"/);
  assert.equal((await altro.chiama(`${via}/ecco-vendite`)).codice, 200);
  for (const v of ['vecchia', 'ecco-magazzino', 'margine', 'ecco-numeri']) assert.equal((await altro.chiama(`${via}/${v}`)).verso, `${via}/merce`, v); // avanti non si salta
  assert.equal((await altro.chiama(`${via}/margine`, { margine: 'si' })).verso, `${via}/merce`);
  assert.equal((await riga(b.db, 'select margine from risposte'))?.['margine'], null);
  assert.equal((await altro.chiama(`${via}/ecco-vendite`, {})).codice, 404); // «Ecco cosa vedo» non riceve moduli
  // Un errore non cancella quello che c'era.
  const sbagliato = await respinto(altro, `${via}/scontrino`, { scontrino: 'tanti' });
  assert.match(sbagliato.testo, /value="tanti"/);
  assert.match(sbagliato.testo, /id="scontrino-err"/);
  // L'errore si legge una volta sola: la volta dopo torna la risposta salvata.
  const dopo = (await altro.chiama(`${via}/scontrino`)).testo;
  assert.doesNotMatch(dopo, /value="tanti"|id="scontrino-err"/);
  assert.match(dopo, /name="scontrino"[^>]*value="45"/);
  // Se in mezzo il lead chiede un'altra pagina, l'errore si perde: non ricompare dopo.
  await altro.chiama(`${via}/scontrino`, { scontrino: 'tanti' });
  await altro.chiama(`${via}/fascia`);
  assert.doesNotMatch((await altro.chiama(`${via}/scontrino`)).testo, /value="tanti"/);
  assert.equal((await riga(b.db, 'select scontrino_cent from risposte'))?.['scontrino_cent'], 4500);
  // Gli indirizzi della v1 riportano a dove si era.
  assert.equal((await altro.chiama(`${via}/3`)).verso, via);
});

test('la 6b: dopo «No» si salta, e il numero dei contatti si toglie', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  const c = b.cliente();
  await rispondi(c, via, 'quanti');
  assert.equal((await riga(b.db, 'select quanti from risposte'))?.['quanti'], 350);
  assert.equal((await c.chiama(`${via}/contatti`, { contatti: 'no' })).verso, `${via}/ecco-tornano`);
  assert.equal((await riga(b.db, 'select quanti from risposte'))?.['quanti'], null);
  assert.equal((await c.chiama(`${via}/quanti`)).verso, `${via}/ecco-tornano`);
  assert.equal((await c.chiama(`${via}/quanti`, { quanti: '20' })).verso, `${via}/ecco-tornano`);
  assert.equal((await riga(b.db, 'select quanti from risposte'))?.['quanti'], null);
  assert.match((await c.chiama(`${via}/ecco-tornano`)).testo, /href="\/r\/[^"]+\/contatti">/); // indietro salta la 6b
  assert.match(testo((await c.chiama(`${via}/ecco-tornano`)).testo), /Clienti che tornano Da guardare subito Ogni cliente che esce senza lasciarti un contatto/);
  // La 6b lasciata vuota va bene.
  assert.equal((await c.chiama(`${via}/contatti`, { contatti: 'rubrica' })).verso, `${via}/quanti`);
  assert.equal((await c.chiama(`${via}/quanti`, { quanti: '' })).verso, `${via}/ecco-tornano`);
  assert.match(testo((await c.chiama(`${via}/ecco-tornano`)).testo), /Da approfondire Hai già i contatti dei tuoi clienti/);
});

test('le radiografie salvate dalla v1 continuano a funzionare, senza cambiare il database', async (t) => {
  const b = await banco(t);
  // Come le scriveva la v1: una schermata alla volta, più colonne insieme. Su Postgres (11/12/2026) le colonne delle risposte sono le stesse.
  const v1 = async (id: string, fino: number) => {
    const schermate = [
      "tipo = 'misto', punti = 'uno', anni = 'oltre15'", "fascia = 'f10_25'", 'scontrino_cent = 4500, vendite = 10, giorni = 6',
      "merce_cent = 4000000, vecchia = 'f10_30'", "canali = 'passaggio,passaparola', pubblicita = 'niente'", "contatti = 'lista'",
      "margine = 'circa'", "priorita = 'magazzino'",
    ];
    for (const s of schermate.slice(0, fino)) (await esegui(b.db, `update risposte set ${s}, aggiornata_ms = 1 where radiografia_id = $1`, [id]));
    if (fino === 8) (await esegui(b.db, 'update radiografie set finita_ms = 1 where id = $1', [id]));
  };
  const finita = await b.lead('Negozio V1 Finito');
  const sesta = await b.lead('Negozio V1 Alla Settima');
  const quarta = await b.lead('Negozio V1 Alla Quarta');
  await v1(finita.id, 8); await v1(sesta.id, 6); await v1(quarta.id, 3);
  const c = b.cliente();
  const r = testo((await c.chiama(`${finita.via}/risultato`)).testo);
  assert.match(r, /La radiografia di Negozio V1 Finito/);
  assert.match(r, /Magazzino Da approfondire La tua priorità/);
  assert.match(r, /Non lo so: il numero non l’hai scritto/); // la v1 non aveva chiesto quanti
  assert.match(testo((await c.chiama(`${finita.via}/ecco-tornano`)).testo), /Punto di forza Hai già i contatti dei tuoi clienti/);
  // La v1 chiedeva la priorità per ultima: ora viene dopo la 1c, quindi si riparte da lì.
  assert.equal((await c.chiama(sesta.via)).verso, `${sesta.via}/priorita`);
  assert.equal((await c.chiama(quarta.via)).verso, `${quarta.via}/priorita`);
  assert.equal((await c.chiama(`${sesta.via}/priorita`, { priorita: 'nuovi' })).verso, `${sesta.via}/fascia`);
  assert.equal((await c.chiama(sesta.via)).verso, `${sesta.via}/ecco-tornano`); // la 6b è facoltativa: si riparte dagli spunti dei contatti, poi la 7
  assert.equal((await c.chiama(`${quarta.via}/5`)).verso, quarta.via);
  const regia = await b.regia();
  for (const g of [finita, sesta, quarta]) assert.equal((await regia.chiama(`/regia/r/${g.id}`)).codice, 200);
  assert.match(testo((await regia.chiama('/regia')).testo), /A metà: Numeri.*A metà: La priorità|A metà: La priorità.*A metà: Numeri/);
});

test('C4 gettone sbagliato, scaduto o inventato: «Link non valido», e nel database solo l’impronta', async (t) => {
  const b = await banco(t);
  const { via, gettone } = await b.lead();
  const c = b.cliente();
  assert.equal((await c.chiama(via)).codice, 200);
  const cambiato = gettone.slice(0, -1) + (gettone.endsWith('A') ? 'B' : 'A');
  const risposte = new Set<string>();
  for (const v of [`/r/${cambiato}`, `/r/${'A'.repeat(43)}`, '/r/corto', `/r/${gettone}x`, `/r/${gettone}/9`, `/r/${gettone}/regia`, '/r/', `/r/${gettone}/1/2`, '/r/..%2Fregia']) {
    const r = await c.chiama(v);
    assert.equal(r.codice, 404, v);
    risposte.add(r.testo);
  }
  assert.equal((await c.chiama(`/r/${cambiato}/tipo`, new URLSearchParams(ESEMPIO.tipo))).codice, 404);
  const { via: mai } = await b.lead('Negozio Mai Aperto');
  assert.equal((await c.chiama(`${mai}/qualcosa`)).codice, 404); // un indirizzo inesistente non conta come apertura
  assert.equal((await riga(b.db, "select aperta_ms from radiografie where negozio = 'Negozio Mai Aperto'"))?.['aperta_ms'], null);
  b.orologio.adesso = b.orologio.adesso.add({ hours: 30 * 24 }); // 30 giorni: scaduto
  const scaduto = await c.chiama(via);
  assert.equal(scaduto.codice, 404);
  risposte.add(scaduto.testo);
  assert.equal(risposte.size, 1);
  assert.match([...risposte][0] ?? '', /Link non valido/);
  // Il gettone non è nel database, né in chiaro né in un altro campo: si cerca in tutte le righe di tutte le tabelle, come testo.
  const tutto = await righe(b.db, `select string_agg(t::text, ' ') as testo from (
    select row_to_json(r)::text as t from radiografie r union all select row_to_json(x)::text from risposte x
    union all select row_to_json(i)::text from invii i union all select row_to_json(m)::text from messaggi m
    union all select row_to_json(p)::text from pagine_servite p) tutte`);
  const testoDb = tutto[0]?.['testo'];
  assert.equal(typeof testoDb, 'string');
  assert.ok(!String(testoDb).includes(gettone));
  assert.ok(!String(testoDb).includes(Buffer.from(gettone).toString('hex')));
});

// Node esegue una richiesta alla volta fra controllo e scrittura: le 20 richieste in parallelo provano il risultato visto da fuori.
// La barriera che regge anche con più processi è il vincolo unico sull'orario, provato in fondo a questa prova.
test('C5 due prenotazioni sullo stesso orario: una passa, l’altra vede l’avviso; il doppio invio fa una prenotazione', async (t) => {
  const b = await banco(t);
  const [uno, due] = [await b.lead('Negozio Esempio Uno'), await b.lead('Negozio Esempio Due')];
  const [c1, c2] = [b.cliente(), b.cliente()];
  await rispondi(c1, uno.via);
  await rispondi(c2, due.via);
  const orario = { orario: '2026-12-09T11:00' };
  const esiti = await Promise.all([...Array.from({ length: 10 }, () => c1.chiama(`${uno.via}/prenota`, orario)), ...Array.from({ length: 10 }, () => c2.chiama(`${due.via}/prenota`, orario))]);
  const vinti = esiti.filter((e) => e.codice === 303);
  const persi = esiti.filter((e) => e.codice === 409);
  assert.equal(vinti.length + persi.length, 20);
  assert.equal(new Set(vinti.map((e) => e.verso)).size, 1); // ha vinto una radiografia sola
  assert.equal(persi.length, 10);
  assert.match(persi[0]?.testo ?? '', /Questo orario è appena stato preso/);
  assert.doesNotMatch(persi[0]?.testo ?? '', /value="2026-12-09T11:00"/); // e non si propone più
  assert.equal(await conta(b, 'prenotazioni'), 1);

  const vincitore = vinti[0]?.verso.startsWith(uno.via) ? uno : due;
  const conferma = testo((await b.cliente().chiama(`${vincitore.via}/prenotata`)).testo);
  assert.match(conferma, /Call prenotata mer 9 dicembre, 11:00/);
  // Si cambia: una riga sola, l'orario di prima torna libero.
  assert.equal((await b.cliente().chiama(`${vincitore.via}/prenota`, { orario: '2026-12-10T15:00' })).codice, 303);
  assert.deepEqual((await righe(b.db, 'select inizio, fuso from prenotazioni')).map((r) => ({ ...r })), [{ inizio: '2026-12-10T15:00', fuso: 'Europe/Rome' }]);
  const perdente = vincitore === uno ? due : uno;
  assert.match((await b.cliente().chiama(`${perdente.via}/prenota`)).testo, /value="2026-12-09T11:00"/);
  // Orari che non sono nella lista, o nessun orario.
  for (const [o, avviso] of [['2026-12-13T10:00', 'Questo orario non è più disponibile'], ['2026-12-09T18:00', 'Questo orario non è più disponibile'], ['', 'Manca l’orario'], ['2026-12-08T15:00', 'Questo orario non è più disponibile']] as const) {
    assert.match((await respinto(b.cliente(), `${perdente.via}/prenota`, { orario: o })).testo, new RegExp(avviso), o);
  }
  // Prima di finire non si prenota.
  const nuovo = await b.lead('Negozio Esempio Cinque');
  assert.equal((await b.cliente().chiama(`${nuovo.via}/prenota`, orario)).verso, `${nuovo.via}/tipo`);
  // Anche il database tiene: lo stesso orario due volte no.
  const g = await perGettone(b.db, perdente.gettone, b.orologio.adesso.epochMilliseconds);
  assert.ok(g);
  await assert.rejects(esegui(b.db, 'insert into prenotazioni (radiografia_id, inizio, fatta_ms) values ($1, $2, 0)', [g.id, '2026-12-10T15:00']), /orario_unico_senza_ghl/);
  assert.equal(await prenota(b.db, g, Temporal.PlainDateTime.from('2026-12-10T15:00'), 0), 'preso');
});

test('C6 /r/nuova: senza consenso non salva nome né telefono; col consenso sì, una volta', async (t) => {
  const b = await banco(t);
  const c = b.cliente();
  const pagina = await c.chiama('/r/nuova');
  const gettone = /name="gettone" value="([^"]+)"/.exec(pagina.testo)?.[1] ?? '';
  assert.equal(gettone.length, 43);
  assert.equal(await conta(b, 'radiografie'), 0); // aprire la pagina non crea nulla
  const inizio = await Promise.all([c.chiama('/r/nuova', { gettone }), c.chiama('/r/nuova', { gettone })]);
  assert.deepEqual(inizio.map((r) => r.verso), [`/r/${gettone}/tipo`, `/r/${gettone}/tipo`]);
  assert.equal(await conta(b, 'radiografie'), 1); // doppio «Inizia», una radiografia
  const via = `/r/${gettone}`;
  assert.equal(await rispondi(c, via), `${via}/ecco-numeri`);
  b.avanti(TEMPO_MINIMO_DATI_MS); // contro i robot: i dati arrivati prima di così non si salvano
  assert.match((await c.chiama(`${via}/ecco-numeri`)).testo, /href="\/r\/[^"]+\/dati">Continua/);
  assert.equal((await c.chiama(`${via}/risultato`)).verso, `${via}/dati`); // senza dati niente risultato
  assert.equal((await c.chiama(via)).verso, `${via}/ecco-numeri`); // chi riapre rivede l'ultima «Ecco cosa vedo», poi i dati

  const dati = { nome: 'Lea Prova', negozio: 'Boutique Esempio', citta: 'Bari', telefono: '+39 333 000 0000' };
  const senza = await respinto(c, `${via}/dati`, dati);
  assert.match(senza.testo, /Senza il tuo consenso non salvo i tuoi dati/);
  assert.match(senza.testo, /value="Lea Prova"/); // rimostrato, non salvato
  const salvati = async () => ({ ...(await riga(b.db, 'select nome, negozio, citta, telefono, consenso_ms from radiografie')) });
  assert.deepEqual((await salvati()), { nome: null, negozio: null, citta: null, telefono: null, consenso_ms: null });
  assert.equal(await conta(b, 'radiografie'), 1);
  for (const [campo, valore] of [['telefono', '333'], ['telefono', '333-0000000'], ['nome', 'x'.repeat(81)], ['citta', ' ']] as const) {
    assert.match((await respinto(c, `${via}/dati`, { ...dati, [campo]: valore, consenso: '1' })).testo, new RegExp(`id="${campo}-err"`), `${campo}=${valore}`);
  }
  assert.deepEqual((await salvati()), { nome: null, negozio: null, citta: null, telefono: null, consenso_ms: null });

  assert.equal((await c.chiama(`${via}/dati`, { ...dati, consenso: '1' })).verso, `${via}/risultato`);
  assert.deepEqual((await salvati()), { nome: 'Lea Prova', negozio: 'Boutique Esempio', citta: 'Bari', telefono: '+393330000000', consenso_ms: b.orologio.adesso.epochMilliseconds });
  assert.equal((await c.chiama(`${via}/dati`, { ...dati, nome: 'Altro Nome', consenso: '1' })).verso, `${via}/risultato`);
  assert.equal((await salvati())['nome'], 'Lea Prova');
  // Anche il database lo pretende.
  await assert.rejects(esegui(b.db, "update radiografie set consenso_ms = null where origine = 'nuova'"), /violates check constraint/);
  // Un gettone storto non crea nulla.
  assert.equal((await c.chiama('/r/nuova', { gettone: 'corto' })).codice, 404);
  assert.equal(await conta(b, 'radiografie'), 1);
});

test('C7 la Regia senza codice non mostra nulla; dalle pagine del lead non si arriva alla Regia né ad altre radiografie', async (t) => {
  const b = await banco(t);
  const a = await b.lead('Negozio Segreto A');
  const altra = await b.lead('Negozio Segreto B');
  for (const cookie of ['', 'rg_sessione=', 'rg_sessione=falso', `rg_sessione=${a.gettone}`]) {
    const c = b.cliente();
    c.metti(cookie);
    for (const v of ['/regia', '/regia/nuovo', `/regia/r/${a.id}`, '/regia/qualunque', `/regia/r/${a.gettone}`]) {
      const r = await c.chiama(v);
      assert.equal(r.codice, 303, `${cookie} ${v}`);
      assert.equal(r.verso, '/regia/entra');
    }
    const scritto = await c.chiama('/regia/nuovo', { chiave: crypto.randomUUID(), nome: 'X', negozio: 'Y', citta: 'Z' });
    assert.equal(scritto.codice, 401);
    assert.doesNotMatch(scritto.testo, /Negozio Segreto/);
  }
  assert.equal(await conta(b, 'radiografie'), 2);
  // Il lead vede solo la sua radiografia, e nessun indirizzo della Regia.
  const lead = b.cliente();
  await rispondi(lead, a.via);
  for (const v of [a.via, `${a.via}/inizio`, `${a.via}/tipo`, `${a.via}/ecco-vendite`, `${a.via}/risultato`, `${a.via}/prenota`]) {
    const r = await lead.chiama(v);
    assert.doesNotMatch(r.testo, /Negozio Segreto B|\/regia|Titolare Prova(?!.)/, v);
    assert.equal(r.risposta.headers.get('set-cookie'), null);
  }
  assert.match((await lead.chiama(altra.via)).testo, /Negozio Segreto B/); // il caso lecito funziona
  // Il cookie della Regia vale solo sotto /regia, così il browser non lo manda alle pagine del lead.
  const r = await b.cliente().chiama('/regia/entra', { codice: b.codice });
  assert.match(r.risposta.headers.get('set-cookie') ?? '', /^rg_sessione=[^;]+; Path=\/regia; HttpOnly; SameSite=Strict/);
});

test('Regia: crea un link, lo mostra una volta, il doppio invio non ne crea due', async (t) => {
  const b = await banco(t);
  const c = await b.regia();
  assert.match(testo((await c.chiama('/regia')).testo), /Nessuna radiografia/);
  const modulo = (await c.chiama('/regia/nuovo')).testo;
  const chiave = /name="chiave" value="([^"]+)"/.exec(modulo)?.[1] ?? '';
  const campi = { chiave, nome: 'Ugo <b>Prova</b>', negozio: 'Negozio "Esempio" & <script>alert(1)</script>', citta: 'Lecce' };
  const [primo, secondo] = await Promise.all([c.chiama('/regia/nuovo', campi), c.chiama('/regia/nuovo', campi)]);
  const fatto = [primo, secondo].find((r) => r.codice === 200);
  const gia = [primo, secondo].find((r) => r.codice === 409);
  assert.ok(fatto && gia);
  assert.match(gia.testo, /Questo link l’avevi già creato/);
  assert.equal(await conta(b, 'radiografie'), 1);
  const link = /id="link" type="text" readonly value="([^"]+)"/.exec(fatto.testo)?.[1] ?? '';
  assert.match(link, new RegExp(`^${b.base.replace('localhost', '127.0.0.1')}/r/[A-Za-z0-9_-]{43}$`));
  assert.doesNotMatch(fatto.testo, /<script>alert/);
  assert.match(fatto.testo, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  // Il link funziona per il lead.
  const via = new URL(link).pathname;
  assert.match((await b.cliente().chiama(via)).testo, /Negozio &quot;Esempio&quot; &amp; &lt;script&gt;/);
  // Il gettone non compare più da nessuna parte nella Regia.
  const id = /href="\/regia\/r\/([^"]+)"/.exec(fatto.testo)?.[1] ?? '';
  for (const v of ['/regia', `/regia/r/${id}`]) assert.ok(!(await c.chiama(v)).testo.includes(via.slice(3)));
  // Campi storti.
  for (const [campo, valore] of [['nome', ''], ['negozio', 'x'.repeat(81)], ['citta', 'x'.repeat(61)]] as const) {
    const r = await respinto(c, '/regia/nuovo', { ...campi, chiave: crypto.randomUUID(), [campo]: valore });
    assert.match(r.testo, new RegExp(`id="${campo}-err"`), campo);
  }
  assert.equal((await c.chiama('/regia/nuovo', { ...campi, chiave: 'x' })).codice, 400);
  assert.equal(await conta(b, 'radiografie'), 1);
});

test('Regia: elenco nell’ordine giusto, negozi grandi segnati, contatori, scheda con le domande consigliate', async (t) => {
  const b = await banco(t);
  const c = await b.regia();
  await b.lead('Negozio Mandato');
  b.orologio.adesso = b.orologio.adesso.add({ minutes: 1 }); // fra le «altre» la più nuova va in cima
  const meta = await b.lead('Negozio A Metà');
  const finita = await b.lead('Negozio Finito');
  const prenotata = await b.lead('Negozio Prenotato Tardi');
  const prima = await b.lead('Negozio Prenotato Presto');
  const lead = b.cliente();
  await rispondi(lead, meta.via, 'giorni');
  await rispondi(lead, finita.via, 'margine', { scontrino: [['scontrino', '10']], vendite: [['vendite', '1']], merce: [['merce', '40000']], vecchia: [['vecchia', 'oltre50']] });
  await rispondi(lead, prenotata.via, 'margine', { fascia: [['fascia', 'f25_50']] });
  await rispondi(lead, prima.via, 'margine', { fascia: [['fascia', 'oltre50']] });
  await lead.chiama(`${prenotata.via}/prenota`, { orario: '2026-12-11T16:00' });
  await lead.chiama(`${prima.via}/prenota`, { orario: '2026-12-09T10:00' });

  const elenco = (await c.chiama('/regia')).testo;
  assert.deepEqual([...elenco.matchAll(/class="apri"[^>]*>([^<]+)</g)].map((m) => m[1]),
    ['Negozio Prenotato Presto', 'Negozio Prenotato Tardi', 'Negozio Finito', 'Negozio A Metà', 'Negozio Mandato']);
  const t2 = testo(elenco);
  assert.match(t2, /Prenotata il mer 9 dicembre, 10:00/);
  assert.match(t2, /A metà: Magazzino/);
  assert.match(t2, /Link mandato/);
  assert.equal((t2.match(/negozio grande, da chiamare per primo/g) ?? []).length, 2);
  assert.match(t2, /Link creati 5 Aperti 4 Finiti 3 Prenotati 2 Dati inventati/);

  const scheda = testo((await c.chiama(`/regia/r/${finita.id}`)).testo);
  // 10 € × 1 × 6 × 52 / 12 = 260 €: non torna con 10.000-25.000 €.
  assert.match(scheda, /per la call Come ti liberi oggi della merce di stagioni passate\? Dai tuoi numeri l’incasso è circa 300 €, hai indicato 10\.000-25\.000 €: quale è più vicino\? Quanto ti costano ogni mese affitto e personale\? Il lead/);
  // Le stesse 5 aree e gli stessi spunti che ha visto il lead.
  assert.match(scheda, /La radiografia come la vede il lead Secondo le risposte del lead 5 di 5 aree Vendite Da approfondire Magazzino Da guardare subito La tua priorità Clienti nuovi Da guardare subito/);
  assert.match(scheda, /Vendite Da approfondire Coi tuoi numeri l’incasso sarebbe circa 300 € al mese, ma hai indicato 10\.000-25\.000 €\./);
  assert.match(scheda, /Magazzino Da guardare subito Più di circa 20\.000 € della tua merce sono di stagioni passate/);
  assert.match(scheda, /I 3 spunti più forti del risultato/);
  assert.match(scheda, /Cosa vediamo insieme in call Come liberare più di circa 20\.000 € senza svendere tutto\./);
  assert.match(testo((await c.chiama(`/regia/r/${meta.id}`)).testo), /Magazzino ancora da fare.*Vendite Punto di forza Una vendita in più al giorno/);
  const metaScheda = testo((await c.chiama(`/regia/r/${meta.id}`)).testo);
  assert.match(metaScheda, /Non lo so: manca la risposta sui contatti\./); // a metà: la 6a non è ancora stata chiesta
  assert.match(metaScheda, /Ricalcolati dalle risposte: sono gli spunti delle sue schermate «Ecco cosa vedo»/);
  const nonSo = await b.lead('Negozio Non Lo So');
  await rispondi(lead, nonSo.via, 'margine', { scontrino: [['scontrinoNonSo', '1']], vendite: [['venditeNonSo', '1']], giorni: [['giorni', '7']] });
  const s2 = testo((await c.chiama(`/regia/r/${nonSo.id}`)).testo);
  assert.match(s2, /In media quanto spende un cliente quando compra\? Non lo so/);
  assert.match(s2, /In un giorno normale, quante vendite fai\? Non lo so/);
  assert.match(s2, /Non lo so: mancano lo scontrino medio e le vendite al giorno/);
  assert.equal((await c.chiama(`/regia/r/${crypto.randomUUID()}`)).codice, 404);
  assert.equal((await c.chiama('/regia/r/1 or 1=1')).codice, 404);
});

test('ingressi storti: limiti, formati, HTML mostrato come testo, origine e Host', async (t) => {
  const b = await banco(t);
  const { via, id } = await b.lead();
  const c = b.cliente();
  const casi: [string, [string, string][], string][] = [
    ['tipo', [['tipo', 'altro'], ['tipoAltro', 'x'.repeat(61)]], 'tipoAltro'],
    ['tipo', [['tipo', '__proto__']], 'tipo'],
  ];
  for (const [n, campi, campo] of casi) {
    const r = await respinto(c, `${via}/${n}`, new URLSearchParams(campi));
    assert.match(r.testo, new RegExp(`id="${campo}-err"`), JSON.stringify(campi));
  }
  assert.equal((await riga(b.db, 'select tipo from risposte'))?.['tipo'], null);
  await c.chiama(`${via}/tipo`, { tipo: 'altro', tipoAltro: `${'<'}img src=x onerror=alert(1)> Merceria` });
  const punti = await respinto(c, `${via}/punti`, { punti: 'cinque' });
  assert.match(punti.testo, /id="punti-err"/);
  const scheda = (await (await b.regia()).chiama(`/regia/r/${id}`)).testo;
  assert.match(scheda, /Altro: &lt;img src=x onerror=alert\(1\)&gt; Merceria/);
  assert.doesNotMatch(scheda, new RegExp(`${'<'}img src=x`));
  assert.equal((await c.chiama(`${via}/2`, { fascia: 'x'.repeat(20_000) })).codice, 413);
  assert.equal((await c.chiama(`${via}/2`, { fascia: 'meno5' }, { 'content-type': 'application/json' })).codice, 415);
  for (const falso of [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { 'sec-fetch-site': 'none' }]) {
    assert.equal((await c.chiama(`${via}/2`, { fascia: 'meno5' }, falso)).codice, 403);
    assert.equal((await c.chiama('/regia/entra', { codice: b.codice }, falso)).codice, 403);
  }
  const diretto = (metodo: string, headers: Record<string, string>) => new Promise<number>((ok, ko) => {
    const r = request(`${b.base}${via}/fascia`, { method: metodo, headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers } }, (x) => { x.resume(); ok(x.statusCode ?? 0); });
    r.on('error', ko);
    r.end(metodo === 'POST' ? 'fascia=meno5' : undefined);
  });
  assert.equal(await diretto('GET', { host: 'sito-cattivo.example' }), 421);
  assert.equal(await diretto('POST', {}), 403);
  assert.equal(await diretto('POST', { origin: 'null' }), 403);
  assert.equal((await riga(b.db, 'select fascia from risposte'))?.['fascia'], null);
  assert.equal(await diretto('POST', { origin: b.base }), 303);
  assert.equal(await diretto('DELETE', { origin: b.base }), 405);
});

test('accesso alla Regia: dopo 5 errori si aspetta, anche in parallelo e col codice giusto', async (t) => {
  const b = await banco(t);
  const sbagliato = b.codice.slice(0, -1) + (b.codice.endsWith('2') ? '3' : '2');
  const esiti = await Promise.all(Array.from({ length: 12 }, () => b.cliente().chiama('/regia/entra', { codice: sbagliato })));
  assert.equal(esiti.filter((e) => e.codice === 401).length, 5);
  assert.equal(esiti.filter((e) => e.codice === 429).length, 7);
  assert.equal((await b.cliente().chiama('/regia/entra', { codice: b.codice })).codice, 429);
  b.orologio.adesso = b.orologio.adesso.add({ seconds: 61 });
  assert.equal((await b.cliente().chiama('/regia/entra', { codice: b.codice.toLowerCase().replaceAll('-', ' ') })).codice, 303);
  // Uscendo, la sessione è chiusa sul server.
  const c = await b.regia();
  const vecchio = c.cookie();
  await c.chiama('/regia/esci', {});
  c.metti(vecchio);
  assert.equal((await c.chiama('/regia')).codice, 303);
});

test('ascolta solo su 127.0.0.1; database guasto = errore, mai zero', async (t) => {
  const b = await banco(t);
  const server = accendi(b.db, 0);
  await new Promise((ok) => { server.once('listening', ok); });
  t.after(() => server.close());
  assert.equal((server.address() as AddressInfo).address, '127.0.0.1');

  const { via } = await b.lead();
  const c = b.cliente();
  await rispondi(c, via);
  t.mock.method(console, 'error', () => {}); // l'errore è voluto: non sporca l'uscita
  await b.chiudiDb();
  const r = await c.chiama(`${via}/risultato`);
  assert.equal(r.codice, 500);
  assert.match(r.testo, /Qualcosa non ha funzionato/);
  assert.doesNotMatch(r.testo, /circa|0 €|sqlite|postgres|database|connection/i);
});

test('dati inventati di esempio: mostrano la v2 e si possono aggiungere a un database che c’è già', async (t) => {
  const b = await banco(t);
  const primi = await datiDiProva(b.db, b.consulente, b.orologio.adesso);
  assert.deepEqual(primi.map((n) => n.negozio), ['Negozio Esempio Uno', 'Negozio Esempio Due', 'Negozio Esempio Tre', 'Negozio Esempio Quattro', 'Negozio Esempio Cinque']);
  assert.deepEqual(await datiDiProva(b.db, b.consulente, b.orologio.adesso, new Set(primi.map((n) => n.negozio))), []); // già tutti: niente doppioni
  const c = b.cliente();
  const via = (n: string) => `/r/${primi.find((x) => x.negozio === n)?.gettone ?? ''}`;
  assert.match(testo((await c.chiama(`${via('Negozio Esempio Tre')}/risultato`)).testo), /Clienti nuovi Da guardare subito/);
  assert.match(testo((await c.chiama(`${via('Negozio Esempio Quattro')}/risultato`)).testo), /Magazzino Da scoprire/);
  const cinque = testo((await c.chiama(`${via('Negozio Esempio Cinque')}/risultato`)).testo);
  assert.match(cinque, /Vendite Da scoprire Magazzino Da guardare subito Clienti nuovi Da approfondire Clienti che tornano Da guardare subito Numeri Da guardare subito/);
  assert.match(cinque, /Cosa vediamo insieme in call Cosa puoi togliere dalla tua giornata in negozio\./);
  assert.equal((await c.chiama(via('Negozio Esempio Due'))).verso, `${via('Negozio Esempio Due')}/vecchia`); // a metà, nel Magazzino
  const regia = await b.regia();
  assert.match(testo((await regia.chiama('/regia')).testo), /Link creati 5 Aperti 4 Finiti 3 Prenotati 1/);
});

test('Post/Redirect/Get: «Altro» è un GET, il messaggio una tantum scade dopo 10 minuti, nella Regia vale solo per la sessione che l’ha fatto', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  const c = b.cliente();
  // «Altro» col campo chiuso apre il campo con un GET; il POST di una pagina vecchia senza testo rimanda lì, senza salvare.
  const prima = (await c.chiama(`${via}/tipo`)).testo;
  assert.match(prima, /value="altro" aria-pressed="false" formmethod="get"/);
  const aperto = await c.chiama(`${via}/tipo?tipo=altro`);
  assert.equal(aperto.codice, 200);
  assert.match(aperto.testo, /id="tipoAltro"/);
  assert.doesNotMatch(aperto.testo, /formmethod="get"/); // col campo aperto «Altro» salva il testo
  assert.equal((await c.chiama(`${via}/tipo`, { tipo: 'altro' })).verso, `${via}/tipo?tipo=altro`);
  assert.equal((await riga(b.db, 'select tipo from risposte'))?.['tipo'], null);
  // Scade: chi torna dopo più di 10 minuti rivede la domanda pulita.
  await c.chiama(`${via}/tipo`, { tipo: 'altro', tipoAltro: ' ' });
  b.orologio.adesso = b.orologio.adesso.add({ minutes: 11 });
  assert.doesNotMatch((await c.chiama(`${via}/tipo`)).testo, /id="tipoAltro-err"/);
  // Regia: l'errore di «Crea un link» lo rivede solo la sessione che l'ha mandato.
  const [uno, due] = [await b.regia(), await b.regia()];
  const r = await uno.chiama('/regia/nuovo', { chiave: crypto.randomUUID(), nome: '', negozio: 'Negozio Esempio Sessione', citta: 'Lecce' });
  assert.equal(r.verso, '/regia/nuovo');
  assert.doesNotMatch((await due.chiama('/regia/nuovo')).testo, /Negozio Esempio Sessione|id="nome-err"/);
  const mio = (await uno.chiama('/regia/nuovo')).testo;
  assert.match(mio, /value="Negozio Esempio Sessione"/);
  assert.match(mio, /id="nome-err"/);
  assert.equal(Number((await riga(b.db, 'select count(*) as n from radiografie'))?.['n']), 1); // solo il lead di prova
});

test('messaggi una tantum: quelli scaduti escono dal database anche se nessuno li legge (dati scritti senza consenso compresi)', async (t) => {
  const b = await banco(t);
  const m = new UnaVolta(b.db);
  const zero = Date.UTC(2026, 11, 8, 12);
  await m.metti('lead:a', 'dati', new URLSearchParams({ nome: 'Lea Prova', telefono: '+39 333 000 0000' }), { consenso: 'manca' }, zero);
  assert.equal(await m.quanti(), 1);
  await m.metti('lead:b', 'tipo', new URLSearchParams({ tipo: 'altro' }), { tipoAltro: 'vuoto' }, zero + UnaVolta.DURATA_MS + 1);
  assert.equal(await m.quanti(), 1); // quello di «a» è scaduto ed è uscito
  assert.equal(await m.prendi('lead:a', 'dati', zero + UnaVolta.DURATA_MS + 1), null);
  // Anche una lettura qualsiasi (un'altra pagina chiesta da un altro lead) butta gli scaduti.
  await m.metti('lead:c', 'dati', new URLSearchParams({ nome: 'Ada Prova' }), {}, zero + 2 * UnaVolta.DURATA_MS);
  assert.equal(await m.prendi('lead:d', 'tipo', zero + 4 * UnaVolta.DURATA_MS), null);
  assert.equal(await m.quanti(), 0);
  // Uno solo per lead: il secondo sostituisce il primo, e si legge una volta sola. Online la tabella non ha bisogno di un tetto:
  // chi non ha un link valido non ne crea.
  await m.metti('lead:e', 'tipo', new URLSearchParams({ tipo: 'altro' }), { tipoAltro: 'vuoto' }, zero);
  await m.metti('lead:e', 'dati', new URLSearchParams({ nome: 'Eva Prova' }), { consenso: 'manca' }, zero);
  assert.equal(await m.quanti(), 1);
  assert.deepEqual((await m.prendi('lead:e', 'dati', zero))?.errori, { consenso: 'manca' });
  assert.equal(await m.prendi('lead:e', 'dati', zero), null);
});

test('doppio tocco senza JavaScript: il server non salva un modulo arrivato meno di 400 ms dopo la sua pagina, e torna alla stessa pagina', async (t) => {
  const b = await banco(t, undefined, { frettaVera: true });
  const aspetta = (ms: number) => new Promise((ok) => { setTimeout(ok, ms); });
  const { via, id } = await b.lead();
  const c = b.cliente();
  const risposta = async (col: string) => (await riga(b.db, `select ${col} as v from risposte where radiografia_id = $1`, [id]))?.['v'];
  // La domanda appena servita: il modulo che arriva subito è il secondo tocco, non si salva.
  await c.chiama(`${via}/tipo`);
  const presto = await c.chiama(`${via}/tipo`, { tipo: 'donna' });
  assert.equal(presto.codice, 303);
  assert.equal(presto.verso, `${via}/tipo`);
  assert.equal(await risposta('tipo'), null);
  // Dopo 400 ms è un tocco voluto: si salva e si va avanti.
  await c.chiama(`${via}/tipo`);
  await aspetta(Fretta.MINIMO_MS + 50);
  assert.equal((await c.chiama(`${via}/tipo`, { tipo: 'donna' })).verso, `${via}/punti`);
  assert.equal(await risposta('tipo'), 'donna');
  // La pagina dopo appena arrivata: il secondo tocco che ci cade sopra non salva i punti vendita.
  await c.chiama(`${via}/punti`);
  assert.equal((await c.chiama(`${via}/punti`, { punti: 'uno' })).verso, `${via}/punti`);
  assert.equal(await risposta('punti'), null);
  // Un modulo mandato da una pagina col JavaScript (campo js=1) non passa da qui: lì l'attesa la fa la pagina, e la tastiera va sempre.
  await c.chiama(`${via}/punti`);
  assert.equal((await c.chiama(`${via}/punti`, { punti: 'due_tre', js: '1' })).verso, `${via}/anni`);
  assert.equal(await risposta('punti'), 'due_tre');
  await c.chiama(`${via}/anni`);
  assert.equal((await c.chiama(`${via}/anni`, { anni: 'meno2' })).verso, `${via}/anni`); // senza il campo, frenato
  // Chi non ha mai chiesto la pagina (un modulo rimasto aperto, il browser finto delle altre prove) non è frenato.
  const altro = await b.lead('Negozio Esempio Due');
  assert.equal((await b.cliente().chiama(`${altro.via}/tipo`, { tipo: 'uomo' })).verso, `${altro.via}/punti`);
  // Vale per lead: la stessa domanda appena servita a un altro lead non frena questo.
  await b.cliente().chiama(`${altro.via}/punti`, { punti: 'uno' });
  await b.cliente().chiama(`${altro.via}/anni`);
  await aspetta(Fretta.MINIMO_MS + 50);
  await c.chiama(`${via}/anni`);
  await aspetta(Fretta.MINIMO_MS + 50);
  await b.cliente().chiama(`${altro.via}/anni`);
  assert.equal((await c.chiama(`${via}/anni`, { anni: 'meno2' })).verso, `${via}/priorita`);
});

test('Fretta: le pagine servite stanno nel database (vale fra istanze) e si dimenticano dopo 10 secondi', async (t) => {
  const b = await banco(t);
  let ora = 1_000_000;
  const f = new Fretta(() => ora);
  const altraIstanza = new Fretta(() => ora + 150); // un'altra istanza, con l'orologio un po' avanti
  await f.servita(b.db, 'a:tipo');
  assert.ok(await f.troppoPresto(b.db, 'a:tipo'));
  assert.ok(await altraIstanza.troppoPresto(b.db, 'a:tipo'));
  ora += Fretta.MINIMO_MS;
  assert.ok(!await f.troppoPresto(b.db, 'a:tipo'));
  ora += Fretta.DURATA_MS;
  await f.servita(b.db, 'b:tipo');
  assert.equal(await f.quante(b.db), 1);
});

test('chi ha già finito e riapre /inizio torna alla sua radiografia: «Rivedi la tua radiografia», non «Inizia»', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  const c = b.cliente();
  assert.match((await c.chiama(`${via}/inizio`)).testo, /href="\/r\/[^"]+\/tipo">Inizia la radiografia</);
  await rispondi(c, via);
  const apertura = (await c.chiama(`${via}/inizio`)).testo;
  assert.match(apertura, new RegExp(`href="${via}/risultato">Rivedi la tua radiografia<`));
  assert.doesNotMatch(apertura, /Inizia la radiografia/);
});
