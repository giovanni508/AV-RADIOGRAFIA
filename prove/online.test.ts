// La fetta «online» (11/12/2026): Postgres, regole di riga, configurazione, blocco senza informativa, anti-robot, cron, funnel.
// Database vero (Postgres 17 usa e getta), server vero, GoHighLevel finto. Dati inventati.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import postgres from 'postgres';
import { leggiAttribuzione, provenienzaDa } from '../src/attribuzione.ts';
import { leggiConfigurazione } from '../src/config.ts';
import { daMarkdown, leggiContenuti } from '../src/contenuti.ts';
import { esegui, riga, righe, VERSIONE_SCHEMA } from '../src/database.ts';
import { applicaMigrazioni, fileMigrazioni } from '../src/migra.ts';
import { CRON, LIMITI, pulizie } from '../src/server.ts';
import { banco, rispondi } from './aiuti.ts';
import { CONFIG_PROVA } from './finto-ghl.ts';
import { databaseNuovo, databaseVuoto, migrazioni } from './postgres.ts';

type Banco = Awaited<ReturnType<typeof banco>>;
const testo = (pagina: string) => pagina.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const GIORNO = 86_400_000;
const contenutiVeri = leggiContenuti();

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

// ================= database =================

test('migrazioni: su un database vuoto si applicano in ordine, la seconda volta non fanno niente, rilanciate a mano si fermano', async () => {
  const file = fileMigrazioni();
  assert.equal(file.at(-1)?.versione, VERSIONE_SCHEMA); // il programma vuole l'ultima migrazione che c'è
  assert.deepEqual(file.map((f) => f.nome), migrazioni().map((m) => m.nome));
  const vuoto = await databaseVuoto();
  assert.deepEqual(await applicaMigrazioni(vuoto.urlAdmin), file.map((f) => f.nome));
  assert.deepEqual(await applicaMigrazioni(vuoto.urlAdmin), []);
  const admin = postgres(vuoto.urlAdmin, { max: 1, onnotice: () => {} });
  try {
    assert.deepEqual((await admin.unsafe('select versione from radiografia.migrazioni order by 1')).map((r) => r['versione']), file.map((f) => f.versione));
    await assert.rejects(admin.unsafe(file[0]?.sql ?? '').simple(), /già applicata/);
    await admin.unsafe('rollback'); // l'errore lascia aperta la transazione del file, ormai annullata
    // Le colonne sono quelle del modello delle prove (stesse migrazioni, stesso risultato).
    const colonne = async (db: postgres.Sql) => (await db.unsafe(`select table_name, column_name, data_type, is_nullable from information_schema.columns
      where table_schema = 'radiografia' order by 1, 2`)).map((r) => `${String(r['table_name'])}.${String(r['column_name'])} ${String(r['data_type'])} ${String(r['is_nullable'])}`);
    const modello = postgres((await databaseNuovo()).urlAdmin, { max: 1, onnotice: () => {} });
    try {
      assert.deepEqual(await colonne(admin), await colonne(modello));
    } finally {
      await modello.end();
    }
  } finally {
    await admin.end();
  }
});

test('migrazioni: tutto o niente, un errore a metà non lascia tabelle', async () => {
  const vuoto = await databaseVuoto();
  const admin = postgres(vuoto.urlAdmin, { max: 1, onnotice: () => {} });
  try {
    const rotta = (fileMigrazioni()[0]?.sql ?? '').replace("insert into radiografia.migrazioni (versione) values ('20261211120000');", 'select 1 / 0;');
    await assert.rejects(admin.unsafe(rotta).simple(), /division by zero/);
    await admin.unsafe('rollback');
    assert.equal((await admin.unsafe("select to_regnamespace('radiografia') as s"))[0]?.['s'], null);
  } finally {
    await admin.end();
  }
});

test('regole di riga accese su ogni tabella; anon, authenticated e service_role non leggono niente; l’app non le scavalca', async (t) => {
  const d = await databaseNuovo();
  const admin = postgres(d.urlAdmin, { max: 1, onnotice: () => {} });
  t.after(() => admin.end());
  const tabelle = await admin.unsafe(`select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'radiografia' and c.relkind = 'r' order by 1`);
  assert.ok(tabelle.length >= 15);
  for (const r of tabelle) assert.equal(r['relrowsecurity'], true, String(r['relname']));
  for (const ruolo of ['anon', 'authenticated', 'service_role']) {
    for (const r of tabelle) {
      const [p] = await admin.unsafe(`select has_table_privilege($1, $2, 'select') or has_table_privilege($1, $2, 'insert')
        or has_table_privilege($1, $2, 'update') or has_table_privilege($1, $2, 'delete') as puo`, [ruolo, `radiografia.${String(r['relname'])}`]);
      assert.equal(p?.['puo'], false, `${ruolo} su ${String(r['relname'])}`);
    }
    // Anche provandoci davvero, col ruolo addosso.
    await assert.rejects(admin.begin(async (tx) => {
      await tx.unsafe(`set local role ${ruolo}`);
      await tx.unsafe('select count(*) from radiografia.radiografie');
    }), /permission denied/);
  }
  const [app] = await admin.unsafe("select rolbypassrls, rolsuper from pg_roles where rolname = 'radiografia_app'");
  assert.deepEqual({ rolbypassrls: app?.['rolbypassrls'], rolsuper: app?.['rolsuper'] }, { rolbypassrls: false, rolsuper: false });
  const [proprietario] = await admin.unsafe("select count(*)::int as n from pg_tables where schemaname = 'radiografia' and tableowner = 'radiografia_app'");
  assert.equal(proprietario?.['n'], 0); // non è proprietaria di nessuna tabella: le regole di riga valgono anche per lei
  // L'app legge le versioni ma non le scrive, e le viste del funnel non le vede.
  const b = await banco(t);
  await assert.rejects(esegui(b.db, "insert into migrazioni (versione) values ('20990101000000')"), /permission denied/);
  await assert.rejects(esegui(b.db, "update impostazioni set valore = 'x'"), /permission denied/);
  await assert.rejects(righe(b.db, 'select * from funnel_giorni'), /permission denied/);
  await assert.rejects(righe(b.db, 'select * from abbandoni'), /permission denied/);
});

test('cancellare una radiografia toglie tutto a cascata; la pulizia privacy tiene 24 mesi e toglie gli id dei clic dopo 90 giorni', async (t) => {
  const b = await banco(t);
  const vecchia = await b.lead('Negozio Esempio Vecchio');
  const nuova = await b.lead('Negozio Esempio Recente');
  const c = b.cliente();
  await c.chiama(`${vecchia.via}?utm_source=meta&utm_campaign=prova-vecchia&fbclid=IwAR0esempio`);
  await c.chiama(`${vecchia.via}/tipo`);
  await c.chiama(`${nuova.via}?utm_source=meta&fbclid=IwAR1esempio`);
  const ms = b.orologio.adesso.epochMilliseconds;
  // 100 giorni dopo: l'id del clic se ne va, la radiografia resta.
  assert.equal(Number((await riga(b.db, 'select pulizia_privacy($1) as n', [ms + 100 * GIORNO]))?.['n']), 0);
  assert.deepEqual((await righe(b.db, 'select fbclid, utm_source from attribuzioni order by utm_source, fbclid')).map((r) => ({ ...r })),
    [{ fbclid: null, utm_source: 'meta' }, { fbclid: null, utm_source: 'meta' }]);
  // La recente è stata riaperta: il suo ultimo contatto è più tardi.
  await esegui(b.db, 'update radiografie set aperta_ms = $1 where id = $2', [ms + 400 * GIORNO, nuova.id]);
  assert.equal(Number((await riga(b.db, 'select pulizia_privacy($1) as n', [ms + 731 * GIORNO]))?.['n']), 1);
  for (const tabella of ['radiografie', 'risposte', 'attribuzioni', 'passi']) {
    assert.equal(Number((await riga(b.db, `select count(*) as n from ${tabella} where ${tabella === 'radiografie' ? 'id' : 'radiografia_id'} = $1`, [vecchia.id]))?.['n']), 0, tabella);
  }
  assert.ok(await riga(b.db, 'select 1 from radiografie where id = $1', [nuova.id]));
  // Il telefono legato a un contatto GHL va via con l'ultima radiografia che usa quel contatto, non prima (dati inventati).
  const conContatto = async (nome: string) => {
    const l = await b.lead(nome);
    await esegui(b.db, `insert into invii (radiografia_id, tipo, stato, prossimo_ms, creato_ms, aggiornato_ms, dati)
      values ($1, 'contatto', 'inviato', 0, 0, 0, '{"contatto":"cntEsempioOblio"}'::jsonb)`, [l.id]);
    return l;
  };
  const prima = await conContatto('Negozio Esempio Oblio Uno');
  const seconda = await conContatto('Negozio Esempio Oblio Due');
  await esegui(b.db, "insert into contatti_ghl (telefono, contatto_id, preso_ms) values ('+393330000001', 'cntEsempioOblio', 0)");
  const telefoni = async () => Number((await riga(b.db, 'select count(*) as n from contatti_ghl'))?.['n']);
  await esegui(b.db, 'delete from radiografie where id = $1', [prima.id]);
  assert.equal(await telefoni(), 1); // la seconda radiografia usa ancora quel contatto
  await esegui(b.db, 'delete from radiografie where id = $1', [seconda.id]);
  assert.equal(await telefoni(), 0);
  assert.equal(Number((await riga(b.db, 'select count(*) as n from invii'))?.['n']), 0);
});

// ================= configurazione e contenuti =================

test('configurazione online: le variabili mancanti o storte fermano l’avvio, il messaggio dice quali e mai i valori', () => {
  const segretoDb = 'postgres://radiografia_app.abc:segretissima@aws-0-eu-central-1.pooler.supabase.com:6543/postgres';
  const base = { VERCEL: '1', VERCEL_ENV: 'production', DATABASE_URL: `${segretoDb}?sslmode=require`, RADIOGRAFIA_INDIRIZZO: 'https://radiografia.esempio.test', CRON_SECRET: 'c'.repeat(40), NODEJS_HELPERS: '0' };
  const ok = leggiConfigurazione(base, contenutiVeri);
  assert.deepEqual({ ...ok.sito, contenuti: null }, {
    ambiente: 'produzione', indirizzo: 'https://radiografia.esempio.test', host: ['radiografia.esempio.test'], regia: false, fissi: false, ip: 'vercel',
    segretoCron: 'c'.repeat(40), contenuti: null, prova: false,
  });
  assert.equal(ok.ghl, null);
  const errore = (env: Record<string, string>) => { try { leggiConfigurazione(env, contenutiVeri); return ''; } catch (e) { return e instanceof Error ? e.message : String(e); } };
  const tutti = errore({ VERCEL: '1', VERCEL_ENV: 'production' });
  for (const nome of ['DATABASE_URL', 'RADIOGRAFIA_INDIRIZZO', 'CRON_SECRET', 'NODEJS_HELPERS']) assert.match(tutti, new RegExp(nome));
  const senzaSsl = errore({ ...base, DATABASE_URL: segretoDb });
  assert.match(senzaSsl, /sslmode=require/);
  assert.doesNotMatch(senzaSsl, /segretissima/);
  assert.match(errore({ ...base, RADIOGRAFIA_INDIRIZZO: 'http://radiografia.esempio.test' }), /RADIOGRAFIA_INDIRIZZO non è https/);
  assert.match(errore({ ...base, CRON_SECRET: 'corto' }), /CRON_SECRET/);
  // GoHighLevel a metà: il suo messaggio, senza il token.
  const ghl = errore({ ...base, GHL_TOKEN: CONFIG_PROVA.token });
  assert.match(ghl, /GoHighLevel è configurato a metà/);
  assert.doesNotMatch(ghl, new RegExp(CONFIG_PROVA.token));
  // Anteprima: anche gli indirizzi *.vercel.app di quel rilascio, e la striscia di prova.
  const anteprima = leggiConfigurazione({ ...base, VERCEL_ENV: 'preview', VERCEL_URL: 'radiografia-abc123.vercel.app', VERCEL_BRANCH_URL: 'evil.example.com' }, contenutiVeri);
  assert.deepEqual(anteprima.sito.host, ['radiografia.esempio.test', 'radiografia-abc123.vercel.app']);
  assert.equal(anteprima.sito.prova, true);
  // Sul Mac: Regia e file accesi, nessun Host pubblico.
  const locale = leggiConfigurazione({ DATABASE_URL: 'postgres://radiografia_app:x@127.0.0.1:54791/radiografia' }, contenutiVeri);
  assert.deepEqual([locale.sito.ambiente, locale.sito.regia, locale.sito.host], ['locale', true, null]);
});

test('la funzione di Vercel compilata (npm run build) parte solo con la configurazione giusta, e lo dice senza mostrare segreti', () => {
  const build = spawnSync('npm', ['run', 'build'], { encoding: 'utf8', timeout: 120_000 });
  assert.equal(build.status, 0, build.stderr + build.stdout);
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./dist/src/vercel.js')"], {
    env: { PATH: process.env['PATH'] ?? '', VERCEL: '1', VERCEL_ENV: 'production', DATABASE_URL: 'postgres://radiografia_app:segretissima@db.esempio.test:6543/postgres' },
    encoding: 'utf8', timeout: 30_000,
  });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Radiografia non parte\. .*sslmode=require.*RADIOGRAFIA_INDIRIZZO.*CRON_SECRET.*NODEJS_HELPERS/s);
  assert.doesNotMatch(r.stderr, /segretissima/);
});

test('contenuti: il titolare e l’informativa veri passano; segnaposto, file mancanti o titolare diverso dall’informativa no', (t) => {
  assert.deepEqual(contenutiVeri.problemi, []);
  assert.equal(contenutiVeri.titolare, 'RP SRL – società a socio unico – Viale Garibaldi 42, 51017 Pescia (PT) – C.F., P. IVA e Registro Imprese di Pistoia-Prato 02147430470 – REA PT-629964');
  assert.match(contenutiVeri.informativa?.testo ?? '', /<h2>Informativa sul trattamento dei dati personali – Radiografia del negozio<\/h2>/);
  assert.match(contenutiVeri.informativa?.testo ?? '', /<table><thead><tr><th scope="col">Finalità<\/th>/);
  assert.match(contenutiVeri.consenso?.testo ?? '', /<a href="\/privacy" target="_blank">informativa privacy<\/a>/);
  const segnaposto = contenutiProva(t, { 'titolare.txt': 'SEGNAPOSTO', 'informativa.md': 'SEGNAPOSTO: la scrive l’avvocato', 'consenso.md': 'Ho letto' });
  assert.equal(segnaposto.problemi.length, 3);
  assert.equal(contenutiProva(t, {}).problemi.length, 3);
  const altro = contenutiProva(t, { 'titolare.txt': 'RP SRL – Roma', 'informativa.md': 'Il titolare è Scaling Up Digital LLC', 'consenso.md': 'Ho letto l’[informativa](/privacy).' });
  assert.deepEqual(altro.problemi, ['l’informativa non nomina il titolare del piè di pagina («RP SRL»)']);
  // Il testo è nostro, ma l'HTML dentro si mostra come testo e un link verso fuori o javascript: resta testo.
  const brutto = daMarkdown('Ciao <script>alert(1)</script> [x](javascript:alert(1)) [y](https://garanteprivacy.it)').testo;
  assert.doesNotMatch(brutto, /<script>|href="javascript/);
  assert.match(brutto, /&lt;script&gt;/);
  assert.match(brutto, /<a href="https:\/\/garanteprivacy\.it" rel="noopener noreferrer" target="_blank">y<\/a>/);
});

// ================= produzione: blocco senza informativa, Regia spenta, Host =================

test('produzione senza informativa vera: /r/nuova, i dati e il webhook si rifiutano di accettare dati personali, e lo dicono', async (t) => {
  const finti = contenutiProva(t, { 'titolare.txt': 'SEGNAPOSTO', 'informativa.md': 'SEGNAPOSTO' });
  const b = await banco(t, undefined, { ghl: true, sito: { ambiente: 'produzione', contenuti: finti, prova: false } });
  const c = b.cliente();
  const nuova = await c.chiama('/r/nuova');
  assert.equal(nuova.codice, 503);
  assert.match(testo(nuova.testo), /Radiografia non è ancora aperta .*non possiamo ricevere i tuoi dati/);
  assert.equal(nuova.risposta.headers.get('strict-transport-security'), 'max-age=63072000; includeSubDomains');
  assert.equal((await c.chiama('/r/nuova', { gettone: 'A'.repeat(43) })).codice, 503);
  assert.equal(Number((await riga(b.db, 'select count(*) as n from radiografie'))?.['n']), 0);
  t.mock.method(console, 'error', () => {});
  const w = await fetch(`${b.base}/ghl/radiografia`, { method: 'POST', headers: { 'x-radiografia-segreto': CONFIG_PROVA.segretoWebhook, 'content-type': 'application/json' }, body: '{"contact_id":"cntEsempio01"}' });
  assert.equal(w.status, 503);
  assert.match(await w.text(), /Informativa privacy non configurata/);
  // Un link personale già nato (nome e negozio li sa già) si apre: non chiede dati nuovi.
  const { via } = await b.lead();
  assert.equal((await c.chiama(via)).codice, 200);
  // La striscia «Prototipo con dati inventati» non c'è, e il piè di pagina dice che il titolare manca invece di inventarlo.
  const privacy = await c.chiama('/privacy');
  assert.doesNotMatch(privacy.testo, /Prototipo con dati inventati/);
  assert.match(privacy.testo, /L’informativa non è ancora stata pubblicata/);
});

test('produzione con informativa vera: si entra, /privacy la mostra, il piè di pagina ha il titolare, la Regia non risponde', async (t) => {
  const b = await banco(t, undefined, { sito: { ambiente: 'produzione', prova: false, regia: false } });
  const c = b.cliente();
  const apertura = await c.chiama('/r/nuova');
  assert.equal(apertura.codice, 200);
  assert.doesNotMatch(apertura.testo, /Prototipo con dati inventati/);
  assert.match(testo(apertura.testo), /marchio di RP SRL – società a socio unico – Viale Garibaldi 42, 51017 Pescia \(PT\) – C\.F\., P\. IVA e Registro Imprese di Pistoia-Prato 02147430470 – REA PT-629964\. Informativa privacy/);
  const privacy = await c.chiama('/privacy');
  assert.equal(privacy.codice, 200);
  assert.match(testo(privacy.testo), /Il titolare del trattamento è RP SRL ?, società a socio unico con sede legale in Viale Garibaldi 42/);
  assert.match(testo(privacy.testo), /Per 24 mesi dall&#39;ultimo contatto/);
  for (const v of ['/regia', '/regia/entra', '/regia/r/00000000-0000-4000-8000-000000000000']) assert.equal((await c.chiama(v)).codice, 404, v);
  assert.equal((await c.chiama('/regia/entra', { codice: b.codice })).codice, 404);
  assert.equal((await c.chiama('/')).verso, '/privacy');
  // La casella del consenso: il testo dell'informativa, col link.
  const gettone = /name="gettone" value="([^"]+)"/.exec(apertura.testo)?.[1] ?? '';
  await c.chiama('/r/nuova', { gettone });
  await rispondi(c, `/r/${gettone}`);
  b.avanti(20_000);
  const dati = await c.chiama(`/r/${gettone}/dati`);
  assert.match(dati.testo, /Ho letto l’<a href="\/privacy" target="_blank">informativa privacy<\/a> e chiedo di essere ricontattato per la call gratuita\./);
  assert.match(dati.testo, /<details class="informativa"><summary>Leggi l’informativa qui<\/summary><h2>Informativa sul trattamento/);
});

test('online si risponde solo all’indirizzo pubblico (Host), e i moduli devono arrivare da https sullo stesso indirizzo', async (t) => {
  const b = await banco(t, undefined, { sito: { ambiente: 'produzione', prova: false, regia: false, host: ['radiografia.esempio.test'], indirizzo: 'https://radiografia.esempio.test' } });
  assert.equal((await conHost(b, '/privacy', 'radiografia.esempio.test')).codice, 200);
  for (const host of ['127.0.0.1', 'altro.esempio.test', 'radiografia.esempio.test.evil.test', '']) {
    const r = await conHost(b, '/privacy', host);
    assert.equal(r.codice, 421, host);
  }
  const { via } = await b.lead();
  const modulo = (origine: string) => conHost(b, `${via}/tipo`, 'radiografia.esempio.test', {
    metodo: 'POST', corpo: 'tipo=donna', intestazioni: { 'content-type': 'application/x-www-form-urlencoded', origin: origine },
  });
  assert.equal((await modulo('http://radiografia.esempio.test')).codice, 403);
  assert.equal((await modulo('https://altro.esempio.test')).codice, 403);
  assert.equal((await modulo('https://radiografia.esempio.test')).codice, 303);
});

// ================= anti-robot e limiti =================

test('anti-robot su /r/nuova: campo trappola, dati troppo veloci, limite per connessione; niente salvato e lo si dice', async (t) => {
  const b = await banco(t);
  const c = b.cliente();
  t.mock.method(console, 'warn', () => {});
  const nuovo = async () => {
    const gettone = /name="gettone" value="([^"]+)"/.exec((await c.chiama('/r/nuova')).testo)?.[1] ?? '';
    return { gettone, r: await c.chiama('/r/nuova', { gettone }) };
  };
  const { gettone } = await nuovo();
  const via = `/r/${gettone}`;
  await rispondi(c, via);
  const dati = { nome: 'Lea Prova', negozio: 'Boutique Esempio', citta: 'Bari', telefono: '+39 333 000 0000', consenso: '1' };
  // Troppo veloce: 15 domande in meno di 15 secondi.
  const veloce = await c.chiama(`${via}/dati`, dati);
  assert.equal(veloce.codice, 429);
  assert.match(testo(veloce.testo), /Troppo veloce/);
  b.avanti(20_000);
  // Il campo trappola pieno (le persone non lo vedono).
  const trappola = await c.chiama(`${via}/dati`, { ...dati, sito_web: 'https://spam.esempio.test' });
  assert.equal(trappola.codice, 400);
  assert.equal((await riga(b.db, 'select telefono from radiografie'))?.['telefono'], null);
  // Così sì.
  assert.equal((await c.chiama(`${via}/dati`, dati)).verso, `${via}/risultato`);
  // Troppe radiografie dalla stessa connessione in un'ora: 429 con Retry-After, e nessuna riga in più.
  for (let i = 1; i < LIMITI.nuovaIp.massimo; i++) assert.equal((await nuovo()).r.codice, 303, `radiografia ${i + 1}`);
  const troppe = await nuovo();
  assert.equal(troppe.r.codice, 429);
  assert.equal(troppe.r.risposta.headers.get('retry-after'), '3600');
  assert.equal(Number((await riga(b.db, 'select count(*) as n from radiografie'))?.['n']), LIMITI.nuovaIp.massimo);
  // Nel database c'è l'impronta della connessione, mai l'indirizzo.
  const chiavi = (await righe(b.db, 'select chiave from limiti')).map((r) => String(r['chiave']));
  assert.ok(chiavi.some((k) => /^nuova:[A-Za-z0-9_-]{22}$/.test(k)));
  assert.ok(chiavi.every((k) => !k.includes('127.0.0.1')));
  // L'ora dopo si riparte.
  b.avanti(3_600_000);
  assert.equal((await nuovo()).r.codice, 303);
});

// ================= cron =================

test('cron: senza il segreto 401; col segreto fa girare la coda e butta le righe scadute; sul Mac non c’è', async (t) => {
  const segreto = 's'.repeat(40);
  const b = await banco(t, undefined, { ghl: true, sito: { segretoCron: segreto } });
  assert.equal((await fetch(`${b.base}${CRON}`)).status, 401);
  assert.equal((await fetch(`${b.base}${CRON}`, { headers: { authorization: `Bearer ${'x'.repeat(40)}` } })).status, 401);
  await esegui(b.db, "insert into messaggi (chi, dove, valori, errori, scade_ms) values ('lead:vecchio', 'tipo', '', '{}'::jsonb, 1)");
  await esegui(b.db, "insert into limiti (chiave, finestra_ms, quanti, scade_ms) values ('nuova:vecchia', 0, 1, 1)");
  const r = await fetch(`${b.base}${CRON}`, { headers: { authorization: `Bearer ${segreto}` } });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { esito: 'fatto', invii: '0' });
  assert.equal(Number((await riga(b.db, 'select count(*) as n from messaggi'))?.['n']), 0);
  assert.equal(Number((await riga(b.db, 'select count(*) as n from limiti'))?.['n']), 0);
  const mac = await banco(t);
  assert.equal((await fetch(`${mac.base}${CRON}`, { headers: { authorization: `Bearer ${segreto}` } })).status, 404);
  await pulizie(mac.db, Date.now()); // anche la riserva della pulizia privacy gira col ruolo dell'app
});

// ================= funnel: da dove arriva, fin dove arriva =================

test('funnel: gli utm di /r/nuova arrivano col modulo «Inizia», quelli del link personale alla prima visita, e non cambiano più', async (t) => {
  const b = await banco(t);
  const c = b.cliente();
  const pagina = await fetch(`${b.base}/r/nuova?utm_source=meta&utm_medium=paid&utm_campaign=radiografia-dicembre&utm_content=video-1&fbclid=IwAR2esempio`, {
    headers: { referer: 'https://l.instagram.com/?u=qualcosa' },
  });
  const html = await pagina.text();
  assert.match(html, /<input type="hidden" name="a_utm_campaign" value="radiografia-dicembre">/);
  assert.match(html, /<input type="hidden" name="a_provenienza" value="l\.instagram\.com">/);
  const campi = new URLSearchParams([...html.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map((m) => [m[1] ?? '', m[2] ?? '']));
  assert.equal((await c.chiama('/r/nuova', campi)).codice, 303);
  const gettone = campi.get('gettone') ?? '';
  const id = String((await riga(b.db, 'select id from radiografie where impronta = $1', [createHash('sha256').update(gettone).digest()]))?.['id']);
  assert.deepEqual({ ...(await riga(b.db, 'select utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid, gclid, provenienza, arrivata_ms from attribuzioni where radiografia_id = $1', [id])) }, {
    utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'radiografia-dicembre', utm_content: 'video-1', utm_term: null, fbclid: 'IwAR2esempio', gclid: null,
    provenienza: 'l.instagram.com', arrivata_ms: b.orologio.adesso.epochMilliseconds,
  });
  // Il link personale: la prima visita con gli utm vale, la seconda con altri no.
  const { via, id: idLink } = await b.lead();
  await c.chiama(`${via}?utm_source=whatsapp&utm_campaign=riprendere-lead`);
  await c.chiama(`${via}?utm_source=altro&utm_campaign=altra`);
  assert.deepEqual({ ...(await riga(b.db, 'select utm_source, utm_campaign from attribuzioni where radiografia_id = $1', [idLink])) }, { utm_source: 'whatsapp', utm_campaign: 'riprendere-lead' });
  // Pulizia: caratteri di controllo via, lunghezze tagliate, provenienza solo di altri siti.
  const a = leggiAttribuzione((n) => (n === 'utm_campaign' ? `\u0000${'x'.repeat(300)}` : null), provenienzaDa('https://radiografia.esempio.test/r/x', 'radiografia.esempio.test'), 1);
  assert.equal(a?.utmCampaign?.length, 200);
  assert.equal(a?.provenienza, null);
  assert.equal(provenienzaDa('javascript:alert(1)', 'x'), null);
  assert.equal(leggiAttribuzione(() => null, null, 1), null); // niente da segnare: nessuna riga
});

test('funnel: ogni schermata servita segna la prima visita, una volta sola, coi nomi che legge la vista «abbandoni»', async (t) => {
  const b = await banco(t);
  const c = b.cliente();
  const { via, id } = await b.lead();
  await c.chiama(via);
  b.avanti(1000);
  await c.chiama(`${via}/tipo`);
  b.avanti(1000);
  await c.chiama(`${via}/tipo`);
  await rispondi(c, via, 'giorni');
  b.avanti(1000);
  await c.chiama(`${via}/ecco-vendite`);
  const passi = (await righe(b.db, 'select passo from passi where radiografia_id = $1 order by visto_ms, passo', [id])).map((r) => String(r['passo']));
  assert.deepEqual(passi.toSorted(), ['apertura', 'ecco_vendite', 'tipo']);
  // La vista, letta come la leggono Riccardo e Mako (amministratore): fermo su «Ecco cosa vedo» Vendite.
  // (La radiografia è nata l'8/12/2026 per l'orologio delle prove: per la vista, che usa l'ora vera, è aperta da più di un'ora.)
  const admin = postgres(b.indirizzi.urlAdmin, { max: 1, onnotice: () => {} });
  t.after(() => admin.end());
  const abbandoni = await admin.unsafe('select passo, fermi_qui::int as n from radiografia.abbandoni');
  assert.deepEqual(abbandoni.map((r) => ({ passo: r['passo'], n: r['n'] })), [{ passo: 'ecco_vendite', n: 1 }]);
});

test('funnel: il webhook di GoHighLevel porta gli utm del contatto, e la nota sul CRM dice la campagna', async (t) => {
  const b = await banco(t, undefined, { ghl: true });
  if (!b.ghl || !b.coda) throw new Error('Banco senza GoHighLevel');
  b.ghl.liberi.push('2026-12-09T10:00:00+01:00');
  b.ghl.contatto({ id: 'cntEsempioCampagna', name: 'Titolare Campagna Prova', companyName: 'Negozio Esempio Campagna', city: 'Roma' });
  const w = await fetch(`${b.base}/ghl/radiografia`, {
    method: 'POST', headers: { 'x-radiografia-segreto': CONFIG_PROVA.segretoWebhook, 'content-type': 'application/json' },
    body: JSON.stringify({ contact_id: 'cntEsempioCampagna', utm_source: 'meta', utm_campaign: 'riprendere-novembre', utm_term: 123 }),
  });
  assert.equal(w.status, 201);
  const [a] = await righe(b.db, 'select utm_source, utm_campaign, utm_term from attribuzioni');
  assert.deepEqual({ utm_source: a?.['utm_source'], utm_campaign: a?.['utm_campaign'], utm_term: a?.['utm_term'] }, { utm_source: 'meta', utm_campaign: 'riprendere-novembre', utm_term: null }); // un numero al posto di un testo si butta
  await b.coda.quiete();
  // Il lead prenota: la nota sul contatto porta la campagna.
  const link = b.ghl.contatti.get('cntEsempioCampagna')?.campi.get(CONFIG_PROVA.campoLinkId) ?? '';
  const via = new URL(link).pathname;
  const c = b.cliente();
  await rispondi(c, via);
  assert.equal((await c.chiama(`${via}/prenota`, { orario: '2026-12-09T10:00' })).verso, `${via}/prenotata`);
  await b.coda.quiete();
  const nota = b.ghl.note.get('cntEsempioCampagna')?.[0]?.body ?? '';
  assert.match(nota, /\nCampagna: riprendere-novembre \(fonte: meta\)\n/);
});

// ================= correzioni dopo la revisione del 14/12/2026 =================

test('limiti: una connessione che supera il suo tetto non consuma quello di tutti; i gettoni storti non contano; le altre connessioni entrano', async (t) => {
  const b = await banco(t, undefined, { sito: { ip: 'vercel' } });
  t.mock.method(console, 'warn', () => {});
  const da = (ip: string) => {
    const c = b.cliente();
    return async (gettone?: string) => {
      const g = gettone ?? /name="gettone" value="([^"]+)"/.exec((await c.chiama('/r/nuova', undefined, { 'x-real-ip': ip })).testo)?.[1] ?? '';
      return (await c.chiama('/r/nuova', { gettone: g }, { 'x-real-ip': ip })).codice;
    };
  };
  const a = da('203.0.113.5');
  for (let i = 0; i < 5; i++) assert.equal(await a('x'), 404); // gettone storto: non conta
  const codici: number[] = [];
  for (let i = 0; i < LIMITI.nuovaIp.massimo + 10; i++) codici.push(await a());
  assert.equal(codici.filter((c) => c === 303).length, LIMITI.nuovaIp.massimo);
  assert.equal(codici.filter((c) => c === 429).length, 10);
  const tutti = async (cosa: string) => Number((await riga(b.db, 'select coalesce(sum(quanti), 0) as n from limiti where chiave = $1', [`${cosa}:tutti`]))?.['n']);
  assert.equal(await tutti('nuova'), LIMITI.nuovaIp.massimo); // solo quelle accettate
  assert.equal(await da('198.51.100.7')(), 303); // un altro lead, da un'altra connessione, entra
  // I dati: le richieste con errori contano per la connessione, non per tutti.
  const c = b.cliente();
  const gettone = /name="gettone" value="([^"]+)"/.exec((await c.chiama('/r/nuova', undefined, { 'x-real-ip': '192.0.2.9' })).testo)?.[1] ?? '';
  await c.chiama('/r/nuova', { gettone }, { 'x-real-ip': '192.0.2.9' });
  await rispondi(c, `/r/${gettone}`);
  b.avanti(20_000);
  for (let i = 0; i < 3; i++) await c.chiama(`/r/${gettone}/dati`, { nome: 'Lea Prova', negozio: 'Boutique Esempio', citta: 'Bari', telefono: '12' }, { 'x-real-ip': '192.0.2.9' });
  assert.equal(await tutti('dati'), 0);
});

test('il cron passa anche dall’indirizzo *.vercel.app (Vercel chiama quello), sempre col segreto; le pagine no', async (t) => {
  const segreto = 's'.repeat(40);
  const b = await banco(t, undefined, { sito: { ambiente: 'produzione', prova: false, regia: false, host: ['radiografia.esempio.test'], indirizzo: 'https://radiografia.esempio.test', segretoCron: segreto } });
  assert.equal((await conHost(b, CRON, 'radiografia-abc123.vercel.app', { intestazioni: { authorization: `Bearer ${segreto}` } })).codice, 200);
  assert.equal((await conHost(b, CRON, 'radiografia-abc123.vercel.app')).codice, 401);
  assert.equal((await conHost(b, '/privacy', 'radiografia-abc123.vercel.app')).codice, 421);
});

test('le anteprime dei link (WhatsApp, Telegram…) e le richieste HEAD non contano come aperture né come passi del funnel', async (t) => {
  const b = await banco(t);
  const { via, id } = await b.lead();
  for (const ua of ['WhatsApp/2.23.20.0 A', 'TelegramBot (like TwitterBot)', 'facebookexternalhit/1.1']) {
    assert.equal((await fetch(`${b.base}${via}?utm_source=whatsapp`, { headers: { 'user-agent': ua }, redirect: 'manual' })).status, 200);
  }
  assert.equal((await fetch(`${b.base}${via}`, { method: 'HEAD', redirect: 'manual' })).status, 200);
  const stato = async () => ({ ...(await riga(b.db, `select r.aperta_ms, (select count(*) from passi p where p.radiografia_id = r.id) as passi,
    (select count(*) from attribuzioni a where a.radiografia_id = r.id) as attribuzioni from radiografie r where r.id = $1`, [id])) });
  assert.deepEqual(await stato(), { aperta_ms: null, passi: 0, attribuzioni: 0 });
  await b.cliente().chiama(`${via}?utm_source=whatsapp`); // il lead vero
  assert.deepEqual(await stato(), { aperta_ms: b.orologio.adesso.epochMilliseconds, passi: 1, attribuzioni: 1 });
});

test('un guasto passeggero sulla chiave degli IP non lascia l’istanza rotta: la richiesta dopo la rilegge', async (t) => {
  const b = await banco(t);
  const admin = postgres(b.indirizzi.urlAdmin, { max: 1, onnotice: () => {} });
  t.after(() => admin.end());
  t.mock.method(console, 'error', () => {});
  const c = b.cliente();
  const prova = async () => {
    const gettone = /name="gettone" value="([^"]+)"/.exec((await c.chiama('/r/nuova')).testo)?.[1] ?? '';
    return (await c.chiama('/r/nuova', { gettone })).codice;
  };
  await admin.unsafe('revoke select on radiografia.impostazioni from radiografia_app');
  assert.equal(await prova(), 500);
  await admin.unsafe('grant select on radiografia.impostazioni to radiografia_app');
  assert.equal(await prova(), 303);
});

test('npm run esempio non scrive dati inventati in un database che non è quello del Mac', () => {
  const r = spawnSync(process.execPath, ['src/esempio.ts'], {
    env: { PATH: process.env['PATH'] ?? '', DATABASE_URL: 'postgres://radiografia_app:segretissima@db.esempio.test:6543/postgres?sslmode=require' }, encoding: 'utf8', timeout: 30_000,
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /solo nel database del Mac/);
  assert.doesNotMatch(r.stderr, /segretissima/);
});
