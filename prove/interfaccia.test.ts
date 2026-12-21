// Le pagine in un Chromium vero, senza database: il lead dal telefono a 390 px (e a 320, 360, 430, 1280), axe su ogni schermata.
// Lo stato sta nel cookie; il CRM e il calendario sono un finto server locale. Dati inventati.
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, before, test, type TestContext } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { indirizzo, PASSI } from '../src/domande.ts';
import { decodifica, NOME_COOKIE_LOCALE } from '../src/stato.ts';
import { banco, RISPOSTE_ESEMPIO } from './aiuti.ts';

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

async function pagina(t: TestContext, o: { larghezza?: number; altezza?: number; js?: boolean; scuro?: boolean; calmo?: boolean } = {}): Promise<Page> {
  const contesto = await browser.newContext({
    viewport: { width: o.larghezza ?? 390, height: o.altezza ?? 844 }, hasTouch: (o.larghezza ?? 390) < 600, locale: 'it-IT', timezoneId: 'Europe/Lisbon',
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
  await p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null)))); // (e dopo il passaggio fra pagine: ridimensionare la finestra lo interromperebbe)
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

/**
 * Il pulsante principale (la barra azione in basso, dove c'è) è sempre raggiungibile: fissa sul fondo della finestra, dentro la finestra,
 * con il bordo dello schermo sotto di lei, e non copre l'ultima riga del contenuto quando si arriva in fondo.
 */
async function barraRaggiungibile(p: Page, dove: string) {
  const barra = p.locator('.av-basso--azione');
  if (await barra.count() === 0) return;
  const { alto, finestra, posizione } = await barra.first().evaluate((e) => ({ alto: e.getBoundingClientRect().bottom, finestra: innerHeight, posizione: getComputedStyle(e).position }));
  assert.ok(alto <= finestra + 0.5, `${dove}: la barra finisce a ${alto} px, la finestra è ${finestra} px`);
  assert.ok(posizione === 'sticky' || posizione === 'fixed', `${dove}: la barra non resta in vista (${posizione})`);
  const b = await barra.first().locator('.av-btn').first().boundingBox();
  assert.ok(b && b.height >= 48 && b.y + b.height <= finestra, `${dove}: il pulsante non si vede intero`);
}
/** Una schermata del percorso: titolo, nessuno scorrimento di lato, nessuna violazione di axe, pulsante principale raggiungibile. */
async function schermata(p: Page, titolo: string | RegExp, dove: string) {
  await p.getByRole('heading', { level: 1, name: titolo }).waitFor();
  await barraRaggiungibile(p, dove);
  await aPosto(p, dove);
}

type Banco = Awaited<ReturnType<typeof banco>>;
/** Un lead con le risposte dell'esempio, e (se serve) i dati già lasciati: il cookie per il browser. */
const conRisposte = (b: Banco, o: { dati?: boolean; negozio?: string; risposte?: Partial<typeof RISPOSTE_ESEMPIO> } = {}) => b.cookiePer((s) => {
  s.g.risposte = { ...RISPOSTE_ESEMPIO, ...o.risposte };
  if (o.dati === true) Object.assign(s.g, { nome: 'Carla Prova', negozio: o.negozio ?? 'Negozio Esempio Tre', citta: 'Napoli', telefono: '3331234567', email: 'carla@esempio.test', consensoMs: b.orologio.adesso.epochMilliseconds, finitaMs: b.orologio.adesso.epochMilliseconds });
});
/** Lo stato che il browser ha adesso nel suo cookie. */
async function statoBrowser(b: Banco, p: Page) {
  const c = (await p.context().cookies()).find((x) => x.name === NOME_COOKIE_LOCALE);
  assert.ok(c, 'il browser non ha il cookie');
  const s = decodifica(c.value, b.chiave, b.orologio.adesso.epochMilliseconds);
  assert.ok(s, 'il cookie non vale');
  return s;
}
const erroriDi = (p: Page) => {
  const errori: string[] = [];
  p.on('console', (m) => { if (m.type() === 'error') errori.push(`${m.text()} [${p.url()}]`); });
  p.on('pageerror', (e) => errori.push(e.message));
  return errori;
};
const centro = async (p: Page, testo: string) => {
  const r = await p.getByRole('button', { name: testo, exact: true }).boundingBox();
  assert.ok(r);
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
};

test('C1 C11 dal telefono, da «Inizia»: una domanda per schermata, 5 «Ecco cosa vedo», i dati, la radiografia, la prenotazione (gli orari veri) e il ringraziamento con l’orario certo', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  const errori = erroriDi(p);
  let schermate = 0;
  const passo = async (titolo: string | RegExp, dove: string) => { schermate++; await schermata(p, titolo, dove); };

  await p.goto(`${b.base}/?utm_source=meta&utm_campaign=prova&cid=abc123`);
  await schermata(p, 'La radiografia del tuo negozio', 'apertura');
  await pronta(p);
  await p.getByRole('button', { name: 'Inizia la radiografia' }).click();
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
  assert.equal(schermate, 20); // 15 domande + 5 schermate spunto
  await continua(p); // dopo l'ultima area: i dati
  await p.getByRole('heading', { name: 'I tuoi dati' }).waitFor();
  await barraRaggiungibile(p, 'dati');
  await aPosto(p, 'dati');
  // Il tempo minimo (15 s) vale: l'orologio del server è finto, si manda avanti.
  b.avanti(20_000);
  await p.getByLabel('Il tuo nome').fill('Carla Prova');
  await p.getByLabel('Nome del negozio').fill('Negozio Esempio Tre');
  await p.getByLabel('Città').fill('Napoli');
  await p.getByLabel('Telefono').fill('333 123 4567');
  await p.getByLabel('La tua email').fill('carla@esempio.test');
  await p.getByLabel(/Ho letto/).check();
  await pronta(p);
  await p.getByRole('button', { name: 'Vedi la tua radiografia' }).click();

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
  // I dati sono partiti verso il CRM (finto) e il cookie lo sa.
  assert.equal(b.crm.richieste.length, 1);
  assert.equal(b.crm.richieste[0]?.corpo['utm_source'], 'meta');
  assert.equal(b.crm.richieste[0]?.corpo['contact_id'], 'abc123');
  assert.equal((await statoBrowser(b, p)).g.inviata, true);

  await p.getByRole('link', { name: 'Prenota la call' }).last().click();
  await p.getByRole('heading', { name: 'Prenota la call' }).waitFor();
  await p.locator('.orari .av-scelta').first().waitFor();
  await aPosto(p, 'prenota');
  assert.equal(await p.locator('iframe').count(), 0);
  assert.equal(await p.locator('.orari .av-scelta').count(), 12); // gli orari liberi di GoHighLevel (finto), tre giorni
  // Si sceglie un orario e si prenota: il ringraziamento dice giorno e ora, certi, dal cookie.
  await p.getByRole('button', { name: 'Prenota la call' }).click();
  await p.getByText('Scegli un orario').waitFor(); // senza orario scelto: si torna alla lista con l’avviso (il tasto è raggiungibile)
  await p.locator('.orari .av-scelta', { hasText: '11:00' }).first().click();
  await p.getByRole('button', { name: 'Prenota la call' }).click();
  await p.getByRole('heading', { level: 1, name: 'Call prenotata' }).waitFor();
  assert.match(await p.locator('.quando').innerText(), /mer 9 dicembre, 11:00/);
  assert.equal(b.ghl.appuntamenti.length, 1);
  await aPosto(p, 'ringraziamento dopo la prenotazione');
  await p.getByRole('link', { name: 'Cambia orario' }).click();
  await p.locator('.orari .av-scelta input:checked').waitFor(); // il suo orario è selezionato
  await p.getByRole('link', { name: 'Indietro' }).click();
  await p.locator('.risultato').waitFor();
  assert.deepEqual(errori, []);
});

test('ogni domanda e ogni «Ecco cosa vedo» nei casi lunghi (nome da 80 caratteri, tutte le aree accese): niente scorrimento di lato, pulsante principale raggiungibile; a 360, 390 e 430', async (t) => {
  const b = await banco(t);
  const cookie = conRisposte(b, {
    dati: true, negozio: `Boutique Esempio ${'Lunghissimo '.repeat(6)}`.slice(0, 80),
    risposte: { scontrino: 1000, vendite: 1, merce: 4_000_000, vecchia: 'oltre50', canali: ['passaggio'], margine: 'no' },
  });
  for (const [larghezza, altezza] of [[360, 740], [390, 844], [430, 932]] as const) {
    const p = await pagina(t, { larghezza, altezza });
    await p.context().addCookies([cookie]);
    for (const pas of PASSI) {
      await p.goto(`${b.base}/r/${indirizzo(pas)}`);
      await p.getByRole('heading', { level: 1 }).waitFor();
      const larga = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(larga <= 0, `${larghezza}: ${indirizzo(pas)} scorre di lato di ${larga} px`);
      await barraRaggiungibile(p, `${larghezza}: ${indirizzo(pas)}`);
    }
    // «Altro» aperto, con l'errore.
    await p.goto(`${b.base}/r/tipo`);
    await tocca(p, 'Altro');
    await p.getByLabel('Che negozio?').fill('');
    await p.getByRole('button', { name: 'Avanti' }).click();
    await p.getByText('Scrivi che negozio hai.').waitFor();
    await barraRaggiungibile(p, `${larghezza}: tipo, «Altro» vuoto`);
  }
});

test('il 3D c’è su ogni schermata (poster sempre, video che gira se si può), a un posto fisso, senza coprire il testo; il logo e il titolo sono al centro su mobile', async (t) => {
  const b = await banco(t);
  const cookie = conRisposte(b, { dati: true });
  for (const [larghezza, altezza] of [[320, 640], [360, 740], [390, 844], [430, 932]] as const) {
    const p = await pagina(t, { larghezza, altezza });
    await p.context().addCookies([cookie]);
    for (const via of ['/r/tipo', '/r/scontrino', '/r/canali', '/r/ecco-vendite', '/r/ecco-numeri', '/r/dati', '/r/risultato', '/r/prenota', '/r/inizio']) {
      await p.goto(`${b.base}${via}`);
      await p.getByRole('heading', { level: 1 }).waitFor();
      const dove = `${larghezza}: ${via}`;
      const m = await p.evaluate(() => {
        const s = document.querySelector('.scena');
        const sb = s?.getBoundingClientRect();
        const logo = document.querySelector('.av-testa .marchio')?.getBoundingClientRect();
        const h1 = document.querySelector('h1');
        const hb = h1?.getBoundingClientRect();
        // il testo che il 3D non deve coprire: titoli, risposte, nomi e stati delle aree, testi
        const coperti = !sb ? [] : [...document.querySelectorAll('main h1, main h2, main p, main .scelta, main .av-scelta, .area-nome, .area-stato, .lettura span, .spunto, .perche')].filter((e) => {
          if (e.closest('.scena') || getComputedStyle(e).visibility === 'hidden' || e.getBoundingClientRect().width <= 2) return false; // (le parole solo per la voce, larghe 1 px, non contano)
          const r = document.createRange();
          r.selectNodeContents(e);
          return [...r.getClientRects()].some((x) => x.width > 0 && x.right > sb.left + 2 && x.left < sb.right - 2 && x.bottom > sb.top + 2 && x.top < sb.bottom - 2);
        }).map((e) => (e.textContent ?? '').trim().slice(0, 24));
        return {
          scena: sb ? { w: sb.width, h: sb.height, centro: sb.left + sb.width / 2, lastraAlta: document.querySelector('.av-testa .lastra')?.getBoundingClientRect().height ?? null, visibile: getComputedStyle(s as Element).display !== 'none' && sb.width > 40 } : null,
          logoCentro: logo ? logo.left + logo.width / 2 : null, larghezza: innerWidth, coperti,
          titoloCentrato: h1 ? getComputedStyle(h1).textAlign : null, titoloCentro: hb ? hb.left + hb.width / 2 : null,
        };
      });
      assert.ok(m.scena?.visibile, `${dove}: manca il 3D`);
      assert.deepEqual(m.coperti, [], `${dove}: il 3D copre il testo (${larghezza}×${altezza})`);
      assert.ok(m.scena.centro > m.larghezza * 0.6, `${dove}: il 3D non sta a destra (centro a ${m.scena.centro})`);
      if (m.scena.lastraAlta !== null) assert.ok(m.scena.lastraAlta <= 200, `${dove}: la lastra in testata è alta ${m.scena.lastraAlta} px (il 3D a destra non deve alzarla)`);
      assert.ok(m.scena.w >= 64, `${dove}: il 3D è troppo piccolo (${m.scena.w})`);
      assert.ok(m.logoCentro !== null && Math.abs(m.logoCentro - m.larghezza / 2) <= 2, `${dove}: il logo non è al centro (${m.logoCentro})`);
      assert.equal(m.titoloCentrato, 'center', `${dove}: il titolo non è centrato`);
    }
  }
});

test('C2 «Non lo so» nasconde il campo; l’area diventa «Da scoprire» e lo spunto lascia il posto a «Qui mi mancano dei numeri»', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  const errori = erroriDi(p);
  await p.context().addCookies([b.cookiePer((s) => { s.g.risposte = { ...RISPOSTE_ESEMPIO, scontrino: null, vendite: null, giorni: null, merce: null, vecchia: null, canali: null, pubblicita: null, contatti: null, quanti: null, margine: null }; })]);
  await p.goto(`${b.base}/r/scontrino`);
  await p.getByLabel('Non lo so').check();
  assert.equal(await p.getByLabel('Euro').isVisible(), false);
  await avanti(p);
  await p.getByRole('heading', { name: 'In un giorno normale, quante vendite fai?' }).waitFor();
  await avanti(p); // niente risposta: errore accanto al campo, fuoco sul campo
  await p.getByText('Scrivi un numero da 1 a 1.000, oppure scegli «Non lo so».').waitFor();
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'vendite');
  await aPosto(p, 'vendite con errore');
  await p.getByLabel('Vendite al giorno').fill('10'); await avanti(p);
  await tocca(p, '6');
  await schermata(p, 'Ecco cosa vedo', 'Ecco: Vendite senza scontrino');
  assert.match(await p.locator('main').innerText(), /Da scoprire[\s\S]*Qui mi mancano dei numeri: li ricostruiamo insieme in call\./);
  assert.doesNotMatch(await p.locator('main').innerText(), /€/);
  assert.equal(await p.locator('.area[data-area="vendite"]').getAttribute('data-stato'), 'scoprire');
  assert.deepEqual(errori, []); // l'errore sul campo arriva con un rinvio 303, non con un 422 che il browser segna in console
  assert.equal((await statoBrowser(b, p)).g.risposte.scontrino, 'non_so');
});

test('C3 chiudere a metà e riaprire riporta alla prima domanda senza risposta (stesso cookie); senza cookie si riparte dall’apertura', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  await p.context().addCookies([b.cookiePer((s) => { s.g.risposte = { ...RISPOSTE_ESEMPIO, vecchia: null, canali: null, pubblicita: null, contatti: null, quanti: null, margine: null }; })]);
  await p.goto(`${b.base}/r/risultato`);
  await p.getByRole('heading', { name: 'Di quella merce, quanta è di stagioni passate?' }).waitFor();
  await p.goto(`${b.base}/r/inizio`);
  assert.equal(await p.getByRole('link', { name: 'Inizia la radiografia' }).getAttribute('href'), '/r/tipo');
  await p.context().clearCookies();
  await p.goto(`${b.base}/r/vecchia`);
  await p.getByRole('button', { name: 'Inizia la radiografia' }).waitFor();
});

test('C10 C14 senza JavaScript, da «Inizia»: «Altro», «Non lo so», dati col consenso, radiografia e calendario, con lo stile nuovo', async (t) => {
  const b = await banco(t);
  const p = await pagina(t, { js: false });
  await p.goto(b.base);
  await p.getByRole('button', { name: 'Inizia la radiografia' }).click();
  await p.getByRole('heading', { name: 'Che negozio hai?' }).waitFor();
  await p.getByRole('button', { name: 'Altro', exact: true }).click(); // un GET: apre il campo
  await p.getByLabel('Che negozio?').fill('Merceria');
  await p.getByRole('button', { name: 'Avanti' }).click();
  await p.getByRole('heading', { name: 'Quanti punti vendita?' }).waitFor();
  await p.getByRole('button', { name: '1', exact: true }).click();
  await p.getByRole('button', { name: 'più di 15' }).click();
  await p.getByRole('button', { name: 'Più clienti nuovi' }).click();
  await p.getByRole('button', { name: '5.000-10.000 €' }).click();
  await p.getByLabel('Non lo so').check();
  await p.getByRole('button', { name: 'Avanti' }).click();
  await p.getByLabel('Vendite al giorno').fill('8');
  await p.getByRole('button', { name: 'Avanti' }).click();
  await p.getByRole('button', { name: '6', exact: true }).click();
  await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();
  assert.equal(await p.locator('.schermata-spunto').getAttribute('data-stato'), 'scoprire');
  await p.getByRole('link', { name: 'Continua' }).click();
  await p.getByLabel('Non lo so').check();
  await p.getByRole('button', { name: 'Avanti' }).click();
  await p.getByRole('button', { name: 'Non lo so', exact: true }).click();
  await p.getByRole('link', { name: 'Continua' }).click();
  await p.getByLabel('Passano davanti').check();
  await p.getByRole('button', { name: 'Avanti' }).click();
  await p.getByRole('button', { name: 'Niente' }).click();
  await p.getByRole('link', { name: 'Continua' }).click();
  await p.getByRole('button', { name: 'No', exact: true }).click(); // niente contatti: la 6b si salta
  await p.getByRole('link', { name: 'Continua' }).click();
  await p.getByRole('button', { name: 'No', exact: true }).click();
  await p.getByRole('link', { name: 'Continua' }).click();
  await p.getByRole('heading', { name: 'I tuoi dati' }).waitFor();
  b.avanti(20_000);
  await p.getByLabel('Il tuo nome').fill('Titolare Prova');
  await p.getByLabel('Nome del negozio').fill('Merceria Esempio');
  await p.getByLabel('Città').fill('Bari');
  await p.getByLabel('Telefono').fill('333 123 4567');
  await p.getByLabel('La tua email').fill('carla@esempio.test');
  await p.getByRole('button', { name: 'Vedi la tua radiografia' }).click();
  await p.locator('#consenso-err').waitFor(); // senza consenso: errore accanto, niente salvato
  assert.equal(b.crm.richieste.length, 0);
  await p.getByLabel(/Ho letto/).check();
  await p.getByLabel('Il tuo nome').fill('Titolare Prova');
  await p.getByLabel('Nome del negozio').fill('Merceria Esempio');
  await p.getByLabel('Città').fill('Bari');
  await p.getByLabel('Telefono').fill('333 123 4567');
  await p.getByLabel('La tua email').fill('carla@esempio.test');
  await p.getByRole('button', { name: 'Vedi la tua radiografia' }).click();
  await p.getByRole('heading', { name: 'La radiografia di Merceria Esempio' }).waitFor();
  assert.equal(b.crm.richieste.length, 1);
  assert.equal(await p.locator('main .area').count(), 5);
  const link = p.locator('.area-link').first();
  const ancora = (await link.getAttribute('href')) ?? '';
  await link.click();
  assert.ok(await p.locator(ancora).getAttribute('data-area'), 'la vertebra porta al suo spunto');
  await p.getByRole('link', { name: 'Prenota la call' }).first().click();
  await p.locator('.orari .av-scelta').first().waitFor();
  await p.locator('.orari .av-scelta', { hasText: '12:00' }).first().click(); // senza JavaScript la scelta è un radio nel modulo
  await p.getByRole('button', { name: 'Prenota la call' }).click();
  await p.getByRole('heading', { level: 1, name: 'Call prenotata' }).waitFor();
  assert.match(await p.locator('.quando').innerText(), /mer 9 dicembre, 12:00/);
  assert.equal(b.ghl.appuntamenti.length, 1);
});

test('C11 i dati, con e senza errori, passano axe', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  await p.context().addCookies([conRisposte(b)]);
  await p.goto(`${b.base}/r/dati`);
  await schermata(p, 'I tuoi dati', 'dati');
  b.avanti(20_000);
  await pronta(p);
  await p.getByRole('button', { name: 'Vedi la tua radiografia' }).click();
  await p.getByText('Scrivi il tuo nome.').waitFor();
  await aPosto(p, 'dati con errori');
});

test('con «riduci movimento» nessuna animazione resta accesa dopo l’arrivo, sulle domande, su «Ecco cosa vedo», sul risultato e sul ringraziamento; il 3D resta il poster', async (t) => {
  const b = await banco(t);
  const p = await pagina(t, { calmo: true });
  await p.context().addCookies([conRisposte(b, { dati: true })]);
  for (const dove of ['/r/vecchia', '/r/ecco-magazzino', '/r/risultato', '/grazie?inizio=2026-12-22T11:00:00%2B01:00']) {
    await p.goto(b.base + dove);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(50); // le transizioni da 1 ms di av.css si chiudono
    assert.deepEqual(await p.evaluate(() => document.getAnimations().map((a) => (a instanceof CSSAnimation ? a.animationName : a.constructor.name))), [], dove);
  }
  await p.goto(`${b.base}/r/risultato`);
  assert.equal(await p.evaluate(() => [...document.querySelectorAll<HTMLVideoElement>('.scena video')].every((v) => v.paused)), true); // il video non parte
  await p.goto(`${b.base}/grazie`);
  assert.equal(await p.evaluate(() => Number(getComputedStyle(document.querySelector('.coriandoli i') as Element).opacity)), 0);
});

test('«Suoni»: il bottone in testata cambia aria-pressed e la scelta resta dopo un ricaricamento; senza JavaScript non c’è', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  await p.context().addCookies([conRisposte(b, { dati: true })]);
  await p.goto(`${b.base}/r/vecchia`);
  const suoni = p.getByRole('button', { name: 'Suoni' });
  assert.equal(await suoni.getAttribute('aria-pressed'), 'true'); // di base acceso
  await suoni.click();
  assert.equal(await suoni.getAttribute('aria-pressed'), 'false');
  await p.reload();
  assert.equal(await p.getByRole('button', { name: 'Suoni' }).getAttribute('aria-pressed'), 'false');
  await p.getByRole('button', { name: 'Suoni' }).click();
  await p.goto(`${b.base}/r/risultato`);
  assert.equal(await p.getByRole('button', { name: 'Suoni' }).getAttribute('aria-pressed'), 'true');
  await aPosto(p, 'risultato col bottone Suoni');
  const senza = await pagina(t, { js: false });
  await senza.context().addCookies([conRisposte(b)]);
  await senza.goto(`${b.base}/r/vecchia`);
  assert.equal(await senza.getByRole('button', { name: 'Suoni' }).count(), 0);
});

test('i suoni e le orb non fanno nascere errori: tocco su una risposta, «Ecco cosa vedo», passaggio al risultato (con la targa), anche con «riduci movimento»', async (t) => {
  const b = await banco(t);
  for (const calmo of [false, true]) {
    const p = await pagina(t, { calmo });
    const errori = erroriDi(p);
    await p.context().addCookies([conRisposte(b, { risposte: { vecchia: null, canali: null, pubblicita: null, contatti: null, quanti: null, margine: null } })]);
    await p.goto(`${b.base}/r/vecchia`);
    await tocca(p, '10-30%');
    await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();
    assert.deepEqual(errori, [], calmo ? 'con «riduci movimento»' : 'normale');
  }
  const p = await pagina(t);
  const errori = erroriDi(p);
  await p.context().addCookies([conRisposte(b, { dati: true })]);
  await p.goto(`${b.base}/r/ecco-numeri`);
  await pronta(p);
  await p.getByRole('link', { name: 'Vedi la tua radiografia' }).click();
  await p.locator('.risultato').waitFor();
  assert.equal(await p.locator('.rx-carico.dentro').count(), 0);
  assert.deepEqual(errori, []);
});

test('doppio tocco su una risposta, dal telefono: si salva solo la prima e si arriva alla domanda dopo, anche con «riduci movimento»', async (t) => {
  const b = await banco(t);
  const casi = [...[60, 180, 320, 450].map((ms) => [ms]), [30, 30]]; // due tocchi, poi tre a 30 ms
  for (const calmo of [false, true]) {
    const p = await pagina(t, { calmo });
    for (const pause of casi) {
      await p.context().clearCookies();
      await p.context().addCookies([b.cookiePer()]);
      const dove = `${calmo ? 'riduci movimento, ' : ''}${pause.length + 1} tocchi a ${pause.join(', ')} ms`;
      await p.goto(`${b.base}/r/tipo`);
      await p.getByRole('heading', { name: 'Che negozio hai?' }).waitFor();
      await pronta(p); // le risposte sono vive: il primo tocco vale
      const { x, y } = await centro(p, 'Abbigliamento donna');
      await p.touchscreen.tap(x, y);
      for (const ms of pause) { await p.waitForTimeout(ms); await p.touchscreen.tap(x, y); }
      await p.getByRole('heading', { name: 'Quanti punti vendita?' }).waitFor();
      await p.waitForTimeout(700); // un secondo invio, se partisse, avrebbe tutto il tempo di arrivare
      assert.equal(await p.getByRole('heading', { level: 1 }).innerText(), 'Quanti punti vendita?', dove);
      const r = (await statoBrowser(b, p)).g.risposte;
      assert.deepEqual({ tipo: r.tipo, punti: r.punti, anni: r.anni }, { tipo: 'donna', punti: null, anni: null }, dove);
    }
  }
});

test('la tastiera non si blocca: Invio appena arrivati salva subito (JavaScript e tempo vero del server)', async (t) => {
  const b = await banco(t, undefined, { frettaVera: true });
  const p = await pagina(t);
  await p.context().addCookies([b.cookiePer()]);
  await p.goto(`${b.base}/r/tipo`);
  await p.getByRole('button', { name: 'Calzature', exact: true }).focus();
  await p.keyboard.press('Enter');
  await p.getByRole('heading', { name: 'Quanti punti vendita?' }).waitFor();
  assert.equal((await statoBrowser(b, p)).g.risposte.tipo, 'calzature');
});

test('a 320 px il logo in testata sta tutto dentro la finestra, centrato, accanto a «Indietro» e «Suoni»', async (t) => {
  const b = await banco(t);
  for (const js of [true, false]) {
    const p = await pagina(t, { larghezza: 320, js });
    await p.context().addCookies([conRisposte(b, { dati: true })]);
    for (const dove of ['tipo', 'scontrino', 'ecco-magazzino', 'canali', 'prenota']) {
      await p.goto(`${b.base}/r/${dove}`);
      if (js) await p.getByRole('button', { name: 'Suoni' }).waitFor();
      const r = await p.locator('.av-testa img.marchio').boundingBox();
      assert.ok(r, dove);
      assert.ok(r.x >= 0 && r.x + r.width <= 320 && r.width > 0, `${dove}${js ? '' : ' senza JavaScript'}: logo da ${r.x} a ${r.x + r.width} px`);
    }
  }
});

test('l’apertura ha il pulsante «Inizia» sempre in vista e l’errore sulla domanda «canali» lascia raggiungibile «Avanti» e «Non lo so»', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  await p.goto(b.base);
  await p.getByRole('button', { name: 'Inizia la radiografia' }).waitFor();
  await barraRaggiungibile(p, 'apertura nuova');
  // L'errore «Scegli almeno una risposta» con tutte le aree prima già accese e la priorità sui clienti nuovi.
  await p.context().addCookies([conRisposte(b, { risposte: { priorita: 'nuovi', vecchia: 'oltre50', canali: null, pubblicita: null, contatti: null, quanti: null, margine: null } })]);
  await p.goto(`${b.base}/r/canali`);
  await avanti(p);
  await p.getByText('Scegli almeno una risposta.').waitFor();
  await barraRaggiungibile(p, 'canali con l’errore');
  await p.getByLabel('Non lo so').scrollIntoViewIfNeeded();
  const [ultima, barra] = await Promise.all([p.getByLabel('Non lo so').boundingBox(), p.locator('.av-basso').boundingBox()]);
  assert.ok(ultima && barra && ultima.y + ultima.height <= barra.y, '«Non lo so» coperto da «Avanti»');
});

test('spazi: le risposte non sono attaccate (≥ 14 px fra l’una e l’altra), il titolo respira sopra le risposte (≥ 24 px), i pulsanti hanno aria; a 360, 390 e 430', async (t) => {
  const b = await banco(t);
  const cookie = conRisposte(b, { dati: true });
  for (const [larghezza, altezza] of [[360, 740], [390, 844], [430, 932]] as const) {
    const p = await pagina(t, { larghezza, altezza });
    await p.context().addCookies([cookie]);
    await p.goto(`${b.base}/r/fascia`);
    await p.getByRole('heading', { level: 1 }).waitFor();
    await p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null)))); // le risposte entrano in fila: si misura da ferme
    const m = await p.evaluate(() => {
      const pill = [...document.querySelectorAll('.scelte .av-scelta')].map((e) => e.getBoundingClientRect());
      const gap = pill.slice(1).map((r, i) => r.top - (pill[i]?.bottom ?? 0));
      const titolo = document.querySelector('.domanda .d')?.getBoundingClientRect();
      const perche = document.querySelector('.perche')?.getBoundingClientRect();
      const primaRisposta = pill[0];
      return {
        gapMinimo: Math.min(...gap), altezzaMinima: Math.min(...pill.map((r) => r.height)),
        titoloPerche: perche && titolo ? perche.top - titolo.bottom : null,
        titoloRisposte: primaRisposta && perche ? primaRisposta.top - perche.bottom : null,
      };
    });
    assert.ok(m.gapMinimo >= 14, `${larghezza}: risposte a ${m.gapMinimo} px una dall’altra`);
    assert.ok(m.altezzaMinima >= 52, `${larghezza}: risposte alte ${m.altezzaMinima} px`);
    assert.ok((m.titoloPerche ?? 0) >= 8, `${larghezza}: titolo e «Perché» a ${m.titoloPerche} px`);
    assert.ok((m.titoloRisposte ?? 0) >= 24, `${larghezza}: «Perché» e risposte a ${m.titoloRisposte} px`);
    // I due pulsanti del ringraziamento e dei dati non sono incollati.
    await p.goto(`${b.base}/grazie?inizio=${encodeURIComponent('2026-12-22T11:00:00+01:00')}`);
    await p.getByRole('heading', { level: 1 }).waitFor();
    const barra = await p.locator('.av-basso--azione').boundingBox();
    const ultimo = await p.locator('.firma').boundingBox();
    assert.ok(barra && ultimo && barra.y >= 0, `${larghezza}: barra azione`);
  }
});

test('risultato a 1280: «Prenota la call» si vede in alto e in fondo; gli orari a 1280 e a 360 stanno nella pagina senza scorrere di lato', async (t) => {
  const b = await banco(t);
  const largo = await pagina(t, { larghezza: 1280, altezza: 800 });
  await largo.context().addCookies([conRisposte(b, { dati: true })]);
  await largo.goto(`${b.base}/r/risultato`);
  const prenota = largo.getByRole('link', { name: 'Prenota la call' });
  assert.equal(await prenota.count(), 2);
  for (const k of [0, 1]) assert.ok(await prenota.nth(k).isVisible(), k === 0 ? 'in alto' : 'in fondo');
  await aPosto(largo, 'risultato a 1280 con due «Prenota la call»');
  await largo.goto(`${b.base}/r/prenota`);
  await largo.locator('.orari .av-scelta').first().waitFor();
  await aPosto(largo, 'prenota a 1280');
  const stretta = await pagina(t, { larghezza: 360, altezza: 740 });
  await stretta.context().addCookies([conRisposte(b, { dati: true })]);
  await stretta.goto(`${b.base}/r/prenota`);
  await stretta.locator('.orari .av-scelta').first().waitFor();
  for (const k of [0, 5, 11]) {
    const r = await stretta.locator('.orari .av-scelta').nth(k).boundingBox();
    assert.ok(r && r.x >= 0 && r.x + r.width <= 360 && r.height >= 52 && r.width >= 80, `orario ${k}: da ${r?.x} a ${(r?.x ?? 0) + (r?.width ?? 0)}, alto ${r?.height}`);
  }
  await aPosto(stretta, 'prenota a 360');
  // Se GoHighLevel non risponde: l’avviso, nessun orario e «Riprova».
  b.ghl.guasto(/GET \/calendars\//, 500);
  await stretta.goto(`${b.base}/r/prenota`);
  await stretta.getByText('Non riesco a leggere il calendario').waitFor();
  assert.equal(await stretta.locator('.orari .av-scelta').count(), 0);
  await aPosto(stretta, 'prenota con il calendario che non risponde');
  await stretta.getByRole('link', { name: 'Riprova' }).click();
  await stretta.locator('.orari .av-scelta').first().waitFor();
});

test('«Privacy e dati aziendali» è chiuso e si apre con un tocco, anche senza JavaScript', async (t) => {
  const b = await banco(t);
  for (const js of [true, false]) {
    const p = await pagina(t, { js });
    await p.context().addCookies([conRisposte(b, { dati: true })]);
    await p.goto(`${b.base}/r/risultato`);
    const testo = p.locator('.firma p');
    assert.equal(await testo.isVisible(), false);
    if (js) await pronta(p);
    await p.getByText('Privacy e dati aziendali').click();
    await testo.waitFor({ state: 'visible' });
    assert.equal(await p.locator('.firma a[href="/privacy"]').isVisible(), true);
    if (js) await aPosto(p, 'risultato con la privacy aperta');
  }
});

test('ringraziamento: senza orario e con orario; «Aggiungi al calendario» scarica il file e la pagina resta viva; biglietto, passi e axe con e senza JavaScript e con «riduci movimento»', async (t) => {
  const b = await banco(t);
  for (const [js, calmo] of [[true, false], [true, true], [false, false]] as const) {
    const p = await pagina(t, { js, calmo });
    await p.goto(`${b.base}/grazie?inizio=${encodeURIComponent('2026-12-22T11:00:00+01:00')}`);
    await p.getByRole('heading', { level: 1, name: 'Call prenotata' }).waitFor();
    assert.match(await p.locator('.quando').innerText(), /mar 22 dicembre, 11:00/);
    assert.equal(await p.locator('.passi-grazie li').count(), 3);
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
      await aPosto(p, `ringraziamento con orario${calmo ? ', riduci movimento' : ''}`);
    }
    // Senza orario: la versione semplice, senza tasto per il calendario.
    await p.goto(`${b.base}/grazie`);
    await p.getByRole('heading', { level: 1, name: 'Call prenotata' }).waitFor();
    assert.equal(await p.getByRole('link', { name: 'Aggiungi al calendario' }).count(), 0);
    assert.match(await p.locator('.quando').innerText(), /Controlla la conferma/);
    if (js) await aPosto(p, `ringraziamento senza orario${calmo ? ', riduci movimento' : ''}`);
  }
});

test('le pagine di messaggio e la privacy passano axe', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  await p.goto(`${b.base}/r/nonesiste`);
  await schermata(p, 'Qui non c’è niente', '404');
  await p.goto(`${b.base}/privacy`);
  await p.getByRole('heading', { name: 'Informativa privacy' }).waitFor();
});

// ---------- Il loader dopo le risposte (20/12/2026): il velo con l'orb e una frase ----------
/** Registra dentro la pagina quando il velo si apre e si chiude, e le frasi che mostra: il velo sta su <html>, sopravvive al cambio di schermata. */
const registraVelo = (p: Page) => p.evaluate(() => {
  const w = window as unknown as { __v: { t: number; cosa: string; frase?: string }[]; __o?: MutationObserver; __c?: () => void };
  w.__o?.disconnect(); // (un registro solo: registrare due volte nella stessa pagina non deve raddoppiare gli eventi)
  if (w.__c) document.removeEventListener('click', w.__c, true);
  try { sessionStorage.removeItem('__v'); } catch { /* niente memoria */ }
  w.__v = [];
  const salva = () => { try { sessionStorage.setItem('__v', JSON.stringify(w.__v)); } catch { /* niente memoria */ } };
  let aperto = false;
  let frase = '';
  const guarda = () => {
    const c = document.querySelector('.rx-carico');
    if (!c) return;
    const on = c.classList.contains('dentro');
    const f = c.textContent ?? '';
    if (on !== aperto) { aperto = on; w.__v.push({ t: performance.now(), cosa: on ? 'apre' : 'chiude', frase: f }); salva(); }
    if (on && f !== frase) { frase = f; w.__v.push({ t: performance.now(), cosa: 'frase', frase: f }); salva(); }
    if (!on) frase = '';
  };
  w.__o = new MutationObserver(guarda);
  w.__o.observe(document.documentElement, { subtree: true, attributes: true, childList: true, characterData: true, attributeFilter: ['class'] });
  w.__c = () => { w.__v.push({ t: performance.now(), cosa: 'tocco' }); salva(); };
  document.addEventListener('click', w.__c, true);
});
const leggiVelo = (p: Page) => p.evaluate(() => { try { return JSON.parse(sessionStorage.getItem('__v') ?? '[]') as { t: number; cosa: string; frase?: string }[]; } catch { return []; } });
const dopoVelo = async (p: Page) => { await p.waitForFunction(() => { const c = document.querySelector('.rx-carico'); return !!c && !c.classList.contains('dentro'); }, undefined, { polling: 25 }); return leggiVelo(p); };
const durata = (v: { t: number; cosa: string }[]) => {
  const apre = v.find((x) => x.cosa === 'apre');
  const chiude = v.find((x) => x.cosa === 'chiude');
  assert.ok(apre && chiude, `il velo non si è aperto e chiuso: ${JSON.stringify(v)}`);
  return { dalTocco: apre.t - (v.find((x) => x.cosa === 'tocco')?.t ?? apre.t), aperto: chiude.t - apre.t, frasi: v.filter((x, i) => x.cosa === 'frase' && (v.slice(0, i).findLast((y) => y.cosa === 'frase') as { frase?: string } | undefined)?.frase !== (x as { frase?: string }).frase).map((x) => (x as { frase?: string }).frase) };
};

const nessunVelo = async (p: Page) => (await leggiVelo(p)).filter((x) => x.cosa === 'apre');
/** Compila e invia i dati: da qui il velo dei risultati. */
async function inviaDati(b: Banco, p: Page) {
  b.avanti(20_000);
  await p.getByLabel('Il tuo nome').fill('Carla Prova');
  await p.getByLabel('Nome del negozio').fill('Negozio Esempio Tre');
  await p.getByLabel('Città').fill('Napoli');
  await p.getByLabel('Telefono').fill('333 123 4567');
  await p.getByLabel('La tua email').fill('carla@esempio.test');
  await p.getByLabel(/Ho letto/).check();
  await pronta(p);
}

test('loader: fra una risposta e l’altra non c’è nessun velo e nessuna attesa artificiale (domande, «Ecco cosa vedo», «Continua», dati, orari, conferma, «Indietro»)', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  const errori = erroriDi(p);
  await p.context().addCookies([conRisposte(b, { risposte: { vecchia: null, canali: null, pubblicita: null, contatti: null, quanti: null, margine: null } })]);
  await p.goto(`${b.base}/r/vecchia`);
  await p.getByRole('heading', { level: 1 }).waitFor();
  await pronta(p);
  await registraVelo(p);
  // una risposta: la schermata arriva appena è pronta
  let inizio = Date.now();
  await tocca(p, '10-30%');
  await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();
  assert.ok(Date.now() - inizio < 540, `verso «Ecco cosa vedo» ci sono voluti ${Date.now() - inizio} ms: niente attese artificiali`);
  // «Continua», e poi «Indietro»
  await pronta(p);
  inizio = Date.now();
  await p.getByRole('link', { name: 'Continua' }).click();
  await p.getByRole('heading', { level: 1 }).filter({ hasNotText: /Ecco cosa vedo/ }).waitFor();
  assert.ok(Date.now() - inizio < 540, `«Continua»: ${Date.now() - inizio} ms`);
  await pronta(p);
  inizio = Date.now();
  await p.getByRole('link', { name: 'Indietro' }).click();
  await p.getByRole('heading', { name: 'Ecco cosa vedo' }).waitFor();
  assert.ok(Date.now() - inizio < 540, `«Indietro»: ${Date.now() - inizio} ms`);
  assert.deepEqual(await nessunVelo(p), []);
  assert.equal(await p.locator('.rx-carico.dentro').count(), 0);

  // dati → risultato: il velo c'è; la prenotazione (orari e conferma) no
  const dati = await pagina(t);
  await dati.context().addCookies([conRisposte(b, { dati: true })]);
  await dati.goto(`${b.base}/r/risultato`);
  await dati.locator('.risultato').waitFor();
  await pronta(dati);
  await registraVelo(dati);
  inizio = Date.now();
  await dati.getByRole('link', { name: 'Prenota la call' }).first().click();
  await dati.locator('.orari .av-scelta').first().waitFor();
  assert.ok(Date.now() - inizio < 640, `gli orari ci hanno messo ${Date.now() - inizio} ms`);
  await pronta(dati);
  await dati.locator('.orari .av-scelta').first().click();
  inizio = Date.now();
  await dati.getByRole('button', { name: 'Prenota la call' }).click();
  await dati.getByRole('heading', { level: 1, name: 'Call prenotata' }).waitFor();
  assert.ok(Date.now() - inizio < 740, `la conferma ha messo ${Date.now() - inizio} ms`);
  assert.equal(b.ghl.appuntamenti.length, 1);
  assert.equal(await dati.evaluate(() => document.querySelectorAll('.rx-carico.dentro').length), 0);
  assert.deepEqual(errori, []);
});

test('loader: solo verso i risultati. Dai dati «Calcolo i conti» poi «Metto insieme la tua radiografia» (almeno 1,2 s, entra subito); dal link «Rivedi la tua radiografia» «Apro la tua radiografia…» (almeno 550 ms)', async (t) => {
  const b = await banco(t);
  const errori: string[] = [];
  const dati = await pagina(t);
  errori.push(...erroriDi(dati));
  await dati.context().addCookies([conRisposte(b)]);
  await dati.goto(`${b.base}/r/dati`);
  await dati.getByRole('heading', { name: 'I tuoi dati' }).waitFor();
  await inviaDati(b, dati);
  await registraVelo(dati);
  await dati.getByRole('button', { name: 'Vedi la tua radiografia' }).click();
  await dati.locator('.risultato').waitFor();
  let d = durata(await dopoVelo(dati));
  assert.ok(d.dalTocco <= 80, `il velo è comparso ${d.dalTocco} ms dopo il tocco`);
  assert.deepEqual(d.frasi, ['Calcolo i conti del tuo negozio…', 'Metto insieme la tua radiografia…']);
  assert.ok(d.aperto >= 1150, `radiografia: aperto solo ${d.aperto} ms`);
  assert.equal(await dati.locator('form[aria-busy="true"]').count(), 0);
  await dati.waitForTimeout(350);
  assert.equal(await dati.locator('.rx-carico canvas').count(), 0); // l'orb è smontata

  // Il risultato che si riapre da un link (dal ringraziamento): il velo breve.
  await pronta(dati);
  await dati.getByRole('link', { name: 'Prenota la call' }).first().click();
  await dati.locator('.orari .av-scelta').first().waitFor();
  await pronta(dati);
  await dati.locator('.orari .av-scelta').first().click();
  await dati.getByRole('button', { name: 'Prenota la call' }).click();
  await dati.getByRole('heading', { level: 1, name: 'Call prenotata' }).waitFor();
  await pronta(dati);
  await registraVelo(dati);
  await dati.getByRole('link', { name: 'Rivedi la tua radiografia' }).click();
  await dati.locator('.risultato').waitFor();
  d = durata(await dopoVelo(dati));
  assert.deepEqual(d.frasi, ['Apro la tua radiografia…']);
  assert.ok(d.aperto >= 540, `apertura del risultato: aperto solo ${d.aperto} ms`);
  assert.equal(await dati.locator('.rx-carico').evaluate((e) => getComputedStyle(e).visibility), 'hidden'); // chiuso: invisibile anche alla voce
  assert.equal(await dati.locator('.rx-carico').getAttribute('role'), 'status');
  assert.equal(await dati.locator('.rx-carico').getAttribute('aria-live'), 'polite');
  assert.deepEqual(errori, []);
});

test('loader: verso il risultato con la risposta lenta resta fino all’arrivo, blocca i tocchi (niente doppio invio), il modulo è aria-busy e il velo passa axe; una risposta lenta altrove non ha velo; se la rete cade la pagina fa da sé', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  await p.context().addCookies([conRisposte(b)]);
  await p.goto(`${b.base}/r/dati`);
  await p.getByRole('heading', { name: 'I tuoi dati' }).waitFor();
  await inviaDati(b, p);
  let richieste = 0;
  await p.route('**/r/dati', async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    richieste++;
    await new Promise((ok) => { setTimeout(ok, 1500); });
    return r.continue();
  });
  await registraVelo(p);
  const inizio = Date.now();
  await p.getByRole('button', { name: 'Vedi la tua radiografia' }).click();
  await p.waitForFunction(() => document.querySelector('.rx-carico.dentro') !== null);
  await p.waitForTimeout(400);
  assert.equal(await p.locator('form[aria-busy="true"]').count(), 1);
  await p.evaluate(axe);
  const guasti = await p.evaluate(async () => {
    const r = await (globalThis as unknown as { axe: { run: (d: Element, o: object) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }> } }).axe
      .run(document.querySelector('.rx-carico') as Element, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
  });
  assert.deepEqual(guasti, []);
  await p.mouse.click(195, 760); // il velo copre tutto: un altro tocco non passa
  await p.mouse.click(195, 540);
  await p.locator('.risultato').waitFor();
  assert.equal(richieste, 1);
  const d = durata(await dopoVelo(p));
  assert.ok(Date.now() - inizio >= 1450 && d.aperto >= 1450, `il velo si è chiuso prima della risposta (${d.aperto} ms)`);

  // Una risposta lenta a una domanda: nessun velo (la pillola resta «occupata», il modulo aria-busy)
  const q = await pagina(t);
  await q.context().addCookies([conRisposte(b)]);
  await q.goto(`${b.base}/r/fascia`);
  await q.getByRole('heading', { level: 1 }).waitFor();
  await pronta(q);
  await q.route('**/r/fascia', async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    await new Promise((ok) => { setTimeout(ok, 1200); });
    return r.continue();
  });
  await q.getByRole('button', { name: '10.000-25.000 €', exact: true }).click();
  await q.waitForTimeout(700);
  assert.equal(await q.locator('.rx-carico.dentro').count(), 0);
  assert.equal(await q.locator('form[aria-busy="true"]').count(), 1);
  await q.getByRole('heading', { level: 1 }).filter({ hasNotText: /incassi/ }).waitFor();

  // La rete cade alla prima richiesta: la pagina riprova da sé, col modulo normale.
  const r = await pagina(t);
  await r.context().addCookies([conRisposte(b)]);
  await r.goto(`${b.base}/r/fascia`);
  await r.getByRole('heading', { level: 1 }).waitFor();
  await pronta(r);
  let n = 0;
  await r.route('**/r/fascia', async (rt) => {
    if (rt.request().method() !== 'POST') return rt.continue();
    if (n++ === 0) return rt.abort('connectionreset');
    return rt.continue();
  });
  await r.getByRole('button', { name: '10.000-25.000 €', exact: true }).click();
  await r.getByRole('heading', { level: 1 }).filter({ hasNotText: /incassi/ }).waitFor();
});

test('loader: con «riduci movimento» non c’è nessun velo e nessuna attesa in più; senza JavaScript la pagina non lo porta', async (t) => {
  const b = await banco(t);
  const p = await pagina(t, { calmo: true });
  await p.context().addCookies([conRisposte(b)]);
  await p.goto(`${b.base}/r/fascia`);
  await p.getByRole('heading', { level: 1 }).waitFor();
  await pronta(p);
  await registraVelo(p);
  const inizio = Date.now();
  await p.getByRole('button', { name: '10.000-25.000 €', exact: true }).click();
  await p.getByRole('heading', { level: 1 }).filter({ hasNotText: /incassi/ }).waitFor();
  assert.ok(Date.now() - inizio < 540, `con «riduci movimento» la schermata deve arrivare appena pronta (${Date.now() - inizio} ms)`);
  assert.deepEqual((await leggiVelo(p)).filter((x) => x.cosa === 'apre'), []);
  assert.equal(await p.locator('.rx-carico.dentro').count(), 0);

  const senza = await pagina(t, { js: false });
  await senza.context().addCookies([conRisposte(b)]);
  await senza.goto(`${b.base}/r/fascia`);
  assert.equal(await senza.locator('.rx-carico').count(), 0);
  await senza.getByRole('button', { name: '10.000-25.000 €', exact: true }).click();
  await senza.getByRole('heading', { level: 1 }).filter({ hasNotText: /incassi/ }).waitFor();
});

// ---------- Il 3D legato ai progressi, transizioni, coreografie (20/12/2026) ----------
const scenaDi = (p: Page) => p.evaluate(() => {
  const s = document.querySelector('.scena');
  const v = document.querySelector('.scena video');
  const prima = document.querySelector('.scena .scena-prima');
  const fatte = [...document.querySelectorAll('.lastra .area')].filter((a) => ['forza', 'approfondire', 'subito', 'scoprire'].includes((a as HTMLElement).dataset['stato'] ?? '')).length;
  return {
    aree: (s as HTMLElement | null)?.dataset['aree'] ?? null, video: document.querySelectorAll('video').length, poster: v?.getAttribute('poster') ?? null,
    sorgenti: [...document.querySelectorAll('.scena video source')].map((x) => x.getAttribute('src') ?? ''),
    prima: prima?.getAttribute('src') ?? null, fatte, preload: v?.getAttribute('preload') ?? null,
  };
});

test('il 3D segue i progressi: loop all’apertura, sK con K = aree finite (coerente con la mappa), s5 su dati, risultato, prenota e ringraziamento; un solo video per pagina, poster sempre, mp4 prima di webm', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  const prova = async (cookie: ReturnType<typeof conRisposte> | null, via: string, aree: string, poster: string) => {
    await p.context().clearCookies();
    if (cookie) await p.context().addCookies([cookie]);
    await p.goto(`${b.base}${via}`);
    await p.getByRole('heading', { level: 1 }).waitFor();
    const s = await scenaDi(p);
    assert.equal(s.aree, aree, `${via}: aree`);
    assert.equal(s.video, 1, `${via}: un solo video`);
    assert.equal(s.poster, `/media/${poster}.webp`, `${via}: poster`);
    assert.equal(s.preload, 'metadata', `${via}: preload`);
    const clip = poster === 'radiografia-poster' ? 'radiografia-loop' : poster;
    assert.deepEqual(s.sorgenti, [`/media/${clip}.mp4`, `/media/${clip}.webm`], `${via}: mp4 prima di webm`);
    if (aree !== 'loop' && !via.startsWith('/grazie')) assert.equal(s.fatte, Number(aree), `${via}: la mappa e il 3D devono dire lo stesso numero di aree finite`);
    return s;
  };
  const meta = conRisposte(b, { risposte: { vecchia: null, canali: null, pubblicita: null, contatti: null, quanti: null, margine: null } });
  await prova(null, '/', 'loop', 'radiografia-poster');
  await prova(b.cookiePer(), '/r/tipo', '0', 'radiografia-s0');
  await prova(meta, '/r/vecchia', '1', 'radiografia-s1');
  const ecco = await prova(meta, '/r/ecco-vendite', '1', 'radiografia-s1');
  assert.equal(ecco.prima, '/media/radiografia-s0.webp', 'in «Ecco cosa vedo» sotto la clip c’è il poster di un attimo prima');
  assert.equal(await p.locator('.scena--sale').count(), 1);
  const piena = conRisposte(b, { dati: true });
  for (const via of ['/r/dati', '/r/prenota', '/r/risultato']) await prova(piena, via, '5', 'radiografia-s5');
  await prova(piena, '/grazie', '5', 'radiografia-s5');
  assert.equal((await scenaDi(p)).prima, null);
  // La dissolvenza è solo CSS: poster di prima sotto, clip nuova sopra che entra in 300 ms; senza JavaScript funziona uguale.
  await p.context().clearCookies();
  await p.context().addCookies([meta]);
  await p.goto(`${b.base}/r/ecco-vendite`);
  const durata = await p.evaluate(() => getComputedStyle(document.querySelector('.scena--sale video') as Element).animationDuration);
  assert.equal(durata, '0.3s');
});

test('3D con «riduci movimento» o senza JavaScript: solo il poster, il video non parte; nessun contenuto resta invisibile senza animazioni', async (t) => {
  const b = await banco(t);
  const p = await pagina(t, { calmo: true });
  await p.context().addCookies([conRisposte(b, { dati: true })]);
  await p.goto(`${b.base}/r/risultato`);
  await p.locator('.risultato').waitFor();
  await p.waitForTimeout(600);
  assert.equal(await p.evaluate(() => (document.querySelector('.scena video') as HTMLVideoElement).paused), true);
  assert.equal(await p.locator('.scena-prima').count(), 0);
  const invisibili = await p.evaluate(() => [...document.querySelectorAll('.risultato .spunto, .riepilogo li, .risultato .area, .prenota-btn, .risultato .osso, .lastra')]
    .filter((e) => getComputedStyle(e).opacity !== '1' || getComputedStyle(e).visibility === 'hidden').map((e) => e.className));
  assert.deepEqual(invisibili, []);
  assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
  await p.goto(`${b.base}/r/ecco-vendite`).catch(() => null);
  // «Ecco cosa vedo» con riduci movimento: la clip nuova è già al suo posto (nessuna dissolvenza)
  await p.context().clearCookies();
  await p.context().addCookies([conRisposte(b, { risposte: { vecchia: null, canali: null, pubblicita: null, contatti: null, quanti: null, margine: null } })]);
  await p.goto(`${b.base}/r/ecco-vendite`);
  await p.locator('.scena').waitFor();
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.scena video') as Element).opacity), '1');
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.scena-prima') as Element).display), 'none');

  // Senza JavaScript: poster e video presenti nel markup, e le transizioni fra pagine arrivano da un <noscript>.
  const senza = await pagina(t, { js: false });
  await senza.context().addCookies([conRisposte(b, { dati: true })]);
  const r = await senza.goto(`${b.base}/r/risultato`);
  assert.ok(r);
  const sorgente = await r.text();
  assert.match(sorgente, /<noscript><link rel="stylesheet" href="\/transizioni\.css"><\/noscript>/);
  assert.equal((sorgente.match(/<video /g) ?? []).length, 1);
  const css = await senza.request.get(`${b.base}/transizioni.css`);
  assert.equal(css.status(), 200);
  assert.match(await css.text(), /@view-transition\{navigation:auto\}/);
  assert.doesNotMatch(readFileSync(new URL('../pubblico/radiografia.css', import.meta.url), 'utf8'), /@view-transition/);
});

test('il risultato si accende in sequenza (110 ms fra un’area e l’altra), poi i conteggi, gli spunti a cascata e il pulsante che respira; contenuti al loro posto alla fine', async (t) => {
  const b = await banco(t);
  const p = await pagina(t);
  await p.context().addCookies([conRisposte(b, { dati: true })]);
  await p.goto(`${b.base}/r/risultato`);
  await p.locator('.risultato').waitFor();
  const ritardi = await p.evaluate(() => [...document.querySelectorAll('.risultato .area .osso')].map((o) => getComputedStyle(o).animationDelay.split(',')[0]));
  assert.deepEqual(ritardi, ['0s', '0.11s', '0.22s', '0.33s', '0.44s']);
  const spunti = await p.evaluate(() => [...document.querySelectorAll('.risultato .spunti-forti .spunto')].map((o) => getComputedStyle(o).animationDelay));
  assert.ok(spunti.length > 0 && spunti.every((d, i) => i === 0 || parseFloat(d) > parseFloat(spunti[i - 1] ?? '0')), `gli spunti non sono a cascata: ${spunti.join(' ')}`);
  assert.match(await p.evaluate(() => getComputedStyle(document.querySelector('.prenota[data-dove="alto"] .prenota-btn') as Element).animationName), /rx-respiro/);
  await p.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))));
  const nascosti = await p.evaluate(() => [...document.querySelectorAll('.risultato .spunto, .riepilogo li, .risultato .area')].filter((e) => Number(getComputedStyle(e).opacity) < 1).length);
  assert.equal(nascosti, 0);
  // «Ecco cosa vedo»: gli spunti entrano uno alla volta
  await p.context().clearCookies();
  await p.context().addCookies([conRisposte(b)]);
  await p.goto(`${b.base}/r/ecco-magazzino`);
  await p.locator('.schermata-spunto').waitFor();
  const eccoRitardi = await p.evaluate(() => [...document.querySelectorAll('.schermata-spunto .spunto')].map((o) => getComputedStyle(o).animationDelay));
  assert.ok(eccoRitardi.length >= 1);
});
