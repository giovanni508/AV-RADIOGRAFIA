// Un finto GoHighLevel per le prove (10/12/2026): un piccolo server http su 127.0.0.1 che risponde come dice la documentazione
// delle API v2 (le specifiche OpenAPI ufficiali, lette l'11/12/2026) e registra ogni richiesta. GoHighLevel è esterno: è l'unica
// cosa simulata. Controlla token e intestazione «Version» come il vero; i guasti (scadenza, 500, 429, risposte storte) si chiedono.
// Dati inventati: contatti «Negozio Esempio», id finti.
import { randomBytes } from 'node:crypto';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';

export const CONFIG_PROVA = {
  token: 'pit-prova-0000-0000-0000-000000000000',
  locationId: 'LocEsempio0001',
  calendarioId: 'CalEsempioCall1',
  pipelineId: 'PipEsempioModuli',
  faseId: 'fase-esempio-0000-0001',
  campoLinkId: 'CampoLinkEsempio',
  segretoWebhook: 'segreto-di-prova-lungo-almeno-32-caratteri-0000',
  indirizzo: 'https://radiografia.esempio.test',
};

export interface Richiesta { metodo: string; via: string; query: URLSearchParams; corpo: unknown; intestazioni: IncomingHttpHeaders }
export interface ContattoFinto {
  id: string; locationId: string; name: string | null; phone: string | null; companyName: string | null; city: string | null;
  tags: string[]; campi: Map<string, string>; dateAdded: string;
}
/** «scade»: non risponde mai. «fatto-poi-scade»: fa la cosa, poi non risponde (la risposta si perde). Un numero: risponde con quello. «storta»: JSON sbagliato. */
export type Guasto = 'scade' | 'fatto-poi-scade' | 'storta' | number;

const V_CAL = '2021-04-15';
const V_CONT = '2021-07-28';

export async function fintoGhl(t: TestContext, ora: () => number) {
  const richieste: Richiesta[] = [];
  const contatti = new Map<string, ContattoFinto>();
  const note = new Map<string, { id: string; body: string }[]>();
  const opportunita: { id: string; contactId: string; pipelineId: string; pipelineStageId: string; name: string; status: string }[] = [];
  const appuntamenti: { id: string; contactId: string; calendarId: string; title: string; startTime: string; endTime: string; appointmentStatus: string }[] = [];
  /** Gli orari liberi del calendario, con lo scarto da UTC come li dà GoHighLevel. */
  const liberi: string[] = [];
  const guasti: { metodo: string; via: RegExp; cosa: Guasto; volte: number; intestazioni?: Record<string, string> }[] = [];
  const id = (prefisso: string) => `${prefisso}${randomBytes(6).toString('hex')}`;

  function contatto(c: Partial<ContattoFinto> & { id: string }): ContattoFinto {
    const nuovo: ContattoFinto = {
      locationId: CONFIG_PROVA.locationId, name: null, phone: null, companyName: null, city: null, tags: [], campi: new Map(),
      dateAdded: new Date(ora()).toISOString(), ...c,
    };
    contatti.set(nuovo.id, nuovo);
    return nuovo;
  }
  const comeGhl = (c: ContattoFinto) => ({
    id: c.id, locationId: c.locationId, name: c.name, firstName: c.name?.split(' ')[0] ?? null, companyName: c.companyName, city: c.city,
    phone: c.phone, tags: c.tags, dateAdded: c.dateAdded, customFields: [...c.campi].map(([k, v]) => ({ id: k, value: v })),
  });
  const occupato = (inizio: string) => appuntamenti.some((a) => a.calendarId === CONFIG_PROVA.calendarioId && a.startTime === inizio && a.appointmentStatus !== 'cancelled');

  /** Risponde alla richiesta come GoHighLevel. Torna [codice, corpo]. */
  function gestisci(r: Richiesta): [number, unknown] {
    const p = r.via.split('/').filter(Boolean);
    const corpo = typeof r.corpo === 'object' && r.corpo !== null ? new Map(Object.entries(r.corpo)) : new Map<string, unknown>();
    const s = (k: string) => (typeof corpo.get(k) === 'string' ? String(corpo.get(k)) : null);
    if (r.metodo === 'GET' && r.via === '/contacts/search/duplicate') {
      const c = [...contatti.values()].find((x) => x.locationId === r.query.get('locationId') && x.phone !== null && x.phone === r.query.get('number'));
      return [200, c ? { contact: comeGhl(c), matchingField: 'number' } : { contact: null }];
    }
    if (r.metodo === 'POST' && r.via === '/contacts/') {
      if ([...contatti.values()].some((x) => x.phone === s('phone'))) return [400, { statusCode: 400, message: 'This location does not allow duplicated contacts.' }];
      const campi = new Map<string, string>();
      for (const f of Array.isArray(corpo.get('customFields')) ? (corpo.get('customFields') as { id: string; field_value: string }[]) : []) campi.set(f.id, f.field_value);
      const tags = corpo.get('tags');
      const c = contatto({ id: id('cnt'), locationId: s('locationId') ?? '', name: s('name'), phone: s('phone'), companyName: s('companyName'), city: s('city'), tags: Array.isArray(tags) ? tags.map(String) : [], campi });
      return [201, { contact: comeGhl(c) }];
    }
    if (p[0] === 'contacts' && p.length >= 2) {
      const c = contatti.get(p[1] ?? '');
      if (!c) return [400, { statusCode: 400, message: 'Contact not found' }];
      if (p.length === 2 && r.metodo === 'GET') return [200, { contact: comeGhl(c) }];
      if (p.length === 2 && r.metodo === 'PUT') {
        for (const f of Array.isArray(corpo.get('customFields')) ? (corpo.get('customFields') as { id: string; field_value: string }[]) : []) c.campi.set(f.id, f.field_value);
        return [200, { succeded: true, contact: comeGhl(c) }];
      }
      if (p[2] === 'tags' && r.metodo === 'POST') {
        const tags = corpo.get('tags');
        c.tags = [...new Set([...c.tags, ...(Array.isArray(tags) ? tags.map(String) : [])])];
        return [201, { tags: c.tags }];
      }
      if (p[2] === 'notes' && r.metodo === 'GET') return [200, { notes: note.get(c.id) ?? [] }];
      if (p[2] === 'notes' && r.metodo === 'POST') {
        const n = { id: id('nota'), body: s('body') ?? '' };
        note.set(c.id, [...(note.get(c.id) ?? []), n]);
        return [201, { note: n }];
      }
      if (p[2] === 'appointments' && r.metodo === 'GET') {
        // Come il vero: l'ora senza fuso, «2026-12-09 10:30:00».
        return [200, { events: appuntamenti.filter((a) => a.contactId === c.id).map((a) => ({ ...a, startTime: a.startTime.slice(0, 19).replace('T', ' ') })) }];
      }
    }
    if (r.metodo === 'GET' && r.via === '/opportunities/search') {
      return [200, { opportunities: opportunita.filter((o) => o.contactId === r.query.get('contact_id') && o.pipelineId === r.query.get('pipeline_id')), meta: { total: 0 } }];
    }
    if (r.metodo === 'POST' && r.via === '/opportunities/') {
      const o = { id: id('opp'), contactId: s('contactId') ?? '', pipelineId: s('pipelineId') ?? '', pipelineStageId: s('pipelineStageId') ?? '', name: s('name') ?? '', status: s('status') ?? '' };
      opportunita.push(o);
      return [201, { opportunity: o }];
    }
    if (r.metodo === 'GET' && p[0] === 'calendars' && p[2] === 'free-slots') {
      if (p[1] !== CONFIG_PROVA.calendarioId) return [400, { message: 'Calendar not found' }];
      const da = Number(r.query.get('startDate')), a = Number(r.query.get('endDate'));
      if (!(a > da) || a - da > 31 * 86_400_000) return [400, { message: 'Date range cannot be more than 31 days' }];
      const risposta: Record<string, unknown> = { traceId: 'traccia-finta' };
      for (const l of liberi) {
        const ms = Date.parse(l);
        if (ms < da || ms > a || occupato(l)) continue;
        const giorno = l.slice(0, 10);
        const g = (risposta[giorno] ?? { slots: [] }) as { slots: string[] };
        g.slots.push(l);
        risposta[giorno] = g;
      }
      return [200, risposta];
    }
    if (r.metodo === 'POST' && r.via === '/calendars/events/appointments') {
      const inizio = s('startTime') ?? '';
      if (!liberi.includes(inizio) || occupato(inizio)) return [400, { message: 'The slot you have selected is no longer available.' }];
      const a = { id: id('evt'), contactId: s('contactId') ?? '', calendarId: s('calendarId') ?? '', title: s('title') ?? '', startTime: inizio, endTime: s('endTime') ?? '', appointmentStatus: s('appointmentStatus') ?? 'new' };
      appuntamenti.push(a);
      return [200, { ...a, locationId: s('locationId') }];
    }
    if (r.metodo === 'PUT' && p[0] === 'calendars' && p[1] === 'events' && p[2] === 'appointments') {
      const a = appuntamenti.find((x) => x.id === p[3]);
      if (!a) return [400, { message: 'Event not found' }];
      const inizio = s('startTime') ?? a.startTime;
      if (inizio !== a.startTime && (!liberi.includes(inizio) || occupato(inizio))) return [400, { message: 'The slot you have selected is no longer available.' }];
      a.startTime = inizio;
      a.endTime = s('endTime') ?? a.endTime;
      return [200, { ...a }];
    }
    return [404, { message: `Finto GoHighLevel: ${r.metodo} ${r.via} non c’è` }];
  }

  const trattenute: { metodo: string; via: RegExp; arrivata: () => void; viaLibera: Promise<void> }[] = [];
  const server = createServer((req, res) => {
    const pezzi: Buffer[] = [];
    req.on('data', (b: Buffer) => pezzi.push(b));
    req.on('end', () => {
      const url = new URL(req.url ?? '/', 'http://finto');
      const testo = Buffer.concat(pezzi).toString('utf8');
      let corpo: unknown = null;
      try { corpo = testo === '' ? null : JSON.parse(testo); } catch { corpo = testo; }
      const r: Richiesta = { metodo: req.method ?? '', via: url.pathname, query: url.searchParams, corpo, intestazioni: req.headers };
      richieste.push(r);
      const manda = (codice: number, x: unknown, intestazioni: Record<string, string> = {}) => {
        res.writeHead(codice, { 'Content-Type': 'application/json', ...intestazioni }).end(typeof x === 'string' ? x : JSON.stringify(x));
      };
      // Come il vero: senza il token giusto 401, con la versione sbagliata 400.
      if (req.headers.authorization !== `Bearer ${CONFIG_PROVA.token}`) return manda(401, { statusCode: 401, message: 'Invalid JWT' });
      const calendario = url.pathname.startsWith('/calendars/');
      if (req.headers['version'] !== (calendario ? V_CAL : V_CONT)) return manda(400, { statusCode: 400, message: `Version header must be ${calendario ? V_CAL : V_CONT}` });
      const ferma = trattenute.findIndex((x) => x.metodo === r.metodo && x.via.test(r.via));
      if (ferma >= 0) {
        // La prossima richiesta così resta in attesa finché la prova non la lascia andare (per tenere un lucchetto chiuso).
        const [t] = trattenute.splice(ferma, 1);
        t?.arrivata();
        void t?.viaLibera.then(() => { const [codice, x] = gestisci(r); manda(codice, x); });
        return;
      }
      const g = guasti.find((x) => x.metodo === r.metodo && x.via.test(r.via) && x.volte > 0);
      if (g) {
        g.volte -= 1;
        if (g.cosa === 'scade') return; // la richiesta resta appesa: la chiude la scadenza di chi chiama
        if (g.cosa === 'fatto-poi-scade') { gestisci(r); return; }
        if (g.cosa === 'storta') return manda(200, '{"contact": {"id": 123}, "slots": "storto"');
        if (g.cosa === 429) return manda(429, { statusCode: 429, message: 'Too Many Requests' }, g.intestazioni ?? {});
        return manda(g.cosa, { statusCode: g.cosa, message: `Guasto finto ${g.cosa}` }, g.intestazioni ?? {});
      }
      const [codice, x] = gestisci(r);
      manda(codice, x);
    });
  });
  await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((ok) => { server.close(ok); });
  });
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    richieste, contatti, note, opportunita, appuntamenti, liberi, contatto,
    /** Il prossimo `volte` richieste che corrispondono vanno storte così. */
    guasto(metodo: string, via: RegExp, cosa: Guasto, volte = 1, intestazioni?: Record<string, string>) { guasti.push({ metodo, via, cosa, volte, ...(intestazioni ? { intestazioni } : {}) }); },
    /** La prossima richiesta che corrisponde aspetta: `arrivata` si risolve quando arriva, `lascia()` la fa rispondere. */
    trattieni(metodo: string, via: RegExp) {
      let arrivata = () => {};
      let lascia = () => {};
      const giunta = new Promise<void>((ok) => { arrivata = ok; });
      const viaLibera = new Promise<void>((ok) => { lascia = ok; });
      trattenute.push({ metodo, via, arrivata: () => { arrivata(); }, viaLibera });
      return { arrivata: giunta, lascia: () => { lascia(); } };
    },
    /** Le richieste che scrivono (tutto tranne GET), come «METODO via». */
    scritture: () => richieste.filter((r) => r.metodo !== 'GET').map((r) => `${r.metodo} ${r.via}`),
  };
}
