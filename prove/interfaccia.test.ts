// Le pagine in un Chromium vero: il lead dal telefono a 390 px, la Regia a 390 e 1280 px, axe su ogni schermata. Dati inventati.
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, before, test, type TestContext } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { riga } from '../src/database.ts';
import { indirizzo, PASSI } from '../src/domande.ts';
import { perGettone, prenota } from '../src/radiografie.ts';
import { TEMPO_MINIMO_DATI_MS } from '../src/server.ts';
import { banco, rispondi } from './aiuti.ts';

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
let browser: Browser;

before(async () => {
  // Si usa il Chromium che Playwright ha già sul Mac: non si scarica nulla.
  const trovati = globSync(join(homedir(), 'Library/Caches/ms-playwright/chromium*/chrome-*/**/{Google Chrome for Testing,chrome-headless-shell,Chromium}')).filter((p) => existsSync(p));
  // (su un'altra macchina, per esempio Windows: CHROMIUM_PATH = il percorso di un Chrome o Chromium)
  const eseguibile = process.env['CHROMIUM_PATH'] ?? trovati.find((p) => p.includes('headless')) ?? trovati[0];
  assert.ok(eseguibile, 'Manca il Chromium di Playwright: le pagine non si possono provare');
  browser = await chromium.launch({ executablePath: eseguibile });
});
after(() => browser.close());

async function pagina(t: TestContext, o: { larghezza?: number; js?: boolean; scuro?: boolean; calmo?: boolean } = {}): Promise<Page> {
  const contesto = await browser.newContext({
    viewport: { width: o.larghezza ?? 390, height: 844 }, hasTouch: (o.larghezza ?? 390) < 600, locale: 'it-IT', timezoneId: 'Europe/Lisbon',
    javaScriptEnabled: o.js ?? true, colorScheme: o.scuro ? 'dark' : 'light', reducedMotion: o.calmo ? 'reduce' : 'no-preference',
  });
  t.after(() => contesto.close());
  const p = await contesto.newPage();
  p.setDefaultTimeout(5000);
  return p;
}

/**
 * La pagina si misura tutta aperta: con la barra fissa in basso axe giudica «coperta» la riga che capita lì sotto,
 * e l'esito dipenderebbe da dove cade lo scorrimento.
 */
async function aPosto(p: Page, dove: string) {
  await pronta(p); // si misura la pagina viva: durante l'attesa all'arrivo risposte e bottoni sono più chiari apposta
  const misura = p.viewportSize();
  assert.ok(misura);
  await p.setViewportSize({ width: misura.width, height: Math.max(780, await p.evaluate(() => document.documentElement.scrollHeight)) });
  const largo = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(largo <= 0, `${dove}: scorre di lato di ${largo} px`);
  await p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))));
  await p.evaluate(axe);
  const guasti = await p.evaluate(async () => {
    const r = await (globalThis as unknown as { axe: { run: (d: Document, o: object) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }> } }).axe
      .run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
  });
  assert.deepEqual(guasti, [], dove);
  await p.setViewportSize(misura);
}

/**
 * Come una persona: si tocca quando risposte e bottoni sono vivi. Appena arrivata, la pagina non accetta tocchi per 600 ms
 * (fino a 1 s dal tocco che l'ha aperta) e lo fa vedere (doppio tocco, collaudo del 10/12/2026). Senza JavaScript non c'è attesa.
 */
function pronta(p: Page) {
  return p.waitForFunction(() => document.readyState === 'complete' && ((window as unknown as { avPronta?: () => boolean }).avPronta?.() ?? true), undefined, { polling: 25 });
}
const avanti = async (p: Page, nome = 'Avanti') => { await p.getByRole('button', { name: nome }).waitFor(); await pronta(p); await p.getByRole('button', { name: nome }).click(); };
const scegli = async (p: Page, testo: string) => { await p.getByLabel(testo, { exact: true }).waitFor(); await pronta(p); await p.getByLabel(testo, { exact: true }).check(); };
/** Scelta singola: la risposta è un bottone, un tocco salva e passa avanti. */
const tocca = async (p: Page, testo: string) => { await p.getByRole('button', { name: testo, exact: true }).waitFor(); await pronta(p); await p.getByRole('button', { name: testo, exact: true }).click(); };
const continua = async (p: Page) => { await p.getByRole('link', { name: 'Continua' }).waitFor(); await pronta(p); await p.getByRole('link', { name: 'Continua' }).click(); };

/** C15: a 390×844 la schermata intera si vede senza scorrere. */
async function senzaScorrere(p: Page, dove: string) {
  const { alta, finestra } = await p.evaluate(() => ({ alta: document.documentElement.scrollHeight, finestra: innerHeight }));
  assert.ok(alta <= finestra, `${dove}: alta ${alta} px, la finestra ${finestra} px`);
}
/** Una schermata del percorso: nessuno scorrimento, nessuna violazione di axe. */
async function schermata(p: Page, titolo: string | RegExp, dove: string) {
  await p.getByRole('heading', { level: 1, name: titolo }).waitFor();
  await senzaScorrere(p, dove);
  await aPosto(p, dove);
}

test('C1 C11 C15 dal telefono, link personale: una domanda per schermata, 5 «Ecco cosa vedo», la radiografia, la prenotazione', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  const p = await pagina(t);
  const errori: string[] = [];
  p.on('console', (m) => { if (m.type() === 'error') errori.push(m.text()); });
  p.on('pageerror', (e) => errori.push(e.message));
  let schermate = 0;
  const passo = async (titolo: string | RegExp, dove: string) => { schermate++; await schermata(p, titolo, dove); };

  await p.goto(b.base + via);
  await schermata(p, 'La radiografia di Negozio Esempio Tre', 'apertura');
  await p.getByRole('link', { name: 'Inizia' }).click();
  await passo('Che negozio hai?', '1a'); await tocca(p, 'Abbigliamento misto');
  await passo('Quanti punti vendita?', '1b'); await tocca(p, '1');
  await passo('Da quanti anni sei aperto?', '1c'); await tocca(p, 'più di 15');
  await passo('Cosa vuoi risolvere per primo?', '8, subito dopo la 1c'); await tocca(p, 'Svuotare il magazzino');
  await passo('Quanto incassi in un mese normale, IVA inclusa?', '2');
  assert.equal(await p.locator('.area[aria-current="step"]').getAttribute('data-area'), 'vendite'); // la 2 sta in Vendite
  assert.equal(await p.getByRole('button', { name: 'Avanti' }).count(), 0); // la risposta è già il bottone
  await tocca(p, '10.000-25.000 €');
  await passo('In media quanto spende un cliente quando compra?', '3a');
  await p.getByLabel('Euro').fill('45'); await avanti(p);
  await passo('In un giorno normale, quante vendite fai?', '3b');
  await p.getByLabel('Vendite al giorno').fill('10'); await avanti(p);
  await passo('Quanti giorni a settimana sei aperto?', '3c'); await tocca(p, '6');
  await passo('Ecco cosa vedo', 'Ecco: Vendite');
  const vendite = await p.locator('main').innerText();
  assert.match(vendite, /circa 14\.000 € di incasso in un anno[\s\S]*circa 15\.600 € in un anno[\s\S]*È incasso, non guadagno\./);
  assert.equal(await p.locator('.area[data-area="vendite"]').getAttribute('data-stato'), 'forza');
  assert.equal(await p.locator('.area[data-priorita="si"]').getAttribute('data-area'), 'magazzino'); // «La tua priorità» già qui
  await continua(p);
  await passo('Quanto vale la merce fra negozio e magazzino, a prezzo di costo?', '4a');
  await p.getByLabel('Euro').fill('40.000'); await avanti(p);
  await passo('Di quella merce, quanta è di stagioni passate?', '4b'); await tocca(p, '10-30%');
  await passo('Ecco cosa vedo', 'Ecco: Magazzino');
  assert.match(await p.locator('main').innerText(), /Fra circa 4\.000 e 12\.000 € della tua merce[\s\S]*fra 9 e 27 giorni del tuo incasso/);
  assert.equal(await p.locator('.schermata-spunto').getAttribute('data-stato'), 'approfondire');
  await continua(p);
  await passo('Da dove arrivano oggi i clienti nuovi?', '5a');
  await scegli(p, 'Passano davanti'); await scegli(p, 'Passaparola'); await avanti(p);
  await passo('Quanto spendi al mese in pubblicità?', '5b'); await tocca(p, 'Niente');
  await passo('Ecco cosa vedo', 'Ecco: Clienti nuovi');
  assert.equal(await p.locator('.schermata-spunto').getAttribute('data-stato'), 'subito');
  await continua(p);
  await passo('Hai i contatti dei tuoi clienti?', '6a'); await tocca(p, 'Una lista WhatsApp o una carta fedeltà');
  await passo('Quanti, più o meno?', '6b');
  await p.getByLabel('Clienti nei contatti').fill('350'); await avanti(p);
  await passo('Ecco cosa vedo', 'Ecco: Clienti che tornano');
  assert.match(await p.locator('main').innerText(), /4\.200 occasioni/);
  await continua(p);
  await passo('Sai quanto ti resta a fine mese, dopo affitto, personale e merce?', '7'); await tocca(p, 'Più o meno');
  await passo('Ecco cosa vedo', 'Ecco: Numeri');
  assert.equal(schermate, 20); // 15 domande + 5 schermate spunto (C15)
  await p.getByRole('link', { name: 'Vedi la tua radiografia' }).click();

  await p.getByRole('heading', { name: 'La radiografia di Negozio Esempio Tre' }).waitFor();
  await aPosto(p, 'risultato');
  assert.deepEqual(await p.locator('main .area').evaluateAll((a) => a.map((x) => `${x.getAttribute('data-area')}:${x.getAttribute('data-stato')}`)),
    ['vendite:forza', 'magazzino:approfondire', 'nuovi:subito', 'tornano:forza', 'numeri:approfondire']);
  assert.equal(await p.locator('.spunti-forti .spunto').count(), 3);
  assert.equal(await p.locator('.righe-call li').count(), 3);
  assert.equal(await p.getByRole('link', { name: 'Prenota la call' }).count(), 2);
  assert.equal(await p.locator('details.come-conti').getAttribute('open'), null); // chiuso
  await p.getByText('Come ho fatto i conti').click();
  await p.getByText('45 € a scontrino × 10 vendite al giorno × 6 giorni × 52 settimane ÷ 12 mesi = 11.700 € al mese.', { exact: false }).waitFor();

  await p.getByRole('link', { name: 'Prenota la call' }).last().click();
  await aPosto(p, 'prenota');
  await p.getByRole('radio', { name: 'mer 9 dicembre, 11:00' }).check();
  await p.getByRole('button', { name: 'Prenota la call' }).dblclick();
  await p.getByRole('heading', { name: 'Call prenotata' }).waitFor();
  await p.getByText('mer 9 dicembre, 11:00').waitFor();
  await aPosto(p, 'prenotata');
  assert.equal(Number((await riga(b.db, 'select count(*) as n from prenotazioni'))?.['n']), 1);
  await p.getByRole('link', { name: 'La tua radiografia' }).click();
  await p.locator('.risultato').waitFor(); // la schermata cambia senza ricaricare: il clic non aspetta da solo
  assert.equal(await p.getByRole('link', { name: 'Cambia orario' }).count(), 2);
  assert.deepEqual(errori, []);
});

test('C15 anche nei casi lunghi ogni domanda e ogni «Ecco cosa vedo» sta in 390×844', async (t) => {
  const b = await banco(t);
  // Nome del negozio lungo 80 caratteri, priorità Magazzino con merce oltre il 50% (M1+M2 e M3), incasso che non torna (V3),
  // spunti lunghi (N1, T1, U1): poi si torna indietro su ogni schermata, con tutte le aree accese.
  const { via } = await b.lead(`Boutique Esempio ${'Lunghissimo '.repeat(6)}`.slice(0, 80), 'Reggio nell’Emilia');
  const c = b.cliente();
  await rispondi(c, via, 'margine', {
    scontrino: [['scontrino', '10']], vendite: [['vendite', '1']], merce: [['merce', '40.000']], vecchia: [['vecchia', 'oltre50']],
    canali: [['canali', 'passaggio']], margine: [['margine', 'no']],
  });
  const p = await pagina(t);
  const alte: string[] = [];
  for (const passo of PASSI) {
    await p.goto(`${b.base}${via}/${indirizzo(passo)}`);
    const { alta, larga } = await p.evaluate(() => ({ alta: document.documentElement.scrollHeight, larga: document.documentElement.scrollWidth }));
    if (alta > 844 || larga > 390) alte.push(`${indirizzo(passo)} ${larga}×${alta}`);
  }
  assert.deepEqual(alte, []);
  // Mentre si risponde per la prima volta (priorità già segnata, aree che si accendono una alla volta).
  const nuovo = await b.lead('Negozio Esempio Sette');
  await rispondi(c, nuovo.via, 'vecchia', { vecchia: [['vecchia', 'oltre50']] });
  await p.goto(`${b.base}${nuovo.via}/ecco-magazzino`);
  await senzaScorrere(p, 'ecco-magazzino, prima volta');
  // «Altro» aperto, con l'errore.
  await p.goto(`${b.base}${via}/tipo`);
  await tocca(p, 'Altro');
  await p.getByLabel('Che negozio?').fill('');
  await p.getByRole('button', { name: 'Avanti' }).click();
  await p.getByText('Scrivi che negozio hai.').waitFor();
  await senzaScorrere(p, 'tipo, «Altro» vuoto');
});

test('C2 «Non lo so» nasconde il campo; l’area diventa «Da scoprire» e lo spunto lascia il posto a «Qui mi mancano dei numeri»', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  await rispondi(b.cliente(), via, 'fascia');
  const p = await pagina(t);
  const errori: string[] = [];
  p.on('console', (m) => { if (m.type() === 'error') errori.push(m.text()); });
  await p.goto(`${b.base}${via}/scontrino`);
  await p.getByLabel('Non lo so').check();
  assert.equal(await p.getByLabel('Euro').isVisible(), false);
  await avanti(p);
  await p.getByRole('heading', { name: 'In un giorno normale, quante vendite fai?' }).waitFor();
  await avanti(p); // niente risposta: errore accanto al campo, fuoco sul campo
  await p.getByText('Scrivi un numero da 1 a 1.000, oppure scegli «Non lo so».').waitFor();
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'vendite');
  await senzaScorrere(p, 'vendite con errore');
  await aPosto(p, 'vendite con errore');
  await p.getByLabel('Vendite al giorno').fill('10'); await avanti(p);
  await tocca(p, '6');
  await schermata(p, 'Ecco cosa vedo', 'Ecco: Vendite senza scontrino');
  assert.match(await p.locator('main').innerText(), /Da scoprire[\s\S]*Qui mi mancano dei numeri: li ricostruiamo insieme in call\./);
  assert.doesNotMatch(await p.locator('main').innerText(), /€/);
  assert.equal(await p.locator('.area[data-area="vendite"]').getAttribute('data-stato'), 'scoprire');
  await rispondi(b.cliente(), via, 'margine', { scontrino: [['scontrinoNonSo', '1']], merce: [['merceNonSo', '1']], vecchia: [['vecchia', 'meno10']] });
  await p.goto(`${b.base}${via}/ecco-magazzino`);
  await schermata(p, 'Ecco cosa vedo', 'Ecco: Magazzino senza merce');
  assert.match(await p.locator('main').innerText(), /Hai poca merce ferma: è un punto di forza da cui partire\./);
  await p.goto(`${b.base}${via}/risultato`);
  await p.getByText('Come ho fatto i conti').click();
  await p.getByText('Non lo so: manca il valore della merce.').first().waitFor();
  assert.equal(await p.getByText('Non lo so: manca lo scontrino medio.').count(), 3); // incasso, vendita in più, incasso di un giorno
  await p.getByText('Non lo so: mancano il valore della merce e lo scontrino medio.').waitFor(); // giorni per rientrare
  await aPosto(p, 'risultato con «Non lo so»');
  assert.deepEqual(errori, []); // l'errore sul campo arriva con un rinvio 303, non con un 422 che il browser segna in console
});

test('C3 chiudere a metà e riaprire il link riporta alla prima domanda senza risposta', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  const p = await pagina(t);
  await p.goto(`${b.base}${via}/tipo`);
  await tocca(p, 'Calzature'); await tocca(p, '2-3'); await tocca(p, '2-5'); await tocca(p, 'Più clienti nuovi');
  await tocca(p, 'più di 50.000 €');
  await p.getByRole('heading', { name: 'In media quanto spende un cliente quando compra?' }).waitFor();
  await p.context().close();

  const di_nuovo = await pagina(t);
  await di_nuovo.goto(b.base + via);
  await di_nuovo.getByRole('heading', { name: 'In media quanto spende un cliente quando compra?' }).waitFor();
  await di_nuovo.getByRole('link', { name: 'Indietro' }).click();
  await di_nuovo.getByRole('heading', { name: 'Quanto incassi in un mese normale, IVA inclusa?' }).waitFor();
  assert.equal(await di_nuovo.getByRole('button', { name: 'più di 50.000 €', exact: true }).getAttribute('aria-pressed'), 'true');
  // Ritoccare la risposta già data passa avanti.
  await tocca(di_nuovo, 'più di 50.000 €');
  await di_nuovo.getByRole('heading', { name: 'In media quanto spende un cliente quando compra?' }).waitFor();
});

test('C5 l’orario preso da un altro mentre scegli: avviso e altri orari', async (t) => {
  const b = await banco(t);
  const [io, altro] = [await b.lead('Negozio Esempio Uno'), await b.lead('Negozio Esempio Due')];
  await rispondi(b.cliente(), io.via);
  await rispondi(b.cliente(), altro.via);
  const p = await pagina(t);
  const errori: string[] = [];
  p.on('console', (m) => { if (m.type() === 'error') errori.push(m.text()); });
  await p.goto(`${b.base}${io.via}/prenota`);
  await p.getByRole('radio', { name: 'gio 10 dicembre, 15:00' }).check();
  const g = await perGettone(b.db, altro.gettone, b.orologio.adesso.epochMilliseconds);
  assert.ok(g);
  await prenota(b.db, g, Temporal.PlainDateTime.from('2026-12-10T15:00'), b.orologio.adesso.epochMilliseconds);
  await p.getByRole('button', { name: 'Prenota la call' }).click();
  await p.getByText('Questo orario è appena stato preso').waitFor();
  assert.equal(await p.getByRole('radio', { name: 'gio 10 dicembre, 15:00' }).count(), 0);
  await aPosto(p, 'orario preso');
  await p.getByRole('radio', { name: 'gio 10 dicembre, 16:00' }).check();
  await p.getByRole('button', { name: 'Prenota la call' }).click();
  await p.getByRole('heading', { name: 'Call prenotata' }).waitFor();
  // L'unica riga ammessa: l'orario preso risponde 409 di proposito (è un conflitto vero) e Chromium lo scrive in console.
  assert.deepEqual(errori.filter((e) => !e.startsWith('Failed to load resource: the server responded with a status of 409')), []);
  assert.equal(errori.length, 1);
});

test('C10 C14 senza JavaScript, da /r/nuova: «Altro», «Non lo so», dati col consenso, radiografia e prenotazione', async (t) => {
  const b = await banco(t);
  const p = await pagina(t, { js: false });
  await p.goto(`${b.base}/r/nuova`);
  await p.getByRole('button', { name: 'Inizia' }).click();
  await p.getByRole('heading', { name: 'Che negozio hai?' }).waitFor();
  assert.equal(await p.getByLabel('Che negozio?').count(), 0); // il campo arriva solo con «Altro»
  await tocca(p, 'Altro');
  await p.getByLabel('Che negozio?').fill('Merceria');
  await senzaScorrere(p, '1a con «Altro»');
  await p.getByLabel('Che negozio?').press('Enter'); // Invio salva «Altro», non la prima risposta
  await p.getByRole('heading', { name: 'Quanti punti vendita?' }).waitFor();
  assert.equal((await riga(b.db, 'select tipo, tipo_altro from risposte'))?.['tipo_altro'], 'Merceria');
  await tocca(p, '1'); await tocca(p, 'meno di 2'); await tocca(p, 'Capire i miei numeri');
  await tocca(p, 'Preferisco non dirlo');
  await p.getByLabel('Euro').fill('30'); await avanti(p);
  await p.getByLabel('Vendite al giorno').fill('20'); await avanti(p);
  await tocca(p, '7');
  await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();
  await continua(p);
  await p.getByRole('checkbox', { name: 'Non lo so' }).check(); await avanti(p);
  await tocca(p, 'Non lo so');
  await p.getByText('Qui mi mancano dei numeri: li ricostruiamo insieme in call.').waitFor();
  await continua(p);
  await scegli(p, 'Non lo so'); await avanti(p); await tocca(p, 'meno di 300 €');
  await p.getByText('Spendi in pubblicità ma non sai da dove arrivano i clienti nuovi').waitFor();
  await continua(p);
  await tocca(p, 'No'); // la 6b si salta
  await p.getByText('Ogni cliente che esce senza lasciarti un contatto puoi solo sperare di rivederlo.').waitFor();
  await continua(p);
  await tocca(p, 'No');
  await p.getByText('Senza sapere quanto ti resta').waitFor();
  await continua(p);
  await p.getByRole('heading', { name: 'I tuoi dati' }).waitFor(); // axe qui non gira: senza JavaScript la pagina non lo esegue
  b.avanti(TEMPO_MINIMO_DATI_MS); // contro i robot: i dati arrivati prima di così non si salvano
  await p.getByLabel('Il tuo nome').fill('Lea Prova');
  await p.getByLabel('Nome del negozio').fill('Merceria Esempio');
  await p.getByLabel('Città').fill('Bari');
  await p.getByLabel('Telefono').fill('+39 333 000 0000');
  await avanti(p, 'Vedi la tua radiografia'); // senza consenso
  await p.getByText('Senza il tuo consenso non salvo i tuoi dati.').waitFor();
  assert.equal((await riga(b.db, 'select nome from radiografie'))?.['nome'], null);
  assert.equal(await p.getByLabel('Il tuo nome').inputValue(), 'Lea Prova');
  await p.getByLabel(/ricontattato/).check();
  await avanti(p, 'Vedi la tua radiografia');
  await p.getByRole('heading', { name: 'La radiografia di Merceria Esempio' }).waitFor();
  await p.getByText('Come ho fatto i conti').click();
  await p.getByText('= 18.200 € al mese', { exact: false }).waitFor(); // 30 × 20 × 7 × 52 / 12 = 18.200
  await p.getByText('Non lo so: mancano il valore della merce e la quota di merce di stagioni passate.').first().waitFor();
  await p.getByRole('link', { name: 'Prenota la call' }).first().click();
  await p.getByRole('radio', { name: 'sab 12 dicembre, 10:00' }).check();
  await p.getByRole('button', { name: 'Prenota la call' }).click();
  await p.getByRole('heading', { name: 'Call prenotata' }).waitFor();
});

test('C11 i dati di /r/nuova, con e senza errori, passano axe', async (t) => {
  const b = await banco(t);
  const c = b.cliente();
  const gettone = /name="gettone" value="([^"]+)"/.exec((await c.chiama('/r/nuova')).testo)?.[1] ?? '';
  await c.chiama('/r/nuova', { gettone });
  await rispondi(c, `/r/${gettone}`);
  b.avanti(TEMPO_MINIMO_DATI_MS);
  const p = await pagina(t);
  await p.goto(`${b.base}/r/${gettone}/dati`);
  await aPosto(p, 'dati');
  await p.getByLabel('Telefono').fill('12');
  await avanti(p, 'Vedi la tua radiografia');
  await p.getByText('Senza il tuo consenso non salvo i tuoi dati.').waitFor();
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'nome');
  await aPosto(p, 'dati con errori');
});

test('C7 C11 la Regia a 1280 e a 390 px: accesso, elenco, scheda, crea un link; chiaro e scuro', async (t) => {
  const b = await banco(t);
  const finita = await b.lead('Negozio Esempio Tre');
  await rispondi(b.cliente(), finita.via);
  await b.lead(`Boutique Esempio ${'Lunghissima'.repeat(5)}`, 'Reggio nell’Emilia');
  for (const o of [{ larghezza: 1280 }, { larghezza: 390, scuro: true }, { larghezza: 320 }]) {
    const p = await pagina(t, o);
    await p.goto(`${b.base}/regia`);
    await p.getByRole('heading', { name: 'Entra nella Regia' }).waitFor();
    await aPosto(p, `accesso ${o.larghezza}`);
    await p.getByLabel('Codice personale').fill('AAA-AAA-AAA');
    await p.getByRole('button', { name: 'Entra' }).click();
    await p.getByText('Codice non riconosciuto').waitFor();
    await p.getByLabel('Codice personale').fill(b.codice);
    await p.getByRole('button', { name: 'Entra' }).click();
    await p.getByRole('heading', { name: /^\d+ radiografie$/ }).waitFor();
    await aPosto(p, `elenco ${o.larghezza}`);
    await p.getByRole('link', { name: 'Negozio Esempio Tre' }).click();
    await p.getByRole('heading', { name: '3 domande consigliate per la call' }).waitFor();
    await p.getByRole('heading', { name: 'La radiografia come la vede il lead' }).waitFor();
    await aPosto(p, `scheda ${o.larghezza}`);
    await p.getByRole('link', { name: 'Crea un link' }).first().click();
    await p.getByLabel('Nome del lead').fill('Ugo Prova');
    await p.getByLabel('Nome del negozio').fill(`Negozio ${o.larghezza}`);
    await p.getByLabel('Città').fill('Lecce');
    await aPosto(p, `crea ${o.larghezza}`);
    await p.getByRole('button', { name: 'Crea il link' }).click();
    await p.getByRole('heading', { name: `Link creato per Negozio ${o.larghezza}` }).waitFor();
    assert.match(await p.getByLabel('Link personale').inputValue(), /\/r\/[A-Za-z0-9_-]{43}$/);
    await aPosto(p, `link creato ${o.larghezza}`);
    await p.getByRole('button', { name: 'Esci' }).click();
    await p.getByRole('heading', { name: 'Entra nella Regia' }).waitFor();
  }
});

test('C14 senza JavaScript, dal link personale: tutte le domande, le 5 «Ecco cosa vedo» e la radiografia, con lo stile nuovo', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  const p = await pagina(t, { js: false });
  await p.goto(b.base + via);
  await p.getByRole('heading', { name: 'La radiografia di Negozio Esempio Tre' }).waitFor();
  await p.getByRole('link', { name: 'Inizia' }).click();
  await tocca(p, 'Abbigliamento misto'); await tocca(p, '1'); await tocca(p, 'più di 15'); await tocca(p, 'Svuotare il magazzino');
  await tocca(p, '10.000-25.000 €');
  await p.getByLabel('Euro').fill('45'); await avanti(p);
  await p.getByLabel('Vendite al giorno').fill('10'); await avanti(p);
  await tocca(p, '6');
  await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor(); await continua(p);
  await p.getByLabel('Euro').fill('40.000'); await avanti(p);
  await tocca(p, '10-30%');
  await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();
  assert.match(await p.locator('main').innerText(), /Fra circa 4\.000 e 12\.000 € della tua merce/);
  await continua(p);
  await scegli(p, 'Passano davanti'); await avanti(p); await tocca(p, 'Niente');
  await continua(p);
  await tocca(p, 'Una lista WhatsApp o una carta fedeltà');
  await p.getByLabel('Clienti nei contatti').fill('350'); await avanti(p);
  await continua(p);
  await tocca(p, 'Più o meno');
  await p.getByRole('link', { name: 'Vedi la tua radiografia' }).click();
  await p.getByRole('heading', { name: 'La radiografia di Negozio Esempio Tre' }).waitFor();
  assert.equal(await p.locator('main .area').count(), 5);
  // Le vertebre con uno spunto sono link veri al loro spunto: anche senza JavaScript.
  await p.locator('.area-link[href="#spunto-magazzino"]').click();
  assert.match(p.url(), /#spunto-magazzino$/);
  assert.equal(await p.locator('#spunto-magazzino').getAttribute('data-area'), 'magazzino');
});

test('con «riduci movimento» nessuna animazione resta accesa dopo l’arrivo, sulle domande, su «Ecco cosa vedo» e sul risultato', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  await rispondi(b.cliente(), via);
  const p = await pagina(t, { calmo: true });
  for (const dove of ['vecchia', 'ecco-magazzino', 'risultato']) {
    await p.goto(`${b.base}${via}/${dove}`);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(50); // le transizioni da 1 ms di av.css si chiudono
    assert.deepEqual(await p.evaluate(() => document.getAnimations().map((a) => (a instanceof CSSAnimation ? a.animationName : a.constructor.name))), [], dove);
  }
  // Il tocco su una risposta non aspetta l'animazione: il modulo parte subito.
  await p.goto(`${b.base}${via}/vecchia`);
  await tocca(p, '10-30%');
  await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();
});

test('«Suoni»: il bottone in testata cambia aria-pressed e la scelta resta dopo un ricaricamento; senza JavaScript non c’è; nella Regia no', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  await rispondi(b.cliente(), via);
  const p = await pagina(t);
  await p.goto(`${b.base}${via}/vecchia`);
  const suoni = p.getByRole('button', { name: 'Suoni' });
  assert.equal(await suoni.getAttribute('aria-pressed'), 'true'); // di base acceso
  await suoni.click();
  assert.equal(await suoni.getAttribute('aria-pressed'), 'false');
  await p.reload();
  assert.equal(await p.getByRole('button', { name: 'Suoni' }).getAttribute('aria-pressed'), 'false');
  await p.getByRole('button', { name: 'Suoni' }).click();
  await p.goto(`${b.base}${via}/risultato`);
  assert.equal(await p.getByRole('button', { name: 'Suoni' }).getAttribute('aria-pressed'), 'true');
  await aPosto(p, 'risultato col bottone Suoni');

  const senza = await pagina(t, { js: false });
  await senza.goto(`${b.base}${via}/vecchia`);
  await senza.getByRole('heading', { name: 'Di quella merce, quanta è di stagioni passate?' }).waitFor();
  assert.equal(await senza.getByRole('button', { name: 'Suoni' }).count(), 0);

  const regia = await pagina(t, { larghezza: 1280 });
  await regia.goto(`${b.base}/regia`);
  await regia.getByLabel('Codice personale').fill(b.codice);
  await regia.getByRole('button', { name: 'Entra' }).click();
  await regia.getByRole('heading', { name: /^\d+ radiografi[ae]$/ }).waitFor();
  assert.equal(await regia.getByRole('button', { name: 'Suoni' }).count(), 0);
});

test('i suoni non fanno nascere errori: tocco su una risposta, «Ecco cosa vedo», risultato, anche con «riduci movimento»', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  await rispondi(b.cliente(), via);
  for (const calmo of [false, true]) {
    const p = await pagina(t, { calmo });
    const errori: string[] = [];
    p.on('console', (m) => { if (m.type() === 'error') errori.push(m.text()); });
    p.on('pageerror', (e) => errori.push(e.message));
    await p.addInitScript(() => {
      const w = window as unknown as { suoni: string[] };
      w.suoni = [];
      document.addEventListener('av-suono', (e) => { w.suoni.push((e as CustomEvent<{ nome: string }>).detail.nome); });
    });
    await p.goto(`${b.base}${via}/vecchia`);
    await tocca(p, '10-30%');
    await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();
    await p.waitForTimeout(500); // il suono dello stato parte a 300 ms
    // Arrivati con un tocco, il browser lascia suonare: lo stato del magazzino (10-30%) è «Da approfondire».
    assert.deepEqual(await p.evaluate(() => (window as unknown as { suoni: string[] }).suoni), calmo ? ['approfondire'] : ['clic', 'approfondire']);
    await p.goto(`${b.base}${via}/risultato`);
    await p.waitForTimeout(900); // la sequenza del risultato dura meno di 0,7 s
    assert.equal(await p.evaluate(() => typeof (window as unknown as { avSuoni?: object }).avSuoni), 'object');
    // Il risultato aperto senza un tocco (indirizzo scritto): il browser non lascia suonare, e la pagina sta zitta invece di suonare dopo.
    assert.deepEqual(await p.evaluate(() => (window as unknown as { suoni: string[] }).suoni), []);
    assert.deepEqual(errori, [], calmo ? 'con «riduci movimento»' : 'normale');
  }
});

/** Il centro di un elemento, per toccare due volte lo stesso punto anche mentre arriva la pagina nuova. */
async function centro(p: Page, testo: string) {
  const r = await p.getByRole('button', { name: testo, exact: true }).boundingBox();
  assert.ok(r);
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

test('doppio tocco su una risposta, dal telefono: si salva solo la prima e si arriva alla domanda dopo, anche con «riduci movimento»', async (t) => {
  const b = await banco(t);
  const casi = [...[60, 180, 320, 450].map((ms) => [ms]), [30, 30]]; // due tocchi, poi tre a 30 ms
  for (const calmo of [false, true]) {
    const p = await pagina(t, { calmo });
    for (const pause of casi) {
      const { via, id } = await b.lead(`Negozio Esempio Doppio ${calmo ? 'calmo ' : ''}${pause.join('-')}`);
      const dove = `${calmo ? 'riduci movimento, ' : ''}${pause.length + 1} tocchi a ${pause.join(', ')} ms`;
      await p.goto(`${b.base}${via}/tipo`);
      await p.getByRole('heading', { name: 'Che negozio hai?' }).waitFor();
      await pronta(p); // le risposte sono vive: il primo tocco vale
      const { x, y } = await centro(p, 'Abbigliamento donna');
      await p.touchscreen.tap(x, y);
      for (const ms of pause) { await p.waitForTimeout(ms); await p.touchscreen.tap(x, y); }
      await p.getByRole('heading', { name: 'Quanti punti vendita?' }).waitFor();
      await p.waitForTimeout(700); // un secondo invio, se partisse, avrebbe tutto il tempo di arrivare
      assert.equal(await p.getByRole('heading', { level: 1 }).innerText(), 'Quanti punti vendita?', dove);
      const r = { ...(await riga(b.db, 'select tipo, punti, anni from risposte where radiografia_id = $1', [id])) };
      assert.deepEqual(r, { tipo: 'donna', punti: null, anni: null }, dove);
    }
    // Il secondo tocco su un'altra risposta della stessa pagina, mentre la prima sta partendo: vale la prima.
    for (const ms of [40, 100]) {
      const { via, id } = await b.lead(`Negozio Esempio Due Risposte ${calmo ? 'calmo ' : ''}${ms}`);
      await p.goto(`${b.base}${via}/tipo`);
      await p.getByRole('heading', { name: 'Che negozio hai?' }).waitFor();
      await pronta(p);
      const [prima, seconda] = [await centro(p, 'Abbigliamento donna'), await centro(p, 'Calzature')];
      await p.touchscreen.tap(prima.x, prima.y);
      await p.waitForTimeout(ms);
      await p.touchscreen.tap(seconda.x, seconda.y).catch(() => null); // la pagina può essere già cambiata
      if (!calmo && ms === 40) {
        // Mentre la prima parte (140 ms) resta accesa solo lei: il secondo tocco non accende né fa suonare l'altra risposta.
        assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.scelta.acceso')].map((x) => x.textContent)), ['Abbigliamento donna']);
      }
      await p.getByRole('heading', { name: 'Quanti punti vendita?' }).waitFor();
      await p.waitForTimeout(700);
      const r = { ...(await riga(b.db, 'select tipo, punti from risposte where radiografia_id = $1', [id])) };
      assert.deepEqual(r, { tipo: 'donna', punti: null }, `${calmo ? 'riduci movimento, ' : ''}altra risposta dopo ${ms} ms`);
    }
  }
});

test('la tastiera non si blocca, nemmeno sul server: Invio appena arrivati salva subito (JavaScript e tempo vero del server)', async (t) => {
  const b = await banco(t, undefined, { frettaVera: true });
  for (const calmo of [false, true]) {
    const p = await pagina(t, { calmo });
    const dove = calmo ? 'riduci movimento' : 'normale';
    // Una risposta a bottone: fuoco e Invio subito dopo l'arrivo, ben dentro i 400 ms del server e i 600 ms della pagina.
    const { via, id } = await b.lead(`Negozio Esempio Tastiera ${calmo ? 'calmo' : ''}`);
    await p.goto(`${b.base}${via}/tipo`);
    await p.getByRole('button', { name: 'Calzature', exact: true }).focus();
    await p.keyboard.press('Enter');
    await p.getByRole('heading', { name: 'Quanti punti vendita?' }).waitFor();
    assert.equal((await riga(b.db, 'select tipo from risposte where radiografia_id = $1', [id]))?.['tipo'], 'calzature', dove);
    // Un numero: scritto e Invio subito (un altro lead, con le domande prima già date dal browser finto).
    const due = await b.lead(`Negozio Esempio Tastiera Numero ${calmo ? 'calmo' : ''}`);
    await rispondi(b.cliente(), due.via, 'fascia');
    await p.goto(`${b.base}${due.via}/scontrino`);
    await p.getByLabel('Euro').fill('45');
    await p.getByLabel('Euro').press('Enter');
    await p.getByRole('heading', { name: 'In un giorno normale, quante vendite fai?' }).waitFor();
    assert.equal((await riga(b.db, 'select scontrino_cent from risposte where radiografia_id = $1', [due.id]))?.['scontrino_cent'], 4500, dove);
  }
});

test('un’ora del tocco nel futuro (orologio del telefono tornato indietro) non blocca la pagina', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  const { via, id } = await b.lead();
  await p.goto(`${b.base}${via}/inizio`);
  await p.evaluate(() => { sessionStorage.setItem('radiografia-tocco', String(Date.now() + 10 * 60_000)); });
  await p.goto(`${b.base}${via}/tipo`);
  await p.waitForFunction(() => (window as unknown as { avPronta: () => boolean }).avPronta(), undefined, { timeout: 1500, polling: 25 });
  await dito(p, await centro(p, 'Calzature'));
  await p.getByRole('heading', { name: 'Quanti punti vendita?' }).waitFor();
  assert.equal((await riga(b.db, 'select tipo from risposte where radiografia_id = $1', [id]))?.['tipo'], 'calzature');
});

test('Indietro del browser dopo una pagina nata da un modulo: «Altro», un errore corretto, «Crea un link» vuoto (Post/Redirect/Get)', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  const errori: string[] = [];
  p.on('console', (m) => { if (m.type() === 'error') errori.push(m.text()); });
  p.on('pageerror', (e) => errori.push(e.message));

  // 1. «Altro» su «Che negozio hai?», poi Avanti, poi Indietro.
  const uno = await b.lead('Negozio Esempio Altro');
  await p.goto(`${b.base}${uno.via}/tipo`);
  await tocca(p, 'Altro');
  await p.getByLabel('Che negozio?').fill('Merceria');
  await p.getByRole('button', { name: 'Avanti' }).click();
  await p.getByRole('heading', { name: 'Quanti punti vendita?' }).waitFor();
  assert.equal((await riga(b.db, 'select tipo_altro from risposte where radiografia_id = $1', [uno.id]))?.['tipo_altro'], 'Merceria');
  await p.goBack();
  await p.getByRole('heading', { name: 'Che negozio hai?' }).waitFor();
  assert.equal(await p.getByLabel('Che negozio?').inputValue(), 'Merceria');
  assert.doesNotMatch(p.url(), /Merceria/); // il testo scritto non va nell'indirizzo

  // 2. Un errore su un campo numerico, poi la correzione, poi Indietro.
  const due = await b.lead('Negozio Esempio Errore');
  await rispondi(b.cliente(), due.via, 'fascia');
  await p.goto(`${b.base}${due.via}/scontrino`);
  await p.getByLabel('Euro').fill('tanti');
  await avanti(p);
  await p.getByText('Scrivi un importo da 1 a 5.000 euro', { exact: false }).waitFor();
  assert.equal(await p.getByLabel('Euro').inputValue(), 'tanti'); // il valore scritto torna, letto una volta sola
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'scontrino');
  assert.equal(p.url(), `${b.base}${due.via}/scontrino`); // niente dati nell'indirizzo
  await p.getByLabel('Euro').fill('45');
  await avanti(p);
  await p.getByRole('heading', { name: 'In un giorno normale, quante vendite fai?' }).waitFor();
  await p.goBack();
  await p.getByRole('heading', { name: 'In media quanto spende un cliente quando compra?' }).waitFor();
  assert.equal(await p.getByLabel('Euro').inputValue(), '45'); // la risposta salvata, non più l'errore
  assert.equal(await p.getByText('Scrivi un importo da 1 a 5.000 euro', { exact: false }).count(), 0);

  // 3. Nella Regia, «Crea un link» inviato vuoto, poi compilato, poi Indietro.
  await p.goto(`${b.base}/regia`);
  await p.getByLabel('Codice personale').fill(b.codice);
  await p.getByRole('button', { name: 'Entra' }).click();
  await p.getByRole('heading', { name: /radiografi/ }).waitFor();
  await p.goto(`${b.base}/regia/nuovo`);
  await p.getByRole('button', { name: 'Crea il link' }).click();
  await p.getByText('Il link non è stato creato').waitFor();
  assert.equal(p.url(), `${b.base}/regia/nuovo`);
  await p.getByLabel('Nome del lead').fill('Ugo Prova');
  await p.getByLabel('Nome del negozio').fill('Negozio Esempio Indietro');
  await p.getByLabel('Città').fill('Lecce');
  await p.getByRole('button', { name: 'Crea il link' }).click();
  await p.getByRole('heading', { name: 'Link creato per Negozio Esempio Indietro' }).waitFor();
  await p.goBack();
  await p.getByRole('heading', { name: 'Crea un link' }).waitFor();
  assert.equal(await p.getByText('Il link non è stato creato').count(), 0);
  assert.equal(Number((await riga(b.db, "select count(*) as n from radiografie where negozio = 'Negozio Esempio Indietro'"))?.['n']), 1);
  assert.deepEqual(errori, []);
});

test('a 320 px il logo in testata sta tutto dentro la finestra, accanto a «Indietro» e «Suoni»', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  await rispondi(b.cliente(), via);
  for (const js of [true, false]) {
    const p = await pagina(t, { larghezza: 320, js });
    for (const dove of ['tipo', 'scontrino', 'ecco-magazzino', 'canali', 'prenota']) {
      await p.goto(`${b.base}${via}/${dove}`);
      if (js) await p.getByRole('button', { name: 'Suoni' }).waitFor();
      const r = await p.locator('.av-testa img.marchio').boundingBox();
      assert.ok(r, dove);
      assert.ok(r.x >= 0 && r.x + r.width <= 320 && r.width > 0, `${dove}${js ? '' : ' senza JavaScript'}: logo da ${r.x} a ${r.x + r.width} px`);
    }
  }
});

test('Regia a 390 e 320 px: un nome di negozio con una parola lunghissima o un indirizzo web non esce dalla finestra', async (t) => {
  const b = await banco(t);
  const nomi = ['BoutiqueEsempioLunghissimaSenzaSpaziPerProvareIlTitolo', 'https://www.negozio-esempio-lunghissimo.example/collezione'];
  const schede = [];
  for (const n of nomi) schede.push(await b.lead(n, 'Reggio nell’Emilia'));
  await rispondi(b.cliente(), schede[0]?.via ?? '', 'fascia', { fascia: [['fascia', 'oltre50']] }); // «negozio grande» nella fila
  for (const larghezza of [390, 320]) {
    const p = await pagina(t, { larghezza });
    await p.goto(`${b.base}/regia`);
    await p.getByLabel('Codice personale').fill(b.codice);
    await p.getByRole('button', { name: 'Entra' }).click();
    await p.getByRole('heading', { name: /radiografie/ }).waitFor();
    for (const dove of [...schede.map((s) => `/regia/r/${s.id}`), '/regia']) {
      await p.goto(`${b.base}${dove}`);
      // Si guarda solo quello che si vede: sotto i 600 px av.css nasconde la testata della tabella (resta per la voce).
      const fuori = await p.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => !e.closest('thead, .av-solo-voce')).flatMap((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5) ? [`${e.tagName.toLowerCase()}.${e.className}: ${Math.round(r.left)}-${Math.round(r.right)}`] : [];
      }));
      assert.deepEqual(fuori, [], `${larghezza} px, ${dove}`);
    }
  }
});

test('C15 senza scorrere a 390×844 anche l’apertura dal link personale (nome normale e da 80 caratteri) e l’errore sulla domanda «canali»', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  for (const nome of ['Negozio Esempio Quattro', `Boutique Esempio ${'Lunghissimo '.repeat(6)}`.slice(0, 80)]) {
    const { via } = await b.lead(nome, 'Torino');
    await p.goto(b.base + via);
    await p.getByRole('link', { name: 'Inizia la radiografia' }).waitFor();
    await senzaScorrere(p, `apertura, ${nome.length} caratteri`);
  }
  // L'errore «Scegli almeno una risposta» con tutte le aree prima già accese e la priorità sui clienti nuovi.
  const { via } = await b.lead('Negozio Esempio Canali');
  await rispondi(b.cliente(), via, 'vecchia', { priorita: [['priorita', 'nuovi']], vecchia: [['vecchia', 'oltre50']] });
  await p.goto(`${b.base}${via}/canali`);
  await avanti(p);
  await p.getByText('Scegli almeno una risposta.').waitFor();
  await senzaScorrere(p, 'canali con l’errore');
  await p.getByLabel('Non lo so').scrollIntoViewIfNeeded();
  const [ultima, barra] = await Promise.all([p.getByLabel('Non lo so').boundingBox(), p.locator('.av-basso').boundingBox()]);
  assert.ok(ultima && barra && ultima.y + ultima.height <= barra.y, '«Non lo so» coperto da «Avanti»');
});

test('minori del collaudo: la risposta toccata è aria-busy mentre salva piano; a 1280 «Prenota la call» si vede in alto e in fondo; negli orari a 390 e 320 «La tua radiografia» e «Prenota la call» stanno su una riga', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  await rispondi(b.cliente(), via);

  // Salvataggio lento: il server risponde dopo 1,5 s.
  const p = await pagina(t);
  await p.route(`**${via}/vecchia`, async (r) => { if (r.request().method() === 'POST') await new Promise((ok) => { setTimeout(ok, 1500); }); await r.continue(); });
  await p.goto(`${b.base}${via}/vecchia`);
  await tocca(p, '10-30%');
  await p.waitForFunction(() => document.querySelector('.scelta[aria-busy="true"]')?.textContent === '10-30%', undefined, { timeout: 1200 });
  await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();

  // A 1280 i due «Prenota la call» si vedono tutti e due (SPEC v2: in alto e in fondo).
  const largo = await pagina(t, { larghezza: 1280 });
  const altro = await b.lead('Negozio Esempio Largo');
  await rispondi(b.cliente(), altro.via);
  await largo.goto(`${b.base}${altro.via}/risultato`);
  const prenota = largo.getByRole('link', { name: 'Prenota la call' });
  assert.equal(await prenota.count(), 2);
  for (const k of [0, 1]) assert.ok(await prenota.nth(k).isVisible(), k === 0 ? 'in alto' : 'in fondo');
  await aPosto(largo, 'risultato a 1280 con due «Prenota la call»');

  // Orari a 390 e 320: né il bottone di contorno «La tua radiografia» né «Prenota la call» vanno a capo (a 320 stanno uno sopra l'altro).
  for (const larghezza of [390, 320]) {
    const q = await pagina(t, { larghezza });
    await q.goto(`${b.base}${via}/prenota`);
    const righe = await q.locator('.av-basso--azione').evaluate((barra) => Math.max(...[...barra.children].map((e) => {
      // Le righe del solo testo (l'icona no): un rettangolo per riga.
      const testo = [...e.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '');
      if (!testo) return 0;
      const r = document.createRange();
      r.selectNodeContents(testo);
      return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
    })));
    assert.equal(righe, 1, `un bottone della barra su ${righe} righe a ${larghezza} px`);
    await aPosto(q, `orari a ${larghezza}`);
  }
});

test('suoni del risultato: l’accordo finale è negativo se almeno un’area è «Da guardare subito» o «Da approfondire», positivo se sono tutte punti di forza', async (t) => {
  const b = await banco(t);
  // Dati inventati. Tutto in forza: incasso che torna, merce vecchia sotto il 10%, inserzioni con spesa, lista WhatsApp, margine calcolato.
  const forte = await b.lead('Negozio Esempio Tutto In Forza');
  await rispondi(b.cliente(), forte.via, 'margine', {
    vecchia: [['vecchia', 'meno10']], canali: [['canali', 'inserzioni']], pubblicita: [['pubblicita', 'meno300']], margine: [['margine', 'si']],
  });
  const debole = await b.lead('Negozio Esempio Da Guardare'); // l'esempio della SPEC: Magazzino da approfondire, Clienti nuovi da guardare subito
  await rispondi(b.cliente(), debole.via);
  for (const calmo of [false, true]) {
    for (const [g, attesi, chiusura] of [
      [forte, ['forza', 'forza', 'forza', 'forza', 'forza'], 'chiusura-positiva'],
      [debole, ['forza', 'approfondire', 'subito', 'forza', 'approfondire'], 'chiusura-negativa'],
    ] as const) {
      const p = await pagina(t, { calmo });
      await p.addInitScript(() => {
        const w = window as unknown as { suoni: string[] };
        w.suoni = [];
        document.addEventListener('av-suono', (e) => { w.suoni.push((e as CustomEvent<{ nome: string }>).detail.nome); });
      });
      await p.goto(`${b.base}${g.via}/ecco-numeri`);
      await p.getByRole('link', { name: 'Vedi la tua radiografia' }).click(); // arrivati con un tocco: il browser lascia suonare
      await p.getByRole('heading', { name: /La radiografia di/ }).waitFor();
      assert.deepEqual(await p.locator('main .area').evaluateAll((a) => a.map((x) => x.getAttribute('data-stato'))), attesi);
      await p.waitForFunction(() => (window as unknown as { suoni: string[] }).suoni.some((s) => s.startsWith('chiusura')), undefined, { timeout: 2000 });
      const suoni = await p.evaluate(() => (window as unknown as { suoni: string[] }).suoni);
      assert.equal(suoni.at(-1), chiusura, `${g.via} ${calmo ? 'calmo' : ''}: ${suoni.join(', ')}`);
      // Con «riduci movimento» solo l'accordo; altrimenti prima una nota per vertebra, che segue lo stato della sua area.
      assert.deepEqual(suoni.slice(0, -1), calmo ? [] : attesi.map((s) => `v-${s}`));
    }
  }
});

test('suoni di «Ecco cosa vedo»: rosso e arancione negativi, «Da scoprire» neutro, punto di forza positivo', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  await rispondi(b.cliente(), via, 'margine', { scontrino: [['scontrinoNonSo', '1']] }); // Vendite «Da scoprire»
  const p = await pagina(t);
  await p.addInitScript(() => {
    const w = window as unknown as { suoni: string[] };
    w.suoni = [];
    document.addEventListener('av-suono', (e) => { w.suoni.push((e as CustomEvent<{ nome: string }>).detail.nome); });
  });
  // Si arriva su ogni «Ecco cosa vedo» con un tocco su «Continua» o su «Indietro», come fa il lead.
  const casi = [['ecco-vendite', 'scoprire'], ['ecco-magazzino', 'approfondire'], ['ecco-nuovi', 'subito'], ['ecco-tornano', 'forza']] as const;
  for (const [dove, suono] of casi) {
    await p.goto(`${b.base}${via}/margine`);
    await p.evaluate((d) => { const a = document.createElement('a'); a.href = location.pathname.replace(/margine$/, d); a.textContent = 'vai'; a.id = 'vai'; document.body.append(a); }, dove);
    await pronta(p); // come una persona: tocca quando la pagina è viva
    await p.locator('#vai').click();
    await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();
    await p.waitForFunction(() => (window as unknown as { suoni: string[] }).suoni.length > 0, undefined, { timeout: 1500 });
    assert.deepEqual(await p.evaluate(() => (window as unknown as { suoni: string[] }).suoni), [suono], dove);
  }
});

// ---------- Doppio tocco, secondo giro del collaudo (10/12/2026): ogni caso del collaudatore, col dito, sempre controllando il database ----------
/** Il centro di un elemento qualsiasi. */
async function punto(p: Page, l: ReturnType<Page['locator']>) {
  const r = await l.boundingBox();
  assert.ok(r);
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}
/** Un tocco col dito; se la pagina sta cambiando proprio in quel momento il tocco si perde, come sul telefono. */
const dito = (p: Page, q: { x: number; y: number }) => p.touchscreen.tap(q.x, q.y).catch(() => null);
/** Aspetta fino a `ms` dal momento `t0`. */
const finoA = (p: Page, t0: number, ms: number) => p.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
const rispostaDi = async (b: Awaited<ReturnType<typeof banco>>, id: string, colonne: string) => ({ ...(await riga(b.db, `select ${colonne} from risposte where radiografia_id = $1`, [id])) });

for (const calmo of [false, true]) {
  for (const modo of ['stessa', 'altra'] as const) {
    test(`doppio tocco, ${modo} risposta${calmo ? ' con «riduci movimento»' : ''}, a 60, 180, 320, 450, 650, 900 ms: vale solo la prima; a 1200 ms il secondo tocco è voluto e risponde alla domanda nuova`, async (t) => {
      const b = await banco(t);
      const p = await pagina(t, { calmo });
      for (const ms of [60, 180, 320, 450, 650, 900, 1200]) {
        const dove = `${calmo ? 'riduci movimento, ' : ''}${modo} risposta a ${ms} ms`;
        const { via, id } = await b.lead(`Negozio Esempio ${modo} ${ms}${calmo ? ' calmo' : ''}`);
        await p.goto(`${b.base}${via}/tipo`);
        await pronta(p);
        const prima = await centro(p, 'Abbigliamento donna');
        const seconda = modo === 'stessa' ? prima : await centro(p, 'Abbigliamento uomo');
        const t0 = Date.now();
        await dito(p, prima);
        await finoA(p, t0, ms);
        // A 1200 ms il negoziante tocca davvero la domanda nuova: la sua risposta, dove si trova adesso.
        await dito(p, ms === 1200 ? await centro(p, '1') : seconda);
        await p.waitForTimeout(1300); // un invio di troppo avrebbe tutto il tempo di arrivare
        if (ms === 1200) {
          await p.getByRole('heading', { name: 'Da quanti anni sei aperto?' }).waitFor();
          assert.deepEqual(await rispostaDi(b, id, 'tipo, punti, anni'), { tipo: 'donna', punti: 'uno', anni: null }, dove);
        } else {
          assert.equal(await p.getByRole('heading', { level: 1 }).innerText(), 'Quanti punti vendita?', dove);
          assert.deepEqual(await rispostaDi(b, id, 'tipo, punti, anni'), { tipo: 'donna', punti: null, anni: null }, dove);
        }
      }
    });
  }
  test(`tre tocchi a 400 ms l’uno dall’altro${calmo ? ' con «riduci movimento»' : ''}: vale solo il primo`, async (t) => {
    const b = await banco(t);
    const p = await pagina(t, { calmo });
    const { via, id } = await b.lead('Negozio Esempio Tre Tocchi');
    await p.goto(`${b.base}${via}/tipo`);
    await pronta(p);
    const q = await centro(p, 'Abbigliamento donna');
    const t0 = Date.now();
    await dito(p, q); await finoA(p, t0, 400); await dito(p, q); await finoA(p, t0, 800); await dito(p, q);
    await p.waitForTimeout(1300);
    assert.deepEqual(await rispostaDi(b, id, 'tipo, punti, anni'), { tipo: 'donna', punti: null, anni: null });
  });
}

test('doppio tocco sulla fascia d’incasso: il secondo tocco non spunta «Non lo so» dello scontrino', async (t) => {
  const b = await banco(t);
  for (const calmo of [false, true]) {
    const p = await pagina(t, { calmo });
    for (const ms of [180, 450, 650, 900]) {
      const { via, id } = await b.lead();
      await rispondi(b.cliente(), via, 'priorita');
      await p.goto(`${b.base}${via}/fascia`);
      await pronta(p);
      const q = await centro(p, '25.000-50.000 €');
      const t0 = Date.now();
      await dito(p, q); await finoA(p, t0, ms); await dito(p, q);
      await p.getByRole('heading', { name: 'In media quanto spende un cliente quando compra?' }).waitFor();
      await pronta(p);
      assert.equal(await p.getByLabel('Non lo so').isChecked(), false, `${calmo ? 'riduci movimento, ' : ''}${ms} ms`);
      // Avanti senza aver scritto niente: errore sul campo, nessun «Non lo so» salvato.
      await avanti(p);
      await p.getByText('Scrivi un importo da 1 a 5.000 euro', { exact: false }).waitFor();
      assert.deepEqual(await rispostaDi(b, id, 'fascia, scontrino_cent, scontrino_non_so'), { fascia: 'f25_50', scontrino_cent: null, scontrino_non_so: 0 });
    }
  }
});

test('doppio tocco su Avanti e su Continua: la pagina dopo non si apre con l’errore, «Ecco cosa vedo» non si salta', async (t) => {
  const b = await banco(t);
  for (const calmo of [false, true]) {
    const p = await pagina(t, { calmo });
    for (const ms of [180, 450, 900]) {
      const dove = `${calmo ? 'riduci movimento, ' : ''}${ms} ms`;
      // Avanti dello scontrino: il secondo tocco cade su Avanti delle vendite, vuote.
      const uno = await b.lead();
      await rispondi(b.cliente(), uno.via, 'fascia');
      await p.goto(`${b.base}${uno.via}/scontrino`);
      await pronta(p);
      await p.getByLabel('Euro').fill('45');
      let q = await punto(p, p.getByRole('button', { name: 'Avanti' }));
      let t0 = Date.now();
      await dito(p, q); await finoA(p, t0, ms); await dito(p, q);
      await p.getByRole('heading', { name: 'In un giorno normale, quante vendite fai?' }).waitFor();
      await p.waitForTimeout(1000);
      assert.equal(await p.getByText('Scrivi un numero da 1 a 1.000', { exact: false }).count(), 0, `vendite con l’errore, ${dove}`);
      assert.match(p.url(), /\/vendite$/);
      // Avanti della 6b: il secondo tocco cade su «Continua» e salterebbe «Ecco cosa vedo» di Clienti che tornano.
      const due = await b.lead();
      await rispondi(b.cliente(), due.via, 'contatti');
      await p.goto(`${b.base}${due.via}/quanti`);
      await pronta(p);
      await p.getByLabel('Clienti nei contatti').fill('350');
      q = await punto(p, p.getByRole('button', { name: 'Avanti' }));
      t0 = Date.now();
      await dito(p, q); await finoA(p, t0, ms); await dito(p, q);
      await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();
      await p.waitForTimeout(1000);
      assert.match(p.url(), /\/ecco-tornano$/, `«Ecco cosa vedo» saltato, ${dove}`);
      assert.equal((await rispostaDi(b, due.id, 'quanti'))['quanti'], 350);
      // Continua di «Ecco cosa vedo» Vendite: il secondo tocco cade su Avanti della merce, vuota.
      const tre = await b.lead();
      await rispondi(b.cliente(), tre.via, 'giorni');
      await p.goto(`${b.base}${tre.via}/ecco-vendite`);
      await pronta(p);
      q = await punto(p, p.getByRole('link', { name: 'Continua' }));
      t0 = Date.now();
      await dito(p, q); await finoA(p, t0, ms); await dito(p, q);
      await p.getByRole('heading', { name: 'Quanto vale la merce fra negozio e magazzino, a prezzo di costo?' }).waitFor();
      await p.waitForTimeout(1000);
      assert.equal(await p.locator('.av-err').count(), 0, `merce con l’errore, ${dove}`);
    }
  }
});

test('doppio tocco su «Prenota la call»: resta la conferma, una prenotazione sola', async (t) => {
  const b = await banco(t);
  const orari = ['mer 9 dicembre, 10:00', 'mer 9 dicembre, 11:00', 'mer 9 dicembre, 12:00', 'mer 9 dicembre, 13:00', 'mer 9 dicembre, 14:00', 'mer 9 dicembre, 15:00'];
  let k = 0;
  for (const calmo of [false, true]) {
    const p = await pagina(t, { calmo });
    for (const ms of [180, 450, 900]) {
      const { via, id } = await b.lead();
      await rispondi(b.cliente(), via);
      await p.goto(`${b.base}${via}/prenota`);
      await pronta(p);
      await p.getByRole('radio', { name: orari[k++] ?? '' }).check();
      const q = await punto(p, p.getByRole('button', { name: 'Prenota la call' }));
      const t0 = Date.now();
      await dito(p, q); await finoA(p, t0, ms); await dito(p, q);
      await p.getByRole('heading', { name: 'Call prenotata' }).waitFor();
      await p.waitForTimeout(1000);
      assert.equal(await p.getByRole('heading', { level: 1 }).innerText(), 'Call prenotata', `${calmo ? 'riduci movimento, ' : ''}${ms} ms`);
      assert.equal(Number((await riga(b.db, 'select count(*) as n from prenotazioni where radiografia_id = $1', [id]))?.['n']), 1);
    }
  }
});

test('doppio tocco senza JavaScript: il server non salva la risposta che cade sulla domanda dopo', async (t) => {
  const b = await banco(t, undefined, { frettaVera: true });
  const p = await pagina(t, { js: false });
  for (const ms of [60, 180, 320]) {
    const { via, id } = await b.lead();
    await p.goto(`${b.base}${via}/tipo`);
    await p.waitForTimeout(500);
    const q = await centro(p, 'Abbigliamento donna');
    const t0 = Date.now();
    await dito(p, q); await finoA(p, t0, ms); await dito(p, q);
    await p.waitForTimeout(1000);
    assert.deepEqual(await rispostaDi(b, id, 'tipo, punti'), { tipo: 'donna', punti: null }, `${ms} ms`);
    assert.equal(await p.getByRole('heading', { level: 1 }).innerText(), 'Quanti punti vendita?');
  }
});

test('l’attesa all’arrivo si vede (risposte e bottoni più chiari, poi vivi) e il rovescio: un tocco per domanda appena le risposte sono vive passa sempre', async (t) => {
  const b = await banco(t);
  for (const calmo of [false, true]) {
    const p = await pagina(t, { calmo });
    const { via, id } = await b.lead();
    await p.goto(`${b.base}${via}/tipo`);
    const chiaro = () => p.locator('.scelte').evaluate((e) => Number(getComputedStyle(e).opacity));
    assert.ok(await chiaro() < 0.6, 'appena arrivata, le risposte sono più chiare');
    await pronta(p);
    await p.waitForTimeout(250); // la dissolvenza (120 ms) è finita
    assert.equal(await chiaro(), 1);
    // Un tocco col dito per domanda, appena la pagina è viva: tutte le risposte si salvano.
    for (const [testo, titolo] of [['Calzature', 'Quanti punti vendita?'], ['2-3', 'Da quanti anni sei aperto?'], ['2-5', 'Cosa vuoi risolvere per primo?'], ['Più clienti nuovi', 'Quanto incassi in un mese normale, IVA inclusa?'], ['più di 50.000 €', 'In media quanto spende un cliente quando compra?']] as const) {
      await pronta(p);
      await dito(p, await centro(p, testo));
      await p.getByRole('heading', { name: titolo }).waitFor();
    }
    assert.deepEqual(await rispostaDi(b, id, 'tipo, punti, anni, priorita, fascia'), { tipo: 'calzature', punti: 'due_tre', anni: 'da2a5', priorita: 'nuovi', fascia: 'oltre50' }, calmo ? 'riduci movimento' : 'normale');
  }
});

// ---------- Cambio di schermata senza ricaricare (Riccardo, 19/12/2026: su iPhone suonava solo il clic, non il risultato) ----------
/**
 * Safari su iPhone: in ogni pagina nuova l'audio resta bloccato finché non la si tocca, anche se quella prima era stata toccata.
 * Chromium è più permissivo, quindi qui si imita la regola di iPhone: `resume` funziona solo dopo un clic in questo documento.
 */
async function comeIphone(p: Page) {
  await p.addInitScript(() => {
    const w = window as unknown as { suoni: string[]; toccata: boolean };
    w.suoni = [];
    w.toccata = false;
    addEventListener('click', () => { w.toccata = true; }, true);
    const stato = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state');
    Object.defineProperty(BaseAudioContext.prototype, 'state', { get() { return w.toccata ? stato?.get?.call(this) as string : 'suspended'; } });
    const resume = Object.getOwnPropertyDescriptor(AudioContext.prototype, 'resume')?.value as (this: AudioContext) => Promise<void>;
    AudioContext.prototype.resume = function () { return w.toccata ? resume.call(this) : new Promise(() => null); };
    document.addEventListener('av-suono', (e) => { w.suoni.push((e as CustomEvent<{ nome: string }>).detail.nome); });
  });
}
const sentiti = (p: Page) => p.evaluate(() => (window as unknown as { suoni: string[] }).suoni);

test('come su iPhone (audio bloccato in ogni pagina nuova): suonano «Ecco cosa vedo» dopo una risposta e il risultato', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  await rispondi(b.cliente(), via);
  for (const calmo of [false, true]) {
    const p = await pagina(t, { calmo });
    await comeIphone(p);
    await p.goto(`${b.base}${via}/vecchia`);
    await tocca(p, '10-30%');
    await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();
    await p.waitForFunction(() => (window as unknown as { suoni: string[] }).suoni.includes('approfondire'), undefined, { timeout: 2000 });
    await p.goto(`${b.base}${via}/ecco-numeri`);
    assert.deepEqual(await sentiti(p), []); // aperta senza un tocco: zitta
    await pronta(p);
    await p.getByRole('link', { name: 'Vedi la tua radiografia' }).click();
    await p.waitForFunction(() => (window as unknown as { suoni: string[] }).suoni.some((s) => s.startsWith('chiusura')), undefined, { timeout: 2000 });
    assert.match(p.url(), /\/risultato$/);
    assert.match(await p.title(), /Radiografia/);
    assert.equal(await p.evaluate(() => document.activeElement?.tagName), 'H1'); // chi usa la voce sente dov'è arrivato
  }
});

test('cambio di schermata: Indietro e Avanti del browser mostrano la schermata giusta; se la richiesta cade il modulo parte lo stesso e salva una volta', async (t) => {
  const b = await banco(t);
  const { via, id } = await b.lead();
  const p = await pagina(t);
  await p.goto(`${b.base}${via}/tipo`);
  await tocca(p, 'Abbigliamento donna');
  await p.getByRole('heading', { name: 'Quanti punti vendita?' }).waitFor();
  assert.match(p.url(), /\/punti$/);
  await p.goBack();
  await p.getByRole('heading', { name: 'Che negozio hai?' }).waitFor();
  await p.goForward();
  await p.getByRole('heading', { name: 'Quanti punti vendita?' }).waitFor();
  // La rete cade sulla richiesta fatta dal JavaScript, non su quella normale del browser.
  let cadute = 0;
  await p.route(`**${via}/punti`, (r) => {
    if (r.request().method() === 'POST' && r.request().resourceType() === 'fetch') { cadute++; return r.abort(); }
    return r.continue();
  });
  await tocca(p, '1');
  await p.getByRole('heading', { name: 'Da quanti anni sei aperto?' }).waitFor();
  assert.equal(cadute, 1);
  assert.deepEqual({ ...(await riga(b.db, 'select tipo, punti, anni from risposte where radiografia_id = $1', [id])) }, { tipo: 'donna', punti: 'uno', anni: null });
});

test('«Privacy e dati aziendali» è chiuso e si apre con un tocco, anche senza JavaScript', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  for (const js of [true, false]) {
    const p = await pagina(t, { js });
    await p.goto(b.base + via);
    const testo = p.locator('.firma p');
    assert.equal(await testo.isVisible(), false);
    if (js) await pronta(p);
    await p.getByText('Privacy e dati aziendali').click();
    await testo.waitFor({ state: 'visible' });
    assert.equal(await p.locator('.firma a[href="/privacy"]').isVisible(), true);
    if (js) await aPosto(p, 'apertura con la privacy aperta');
  }
});

test('ringraziamento: «Aggiungi al calendario» scarica il file e la pagina resta viva; biglietto, passi e axe con e senza JavaScript e con «riduci movimento»', async (t) => {
  const b = await banco(t);
  const { via } = await b.lead();
  const c = b.cliente();
  await rispondi(c, via);
  await c.chiama(`${via}/prenota`, { orario: '2026-12-09T11:00' });
  for (const [js, calmo] of [[true, false], [true, true], [false, false]] as const) {
    const p = await pagina(t, { js, calmo });
    await p.goto(`${b.base}${via}/prenotata`);
    await p.getByRole('heading', { level: 1, name: 'Call prenotata' }).waitFor();
    assert.match(await p.locator('.quando').innerText(), /mer 9 dicembre, 11:00/);
    assert.equal(await p.locator('.passi-grazie li').count(), 3);
    assert.equal(await p.getByRole('link', { name: 'La tua radiografia' }).count(), 1);
    // Con «riduci movimento» i coriandoli non ci sono e nessuna animazione resta accesa.
    if (calmo) {
      assert.equal(await p.evaluate(() => Number(getComputedStyle(document.querySelector('.coriandoli i') as Element).opacity)), 0);
      assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), 0);
    }
    if (js) {
      await pronta(p);
      const [file] = await Promise.all([p.waitForEvent('download'), p.getByRole('link', { name: 'Aggiungi al calendario' }).click()]);
      assert.equal(file.suggestedFilename(), 'call-abbigliamento-vincente.ics');
      await p.waitForTimeout(200);
      assert.equal(await p.evaluate(() => document.documentElement.classList.contains('rx-partita')), false, 'il download non deve fermare la pagina');
    }
    if (js) await aPosto(p, `ringraziamento${js ? '' : ' senza JavaScript'}${calmo ? ', riduci movimento' : ''}`);
  }
});
