// Configurazione, contenuti legali, funzione di Vercel compilata, produzione senza informativa, Host e origine (20/12/2026, senza database).
// Il server è vero, il CRM è un finto server locale. Dati inventati.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { chiaveDaToken, leggiConfigurazione } from '../src/config.ts';
import { CRM_WEBHOOK_URL, GHL_CALENDARIO_CALL1_ID, GHL_LOCATION_ID } from '../src/costanti.ts';
import { daMarkdown, leggiContenuti } from '../src/contenuti.ts';
import { banco, lasciaDati, rispondi } from './aiuti.ts';

type Banco = Awaited<ReturnType<typeof banco>>;
const testo = (pagina: string) => pagina.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const contenutiVeri = leggiContenuti();
const TOKEN_FINTO = 'pit-prova-0123456789-abcdefghij';

/** Una richiesta con l'intestazione Host scelta da noi (fetch non la lascia cambiare). */
function conHost(b: Banco, via: string, host: string, o: { metodo?: string; corpo?: string; intestazioni?: Record<string, string> } = {}) {
  return new Promise<{ codice: number; corpo: string; intestazioni: Record<string, string | string[] | undefined> }>((ok, no) => {
    const r = request(`${b.base}${via}`, { method: o.metodo ?? 'GET', headers: { host, ...o.intestazioni } }, (x) => {
      let corpo = '';
      x.setEncoding('utf8');
      x.on('data', (p: string) => { corpo += p; });
      x.on('end', () => { ok({ codice: x.statusCode ?? 0, corpo, intestazioni: x.headers }); });
    });
    r.on('error', no);
    r.end(o.corpo);
  });
}

/** Contenuti con dentro quello che si vuole, in una cartella temporanea. */
function contenutiProva(t: { after: (f: () => void) => void }, file: Record<string, string>) {
  const cartella = mkdtempSync(join(tmpdir(), 'radiografia-contenuti-'));
  t.after(() => { rmSync(cartella, { recursive: true }); });
  for (const [nome, v] of Object.entries(file)) writeFileSync(join(cartella, nome), v);
  return leggiContenuti(pathToFileURL(`${cartella}/`));
}

test('configurazione: l’unica variabile è GHL_TOKEN; il resto sono costanti; la chiave del cookie deriva dal token e non lo contiene; un token storto ferma l’avvio senza scriverlo', () => {
  const TOKEN = 'pit-1234abcd-5678-efgh-9012-ijklmnop3456';
  const online = { VERCEL: '1', VERCEL_ENV: 'production', GHL_TOKEN: TOKEN };
  const ok = leggiConfigurazione(online, contenutiVeri);
  assert.deepEqual({ ...ok.sito, contenuti: null }, { ambiente: 'produzione', fissi: false, ip: 'vercel', contenuti: null, prova: false });
  // Le costanti stanno in src/costanti.ts: sub-account e calendario veri, il webhook c'è sempre online (e non si stampa mai).
  assert.deepEqual(ok.ghl, { token: TOKEN, locationId: GHL_LOCATION_ID, calendarioId: GHL_CALENDARIO_CALL1_ID, utenteId: null });
  assert.equal(GHL_LOCATION_ID, 'JNEvsDDFt7ItpkXNren8');
  assert.equal(GHL_CALENDARIO_CALL1_ID, 'DZabfAFg78ajcqPeeKI6'); // la penultima lettera è una I maiuscola
  assert.match(ok.crm?.url ?? '', /^https:\/\/[a-z0-9.-]+\/hooks\/[A-Za-z0-9]+\/webhook-trigger\/[A-Za-z0-9-]+$/);
  assert.equal(ok.crm?.url, CRM_WEBHOOK_URL);
  // La chiave: HMAC-SHA256 del token con l'etichetta; non è il token, non lo contiene; cambia col token.
  assert.equal(ok.chiave.length, 32);
  assert.deepEqual(ok.chiave, chiaveDaToken(TOKEN));
  assert.ok(!ok.chiave.toString('latin1').includes(TOKEN) && !ok.chiave.equals(Buffer.from(TOKEN)));
  assert.ok(!chiaveDaToken(`${TOKEN}x`).equals(ok.chiave));
  assert.equal(ok.chiaveGenerata, false);
  // Senza token: il quiz e il CRM vanno lo stesso, la prenotazione no. Online la chiave viene dal rilascio (le istanze si accordano).
  const senza = leggiConfigurazione({ VERCEL: '1', VERCEL_ENV: 'production', VERCEL_PROJECT_ID: 'prj_1', VERCEL_DEPLOYMENT_ID: 'dpl_1' }, contenutiVeri);
  assert.deepEqual([senza.ghl, senza.crm?.url, senza.chiaveGenerata, senza.chiave.length], [null, CRM_WEBHOOK_URL, true, 32]);
  assert.deepEqual(senza.chiave, leggiConfigurazione({ VERCEL: '1', VERCEL_ENV: 'production', VERCEL_PROJECT_ID: 'prj_1', VERCEL_DEPLOYMENT_ID: 'dpl_1' }, contenutiVeri).chiave);
  // Un token storto ferma l'avvio e il messaggio non lo scrive.
  const errore = (env: Record<string, string>) => { try { leggiConfigurazione(env, contenutiVeri); return ''; } catch (e) { return e instanceof Error ? e.message : String(e); } };
  const storto = errore({ ...online, GHL_TOKEN: 'ha uno spazio e basta' });
  assert.match(storto, /GHL_TOKEN/);
  assert.ok(!storto.includes('uno spazio'));
  assert.match(errore({ ...online, GHL_TOKEN: 'corto' }), /GHL_TOKEN/);
  // Anteprima: la striscia di prova e il CRM vero; sul Mac: tutto facoltativo, il CRM spento, la chiave a caso a ogni avvio.
  const anteprima = leggiConfigurazione({ ...online, VERCEL_ENV: 'preview' }, contenutiVeri);
  assert.equal(anteprima.sito.prova, true);
  const locale = leggiConfigurazione({}, contenutiVeri);
  assert.deepEqual([locale.sito.ambiente, locale.sito.fissi, locale.sito.ip, locale.chiaveGenerata, locale.chiave.length, locale.ghl, locale.crm], ['locale', true, 'socket', true, 32, null, null]);
  assert.ok(!leggiConfigurazione({}, contenutiVeri).chiave.equals(locale.chiave));
  // Sul Mac un CRM locale (127.0.0.1) accende l'invio verso un finto CRM; un indirizzo vero http o storto no, senza scriverlo.
  assert.equal(leggiConfigurazione({ CRM_WEBHOOK_URL: 'http://127.0.0.1:5555/hooks/x' }, contenutiVeri).crm?.url, 'http://127.0.0.1:5555/hooks/x');
  const segreto = 'http://servizio.test/hooks/segretissimo123';
  const m = errore({ CRM_WEBHOOK_URL: segreto });
  assert.match(m, /CRM_WEBHOOK_URL/);
  assert.ok(!m.includes('segretissimo'));
  // Online la variabile del CRM non conta: il webhook è la costante.
  assert.equal(leggiConfigurazione({ ...online, CRM_WEBHOOK_URL: 'http://127.0.0.1:1/x' }, contenutiVeri).crm?.url, CRM_WEBHOOK_URL);
});

test('la funzione di Vercel compilata (npm run build) parte con il solo GHL_TOKEN, anche senza, e non scrive mai il token', () => {
  const build = spawnSync('npm', ['run', 'build'], { encoding: 'utf8', timeout: 120_000, shell: process.platform === 'win32' });
  assert.equal(build.status, 0, build.stderr + build.stdout);
  const prova = (env: Record<string, string>) => spawnSync(process.execPath, ['--harmony-temporal', '--input-type=module', '-e', "await import('./dist/src/vercel.js')"], {
    env: { PATH: process.env['PATH'] ?? '', SystemRoot: process.env['SystemRoot'] ?? '', ...env }, encoding: 'utf8', timeout: 30_000,
  });
  const buona = prova({ VERCEL: '1', VERCEL_ENV: 'production', GHL_TOKEN: TOKEN_FINTO });
  assert.equal(buona.status, 0, buona.stderr);
  assert.doesNotMatch(buona.stdout + buona.stderr, new RegExp(TOKEN_FINTO));
  const senza = prova({ VERCEL: '1', VERCEL_ENV: 'production' });
  assert.equal(senza.status, 0, senza.stderr);
  assert.match(senza.stderr, /GHL_TOKEN non c’è: la prenotazione non è attiva/);
  const storta = prova({ VERCEL: '1', VERCEL_ENV: 'production', GHL_TOKEN: 'ha uno spazio e basta' });
  assert.notEqual(storta.status, 0);
  assert.match(storta.stderr, /Radiografia non parte\. GHL_TOKEN/);
  assert.doesNotMatch(storta.stderr, /uno spazio/);
});

test('contenuti: il titolare e l’informativa veri passano; segnaposto, file mancanti o titolare diverso dall’informativa no; gli a capo di Windows non cambiano niente', (t) => {
  assert.deepEqual(contenutiVeri.problemi, []);
  assert.match(contenutiVeri.titolare ?? '', /^RP SRL – società a socio unico – Viale Garibaldi 42/);
  assert.match(contenutiVeri.informativa?.testo ?? '', /<h2>Informativa sul trattamento dei dati personali – Radiografia del negozio<\/h2>/);
  assert.match(contenutiVeri.informativa?.testo ?? '', /<table><thead><tr><th scope="col">Finalità<\/th>/);
  assert.match(contenutiVeri.consenso?.testo ?? '', /<a href="\/privacy" target="_blank">informativa privacy<\/a>/);
  const segnaposto = contenutiProva(t, { 'titolare.txt': 'SEGNAPOSTO', 'informativa.md': 'SEGNAPOSTO: la scrive l’avvocato', 'consenso.md': 'Ho letto' });
  assert.equal(segnaposto.problemi.length, 3);
  assert.equal(contenutiProva(t, {}).problemi.length, 3);
  const altro = contenutiProva(t, { 'titolare.txt': 'RP SRL – Roma', 'informativa.md': 'Il titolare è Scaling Up Digital LLC', 'consenso.md': 'Ho letto l’[informativa](/privacy).' });
  assert.deepEqual(altro.problemi, ['l’informativa non nomina il titolare del piè di pagina («RP SRL»)']);
  const crlf = contenutiProva(t, { 'titolare.txt': 'RP SRL – Roma\r\n', 'informativa.md': '## Titolo\r\n\r\nIl titolare è RP SRL.\r\n- uno\r\n- due\r\n', 'consenso.md': 'Ho letto l’[informativa](/privacy).\r\n' });
  assert.deepEqual(crlf.problemi, []);
  assert.equal(crlf.titolare, 'RP SRL – Roma');
  assert.match(crlf.informativa?.testo ?? '', /<h2>Titolo<\/h2>/);
  // Il testo è nostro, ma l'HTML dentro si mostra come testo e un link verso fuori o javascript: resta testo.
  const brutto = daMarkdown('Ciao <script>alert(1)</script> [x](javascript:alert(1)) [y](https://garanteprivacy.it)').testo;
  assert.doesNotMatch(brutto, /<script>|href="javascript/);
  assert.match(brutto, /&lt;script&gt;/);
  assert.match(brutto, /<a href="https:\/\/garanteprivacy\.it" rel="noopener noreferrer" target="_blank">y<\/a>/);
});

test('produzione senza informativa vera: «Inizia», i dati e /r/nuova si rifiutano di accettare dati personali, e lo dicono', async (t) => {
  const finti = contenutiProva(t, { 'titolare.txt': 'SEGNAPOSTO', 'informativa.md': 'SEGNAPOSTO' });
  const b = await banco(t, undefined, { sito: { ambiente: 'produzione', contenuti: finti, prova: false } });
  const c = b.cliente();
  const nuova = await c.chiama('/r/nuova');
  assert.equal(nuova.codice, 503);
  assert.match(testo(nuova.testo), /Radiografia non è ancora aperta .*non possiamo ricevere i tuoi dati/);
  assert.equal(nuova.risposta.headers.get('strict-transport-security'), 'max-age=63072000; includeSubDomains');
  assert.equal((await c.chiama('/')).codice, 503);
  assert.equal((await c.chiama('/r/nuova', {})).codice, 503);
  assert.equal(c.cookie(), ''); // niente cookie, niente radiografia
  // Chi aveva già iniziato (cookie ancora valido) vede le sue pagine, ma i dati non si lasciano.
  const gia = b.cliente();
  gia.metti(`__Host-rx=${b.cookiePer((s) => { Object.assign(s.g.risposte, { tipo: 'donna' }); }).value}`); // online il cookie ha il prefisso __Host-
  assert.equal((await gia.chiama('/r/punti')).codice, 200);
  assert.equal((await gia.chiama('/r/dati')).codice, 303); // prima le domande
  // La striscia «Prototipo con dati inventati» non c'è, e il piè di pagina dice che il titolare manca invece di inventarlo.
  const privacy = await c.chiama('/privacy');
  assert.doesNotMatch(privacy.testo, /Prototipo con dati inventati/);
  assert.match(privacy.testo, /L’informativa non è ancora stata pubblicata/);
});

test('produzione con informativa vera: si entra, /privacy la mostra, il piè di pagina ha il titolare, la Regia non c’è', async (t) => {
  const b = await banco(t, undefined, { sito: { ambiente: 'produzione', prova: false } });
  const c = b.cliente();
  const apertura = await c.chiama('/r/nuova');
  assert.equal(apertura.codice, 200);
  assert.doesNotMatch(apertura.testo, /Prototipo con dati inventati/);
  assert.match(testo(apertura.testo), /marchio di RP SRL – società a socio unico – Viale Garibaldi 42, 51017 Pescia \(PT\)/);
  const privacy = await c.chiama('/privacy');
  assert.equal(privacy.codice, 200);
  assert.match(testo(privacy.testo), /Il titolare del trattamento è RP SRL ?, società a socio unico con sede legale in Viale Garibaldi 42/);
  for (const v of ['/regia', '/regia/entra', '/ghl/radiografia', '/cron/coda']) assert.equal((await c.chiama(v)).codice, 404, v);
  // La casella del consenso: il testo dell'informativa, col link.
  const l = await b.lead();
  await rispondi(l);
  b.avanti(20_000);
  const dati = await l.chiama('/r/dati');
  assert.match(dati.testo, /Ho letto l’<a href="\/privacy" target="_blank">informativa privacy<\/a> e chiedo di essere ricontattato per la call gratuita\./);
  assert.match(dati.testo, /<details class="informativa"><summary>Leggi l’informativa qui<\/summary><h2>Informativa sul trattamento/);
  assert.equal((await lasciaDati(b, l)).verso, '/r/risultato');
});

test('online si risponde solo all’indirizzo pubblico (Host), e i moduli devono arrivare da https sullo stesso indirizzo', async (t) => {
  const b = await banco(t, undefined, { sito: { ambiente: 'produzione', prova: false } });
  assert.equal((await conHost(b, '/privacy', 'radiografia.esempio.test')).codice, 200);
  // L'indirizzo non è scritto da nessuna parte: si ricava dalla richiesta (Vercel instrada già solo i domini del progetto); conta che abbia forma di nome.
  assert.equal((await conHost(b, '/privacy', 'altro.esempio.test')).codice, 200);
  assert.equal((await conHost(b, '/privacy', 'interno.local', { intestazioni: { 'x-forwarded-host': 'radiografia.esempio.test' } })).codice, 200);
  for (const host of ['a_b.esempio.test', 'a b.esempio.test', 'esempio.test/x', 'ex$ample.test']) {
    const r = await conHost(b, '/privacy', host);
    assert.equal(r.codice, 421, host);
  }
  const modulo = (origine: string) => conHost(b, '/r/nuova', 'radiografia.esempio.test', { // (l'Origine deve essere https e lo stesso nome della richiesta)
    metodo: 'POST', corpo: '', intestazioni: { 'content-type': 'application/x-www-form-urlencoded', origin: origine },
  });
  assert.equal((await modulo('http://radiografia.esempio.test')).codice, 403);
  assert.equal((await modulo('https://altro.esempio.test')).codice, 403);
  assert.equal((await modulo('https://radiografia.esempio.test')).codice, 303);
});

test('/stato dice solo sì o no: calendario configurato e invio al CRM, mai un valore', async (t) => {
  const acceso = await banco(t);
  const r = await acceso.cliente().chiama('/stato');
  assert.equal(r.codice, 200);
  assert.match(r.risposta.headers.get('content-type') ?? '', /^application\/json/);
  assert.equal(r.risposta.headers.get('cache-control'), 'no-store');
  assert.deepEqual(JSON.parse(r.testo), { prenotazione: true, crm: true });
  const spento = await banco(t, undefined, { ghl: false, crm: false });
  assert.deepEqual(JSON.parse((await spento.cliente().chiama('/stato')).testo), { prenotazione: false, crm: false });
});
