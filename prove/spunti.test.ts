// Aree, stati e spunti della v2: una prova per ogni riga delle tabelle di SPEC.md, più l'esempio calcolato a mano. Dati inventati.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ELENCO_AREE, NESSUNA, type Area, type Risposte } from '../src/domande.ts';
import { calcola, testoGiorni } from '../src/regole.ts';
import {
  areaPriorita, notaArea, RIGA_CRESCERE, RIGA_ORE, righeCall, spuntiArea, spuntiForti, statoArea, type StatoArea,
} from '../src/spunti.ts';

/** Negozio Esempio Tre: scontrino 45 €, 10 vendite, 6 giorni, 10.000-25.000 €, merce 40.000 €, 10-30%, 350 contatti, priorità magazzino. */
const TRE: Risposte = {
  ...NESSUNA, tipo: 'misto', punti: 'uno', anni: 'oltre15', fascia: 'f10_25', scontrino: 4500, vendite: 10, giorni: 6,
  merce: 4_000_000, vecchia: 'f10_30', canali: ['passaggio', 'passaparola'], pubblicita: 'niente', contatti: 'lista', quanti: 350,
  margine: 'circa', priorita: 'magazzino',
};
const stato = (a: Area, r: Partial<Risposte>) => statoArea(a, { ...TRE, ...r });
const ids = (a: Area, r: Partial<Risposte>) => spuntiArea(a, { ...TRE, ...r }).map((s) => s.id);
const testi = (a: Area, r: Partial<Risposte>) => spuntiArea(a, { ...TRE, ...r }).map((s) => s.testo);

test('C12 l’esempio calcolato a mano (Negozio Esempio Tre)', () => {
  const c = calcola(TRE);
  assert.ok(c.giorno.tipo === 'ok' && c.cinque.tipo === 'ok' && c.rientro.tipo === 'ok' && c.vendita.tipo === 'ok');
  assert.equal(c.giorno.giornoCent, 45_000); // G = 45 × 10 = 450 €
  assert.equal(c.vendita.annoCent, 1_404_000); // V1: 45 × 6 × 52 = 14.040
  assert.equal(c.cinque.annoCent, 1_560_000); // V2: 5 × 10 × 6 × 52 = 15.600
  assert.equal(Math.round((c.rientro.da ?? 0) * 10) / 10, 8.9); // 4.000 / 450
  assert.equal(Math.round((c.rientro.a ?? 0) * 10) / 10, 26.7); // 12.000 / 450
  assert.deepEqual(testi('vendite', {}), [
    'Una vendita in più al giorno vale circa 14.000 € di incasso in un anno.',
    'Se ogni cliente spendesse 5 € in più, sarebbero circa 15.600 € in un anno, senza un cliente in più.',
  ]);
  assert.equal(stato('vendite', {}), 'forza');
  assert.deepEqual(testi('magazzino', {}), [
    'Fra circa 4.000 e 12.000 € della tua merce sono di stagioni passate: soldi già spesi che oggi non lavorano. Per rientrare di quei soldi ti servono fra 9 e 27 giorni del tuo incasso.',
  ]);
  assert.equal(stato('magazzino', {}), 'approfondire');
  assert.equal(areaPriorita(TRE.priorita), 'magazzino');
  assert.deepEqual(testi('tornano', {}), ['Hai circa 350 clienti nei contatti. Un messaggio al mese a ciascuno sono 4.200 occasioni l’anno per farli tornare, senza pagare pubblicità.']);
  assert.equal(notaArea('vendite', spuntiArea('vendite', TRE)), 'È incasso, non guadagno.');
});

test('Vendite: ogni riga della tabella', () => {
  // Da approfondire: 10 € × 1 × 6 × 52 / 12 = 260 € al mese, non torna con 10.000-25.000 €. V3 al posto di V2, e prima di V1.
  assert.equal(stato('vendite', { scontrino: 1000, vendite: 1 }), 'approfondire');
  assert.deepEqual(testi('vendite', { scontrino: 1000, vendite: 1 }), [
    'Coi tuoi numeri l’incasso sarebbe circa 300 € al mese, ma hai indicato 10.000-25.000 €. Capire quale è vero è la prima cosa che facciamo in call.',
    'Una vendita in più al giorno vale circa 3.100 € di incasso in un anno.', // 10 × 6 × 52 = 3.120
  ]);
  // Punto di forza: torna con la fascia, oppure «Preferisco non dirlo» coi tre numeri.
  assert.equal(stato('vendite', {}), 'forza');
  assert.equal(stato('vendite', { fascia: 'non_dico' }), 'forza');
  assert.deepEqual(ids('vendite', { fascia: 'non_dico' }), ['V1', 'V2']);
  // Da scoprire: manca lo scontrino o le vendite.
  assert.equal(stato('vendite', { scontrino: 'non_so' }), 'scoprire');
  assert.deepEqual(ids('vendite', { scontrino: 'non_so' }), []);
  assert.equal(notaArea('vendite', []), null);
  assert.equal(stato('vendite', { vendite: 'non_so' }), 'scoprire');
  assert.deepEqual(ids('vendite', { vendite: 'non_so' }), ['V1']); // V1 non usa le vendite
  // Da guardare subito: mai.
  for (const scontrino of [100, 4500, 500_000, 'non_so'] as const) {
    for (const fascia of ['meno5', 'f10_25', 'oltre50', 'non_dico'] as const) assert.notEqual(stato('vendite', { scontrino, fascia }), 'subito');
  }
  // Area non finita: nessuno stato, nessuno spunto.
  assert.equal(statoArea('vendite', { ...TRE, giorni: null }), null);
  assert.deepEqual(spuntiArea('vendite', { ...TRE, giorni: null }), []);
});

test('Magazzino: ogni riga della tabella', () => {
  assert.equal(stato('magazzino', { vecchia: 'f30_50' }), 'subito');
  assert.deepEqual(ids('magazzino', { vecchia: 'f30_50' }), ['M1+M2']);
  assert.equal(stato('magazzino', { vecchia: 'oltre50' }), 'subito');
  assert.deepEqual(testi('magazzino', { vecchia: 'oltre50' }), [
    'Più di circa 20.000 € della tua merce sono di stagioni passate: soldi già spesi che oggi non lavorano. Per rientrare di quei soldi ti servono più di 44 giorni del tuo incasso.',
    'Più della metà della merce è ferma: è il primo punto da guardare in call.',
  ]);
  assert.equal(stato('magazzino', { vecchia: 'f10_30' }), 'approfondire');
  assert.equal(stato('magazzino', { vecchia: 'meno10' }), 'forza');
  assert.deepEqual(testi('magazzino', { vecchia: 'meno10' }), [
    'Fino a circa 4.000 € della tua merce sono di stagioni passate: soldi già spesi che oggi non lavorano. Per rientrare di quei soldi ti servono fino a 9 giorni del tuo incasso.',
    'Hai poca merce ferma: è un punto di forza da cui partire.',
  ]);
  assert.equal(stato('magazzino', { vecchia: 'non_so' }), 'scoprire');
  assert.deepEqual(ids('magazzino', { vecchia: 'non_so' }), []);
  // Merce «Non lo so»: lo stato viene dalla quota, gli spunti senza importi restano.
  assert.equal(stato('magazzino', { merce: 'non_so', vecchia: 'oltre50' }), 'subito');
  assert.deepEqual(ids('magazzino', { merce: 'non_so', vecchia: 'oltre50' }), ['M3']);
  // Senza G (vendite «Non lo so») niente M2.
  assert.deepEqual(testi('magazzino', { vendite: 'non_so' }), ['Fra circa 4.000 e 12.000 € della tua merce sono di stagioni passate: soldi già spesi che oggi non lavorano.']);
});

test('Clienti nuovi: ogni riga della tabella e il primo spunto che vale', () => {
  const nuovi = (canali: Risposte['canali'], pubblicita: Risposte['pubblicita']) => ({ canali, pubblicita });
  const caso = (canali: Risposte['canali'], pubblicita: Risposte['pubblicita'], st: StatoArea, spunto: string[]) => {
    assert.equal(stato('nuovi', nuovi(canali, pubblicita)), st, `${String(canali)} ${String(pubblicita)}`);
    assert.deepEqual(ids('nuovi', nuovi(canali, pubblicita)), spunto, `${String(canali)} ${String(pubblicita)}`);
  };
  // Da guardare subito: solo «Passano davanti» e/o «Passaparola» (N1, anche se spende).
  caso(['passaggio'], 'niente', 'subito', ['N1']);
  caso(['passaparola'], 'meno300', 'subito', ['N1']);
  caso(['passaggio', 'passaparola'], 'oltre1000', 'subito', ['N1']);
  // Da approfondire: usa Instagram/Google/inserzioni ma pubblicità «Niente».
  caso(['social'], 'niente', 'approfondire', ['N3']);
  caso(['passaggio', 'google'], 'niente', 'approfondire', ['N5b']);
  caso(['inserzioni'], 'niente', 'approfondire', ['N5a']); // una strada sola (Correzione N5)
  // Da approfondire: spende e alla 5a «Non lo so» (N2).
  caso(['non_so'], 'f300_1000', 'approfondire', ['N2']);
  // Punto di forza: inserzioni a pagamento fra le risposte e spesa indicata.
  caso(['inserzioni'], 'meno300', 'forza', ['N5a']);
  caso(['social', 'inserzioni'], 'oltre1000', 'forza', ['N4']);
  caso(['google', 'inserzioni'], 'f300_1000', 'forza', ['N5b']);
  // Da scoprire: solo «Non lo so» (senza spesa).
  caso(['non_so'], 'niente', 'scoprire', []);
  // Fuori dalla tabella: spende senza segnare le inserzioni (SPEC.md, I12).
  caso(['social'], 'meno300', 'approfondire', ['N5a']);
  caso(['social', 'google'], 'oltre1000', 'approfondire', ['N4']);
  assert.deepEqual(testi('nuovi', nuovi(['passaggio'], 'niente')), ['Oggi i clienti nuovi ti trovano solo se passano davanti o se qualcuno parla di te: due cose che non decidi tu. In call vediamo come portarne di nuovi senza aspettare che passino.']);
  assert.deepEqual(testi('nuovi', nuovi(['non_so'], 'meno300')), ['Spendi in pubblicità ma non sai da dove arrivano i clienti nuovi: oggi non puoi sapere quale euro ti rende.']);
  assert.deepEqual(testi('nuovi', nuovi(['social'], 'niente')), ['Usi Instagram senza pubblicità: chi vede i tuoi contenuti lo decide l’algoritmo, non tu.']);
  assert.deepEqual(testi('nuovi', nuovi(['social', 'inserzioni'], 'oltre1000')), ['Spendi più di 1.000 € al mese in pubblicità: in call guardiamo quanti clienti ti porta ogni euro.']);
  assert.deepEqual(testi('nuovi', nuovi(['google', 'inserzioni'], 'meno300')), ['Hai già più strade per farti trovare: in call vediamo quale ti porta più clienti.']);
});

test('Correzione N5: una strada sola (N5a) o due e più (N5b); «Non lo so» non conta come strada', () => {
  const n5 = (canali: Risposte['canali'], pubblicita: Risposte['pubblicita']) => spuntiArea('nuovi', { ...TRE, canali, pubblicita });
  // Testo della «Correzione 10/12/2026»: la strada viene dopo i due punti, con la maiuscola.
  const una = (strada: string) => `Oggi i clienti nuovi ti trovano da una strada sola: ${strada}. Se si ferma, si fermano anche loro. In call vediamo quali altre aprire.`;
  // N5a con ciascuna delle tre strade (con una spesa che non fa scattare N3 o N4).
  assert.deepEqual(n5(['social'], 'meno300'), [{ id: 'N5a', area: 'nuovi', testo: una('Instagram e Facebook') }]);
  assert.deepEqual(n5(['inserzioni'], 'f300_1000'), [{ id: 'N5a', area: 'nuovi', testo: una('Le inserzioni a pagamento') }]);
  assert.deepEqual(n5(['google'], 'niente'), [{ id: 'N5a', area: 'nuovi', testo: una('Google') }]);
  // N5b: due strade o più, il testo di prima.
  assert.deepEqual(n5(['social', 'google'], 'meno300'), [{ id: 'N5b', area: 'nuovi', testo: 'Hai già più strade per farti trovare: in call vediamo quale ti porta più clienti.' }]);
  assert.deepEqual(n5(['passaggio', 'inserzioni', 'google'], 'f300_1000').map((s) => s.id), ['N5b']);
  // Una strada più «Non lo so» (il modulo non lo lascia fare, la regola sì): resta una strada sola.
  assert.deepEqual(n5(['google', 'non_so'], 'niente'), [{ id: 'N5a', area: 'nuovi', testo: una('Google') }]);
  // N1-N4 vengono prima: N5 è l'ultimo caso.
  assert.deepEqual(n5(['social'], 'niente').map((s) => s.id), ['N3']);
  assert.deepEqual(n5(['google'], 'oltre1000').map((s) => s.id), ['N4']);
});

test('Clienti che tornano e Numeri: ogni riga della tabella', () => {
  assert.equal(stato('tornano', { contatti: 'no', quanti: null }), 'subito');
  assert.deepEqual(testi('tornano', { contatti: 'no', quanti: null }), ['Ogni cliente che esce senza lasciarti un contatto puoi solo sperare di rivederlo.']);
  assert.equal(stato('tornano', { contatti: 'rubrica', quanti: null }), 'approfondire');
  assert.deepEqual(testi('tornano', { contatti: 'rubrica', quanti: null }), ['Hai già i contatti dei tuoi clienti: sono i più facili da far tornare.']);
  assert.deepEqual(ids('tornano', { contatti: 'rubrica', quanti: 50 }), ['T1']);
  assert.match(testi('tornano', { contatti: 'rubrica', quanti: 50 })[0] ?? '', /circa 50 clienti .* 600 occasioni/);
  assert.equal(stato('tornano', { contatti: 'lista' }), 'forza');
  assert.equal(stato('tornano', { contatti: 'gestionale', quanti: null }), 'forza');
  assert.equal(statoArea('tornano', { ...TRE, contatti: null }), null);

  assert.equal(stato('numeri', { margine: 'no' }), 'subito');
  assert.deepEqual(testi('numeri', { margine: 'no' }), ['Senza sapere quanto ti resta, un mese di incassi alti può essere un mese in perdita, e non lo scopri.']);
  assert.equal(stato('numeri', { margine: 'circa' }), 'approfondire');
  assert.deepEqual(testi('numeri', { margine: 'circa' }), ['«Più o meno» vuol dire decidere a sensazione: in call mettiamo in fila i numeri da guardare ogni mese.']);
  assert.equal(stato('numeri', { margine: 'si' }), 'forza');
  assert.deepEqual(testi('numeri', { margine: 'si' }), ['Sapere quanto ti resta è la base: in call partiamo da quel numero.']);
});

test('la priorità segna la sua area; «Lavorare meno ore» nessuna', () => {
  assert.deepEqual((['nuovi', 'tornare', 'magazzino', 'numeri', 'ore'] as const).map(areaPriorita), ['nuovi', 'tornano', 'magazzino', 'numeri', null]);
  assert.equal(areaPriorita(null), null);
});

test('C13 nessuno spunto mostra un numero che dipende da un «Non lo so»', () => {
  for (const scontrino of [4500, 'non_so'] as const) {
    for (const vendite of [10, 'non_so'] as const) {
      for (const merce of [4_000_000, 'non_so'] as const) {
        const r: Risposte = { ...TRE, scontrino, vendite, merce, fascia: 'meno5' };
        const tutti = ELENCO_AREE.flatMap((a) => spuntiArea(a, r).map((s) => s.id));
        const caso = `${scontrino} ${vendite} ${merce}`;
        if (scontrino === 'non_so') for (const x of ['V1', 'V2', 'V3', 'M1+M2']) assert.ok(!tutti.includes(x), `${caso}: ${x}`);
        if (vendite === 'non_so') for (const x of ['V2', 'V3', 'M1+M2']) assert.ok(!tutti.includes(x), `${caso}: ${x}`);
        if (merce === 'non_so') for (const x of ['M1', 'M1+M2']) assert.ok(!tutti.includes(x), `${caso}: ${x}`);
        // Niente numeri inventati: ogni «€» viene da un conto che c'è.
        if (scontrino === 'non_so' && merce === 'non_so') assert.ok(tutti.every((x) => !['V1', 'V2', 'V3', 'M1', 'M1+M2'].includes(x)), caso);
      }
    }
  }
});

test('risultato: i 3 spunti più forti e «Cosa vediamo insieme in call»', () => {
  // Esempio a mano: priorità Magazzino, poi Clienti nuovi (da guardare), poi Numeri (da approfondire).
  assert.deepEqual(spuntiForti(TRE).map((s) => s.id), ['M1+M2', 'N1', 'U2']);
  assert.deepEqual(righeCall(TRE).map((x) => x.testo), [
    'Come liberare fra circa 4.000 e 12.000 € senza svendere tutto.',
    'Da dove possono arrivare clienti nuovi, oltre a chi passa.',
    'I numeri da guardare ogni mese per sapere quanto ti resta.',
  ]);
  // Negozio Esempio Cinque: «Lavorare meno ore» va in cima, massimo 4 righe (Clienti nuovi resta fuori).
  const cinque: Risposte = {
    ...TRE, fascia: 'f25_50', scontrino: 'non_so', vendite: 25, merce: 12_000_000, vecchia: 'oltre50', canali: ['non_so'], pubblicita: 'meno300',
    contatti: 'no', quanti: null, margine: 'no', priorita: 'ore',
  };
  assert.deepEqual(righeCall(cinque).map((x) => x.area), [null, 'magazzino', 'tornano', 'numeri']);
  assert.equal(righeCall(cinque)[0]?.testo, RIGA_ORE);
  assert.deepEqual(spuntiForti(cinque).map((s) => s.id), ['M1', 'M3', 'T3']);
  assert.equal(spuntiForti(cinque)[0]?.testo, 'Più di circa 60.000 € della tua merce sono di stagioni passate: soldi già spesi che oggi non lavorano.');
  // Magazzino senza importo: «i soldi fermi».
  assert.equal(righeCall({ ...cinque, merce: 'non_so' }).find((x) => x.area === 'magazzino')?.testo, 'Come liberare i soldi fermi senza svendere tutto.');
  // Nessuna area da guardare: «Come far crescere…»; con «Lavorare meno ore» la sua riga resta prima.
  const forte: Risposte = { ...TRE, vecchia: 'meno10', canali: ['google', 'inserzioni'], pubblicita: 'meno300', margine: 'si', priorita: 'nuovi' };
  assert.deepEqual(ELENCO_AREE.map((a) => statoArea(a, forte)), ['forza', 'forza', 'forza', 'forza', 'forza']);
  assert.deepEqual(righeCall(forte), [{ area: null, testo: RIGA_CRESCERE }]);
  assert.deepEqual(righeCall({ ...forte, priorita: 'ore' }).map((x) => x.testo), [RIGA_ORE, RIGA_CRESCERE]);
  // Priorità per prima anche se è un punto di forza; meno di 3 dai gruppi della specifica: si completa con le altre aree (I14).
  assert.deepEqual(spuntiForti(forte).map((s) => s.id), ['N5b', 'V1', 'V2']);
  // V3 prima di V1.
  const nonTorna: Risposte = { ...forte, scontrino: 1000, vendite: 1, priorita: 'ore' };
  assert.deepEqual(spuntiForti(nonTorna).map((s) => s.id), ['V3', 'V1', 'M1+M2']);
  assert.deepEqual(righeCall(nonTorna).map((x) => x.testo), [RIGA_ORE, 'Quale dei due incassi è vero, e da dove si parte.']);
  // Clienti che tornano e Vendite nelle righe.
  assert.equal(righeCall({ ...TRE, contatti: 'rubrica' }).find((x) => x.area === 'tornano')?.testo, 'Come raccogliere i contatti e farli tornare.');
});

test('giorni d’incasso a parole, arrotondati all’intero', () => {
  assert.equal(testoGiorni(400_000 / 45_000, 1_200_000 / 45_000), 'fra 9 e 27 giorni');
  assert.equal(testoGiorni(null, 8.9), 'fino a 9 giorni');
  assert.equal(testoGiorni(44.4, null), 'più di 44 giorni');
  assert.equal(testoGiorni(null, 0.2), 'meno di un giorno');
  assert.equal(testoGiorni(0.1, 0.3), 'meno di un giorno');
  assert.equal(testoGiorni(0.3, 0.9), 'fino a 1 giorno');
  assert.equal(testoGiorni(2.6, 3.4), 'circa 3 giorni');
  assert.equal(testoGiorni(1.2, 1.4), 'circa 1 giorno');
  assert.equal(testoGiorni(0.2, null), null); // «più di 0 giorni» non si scrive
  assert.equal(testoGiorni(2000.4, null), 'più di 2.000 giorni');
  // Il verbo segue il numero.
  const pochi: Risposte = { ...TRE, merce: 10_000, vecchia: 'meno10' }; // 10 € fermi, 450 € al giorno
  assert.match(testi('magazzino', pochi)[0] ?? '', /ti serve meno di un giorno del tuo incasso\.$/);
  // «più di 0 giorni»: M2 non compare.
  assert.deepEqual(ids('magazzino', { merce: 10_000, vecchia: 'oltre50' }), ['M1', 'M3']);
});
