// Server vero, senza database (20/12/2026): lo stato dei lead sta nel cookie, il CRM è un finto server locale (mai quello vero). Dati inventati.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';
import { sitoLocale, type Sito } from '../src/config.ts';
import { ClienteGhl } from '../src/ghl.ts';
import { leggiContenuti } from '../src/contenuti.ts';
import { DOMANDE, type NomeDomanda, type Risposte } from '../src/domande.ts';
import { creaServer } from '../src/server.ts';
import { codifica, nuovoStato, NOME_COOKIE_LOCALE, type Stato } from '../src/stato.ts';
import type { OpzioniInvio } from '../src/webhook.ts';

export interface RichiestaCrm { metodo: string; via: string; corpo: Record<string, unknown>; intestazioni: IncomingMessage['headers'] }

/**
 * Un finto CRM: un server locale che registra le richieste e risponde con i codici che gli si danno (l'ultimo si ripete).
 * Nessuna prova chiama il CRM vero. `ritardoMs` fa tardare la risposta (per provare la scadenza).
 */
export async function fintoCrm(t: TestContext) {
  const richieste: RichiestaCrm[] = [];
  const stato = { codici: [200] as number[], ritardoMs: 0 };
  const server: Server = createServer((req, res) => {
    const pezzi: Buffer[] = [];
    req.on('data', (p: Buffer) => pezzi.push(p));
    req.on('end', () => {
      let corpo: Record<string, unknown> = {};
      try { corpo = JSON.parse(Buffer.concat(pezzi).toString('utf8')) as Record<string, unknown>; } catch { /* corpo non JSON: resta vuoto */ }
      richieste.push({ metodo: req.method ?? '', via: req.url ?? '', corpo, intestazioni: req.headers });
      const codice = stato.codici[Math.min(richieste.length - 1, stato.codici.length - 1)] ?? 200;
      setTimeout(() => { res.writeHead(codice, { 'Content-Type': 'application/json' }).end('{}'); }, stato.ritardoMs);
    });
  });
  await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
  t.after(async () => { server.closeAllConnections(); await new Promise((ok) => { server.close(ok); }); });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/hooks/prova-webhook`;
  return { url, richieste, rispondi: (...codici: number[]) => { stato.codici = codici; richieste.length = 0; }, ritardo: (ms: number) => { stato.ritardoMs = ms; } };
}

export interface RichiestaGhl { metodo: string; via: string; query: URLSearchParams; corpo: Record<string, unknown>; autorizzazione: string | undefined }
export const TOKEN_PROVA = 'token-di-prova-0123456789abcdef';

/**
 * Un finto GoHighLevel: un server locale che simula gli orari liberi, l'upsert del contatto e gli appuntamenti del calendario della call 1.
 * `liberi` sono gli orari liberi («2026-12-09T10:00», ora di Roma); chi prenota ne toglie uno (uno già preso risponde 400 come GoHighLevel).
 * `guasti` fa rispondere un percorso con i codici dati (un 0 = la connessione cade); `ritardoMs` fa tardare ogni risposta. Nessuna prova chiama GoHighLevel vero.
 */
export async function fintoGhl(t: TestContext, liberi: string[]) {
  const richieste: RichiestaGhl[] = [];
  const appuntamenti: { id: string; contatto: string; titolo: string; inizio: string; stato: string; corpo: Record<string, unknown> }[] = [];
  const contatti = new Map<string, Record<string, unknown>>();
  const stato = { liberi: new Set(liberi), guasti: [] as { percorso: RegExp; codici: number[] }[], ritardoMs: 0, n: 0, perdiRisposta: false };
  const roma = (iso: string) => Temporal.Instant.from(iso).toZonedDateTimeISO('Europe/Rome').toPlainDateTime().toString({ smallestUnit: 'minute' });
  const server: Server = createServer((req, res) => {
    const pezzi: Buffer[] = [];
    req.on('data', (p: Buffer) => pezzi.push(p));
    req.on('end', () => {
      const url = new URL(req.url ?? '/', 'http://x');
      let corpo: Record<string, unknown> = {};
      try { corpo = JSON.parse(Buffer.concat(pezzi).toString('utf8')) as Record<string, unknown>; } catch { /* nessun corpo */ }
      richieste.push({ metodo: req.method ?? '', via: url.pathname, query: url.searchParams, corpo, autorizzazione: req.headers.authorization });
      const risposta = (codice: number, dati: unknown) => { setTimeout(() => { res.writeHead(codice, { 'Content-Type': 'application/json' }).end(JSON.stringify(dati)); }, stato.ritardoMs); };
      if (req.headers.authorization !== `Bearer ${TOKEN_PROVA}`) return risposta(401, { message: 'Invalid token' });
      const guasto = stato.guasti.find((g) => g.percorso.test(`${req.method} ${url.pathname}`) && g.codici.length > 0);
      if (guasto) {
        const c = guasto.codici.shift() ?? 500;
        if (c === 0) { req.socket.destroy(); return; }
        return risposta(c, { message: 'guasto di prova' });
      }
      const m = (via: string) => new RegExp(`^${via}$`).exec(url.pathname);
      if (req.method === 'GET' && m('/calendars/[^/]+/free-slots')) {
        const da = Number(url.searchParams.get('startDate'));
        const a = Number(url.searchParams.get('endDate'));
        const giorni: Record<string, { slots: string[] }> = {};
        for (const s of [...stato.liberi].toSorted()) {
          const z = Temporal.PlainDateTime.from(s).toZonedDateTime('Europe/Rome');
          if (z.epochMilliseconds < da || z.epochMilliseconds > a) continue;
          (giorni[s.slice(0, 10)] ??= { slots: [] }).slots.push(z.toString({ timeZoneName: 'never', smallestUnit: 'second' }));
        }
        return risposta(200, { ...giorni, traceId: 'prova' });
      }
      if (req.method === 'POST' && m('/contacts/upsert')) {
        const chiave = String(typeof corpo['email'] === 'string' ? corpo['email'] : typeof corpo['phone'] === 'string' ? corpo['phone'] : 'x').toLowerCase();
        const id = `cnt${Array.from(chiave, (c) => c.charCodeAt(0)).reduce((h, c) => (h * 31 + c) % 100_000, 7)}`;
        const nuovo = !contatti.has(id);
        contatti.set(id, corpo);
        return risposta(nuovo ? 201 : 200, { new: nuovo, contact: { id }, traceId: 'prova' });
      }
      const dei = m('/contacts/([^/]+)/appointments');
      if (req.method === 'GET' && dei) {
        return risposta(200, { events: appuntamenti.filter((e) => e.contatto === dei[1]).map((e) => ({ id: e.id, calendarId: e.corpo['calendarId'], title: e.titolo, startTime: e.inizio.replace('T', ' ') + ':00', appointmentStatus: e.stato })) });
      }
      if (req.method === 'POST' && m('/calendars/events/appointments')) {
        const inizio = roma(String(corpo['startTime']));
        if (!stato.liberi.has(inizio)) return risposta(400, { message: 'The slot you have selected is no longer available' });
        stato.liberi.delete(inizio);
        const id = `evt${++stato.n}`;
        appuntamenti.push({ id, contatto: String(corpo['contactId']), titolo: String(corpo['title']), inizio, stato: String(corpo['appointmentStatus']), corpo });
        if (stato.perdiRisposta) { stato.perdiRisposta = false; req.socket.destroy(); return; } // l'appuntamento è nato, ma la risposta si perde
        return risposta(201, { id, ...corpo });
      }
      const sposta = m('/calendars/events/appointments/([^/]+)');
      if (req.method === 'PUT' && sposta) {
        const e = appuntamenti.find((x) => x.id === sposta[1]);
        if (!e) return risposta(404, { message: 'not found' });
        const inizio = roma(String(corpo['startTime']));
        if (!stato.liberi.has(inizio)) return risposta(400, { message: 'The slot you have selected is no longer available' });
        stato.liberi.delete(inizio);
        stato.liberi.add(e.inizio);
        e.inizio = inizio;
        return risposta(200, { id: e.id });
      }
      return risposta(404, { message: 'percorso sconosciuto' });
    });
  });
  await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
  t.after(async () => { server.closeAllConnections(); await new Promise((ok) => { server.close(ok); }); });
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, richieste, appuntamenti, contatti,
    /** Qualcuno ha preso questo orario (esce dagli orari liberi). */
    prendi: (orario: string) => { stato.liberi.delete(orario); },
    libera: (orario: string) => { stato.liberi.add(orario); },
    /** Il percorso («GET /calendars/…», una regex) risponde con questi codici, uno per chiamata (0 = la connessione cade). */
    guasto: (percorso: RegExp, ...codici: number[]) => { stato.guasti.push({ percorso, codici }); },
    ritardo: (ms: number) => { stato.ritardoMs = ms; },
    /** La prossima creazione di un appuntamento riesce ma la risposta non arriva (la connessione cade). */
    perdiRisposta: () => { stato.perdiRisposta = true; },
    pulisci: () => { richieste.length = 0; },
    quanti: (metodo: string, via: RegExp) => richieste.filter((r) => r.metodo === metodo && via.test(r.via)).length,
  };
}

/** Gli orari liberi di prova rispetto all'orologio di `banco`: tre giorni dal giorno dopo, alle 10, 11, 12 e 15. */
export function orariDiProva(inizio: string): string[] {
  const domani = Temporal.Instant.from(inizio).toZonedDateTimeISO('Europe/Rome').toPlainDate().add({ days: 1 });
  return [0, 1, 2].flatMap((g) => [10, 11, 12, 15].map((o) => domani.add({ days: g }).toPlainDateTime({ hour: o }).toString({ smallestUnit: 'minute' })));
}

/**
 * Martedì 8/12/2026, 13:00 a Roma. Il doppio tocco senza JavaScript (400 ms) di solito vede passare un secondo fra una richiesta e l'altra,
 * così il browser finto può chiedere una pagina e mandarne subito il modulo; con `{ frettaVera: true }` conta il tempo vero.
 * Con `{ crm: false }` l'invio al CRM è spento; con `{ ghl: false }` il calendario non è configurato (altrimenti c'è il finto GoHighLevel, con gli orari di `orariDiProva`).
 */
export async function banco(t: TestContext, inizio = '2026-12-08T12:00:00Z', o: {
  frettaVera?: boolean; sito?: Partial<Sito>; crm?: boolean; ghl?: boolean; liberi?: string[]; crmOpzioni?: OpzioniInvio; chiave?: Buffer;
} = {}) {
  const orologio = { adesso: Temporal.Instant.from(inizio) };
  let finto = 0;
  const crm = await fintoCrm(t);
  const ghl = await fintoGhl(t, o.liberi ?? orariDiProva(inizio));
  const chiave = o.chiave ?? randomBytes(32);
  const sito = sitoLocale(leggiContenuti(), o.sito ?? {});
  const opzioni = {
    sito, chiave, crm: o.crm === false ? null : { url: crm.url }, crmOpzioni: { pausaMs: 5, scadenzaMs: 800, ...o.crmOpzioni },
    ghl: o.ghl === false ? null : new ClienteGhl({ token: TOKEN_PROVA, locationId: 'locProva01', calendarioId: 'calProva01', utenteId: null }, { api: ghl.url, scadenzaMs: 500 }),
    adesso: () => orologio.adesso, fretta: o.frettaVera === true ? Date.now : () => (finto += 1000),
  };
  const server = creaServer(opzioni);
  await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((ok) => { server.close(ok); });
  });

  /** Un browser finto: ricorda il cookie e non segue i rinvii da solo. */
  function cliente() {
    let cookie = '';
    async function chiama(via: string, campi?: Record<string, string> | URLSearchParams, intestazioni: Record<string, string> = {}) {
      const r = await fetch(base + via, {
        redirect: 'manual',
        headers: { ...(cookie === '' ? {} : { cookie }), ...(campi ? { 'sec-fetch-site': 'same-origin' } : {}), ...intestazioni },
        ...(campi ? { method: 'POST', body: new URLSearchParams(campi) } : {}),
      });
      const nuovo = r.headers.get('set-cookie');
      if (nuovo) cookie = nuovo.split(';', 1)[0] ?? '';
      return { codice: r.status, testo: await r.text(), verso: r.headers.get('location') ?? '', risposta: r, setCookie: nuovo };
    }
    return { chiama, cookie: () => cookie, metti: (c: string) => { cookie = c; } };
  }
  /** Una radiografia che inizia, come dal bottone «Inizia»: la crea il server e il cookie resta nel cliente. `ingresso` = i campi nascosti (i_utm_source…). */
  async function lead(ingresso: Record<string, string> = {}) {
    const c = cliente();
    const r = await c.chiama('/r/nuova', ingresso);
    assert.equal(r.codice, 303, 'Inizia');
    assert.equal(r.verso, '/r/tipo');
    return c;
  }
  /** Il cookie di un lead già a buon punto, per un browser vero (Playwright): `fai` cambia lo stato prima di firmarlo. */
  function cookiePer(fai: (s: Stato) => void = () => undefined): { name: string; value: string; url: string } {
    const s = nuovoStato(orologio.adesso.epochMilliseconds - 120_000);
    fai(s);
    return { name: NOME_COOKIE_LOCALE, value: codifica(s, chiave, orologio.adesso.epochMilliseconds), url: base };
  }
  /** Avanza l'orologio finto. */
  const avanti = (millisecondi: number) => { orologio.adesso = orologio.adesso.add({ milliseconds: millisecondi }); };
  return { base, chiave, crm, ghl, orologio, cliente, lead, cookiePer, avanti, sito };
}

/** Le risposte dell'esempio calcolato a mano in SPEC.md, domanda per domanda, come le manda il modulo. Dati inventati. */
export const ESEMPIO: Record<NomeDomanda, [string, string][]> = {
  tipo: [['tipo', 'misto']], punti: [['punti', 'uno']], anni: [['anni', 'oltre15']], fascia: [['fascia', 'f10_25']],
  scontrino: [['scontrino', '45']], vendite: [['vendite', '10']], giorni: [['giorni', '6']],
  merce: [['merce', '40.000']], vecchia: [['vecchia', 'f10_30']],
  canali: [['canali', 'passaggio'], ['canali', 'passaparola']], pubblicita: [['pubblicita', 'niente']],
  contatti: [['contatti', 'lista']], quanti: [['quanti', '350']],
  margine: [['margine', 'circa']], priorita: [['priorita', 'magazzino']],
};

/** Le risposte dell'esempio già dentro un `Risposte`, per i browser veri. */
export const RISPOSTE_ESEMPIO: Risposte = {
  tipo: 'misto', tipoAltro: null, punti: 'uno', anni: 'oltre15', fascia: 'f10_25', scontrino: 4500, vendite: 10, giorni: 6, merce: 4_000_000, vecchia: 'f10_30',
  canali: ['passaggio', 'passaparola'], pubblicita: 'niente', contatti: 'lista', quanti: 350, margine: 'circa', priorita: 'magazzino',
};

/** Risponde alle domande dalla prima fino a `fino` compresa (di solito tutte), con l'esempio cambiato dove serve. La 6b si salta dopo un «No». */
export async function rispondi(
  c: ReturnType<Awaited<ReturnType<typeof banco>>['cliente']>, fino: NomeDomanda = 'margine', cambia: Partial<Record<NomeDomanda, [string, string][]>> = {},
) {
  let ultimo = '';
  for (const d of DOMANDE) {
    const campi = cambia[d.nome] ?? ESEMPIO[d.nome];
    const contatti = (cambia.contatti ?? ESEMPIO.contatti)[0]?.[1];
    if (!(d.nome === 'quanti' && contatti === 'no')) {
      const r = await c.chiama(`/r/${d.nome}`, new URLSearchParams(campi));
      if (r.codice !== 303) throw new Error(`Domanda ${d.nome}: ${r.codice}\n${r.testo.slice(0, 300)}`);
      ultimo = r.verso;
    }
    if (d.nome === fino) break;
  }
  return ultimo;
}

/** I dati col consenso, dopo il tempo minimo (l'orologio finto avanza di 20 secondi). Torna la risposta. */
export async function lasciaDati(b: Awaited<ReturnType<typeof banco>>, c: ReturnType<Awaited<ReturnType<typeof banco>>['cliente']>, cambia: Record<string, string> = {}) {
  b.avanti(20_000);
  return c.chiama('/r/dati', { nome: 'Carla Prova', negozio: 'Negozio Esempio Tre', citta: 'Napoli', telefono: '333 123 4567', email: 'Carla.Prova@Esempio.test', consenso: '1', ...cambia });
}

/**
 * Post/Redirect/Get: un modulo con un errore non risponde con una pagina, ma con un rinvio 303 alla stessa pagina (o a `verso`),
 * che mostra l'errore e quello che era scritto. Torna la pagina dopo il rinvio.
 */
export async function respinto(
  c: ReturnType<Awaited<ReturnType<typeof banco>>['cliente']>, via: string, campi: Record<string, string> | URLSearchParams, verso = via,
) {
  const r = await c.chiama(via, campi);
  assert.equal(r.codice, 303, `${via} ${new URLSearchParams(campi).toString()}`);
  assert.equal(r.verso, verso);
  const dopo = await c.chiama(r.verso);
  assert.equal(dopo.codice, 200, r.verso);
  return dopo;
}
