// Il server vero, senza database: lo stato è nel cookie firmato, il CRM è un finto server locale. I numeri dei criteri sono quelli di SPEC.md. Dati inventati.
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { decodifica, NOME_COOKIE_LOCALE } from '../src/stato.ts';
import { sitoLocale } from '../src/config.ts';
import { leggiContenuti } from '../src/contenuti.ts';
import { gestore, LIMITI, TEMPO_MINIMO_DATI_MS } from '../src/server.ts';
import { banco, ESEMPIO, lasciaDati, respinto, rispondi } from './aiuti.ts';

const testo = (pagina: string) => pagina.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
type Banco = Awaited<ReturnType<typeof banco>>;
/** Lo stato che il cookie del cliente porta, letto con la chiave del banco (come lo leggerebbe il server). */
const statoDi = (b: Banco, c: ReturnType<Banco['cliente']>) => {
  const valore = c.cookie().slice(NOME_COOKIE_LOCALE.length + 1);
  const s = decodifica(valore, b.chiave, b.orologio.adesso.epochMilliseconds);
  assert.ok(s, 'il cookie non vale');
  return s;
};

test('C1 il lead risponde una domanda per schermata, vede «Ecco cosa vedo» dopo ogni area, lascia i dati e vede la radiografia coi conti fatti a mano', async (t) => {
  const b = await banco(t);
  const c = await b.lead();
  const apertura = await c.chiama('/r/inizio');
  assert.equal(apertura.codice, 200);
  assert.match(testo(apertura.testo), /Inizia la radiografia/);
  // Ogni risposta porta alla schermata dopo; dopo l'ultima domanda di un'area, «Ecco cosa vedo».
  assert.equal(await rispondi(c, 'tipo'), '/r/punti');
  assert.equal(await rispondi(c, 'anni'), '/r/priorita'); // la 8 subito dopo la 1c
  assert.equal(await rispondi(c, 'priorita'), '/r/fascia');
  assert.equal(await rispondi(c, 'giorni'), '/r/ecco-vendite');
  const vendite = testo((await c.chiama('/r/ecco-vendite')).testo);
  assert.match(vendite, /Ecco cosa vedo Vendite Punto di forza Una vendita in più al giorno vale circa 14\.000 € di incasso in un anno\. Se ogni cliente spendesse 5 € in più, sarebbero circa 15\.600 € in un anno, senza un cliente in più\. È incasso, non guadagno\./);
  assert.match(vendite, /Secondo le tue risposte/);
  assert.match(vendite, /Magazzino ancora da fare La tua priorità/); // la priorità, chiesta dopo la 1c, è già segnata
  assert.match((await c.chiama('/r/ecco-vendite')).testo, /href="\/r\/merce">Continua/);
  assert.equal(await rispondi(c, 'vecchia'), '/r/ecco-magazzino');
  assert.match(testo((await c.chiama('/r/ecco-magazzino')).testo), /Magazzino Da approfondire Fra circa 4\.000 e 12\.000 € della tua merce sono di stagioni passate: soldi già spesi che oggi non lavorano\. Per rientrare di quei soldi ti servono fra 9 e 27 giorni del tuo incasso\./);
  assert.equal(await rispondi(c, 'pubblicita'), '/r/ecco-nuovi');
  assert.match(testo((await c.chiama('/r/ecco-nuovi')).testo), /Clienti nuovi Da guardare subito Oggi i clienti nuovi ti trovano solo se passano davanti/);
  assert.equal(await rispondi(c, 'contatti'), '/r/quanti');
  assert.equal(await rispondi(c, 'quanti'), '/r/ecco-tornano');
  assert.match(testo((await c.chiama('/r/ecco-tornano')).testo), /Clienti che tornano Punto di forza Hai circa 350 clienti nei contatti\. Un messaggio al mese a ciascuno sono 4\.200 occasioni l’anno/);
  assert.equal(await rispondi(c, 'margine'), '/r/ecco-numeri');
  const numeri = (await c.chiama('/r/ecco-numeri')).testo;
  assert.match(testo(numeri), /Numeri Da approfondire «Più o meno» vuol dire decidere a sensazione/);
  assert.match(numeri, /href="\/r\/dati">Continua/); // dopo l'ultima area, i dati (senza i dati il risultato non si vede)
  assert.equal((await c.chiama('/r/risultato')).verso, '/r/dati');

  const dati = await lasciaDati(b, c);
  assert.equal(dati.codice, 303);
  assert.equal(dati.verso, '/r/risultato');
  const pagina = (await c.chiama('/r/risultato')).testo;
  const r = testo(pagina);
  assert.match(r, /La radiografia di Negozio Esempio Tre/);
  assert.match(r, /Completa, secondo le tue risposte (?:[\d/]+|5 di 5 aree) Vendite Punto di forza Magazzino Da approfondire La tua priorità Clienti nuovi Da guardare subito Clienti che tornano Punto di forza Numeri Da approfondire/);
  assert.match(r, /Ecco cosa vedo Magazzino Da approfondire Fra circa 4\.000 e 12\.000 € della tua merce .* fra 9 e 27 giorni del tuo incasso\..* Clienti nuovi Da guardare subito Oggi i clienti nuovi ti trovano .* Numeri Da approfondire «Più o meno» vuol dire decidere a sensazione/);
  assert.match(r, /Cosa vediamo insieme in call Magazzino Come liberare fra circa 4\.000 e 12\.000 € senza svendere tutto\. Clienti nuovi Da dove possono arrivare clienti nuovi, oltre a chi passa\. Numeri I numeri da guardare ogni mese per sapere quanto ti resta\./);
  assert.equal((pagina.match(/class="av-btn av-btn--primario av-btn--grande prenota-btn" href="\/r\/prenota"/g) ?? []).length, 2); // in alto e in fondo
  assert.match(r, /Il quadro c’è già\. Come intervenire, area per area, lo vediamo insieme in 45 minuti\./);
  assert.match(r, /45 minuti, gratuita\. Guardiamo insieme la tua radiografia\./);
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
  assert.equal(statoDi(b, c).g.finitaMs, b.orologio.adesso.epochMilliseconds);
  // Gli spunti si possono rivedere: «Indietro» da una domanda porta a «Ecco cosa vedo».
  assert.match((await c.chiama('/r/merce')).testo, /href="\/r\/ecco-vendite">/);
});

test('C2 C13 «Non lo so» toglie solo gli spunti e i conti che ne dipendono, e non diventa zero', async (t) => {
  const b = await banco(t);
  const c = await b.lead();
  await rispondi(c, 'margine', { scontrino: [['scontrino', '45'], ['scontrinoNonSo', '1']] });
  await lasciaDati(b, c);
  const ecco = testo((await c.chiama('/r/ecco-vendite')).testo);
  assert.match(ecco, /Vendite Da scoprire Qui mi mancano dei numeri: li ricostruiamo insieme in call\./);
  assert.doesNotMatch(ecco, /€|incasso, non guadagno/);
  assert.doesNotMatch(testo((await c.chiama('/r/ecco-magazzino')).testo), /giorni del tuo incasso/); // M2 vuole lo scontrino
  const r = testo((await c.chiama('/r/risultato')).testo);
  assert.equal((r.match(/Non lo so: manca lo scontrino medio\./g) ?? []).length, 4); // incasso, vendita in più, incasso di un giorno, giorni per rientrare
  assert.doesNotMatch(r, /di incasso in un anno|al mese\./);
  assert.match(r, /Vendite Da scoprire/);
  assert.match(r, /40\.000 € di merce × 10% = 4\.000 €/); // la merce non dipende dallo scontrino
  assert.equal(statoDi(b, c).g.risposte.scontrino, 'non_so');
  // Il CRM riceve le chiavi senza il «non lo so», mai uno zero.
  const corpo = b.crm.richieste[0]?.corpo ?? {};
  assert.equal(Object.hasOwn(corpo, 'scontrino_medio'), false);
  assert.equal(corpo['valore_merce'], 40_000);

  const due = await b.lead();
  await rispondi(due, 'margine', { merce: [['merceNonSo', '1']], vecchia: [['vecchia', 'non_so']] });
  await lasciaDati(b, due);
  assert.match(testo((await due.chiama('/r/ecco-magazzino')).testo), /Magazzino Da scoprire Qui mi mancano dei numeri/);
  const m = testo((await due.chiama('/r/risultato')).testo);
  assert.match(m, /Non lo so: mancano il valore della merce e la quota di merce di stagioni passate\./);
  assert.match(m, /Magazzino Da scoprire La tua priorità/);
  assert.doesNotMatch(m, /Come liberare/); // «Da scoprire» non è «Da guardare subito» né «Da approfondire»: niente riga in call
  assert.match(m, /11\.700 € al mese/);

  const tre = await b.lead();
  await rispondi(tre, 'margine', { vendite: [['venditeNonSo', '1']] });
  assert.match(testo((await tre.chiama('/r/ecco-vendite')).testo), /Vendite Da scoprire Una vendita in più al giorno vale circa 14\.000 €/); // non usa le vendite
  await lasciaDati(b, tre);
  assert.match(testo((await tre.chiama('/r/risultato')).testo), /Non lo so: mancano le vendite al giorno\./);
});

test('C3 chi riapre torna alla prima domanda senza risposta, con le risposte date (stessa persona, stesso cookie); senza cookie si riparte', async (t) => {
  const b = await banco(t);
  const c = await b.lead();
  await rispondi(c, 'giorni');
  assert.equal((await c.chiama('/r/risultato')).verso, '/r/merce'); // la prima domanda senza risposta
  assert.match((await c.chiama('/r/ecco-vendite')).testo, /href="\/r\/merce">Continua/);
  assert.match((await c.chiama('/r/scontrino')).testo, /name="scontrino"[^>]*value="45"/);
  assert.match((await c.chiama('/r/giorni')).testo, /value="6" aria-pressed="true"/);
  assert.equal((await c.chiama('/r/ecco-vendite')).codice, 200);
  for (const v of ['vecchia', 'ecco-magazzino', 'margine', 'ecco-numeri']) assert.equal((await c.chiama(`/r/${v}`)).verso, '/r/merce', v); // avanti non si salta
  assert.equal((await c.chiama('/r/margine', { margine: 'si' })).verso, '/r/merce');
  assert.equal(statoDi(b, c).g.risposte.margine, null);
  assert.equal((await c.chiama('/r/ecco-vendite', {})).codice, 404); // «Ecco cosa vedo» non riceve moduli
  // Un errore non cancella quello che c'era.
  const sbagliato = await respinto(c, '/r/scontrino', { scontrino: 'tanti' });
  assert.match(sbagliato.testo, /value="tanti"/);
  assert.match(sbagliato.testo, /id="scontrino-err"/);
  // L'errore si legge una volta sola: la volta dopo torna la risposta salvata.
  const dopo = (await c.chiama('/r/scontrino')).testo;
  assert.doesNotMatch(dopo, /value="tanti"|id="scontrino-err"/);
  assert.match(dopo, /name="scontrino"[^>]*value="45"/);
  // Se in mezzo il lead chiede un'altra pagina, l'errore si perde: non ricompare dopo.
  await c.chiama('/r/scontrino', { scontrino: 'tanti' });
  await c.chiama('/r/fascia');
  assert.doesNotMatch((await c.chiama('/r/scontrino')).testo, /value="tanti"/);
  assert.equal(statoDi(b, c).g.risposte.scontrino, 4500);
  // Senza cookie (un altro telefono, il cookie cancellato) si riparte dall'inizio, senza errori.
  const altro = b.cliente();
  for (const via of ['/r/tipo', '/r/ecco-vendite', '/r/dati', '/r/risultato', '/r/prenota']) {
    const r = await altro.chiama(via);
    assert.equal(r.codice, 303, via);
    assert.equal(r.verso, '/r/nuova', via);
  }
});

test('la 6b: dopo «No» si salta, e il numero dei contatti si toglie', async (t) => {
  const b = await banco(t);
  const c = await b.lead();
  await rispondi(c, 'quanti');
  assert.equal(statoDi(b, c).g.risposte.quanti, 350);
  assert.equal((await c.chiama('/r/contatti', { contatti: 'no' })).verso, '/r/ecco-tornano');
  assert.equal(statoDi(b, c).g.risposte.quanti, null);
  assert.equal((await c.chiama('/r/quanti')).verso, '/r/ecco-tornano');
  assert.equal((await c.chiama('/r/quanti', { quanti: '20' })).verso, '/r/ecco-tornano');
  assert.equal(statoDi(b, c).g.risposte.quanti, null);
  assert.match((await c.chiama('/r/ecco-tornano')).testo, /href="\/r\/contatti">/); // indietro salta la 6b
  assert.match(testo((await c.chiama('/r/ecco-tornano')).testo), /Clienti che tornano Da guardare subito Ogni cliente che esce senza lasciarti un contatto/);
  // La 6b lasciata vuota va bene.
  assert.equal((await c.chiama('/r/contatti', { contatti: 'rubrica' })).verso, '/r/quanti');
  assert.equal((await c.chiama('/r/quanti', { quanti: '' })).verso, '/r/ecco-tornano');
  assert.match(testo((await c.chiama('/r/ecco-tornano')).testo), /Da approfondire Hai già i contatti dei tuoi clienti/);
});

test('C6 i dati: senza consenso non si salva niente di personale; col consenso sì, una volta sola; il campo trappola e il tempo minimo fermano i robot', async (t) => {
  const b = await banco(t);
  const c = await b.lead();
  await rispondi(c);
  assert.equal((await c.chiama('/r/risultato')).verso, '/r/dati');
  const pagina = (await c.chiama('/r/dati')).testo;
  assert.match(pagina, /id="sito_web"/);
  assert.match(pagina, /name="consenso"/);
  // Troppo presto (meno di 15 s dall'inizio): niente, e lo dice.
  const presto = await c.chiama('/r/dati', { nome: 'Carla Prova', negozio: 'Negozio Esempio Tre', citta: 'Napoli', telefono: '3331234567', email: 'carla@esempio.test', consenso: '1' });
  assert.equal(presto.codice, 429);
  assert.match(presto.testo, /Troppo veloce/);
  assert.equal(statoDi(b, c).g.consensoMs, null);
  b.avanti(TEMPO_MINIMO_DATI_MS + 1000);
  // Campo trappola pieno: respinto.
  const trappola = await c.chiama('/r/dati', { nome: 'Carla Prova', negozio: 'Negozio', citta: 'Napoli', telefono: '3331234567', email: 'carla@esempio.test', consenso: '1', sito_web: 'http://spam.example' });
  assert.equal(trappola.codice, 400);
  assert.equal(statoDi(b, c).g.consensoMs, null);
  assert.equal(b.crm.richieste.length, 0);
  // Senza consenso, e con errori: si rimostra il modulo con quello che c'era, e non parte niente.
  const senza = await respinto(c, '/r/dati', { nome: 'Carla Prova', negozio: 'Negozio Esempio Tre', citta: 'Napoli', telefono: '3331234567' });
  assert.match(senza.testo, /id="consenso-err"/);
  assert.match(senza.testo, /value="Carla Prova"/);
  assert.equal(statoDi(b, c).g.nome, null);
  assert.equal(statoDi(b, c).g.telefono, null);
  assert.equal(b.crm.richieste.length, 0);
  const storto = await respinto(c, '/r/dati', { nome: '', negozio: 'N', citta: 'Napoli', telefono: '12', email: 'non-una-email', consenso: '1' });
  assert.match(storto.testo, /id="nome-err"/);
  assert.match(storto.testo, /id="telefono-err"/);
  assert.match(storto.testo, /id="email-err"/);
  assert.match(testo(storto.testo), /Scrivi la tua email, per esempio nome@negozio\.it\./);
  assert.match(storto.testo, /name="email"[^>]*type="email"|type="email"[^>]*name="email"|type="email" maxlength="120"/);
  assert.match(storto.testo, /autocomplete="email"/);
  for (const cattiva of ['a@b', 'a b@c.it', 'a@c..it', 'a@c.it, b@d.it']) { // (le altre forme storte sono in regole.test.ts: qui il tetto dei moduli è 10 all'ora)
    const r = await respinto(c, '/r/dati', { nome: 'Carla Prova', negozio: 'N', citta: 'Napoli', telefono: '3331234567', email: cattiva, consenso: '1' });
    assert.match(r.testo, /id="email-err"/, cattiva);
  }
  assert.equal(b.crm.richieste.length, 0);
  // Col consenso: si salva (nel cookie), parte l'invio, il risultato si vede.
  const ok = await c.chiama('/r/dati', { nome: 'Carla Prova', negozio: 'Negozio Esempio Tre', citta: 'Napoli', telefono: '333 123 4567', email: 'Carla.Prova@Esempio.test', consenso: '1' });
  assert.equal(ok.codice, 303);
  assert.equal(ok.verso, '/r/risultato');
  const g = statoDi(b, c).g;
  assert.deepEqual({ nome: g.nome, negozio: g.negozio, citta: g.citta, telefono: g.telefono, consensoMs: g.consensoMs, inviata: g.inviata },
    { nome: 'Carla Prova', negozio: 'Negozio Esempio Tre', citta: 'Napoli', telefono: '3331234567', consensoMs: b.orologio.adesso.epochMilliseconds, inviata: true });
  assert.equal(g.email, 'carla.prova@esempio.test'); // in minuscolo
  assert.equal(b.crm.richieste.length, 1);
  // Una seconda volta non rimanda e non riscrive: si va al risultato.
  const ancora = await c.chiama('/r/dati', { nome: 'Altro Nome', negozio: 'Altro', citta: 'Roma', telefono: '3339999999', email: 'altro@esempio.test', consenso: '1' });
  assert.equal(ancora.verso, '/r/risultato');
  assert.equal(statoDi(b, c).g.nome, 'Carla Prova');
  assert.equal(b.crm.richieste.length, 1);
  assert.equal((await c.chiama('/r/dati')).verso, '/r/risultato');
  assert.match(testo((await c.chiama('/r/risultato')).testo), /La radiografia di Negozio Esempio Tre/);
});

test('i dati partono verso il CRM prima di rispondere: contratto, una volta sola; se il CRM è giù il lead va avanti e si ritenta a ogni visita del risultato e alla prenotazione', async (t) => {
  const b = await banco(t);
  b.crm.rispondi(500, 500, 200); // il primo invio fallisce due volte (2 tentativi), poi il CRM torna
  const c = await b.lead({ i_utm_source: 'meta', i_utm_campaign: 'dicembre-donna', i_cid: 'abc123XYZ' });
  await rispondi(c);
  const ok = await lasciaDati(b, c);
  assert.equal(ok.verso, '/r/risultato'); // non si blocca
  assert.equal(b.crm.richieste.length, 2); // due tentativi
  assert.equal(statoDi(b, c).g.inviata, false);
  const p = b.crm.richieste[0]?.corpo ?? {};
  assert.equal(p['evento'], 'radiografia_completata');
  assert.match(String(p['radiografia_id']), /^[0-9a-f-]{36}$/);
  assert.equal(p['phone'], '+393331234567');
  assert.equal(p['email'], 'carla.prova@esempio.test');
  assert.equal(p['first_name'], 'Carla');
  assert.equal(p['last_name'], 'Prova');
  assert.equal(p['negozio'], 'Negozio Esempio Tre');
  assert.equal(p['consenso'], true);
  assert.equal(p['utm_source'], 'meta');
  assert.equal(p['utm_campaign'], 'dicembre-donna');
  assert.equal(p['contact_id'], 'abc123XYZ');
  assert.equal(Object.hasOwn(p, 'link_radiografia'), false);
  assert.equal(p['incasso_mensile_calcolato'], 11_700);
  assert.equal(b.crm.richieste[0]?.intestazioni['content-type'], 'application/json');
  // Alla visita del risultato si ritenta (un solo tentativo): va a buon fine e il cookie lo ricorda.
  const r = await c.chiama('/r/risultato');
  assert.equal(r.codice, 200);
  assert.equal(b.crm.richieste.length, 3);
  assert.equal(statoDi(b, c).g.inviata, true);
  // Da qui non riparte più, né dal risultato né dalla prenotazione.
  await c.chiama('/r/risultato');
  await c.chiama('/r/prenota');
  assert.equal(b.crm.richieste.length, 3);
  assert.equal(b.crm.richieste[2]?.corpo['radiografia_id'], p['radiografia_id']); // lo stesso id: il CRM non fa doppioni
});

test('prenotazione: /r/prenota ritenta l’invio al CRM prima di mostrare gli orari; un CRM che rifiuta (4xx) non si ripete e non blocca il lead; senza CRM niente parte', async (t) => {
  const b = await banco(t, undefined, { crmOpzioni: { pausaMs: 1 } });
  b.crm.rispondi(400);
  const c = await b.lead();
  await rispondi(c);
  await lasciaDati(b, c);
  assert.equal(b.crm.richieste.length, 1); // un 4xx non si ripete
  assert.equal(statoDi(b, c).g.inviata, false);
  b.crm.rispondi(200);
  const p = await c.chiama('/r/prenota');
  assert.equal(p.codice, 200);
  assert.equal(b.crm.richieste.length, 1);
  assert.equal(statoDi(b, c).g.inviata, true);

  const senza = await banco(t, undefined, { crm: false });
  const d = await senza.lead();
  await rispondi(d);
  const ok = await lasciaDati(senza, d);
  assert.equal(ok.verso, '/r/risultato');
  assert.equal(senza.crm.richieste.length, 0);
  assert.equal((await d.chiama('/r/risultato')).codice, 200);
});

/** Il lead che ha finito il percorso e arriva alla prenotazione, con le chiamate a GoHighLevel già azzerate. */
async function allaPrenotazione(t: Parameters<typeof banco>[0], o: Parameters<typeof banco>[2] = {}) {
  const b = await banco(t, undefined, o);
  const c = await b.lead();
  await rispondi(c);
  await lasciaDati(b, c);
  return { b, c };
}
const ORARIO = '2026-12-09T10:00';
const TITOLO = /^Call 1 · Radiografia · Negozio Esempio Tre · rif [0-9a-f]{8}$/;

test('/r/prenota: gli orari veri del calendario, giorno per giorno, senza iframe; GoHighLevel letto con il token, e la CSP senza frame-src', async (t) => {
  const { b, c } = await allaPrenotazione(t);
  const p = await c.chiama('/r/prenota');
  assert.equal(p.codice, 200);
  assert.match(p.testo, /<h1>Prenota la call<\/h1>/);
  assert.match(testo(p.testo), /45 minuti, gratuita\. Orari di Roma\./);
  assert.doesNotMatch(p.testo, /<iframe|form_embed|widget\/booking/);
  assert.equal((p.testo.match(/name="orario"/g) ?? []).length, 12); // tre giorni, quattro orari: quelli che dice GoHighLevel
  assert.match(p.testo, /value="2026-12-09T10:00"/);
  assert.match(p.testo, /value="2026-12-11T15:00"/);
  assert.match(testo(p.testo), /mer 9 dicembre/);
  const lettura = b.ghl.richieste.find((r) => r.via.endsWith('/free-slots'));
  assert.ok(lettura, 'gli orari si leggono da GoHighLevel a ogni caricamento');
  assert.equal(lettura.autorizzazione, 'Bearer token-di-prova-0123456789abcdef');
  assert.equal(lettura.query.get('timezone'), 'Europe/Rome');
  assert.equal(b.ghl.quanti('GET', /free-slots/), 1);
  await c.chiama('/r/prenota');
  assert.equal(b.ghl.quanti('GET', /free-slots/), 2); // niente memoria: gli orari sono sempre quelli di adesso
  const csp = p.risposta.headers.get('content-security-policy') ?? '';
  assert.doesNotMatch(csp, /frame-src/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /default-src 'none'/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  // Senza calendario configurato (nessun token): i tasti non ci sono nel risultato, e la pagina lo dice.
  const s = await banco(t, undefined, { ghl: false });
  const d = await s.lead();
  await rispondi(d);
  await lasciaDati(s, d);
  const r = await d.chiama('/r/risultato');
  assert.doesNotMatch(r.testo, /prenota-btn/);
  const np = await d.chiama('/r/prenota');
  assert.equal(np.codice, 200);
  assert.match(testo(np.testo), /La prenotazione non è ancora attiva/);
  assert.doesNotMatch(np.testo, /name="orario"/);
  assert.equal(s.ghl.richieste.length, 0);
});

test('prenotare: contatto (upsert con telefono E.164 ed email), appuntamento confermato da 45 minuti con la conferma al lead, il cookie lo ricorda, poi il ringraziamento con l’orario certo', async (t) => {
  const { b, c } = await allaPrenotazione(t);
  b.ghl.pulisci();
  const r = await c.chiama('/r/prenota', { orario: ORARIO });
  assert.equal(r.codice, 303);
  assert.equal(r.verso, '/grazie');
  const upsert = b.ghl.richieste.find((x) => x.via === '/contacts/upsert');
  assert.deepEqual([upsert?.corpo['firstName'], upsert?.corpo['lastName'], upsert?.corpo['phone'], upsert?.corpo['email'], upsert?.corpo['locationId']], ['Carla', 'Prova', '+393331234567', 'carla.prova@esempio.test', 'locProva01']);
  assert.equal(b.ghl.appuntamenti.length, 1);
  const e = b.ghl.appuntamenti[0];
  assert.match(e?.titolo ?? '', TITOLO);
  assert.equal(e?.stato, 'confirmed');
  assert.equal(e?.corpo['toNotify'], true);
  assert.equal(e?.corpo['calendarId'], 'calProva01');
  assert.equal(e?.corpo['startTime'], '2026-12-09T10:00:00+01:00');
  assert.equal(e?.corpo['endTime'], '2026-12-09T10:45:00+01:00'); // 45 minuti
  assert.equal(e?.contatto, b.ghl.richieste.find((x) => x.via === '/contacts/upsert') ? [...b.ghl.contatti.keys()][0] : '');
  const g = statoDi(b, c).g;
  assert.deepEqual(g.prenotazione, { inizio: ORARIO, eventoId: e?.id, contattoId: e?.contatto });
  // Il ringraziamento sa l'orario con certezza (dal cookie), anche se l'indirizzo dice altro; il file .ics e «Cambia orario» ci sono.
  const gr = await c.chiama('/grazie?inizio=2030-01-01T10:00:00%2B01:00');
  assert.match(testo(gr.testo), /Call prenotata mer 9 dicembre, 10:00/);
  assert.match(testo(gr.testo), /10:00–10:45 45 minuti Gratuita Ora di Roma/);
  assert.match(gr.testo, /href="\/grazie\.ics\?inizio=2026-12-09T09%3A00%3A00Z"/);
  assert.match(gr.testo, /href="\/r\/prenota">.*Cambia orario/s);
  assert.match(testo(gr.testo), /Ti arriva la conferma/);
  // Lo stesso modulo inviato due volte: una sola prenotazione, nessuna chiamata in più.
  b.ghl.pulisci();
  const doppio = await c.chiama('/r/prenota', { orario: ORARIO });
  assert.equal(doppio.verso, '/grazie');
  assert.equal(b.ghl.richieste.length, 0);
  assert.equal(b.ghl.appuntamenti.length, 1);
  // La pagina degli orari dice quale è il suo e ha «Cambia orario».
  const lista = await c.chiama('/r/prenota');
  assert.match(testo(lista.testo), /Hai prenotato mer 9 dicembre, 10:00/);
  assert.match(lista.testo, /value="2026-12-09T10:00" checked/);
  assert.match(lista.testo, /value="2026-12-09T10:00" checked/);
});

test('cambiare orario sposta lo stesso appuntamento, non ne crea un altro; il vecchio orario torna libero', async (t) => {
  const { b, c } = await allaPrenotazione(t);
  await c.chiama('/r/prenota', { orario: ORARIO });
  const id = b.ghl.appuntamenti[0]?.id;
  b.ghl.pulisci();
  const r = await c.chiama('/r/prenota', { orario: '2026-12-10T11:00' });
  assert.equal(r.verso, '/grazie');
  assert.equal(b.ghl.appuntamenti.length, 1);
  assert.equal(b.ghl.appuntamenti[0]?.id, id);
  assert.equal(b.ghl.appuntamenti[0]?.inizio, '2026-12-10T11:00');
  assert.equal(b.ghl.quanti('PUT', /\/calendars\/events\/appointments\//), 1);
  assert.equal(b.ghl.quanti('POST', /\/calendars\/events\/appointments$/), 0);
  assert.equal(statoDi(b, c).g.prenotazione?.inizio, '2026-12-10T11:00');
  assert.equal(statoDi(b, c).g.prenotazione?.eventoId, id);
  assert.match(testo((await c.chiama('/grazie')).testo), /Call prenotata gio 10 dicembre, 11:00/);
  assert.match((await c.chiama('/r/prenota')).testo, /value="2026-12-09T10:00"><span/); // quello di prima è di nuovo libero (e non più il suo)
});

test('se l’orario è appena stato preso da un altro: 409, la lista aggiornata e «Questo orario è appena stato preso»; nessun appuntamento', async (t) => {
  const { b, c } = await allaPrenotazione(t);
  b.ghl.prendi(ORARIO); // qualcuno l'ha preso mentre il lead guardava
  const r = await c.chiama('/r/prenota', { orario: ORARIO });
  assert.equal(r.codice, 409);
  assert.match(testo(r.testo), /Questo orario è appena stato preso/);
  assert.doesNotMatch(r.testo, /value="2026-12-09T10:00"/);
  assert.match(r.testo, /value="2026-12-09T11:00"/);
  assert.equal(b.ghl.appuntamenti.length, 0);
  assert.equal(statoDi(b, c).g.prenotazione, null);
  // La gara vera: GoHighLevel li dava liberi, ma al momento di scrivere risponde che non lo sono più (400).
  b.ghl.guasto(/POST \/calendars\/events\/appointments$/, 400);
  const gara = await c.chiama('/r/prenota', { orario: '2026-12-09T12:00' });
  assert.equal(gara.codice, 409);
  assert.match(testo(gara.testo), /Questo orario è appena stato preso/);
  assert.equal(b.ghl.appuntamenti.length, 0);
});

test('orario che manca o storto: si torna alla lista con «Manca l’orario»; niente chiamate di scrittura', async (t) => {
  const { b, c } = await allaPrenotazione(t);
  b.ghl.pulisci();
  for (const orario of ['', 'domani', '2026-12-09 10:00', '2026-02-30T10:00', '2026-12-07T10:00', '2027-06-01T10:00', '2026-12-09T10:00:00+01:00']) {
    const r = await c.chiama('/r/prenota', orario === '' ? {} : { orario });
    assert.equal(r.codice, 303, orario);
    assert.equal(r.verso, '/r/prenota', orario);
  }
  assert.match(testo((await c.chiama('/r/prenota')).testo), /Manca l’orario/);
  assert.doesNotMatch(testo((await c.chiama('/r/prenota')).testo), /Manca l’orario/); // si legge una volta sola
  assert.equal(b.ghl.quanti('POST', /./), 0);
});

test('GoHighLevel non risponde (500, scadenza, rete, 401, 429): «Non riesco a leggere il calendario», nessun orario inventato, tasto Riprova, e poi si riprende', async (t) => {
  const { b, c } = await allaPrenotazione(t);
  const avvisi = t.mock.method(console, 'warn', () => {});
  for (const guasto of [500, 0, 401]) {
    b.ghl.guasto(/GET \/calendars\//, guasto);
    const p = await c.chiama('/r/prenota');
    assert.equal(p.codice, 503, String(guasto));
    assert.match(testo(p.testo), /Non riesco a leggere il calendario/);
    assert.match(p.testo, /class="av-btn riprova" href="\/r\/prenota"/);
    assert.doesNotMatch(p.testo, /name="orario"/);
    assert.equal(p.risposta.headers.get('retry-after'), '5');
  }
  b.ghl.ritardo(2000); // più della scadenza del cliente (500 ms nelle prove)
  assert.equal((await c.chiama('/r/prenota')).codice, 503);
  b.ghl.ritardo(0);
  b.ghl.guasto(/GET \/calendars\//, 429);
  assert.match(testo((await c.chiama('/r/prenota')).testo), /Troppe richieste al calendario/);
  assert.equal((await c.chiama('/r/prenota')).codice, 200); // tornato tutto a posto
  // Il registro dice il perché, mai il token, mai dati del lead.
  const registro = avvisi.mock.calls.map((x) => x.arguments.join(' ')).join('\n');
  assert.match(registro, /GoHighLevel, orari liberi: /);
  assert.match(registro, /rifiuta il token \(401\)/);
  assert.doesNotMatch(registro, /token-di-prova|carla|333 ?123|esempio\.test|Negozio Esempio/i);
});

test('la prenotazione non passa (contatto, scrittura, 5xx): il lead lo sa, le sue risposte restano, nessun doppione; se la scrittura è riuscita ma la risposta si è persa, l’appuntamento si adotta', async (t) => {
  const { b, c } = await allaPrenotazione(t);
  const avvisi = t.mock.method(console, 'warn', () => {});
  b.ghl.guasto(/POST \/contacts\/upsert/, 500);
  const uno = await c.chiama('/r/prenota', { orario: ORARIO });
  assert.equal(uno.codice, 200);
  assert.match(testo(uno.testo), /La prenotazione non è passata/);
  assert.match(uno.testo, /value="2026-12-09T10:00"/); // gli orari veri sono ancora lì
  assert.equal(b.ghl.appuntamenti.length, 0);
  // La scrittura cade (connessione interrotta, nulla è nato): non si ripete alla cieca, si ricontrolla e si dice che non è andata.
  b.ghl.guasto(/POST \/calendars\/events\/appointments$/, 0);
  const due = await c.chiama('/r/prenota', { orario: ORARIO });
  assert.match(testo(due.testo), /La prenotazione non è passata/);
  assert.equal(b.ghl.appuntamenti.length, 0);
  assert.equal(b.ghl.quanti('POST', /\/calendars\/events\/appointments$/), 1); // un solo tentativo di scrittura
  assert.equal(statoDi(b, c).g.prenotazione, null);
  // La scrittura riesce ma la risposta si perde: l'appuntamento c'è, e l'app lo trova e lo adotta (nessun doppione).
  b.ghl.perdiRisposta();
  const tre = await c.chiama('/r/prenota', { orario: ORARIO });
  assert.equal(tre.codice, 303);
  assert.equal(tre.verso, '/grazie');
  assert.equal(b.ghl.appuntamenti.length, 1);
  assert.equal(statoDi(b, c).g.prenotazione?.eventoId, b.ghl.appuntamenti[0]?.id);
  // Il cookie perso (un altro browser, stesso lead): il doppio invio trova l'appuntamento fra quelli del contatto e non ne scrive un altro.
  const registro = avvisi.mock.calls.map((x) => x.arguments.join(' ')).join('\n');
  assert.doesNotMatch(registro, /token-di-prova|carla|333 ?123|esempio\.test/i);
});

test('cookie perso o doppio invio da un altro browser: l’appuntamento già nato (stesso contatto, stessa radiografia) si adotta e non se ne scrive un altro', async (t) => {
  const { b, c } = await allaPrenotazione(t);
  const prima = c.cookie(); // il cookie di prima della prenotazione
  await c.chiama('/r/prenota', { orario: ORARIO });
  assert.equal(b.ghl.appuntamenti.length, 1);
  const altro = b.cliente();
  altro.metti(prima);
  b.ghl.pulisci();
  const r = await altro.chiama('/r/prenota', { orario: ORARIO });
  assert.equal(r.verso, '/grazie');
  assert.equal(b.ghl.appuntamenti.length, 1);
  assert.equal(b.ghl.quanti('POST', /\/calendars\/events\/appointments$/), 0);
  assert.equal(statoDi(b, altro).g.prenotazione?.inizio, ORARIO);
  // E se invece sceglie un altro orario, si sposta lo stesso appuntamento.
  const sposta = await altro.chiama('/r/prenota', { orario: '2026-12-09T11:00' });
  assert.equal(sposta.verso, '/grazie');
  assert.equal(b.ghl.appuntamenti.length, 1);
  assert.equal(b.ghl.appuntamenti[0]?.inizio, '2026-12-09T11:00');
});

test('prima della radiografia non si prenota: dati mancanti rimandano alla domanda giusta; il modulo ha bisogno del cookie', async (t) => {
  const b = await banco(t);
  const c = await b.lead();
  const r = await c.chiama('/r/prenota');
  assert.equal(r.codice, 303);
  assert.notEqual(r.verso, '/r/prenota');
  assert.equal((await c.chiama('/r/prenota', { orario: ORARIO })).codice, 303);
  assert.equal(b.ghl.richieste.length, 0);
  const senza = await b.cliente().chiama('/r/prenota', { orario: ORARIO });
  assert.equal(senza.verso, '/r/nuova');
  assert.equal(b.ghl.appuntamenti.length, 0);
});

test('/grazie: senza orario la versione semplice (anche senza cookie); con ?inizio= valido giorno, ora e file .ics; orari storti o fuori misura si ignorano', async (t) => {
  const b = await banco(t);
  const anonimo = b.cliente();
  const senza = await anonimo.chiama('/grazie');
  assert.equal(senza.codice, 200);
  assert.match(testo(senza.testo), /Call prenotata Controlla la conferma: ti arriva da noi con giorno e ora\./);
  assert.doesNotMatch(senza.testo, /grazie\.ics|Aggiungi al calendario|foglietto|Rivedi la tua radiografia/);
  assert.match(testo(senza.testo), /45 minuti Gratuita Ora di Roma/);
  // Con l'orario (22/12/2026 11:00 a Roma = 10:00 UTC).
  for (const inizio of ['2026-12-22T11:00:00+01:00', '2026-12-22T10:00:00Z', '2026-12-22T11:00+01:00']) {
    const con = await anonimo.chiama(`/grazie?inizio=${encodeURIComponent(inizio)}`);
    assert.equal(con.codice, 200, inizio);
    assert.match(testo(con.testo), /Call prenotata mar 22 dicembre, 11:00/, inizio);
    assert.match(testo(con.testo), /11:00–11:45 45 minuti Gratuita Ora di Roma/, inizio);
    assert.match(con.testo, /href="\/grazie\.ics\?inizio=2026-12-22T10%3A00%3A00Z" download="call-abbigliamento-vincente\.ics"/, inizio);
  }
  const ics = await anonimo.chiama(`/grazie.ics?inizio=${encodeURIComponent('2026-12-22T11:00:00+01:00')}`);
  assert.equal(ics.codice, 200);
  assert.match(ics.risposta.headers.get('content-type') ?? '', /^text\/calendar; charset=utf-8/);
  assert.match(ics.risposta.headers.get('content-disposition') ?? '', /^attachment; filename="call-abbigliamento-vincente\.ics"$/);
  assert.equal(ics.risposta.headers.get('cache-control'), 'no-store');
  assert.match(ics.testo, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  assert.match(ics.testo, /\r\nDTSTART:20261222T100000Z\r\nDTEND:20261222T104500Z\r\n/);
  assert.match(ics.testo, /\r\nSUMMARY:Call con Abbigliamento Vincente: la tua radiografia\r\n/);
  assert.match(ics.testo, /\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n$/);
  assert.ok(ics.testo.split('\r\n').every((riga) => Buffer.byteLength(riga) <= 75), 'righe oltre 75 byte');
  assert.doesNotMatch(ics.testo, /http|@(?!radiografia\.abbigliamentovincente\.com)/);
  // Storti: pagina senza orario, file mai (303 a /grazie).
  for (const storto of ['domani', '2026-12-22', '2026-12-22T11:00:00', '2026-02-30T11:00:00Z', '2026-12-22T25:00:00Z', '2020-01-01T10:00:00Z', '2030-01-01T10:00:00Z', '2026-12-22T10:00:00Z<script>', 'x'.repeat(100)]) {
    const p = await anonimo.chiama(`/grazie?inizio=${encodeURIComponent(storto)}`);
    assert.equal(p.codice, 200, storto);
    assert.match(testo(p.testo), /Controlla la conferma/, storto);
    assert.doesNotMatch(p.testo, /grazie\.ics/, storto);
    const f = await anonimo.chiama(`/grazie.ics?inizio=${encodeURIComponent(storto)}`);
    assert.equal(f.codice, 303, storto);
    assert.equal(f.verso, '/grazie', storto);
  }
  // Con il cookie di chi ha finito: il tasto per rivedere la radiografia e l'area di partenza.
  const c = await b.lead();
  await rispondi(c);
  await lasciaDati(b, c);
  const mio = await c.chiama('/grazie');
  assert.match(mio.testo, /href="\/r\/risultato"[^>]*>[^<]*<svg[\s\S]*?Rivedi la tua radiografia/);
  assert.match(testo(mio.testo), /Partiamo da Magazzino/);
});

test('l’ingresso: utm, cid e dati precompilati dall’indirizzo passano dai campi nascosti di «Inizia» al cookie; tutto pulito e accorciato', async (t) => {
  const b = await banco(t);
  const c = b.cliente();
  const apertura = await c.chiama(`/?utm_source=meta&utm_campaign=${'c'.repeat(300)}&cid=abc123XYZ&nome=${encodeURIComponent('Carla\u0000 <b>Prova</b>')}&negozio=Boutique&citta=Napoli&utm_medium=x`);
  assert.equal(apertura.codice, 200);
  assert.equal(apertura.setCookie, null); // la radiografia nasce con «Inizia»
  const campi = new URLSearchParams();
  for (const m of apertura.testo.matchAll(/<input type="hidden" name="(i_[a-z_]+)" value="([^"]*)">/g)) campi.set(m[1] ?? '', (m[2] ?? '').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'));
  assert.deepEqual([...campi.keys()].toSorted(), ['i_cid', 'i_citta', 'i_negozio', 'i_nome', 'i_utm_campaign', 'i_utm_source']);
  assert.equal((await c.chiama('/r/nuova', campi)).verso, '/r/tipo');
  const g = statoDi(b, c).g;
  assert.equal(g.campagna?.fonte, 'meta');
  assert.equal(g.campagna?.nome?.length, 100);
  assert.equal(g.ghlContatto, 'abc123XYZ');
  // I dati precompilati si vedono nel modulo dei dati (e si possono cambiare).
  await rispondi(c);
  const dati = (await c.chiama('/r/dati')).testo;
  assert.match(dati, /name="negozio"[^>]*value="Boutique"/);
  assert.match(dati, /name="citta"[^>]*value="Napoli"/);
  assert.match(dati, /name="nome"[^>]*value="Carla &lt;b&gt;Prova&lt;\/b&gt;"/);
  // cid storto (spazi, simboli, troppo lungo) si butta.
  for (const cid of ['a b', 'a;b', '../x', 'z'.repeat(65)]) {
    const a = await b.cliente().chiama(`/?cid=${encodeURIComponent(cid)}`);
    assert.doesNotMatch(a.testo, /name="i_cid"/, cid);
  }
  assert.match((await b.cliente().chiama(`/r/nuova?cid=${'z'.repeat(64)}`)).testo, /name="i_cid"/);
});

test('cookie: firmato (toccato, firmato con un’altra chiave, scaduto o troppo grande non vale), HttpOnly, SameSite=Lax, 30 giorni; online __Host- e Secure', async (t) => {
  const b = await banco(t);
  const c = await b.lead();
  const prima = await c.chiama('/r/tipo');
  const intestazione = prima.setCookie ?? '';
  assert.match(intestazione, /^rx=1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}; Max-Age=2592000; Path=\/; HttpOnly; SameSite=Lax$/);
  assert.doesNotMatch(intestazione, /Secure|__Host-/); // sul Mac, su http
  assert.ok(Buffer.byteLength(intestazione) < 3500);
  const valida = c.cookie();
  // Toccato: un carattere cambiato nel corpo → la firma non torna.
  const [v, corpo = '', firma = ''] = valida.slice(3).split('.');
  const mutato = `rx=${v}.${corpo.slice(0, -2)}${corpo.endsWith('A') ? 'B' : 'A'}${corpo.slice(-1)}.${firma}`;
  const x = b.cliente();
  x.metti(mutato);
  assert.equal((await x.chiama('/r/tipo')).verso, '/r/nuova');
  // Firma sbagliata, senza firma, formato strano, vuoto.
  for (const cattivo of [`rx=${v}.${corpo}.${'A'.repeat(43)}`, `rx=${v}.${corpo}.`, `rx=${v}.${corpo}`, 'rx=', 'rx=1.x.y', `rx=2.${corpo}.${firma}`, `rx=${v}.${corpo}.${firma}.extra`]) {
    const y = b.cliente();
    y.metti(cattivo);
    assert.equal((await y.chiama('/r/tipo')).verso, '/r/nuova', cattivo.slice(0, 40));
  }
  // Firmato con un'altra chiave: non vale.
  const altra = await banco(t, undefined, { chiave: Buffer.alloc(32, 7) });
  const z = b.cliente();
  z.metti(altra.cookiePer().name + '=' + altra.cookiePer().value);
  assert.equal((await z.chiama('/r/tipo')).verso, '/r/nuova');
  // Scaduto: 31 giorni dopo non vale più.
  const lui = b.cliente();
  lui.metti(valida);
  assert.equal((await lui.chiama('/r/tipo')).codice, 200);
  b.avanti(31 * 86_400_000);
  assert.equal((await lui.chiama('/r/tipo')).verso, '/r/nuova');
  // Una scrittura rinnova i 30 giorni.
  const r = b.cliente();
  const fresca = await b.lead();
  b.avanti(20 * 86_400_000);
  await fresca.chiama('/r/tipo'); // riscrive il cookie
  b.avanti(20 * 86_400_000);
  r.metti(fresca.cookie());
  assert.equal((await r.chiama('/r/tipo')).codice, 200);
  // Dimensione: con i dati più lunghi e tutti i campi pieni resta sotto i 3,5 KB.
  const lungo = await banco(t);
  const grande = await lungo.lead({ i_utm_source: 's'.repeat(200), i_utm_campaign: 'c'.repeat(200), i_cid: 'a'.repeat(64), i_nome: 'n'.repeat(200), i_negozio: 'o'.repeat(200), i_citta: 'z'.repeat(200) });
  await rispondi(grande, 'margine', { tipo: [['tipo', 'altro'], ['tipoAltro', 'x'.repeat(60)]], canali: [['canali', 'passaggio'], ['canali', 'passaparola'], ['canali', 'social'], ['canali', 'inserzioni'], ['canali', 'google']] });
  const dopo = await lasciaDati(lungo, grande, { nome: 'N'.repeat(80), negozio: 'O'.repeat(80), citta: 'Z'.repeat(60) });
  assert.equal(dopo.codice, 303);
  assert.ok(Buffer.byteLength(dopo.setCookie ?? '') < 3500, `cookie da ${Buffer.byteLength(dopo.setCookie ?? '')} byte`);
  // Il cookie non porta niente in chiaro che sia un dato personale (è solo firmato, non cifrato: la privacy sta nel non metterlo nell'indirizzo).
  assert.doesNotMatch((await grande.chiama('/r/risultato')).risposta.url, /Carla|3331234567/);
});

test('online il cookie è __Host-rx, Secure, HttpOnly, SameSite=Lax, Path=/ e senza Domain; HSTS; l’indirizzo si ricava dalla richiesta (solo se ha forma di nome)', async (t) => {
  const b = await banco(t, undefined, { sito: { ambiente: 'produzione', fissi: false, ip: 'vercel', prova: false } });
  const chiama = (via: string, o: RequestInit = {}) => new Promise<{ codice: number; intestazioni: Record<string, string | string[] | undefined>; testo: string }>((ok, no) => {
    const url = new URL(b.base + via);
    const r = request({ host: url.hostname, port: url.port, path: url.pathname + url.search, method: o.method ?? 'GET', headers: { host: 'radiografia.example.com', ...(o.method === 'POST' ? { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' } : {}), ...((o.headers ?? {}) as Record<string, string>) } }, (res) => {
      let t2 = '';
      res.on('data', (p: Buffer) => { t2 += p.toString(); });
      res.on('end', () => { ok({ codice: res.statusCode ?? 0, intestazioni: res.headers, testo: t2 }); });
    });
    r.on('error', no);
    r.end(typeof o.body === 'string' ? o.body : undefined);
  });
  const nuova = await chiama('/r/nuova', { method: 'POST', body: '' });
  assert.equal(nuova.codice, 303);
  const cookie = String(nuova.intestazioni['set-cookie']);
  assert.match(cookie, /^__Host-rx=1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}; Max-Age=2592000; Path=\/; HttpOnly; SameSite=Lax; Secure$/);
  assert.doesNotMatch(cookie, /Domain/);
  assert.equal(nuova.intestazioni['strict-transport-security'], 'max-age=63072000; includeSubDomains');
  // Con il cookie giusto si entra; senza, si riparte.
  const tipo = await chiama('/r/tipo', { headers: { cookie: cookie.split(';')[0] ?? '' } });
  assert.equal(tipo.codice, 200);
  assert.equal((await chiama('/r/tipo')).codice, 303);
  // L'indirizzo del sito si ricava dalla richiesta: un nome vero (anche inoltrato da Vercel) passa, uno che non ha forma di nome no.
  const con = (intestazioni: Record<string, string>) => new Promise<number>((ok, no) => {
    const url = new URL(b.base);
    request({ host: url.hostname, port: url.port, path: '/', headers: intestazioni }, (res) => { res.resume(); ok(res.statusCode ?? 0); }).on('error', no).end();
  });
  assert.equal(await con({ host: 'altro.example.com' }), 200);
  assert.equal(await con({ host: 'interno.local', 'x-forwarded-host': 'radiografia.example.com' }), 200);
  for (const storto of ['altro_nome.example.com', 'a b.example.com', 'esempio.com/x', 'ex$ample.com']) assert.equal(await con({ host: storto }), 421, storto);
  assert.equal(await con({ host: 'x.test', 'x-forwarded-host': 'evil host.test' }), 421);
});

test('ingressi storti: limiti, formati, HTML mostrato come testo, origine e Host', async (t) => {
  const b = await banco(t);
  const c = await b.lead();
  const nome = '<script>alert(1)</script> "Ciao"';
  await rispondi(c, 'tipo', { tipo: [['tipo', 'altro'], ['tipoAltro', nome]] });
  const pagina = (await c.chiama('/r/tipo')).testo;
  assert.doesNotMatch(pagina, /<script>alert/);
  assert.match(pagina, /&lt;script&gt;/);
  // Origine: un modulo che arriva da un altro sito non salva niente.
  const fuori = await c.chiama('/r/punti', { punti: 'uno' }, { 'sec-fetch-site': 'cross-site' });
  assert.equal(fuori.codice, 403);
  const senzaOrigine = await fetch(`${b.base}/r/punti`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: c.cookie() }, body: 'punti=uno' });
  assert.equal(senzaOrigine.status, 403);
  assert.equal(statoDi(b, c).g.risposte.punti, null);
  // Tipo di contenuto sbagliato, corpo troppo grande, metodi che non esistono.
  const json = await fetch(`${b.base}/r/punti`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', cookie: c.cookie() }, body: '{"punti":"uno"}' });
  assert.equal(json.status, 415);
  const enorme = await fetch(`${b.base}/r/punti`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin', cookie: c.cookie() }, body: `punti=${'a'.repeat(20_000)}` });
  assert.equal(enorme.status, 413);
  assert.equal((await fetch(`${b.base}/r/tipo`, { method: 'DELETE' })).status, 405);
  // Pagine che non ci sono (la Regia, il webhook di GoHighLevel, il cron, i vecchi link con gettone): 404.
  for (const via of ['/regia', '/regia/r/x', '/ghl/radiografia', '/cron/coda', '/r/suy9h_sz-X_sHOkQp-jkGvRJ5la1Sv1w9DonkDDqr1c/tipo', '/r/nonesiste', '/qualcosa', '/r/tipo/altro', '/r/prenotata']) {
    assert.equal((await b.cliente().chiama(via)).codice, 404, via);
  }
  // Host sbagliato.
  const host = await new Promise<number>((ok, no) => {
    const url = new URL(b.base);
    request({ host: url.hostname, port: url.port, path: '/', headers: { host: 'altro.example.com' } }, (res) => { res.resume(); ok(res.statusCode ?? 0); }).on('error', no).end();
  });
  assert.equal(host, 421);
  // Sul Mac ascolta solo su 127.0.0.1.
  assert.equal(new URL(b.base).hostname, '127.0.0.1');
});

test('limiti di frequenza in memoria: una connessione che supera il tetto riceve «Troppe richieste»; i moduli sbagliati non contano', async (t) => {
  const b = await banco(t);
  for (let i = 0; i < LIMITI.nuovaIp.massimo; i++) assert.equal((await b.cliente().chiama('/r/nuova', {})).codice, 303, `inizio ${i + 1}`);
  const troppe = await b.cliente().chiama('/r/nuova', {});
  assert.equal(troppe.codice, 429);
  assert.match(testo(troppe.testo), /Troppe richieste/);
  assert.equal(troppe.risposta.headers.get('retry-after'), '3600');
  // I dati: il tetto per connessione (10 all'ora) conta solo i moduli arrivati fin lì (dopo trappola e tempo minimo).
  const d = await banco(t);
  const c = await d.lead();
  await rispondi(c);
  d.avanti(20_000);
  for (let i = 0; i < LIMITI.datiIp.massimo; i++) {
    const r = await c.chiama('/r/dati', { nome: '', negozio: '', citta: '', telefono: '' });
    assert.equal(r.codice, 303, `errore ${i + 1}`);
  }
  assert.equal((await c.chiama('/r/dati', { nome: 'Carla Prova', negozio: 'N', citta: 'Napoli', telefono: '3331234567', email: 'carla@esempio.test', consenso: '1' })).codice, 429);
  assert.equal(statoDi(d, c).g.consensoMs, null);
});

test('doppio tocco senza JavaScript: il server non salva un modulo arrivato meno di 400 ms dopo la sua pagina, e torna alla stessa pagina', async (t) => {
  const b = await banco(t, undefined, { frettaVera: true });
  const c = await b.lead();
  await c.chiama('/r/tipo'); // la pagina servita
  const subito = await c.chiama('/r/tipo', { tipo: 'donna' });
  assert.equal(subito.codice, 303);
  assert.equal(subito.verso, '/r/tipo'); // troppo presto: non salva
  assert.equal(statoDi(b, c).g.risposte.tipo, null);
  // Con js=1 (la pagina ha già fatto la sua attesa) passa subito: la tastiera non si blocca.
  const js = await c.chiama('/r/tipo', { tipo: 'donna', js: '1' });
  assert.equal(js.verso, '/r/punti');
  assert.equal(statoDi(b, c).g.risposte.tipo, 'donna');
  // Dopo 450 ms anche senza js=1.
  await c.chiama('/r/punti');
  await new Promise((ok) => { setTimeout(ok, 450); });
  assert.equal((await c.chiama('/r/punti', { punti: 'uno' })).verso, '/r/anni');
});

test('niente più stato sul server: due browser con lo stesso cookie vedono la stessa cosa, e il server non ricorda nessuno', async (t) => {
  const b = await banco(t);
  const c = await b.lead();
  await rispondi(c);
  await lasciaDati(b, c);
  const una = (await c.chiama('/r/risultato')).testo;
  const altra = b.cliente();
  altra.metti(c.cookie()); // un altro "browser" con lo stesso cookie: tutto lo stato è lì
  assert.equal((await altra.chiama('/r/risultato')).testo, una);
  // Un altro lead non vede niente di questo: ha il suo cookie.
  const estraneo = await b.lead();
  assert.equal((await estraneo.chiama('/r/risultato')).verso, '/r/tipo');
  assert.equal(Object.keys(ESEMPIO).length, 15);
});

test('il corpo dei moduli si legge sia dallo stream sia da req.body già letto da Vercel (testo, Buffer o oggetto), con lo stesso tetto di 10 KB', async (t) => {
  for (const come of ['stream', 'testo', 'buffer', 'oggetto'] as const) {
    const ascolta = gestore({ sito: sitoLocale(leggiContenuti()), chiave: Buffer.alloc(32, 7) });
    const server = createServer((req, res) => {
      if (come === 'stream' || req.method !== 'POST') return ascolta(req, res);
      const pezzi: Buffer[] = [];
      req.on('data', (p: Buffer) => pezzi.push(p));
      req.on('end', () => {
        const testoCorpo = Buffer.concat(pezzi).toString('utf8');
        Reflect.set(req, 'body', come === 'testo' ? testoCorpo : come === 'buffer' ? Buffer.from(testoCorpo) : Object.fromEntries(new URLSearchParams(testoCorpo)));
        ascolta(req, res);
      });
    });
    await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
    t.after(async () => { server.closeAllConnections(); await new Promise((ok) => { server.close(ok); }); });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const invia = (via: string, corpo: string, cookie = '') => fetch(base + via, {
      method: 'POST', redirect: 'manual', body: corpo, headers: { 'content-type': 'application/x-www-form-urlencoded', origin: base, ...(cookie === '' ? {} : { cookie }) },
    });
    const nuova = await invia('/r/nuova', '');
    assert.equal(nuova.status, 303, come);
    const cookie = (nuova.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const tipo = await invia('/r/tipo', 'tipo=donna', cookie);
    assert.equal(tipo.status, 303, come);
    assert.equal(tipo.headers.get('location'), '/r/punti', come); // il corpo è stato letto: la risposta è stata salvata e si va avanti
    const grande = await invia('/r/tipo', `tipo=donna&x=${'a'.repeat(11_000)}`, cookie);
    assert.equal(grande.status, 413, come);
  }
});
