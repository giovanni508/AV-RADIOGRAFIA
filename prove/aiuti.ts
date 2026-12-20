// Server vero, database vero (Postgres 17, un database nuovo per ogni prova, collegato col ruolo dell'app), un consulente finto. Dati inventati.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';
import { creaPersona, type Persona } from '../src/accesso.ts';
import { sitoLocale, type Sito } from '../src/config.ts';
import { leggiContenuti } from '../src/contenuti.ts';
import { apri, intero, riga } from '../src/database.ts';
import { DOMANDE, type NomeDomanda } from '../src/domande.ts';
import { creaLink } from '../src/radiografie.ts';
import { ClienteGhl } from '../src/ghl.ts';
import { Coda } from '../src/invii.ts';
import { creaServer, Fretta } from '../src/server.ts';
import { WebhookCrm } from '../src/webhook.ts';
import { CONFIG_PROVA, fintoGhl } from './finto-ghl.ts';
import { databaseNuovo } from './postgres.ts';

/**
 * Martedì 8/12/2026, 13:00 a Roma: gli orari partono da mercoledì 9.
 * La difesa del server contro il doppio tocco (Fretta) di solito vede passare un secondo fra una richiesta e l'altra, così il browser
 * finto può chiedere una pagina e mandarne subito il modulo; con `{ frettaVera: true }` conta il tempo vero.
 * Con `{ ghl: true }` GoHighLevel è acceso e parla col finto GoHighLevel locale (prove/finto-ghl.ts), con le chiamate che scadono a 300 ms.
 */
export async function banco(t: TestContext, inizio = '2026-12-08T12:00:00Z', o: { frettaVera?: boolean; ghl?: boolean; sito?: Partial<Sito>; crm?: typeof fetch } = {}) {
  const indirizzi = await databaseNuovo();
  const db = apri(indirizzi.urlApp, { massimo: 5 });
  const orologio = { adesso: Temporal.Instant.from(inizio) };
  const codice = await creaPersona(db, 'Consulente Prova');
  const consulente: Persona = { id: intero(await riga(db, 'select id from persone'), 'id'), nome: 'Consulente Prova' };
  let finto = 0;
  const ms = () => orologio.adesso.epochMilliseconds;
  const ghl = o.ghl === true ? await fintoGhl(t, ms) : null;
  const coda = ghl === null ? null : new Coda(db, new ClienteGhl(CONFIG_PROVA, { api: ghl.url, scadenzaMs: 300, ora: ms }), { ora: ms });
  const sito = sitoLocale(leggiContenuti(), o.sito ?? {});
  // Il webhook del CRM, con la rete finta di `o.crm`; i giri li fa la prova (`crm.giro()`), mai in sottofondo.
  const crm = o.crm === undefined ? null : new WebhookCrm(db, { url: 'http://127.0.0.1:9/hooks/prova-webhook' }, { ora: ms, fetch: o.crm, inSottofondo: () => undefined });
  const server = creaServer(db, { sito, adesso: () => orologio.adesso, fretta: new Fretta(o.frettaVera === true ? undefined : () => (finto += 1000)), coda, crm });
  await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  let chiuso = false;
  t.after(async () => {
    await coda?.quiete();
    server.closeAllConnections();
    await new Promise((ok) => { server.close(ok); });
    if (!chiuso) await db.end();
  });
  /** Chiude il database prima della fine della prova (per provare il «database guasto»). */
  const chiudiDb = async () => { chiuso = true; await db.end(); };

  /** Un browser finto: ricorda il cookie e non segue i rinvii da solo. */
  function cliente() {
    let cookie = '';
    async function chiama(via: string, campi?: Record<string, string> | URLSearchParams, intestazioni: Record<string, string> = {}) {
      const r = await fetch(base + via, {
        redirect: 'manual',
        headers: { cookie, ...(campi ? { 'sec-fetch-site': 'same-origin' } : {}), ...intestazioni },
        ...(campi ? { method: 'POST', body: new URLSearchParams(campi) } : {}),
      });
      const nuovo = r.headers.get('set-cookie');
      if (nuovo) cookie = nuovo.split(';', 1)[0] ?? '';
      return { codice: r.status, testo: await r.text(), verso: r.headers.get('location') ?? '', risposta: r };
    }
    return { chiama, cookie: () => cookie, metti: (c: string) => { cookie = c; } };
  }
  async function regia() {
    const c = cliente();
    const r = await c.chiama('/regia/entra', { codice });
    if (r.codice !== 303) throw new Error(`Il consulente non entra: ${r.codice}`);
    return c;
  }
  /** Un lead con link personale, creato come dalla Regia. Torna il percorso /r/<gettone>. */
  async function lead(negozio = 'Negozio Esempio Tre', citta = 'Napoli') {
    const l = await creaLink(db, consulente, { nome: 'Titolare Prova', negozio, citta }, randomUUID(), orologio.adesso.epochMilliseconds);
    if (l.esito !== 'fatto') throw new Error('Link non creato');
    return { via: `/r/${l.gettone}`, gettone: l.gettone, id: l.id };
  }
  /** Avanza l'orologio finto. */
  const avanti = (millisecondi: number) => { orologio.adesso = orologio.adesso.add({ milliseconds: millisecondi }); };
  return { db, base, indirizzi, codice, consulente, orologio, cliente, regia, lead, ghl, coda, crm, avanti, chiudiDb, sito };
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

/** Risponde alle domande dalla prima fino a `fino` compresa (di solito tutte: l'ultima è la 7), con l'esempio cambiato dove serve. La 6b si salta dopo un «No». */
export async function rispondi(
  c: ReturnType<Awaited<ReturnType<typeof banco>>['cliente']>, via: string, fino: NomeDomanda = 'margine', cambia: Partial<Record<NomeDomanda, [string, string][]>> = {},
) {
  let ultimo = '';
  for (const d of DOMANDE) {
    const campi = cambia[d.nome] ?? ESEMPIO[d.nome];
    const contatti = (cambia.contatti ?? ESEMPIO.contatti)[0]?.[1];
    if (!(d.nome === 'quanti' && contatti === 'no')) {
      const r = await c.chiama(`${via}/${d.nome}`, new URLSearchParams(campi));
      if (r.codice !== 303) throw new Error(`Domanda ${d.nome}: ${r.codice}\n${r.testo.slice(0, 300)}`);
      ultimo = r.verso;
    }
    if (d.nome === fino) break;
  }
  return ultimo;
}

/**
 * Post/Redirect/Get (collaudo del 10/12/2026): un modulo con un errore non risponde più con una pagina, ma con un rinvio 303
 * alla stessa pagina (o a `verso`), che mostra l'errore e quello che era scritto. Torna la pagina dopo il rinvio.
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
