// Dati inventati: un consulente di prova e cinque negozi finti. Solo su un database vuoto.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { creaPersona, type Persona } from './accesso.ts';
import { PORTA } from './avvio.ts';
import { apri, esegui, intero, riga as rigaDb, righe as righeDb, testo, type Db } from './database.ts';
import { CARTELLA_DATI, urlLocale } from './locale.ts';
import { DOMANDE, type Risposte } from './domande.ts';
import { creaLink, prenota, salvaDomanda, una } from './radiografie.ts';
import { orari } from './regole.ts';

/** Il pezzo di risposte che salva una domanda: la sua colonna (e per «tipo» anche «Altro»). */
const campi = (nome: (typeof DOMANDE)[number]['nome'], r: Partial<Risposte>): Partial<Risposte> =>
  nome === 'tipo' ? { tipo: r.tipo ?? null, tipoAltro: r.tipoAltro ?? null } : { [nome]: r[nome] ?? null };

/** Crea i negozi di prova; quelli già presenti (per nome) si saltano, così si possono aggiungere a un database che c'è già. */
export async function datiDiProva(db: Db, chi: Persona, adesso: Temporal.Instant, gia: ReadonlySet<string> = new Set()): Promise<{ negozio: string; gettone: string; id: string }[]> {
  const fa = (ore: number) => adesso.epochMilliseconds - Math.round(ore * 3_600_000);
  const negozio = async (nome: string, citta: string, creatoOreFa: number, risposte: Partial<Risposte>, fatte: number, apertoOreFa: number | null) => {
    if (gia.has(nome)) return null;
    const l = await creaLink(db, chi, { nome: `Titolare ${nome.split(' ').at(-1) ?? ''} Prova`, negozio: nome, citta }, randomUUID(), fa(creatoOreFa));
    if (l.esito !== 'fatto') throw new Error('Link di prova già creato');
    if (apertoOreFa !== null) await esegui(db, 'update radiografie set aperta_ms = $1 where id = $2', [fa(apertoOreFa), l.id]);
    for (const [n, d] of DOMANDE.slice(0, fatte).entries()) {
      const g = await una(db, chi, l.id);
      if (!g) throw new Error('Radiografia di prova sparita');
      await salvaDomanda(db, g, d.nome, campi(d.nome, risposte), fa((apertoOreFa ?? 0) - (n + 1) / 60));
    }
    return { negozio: nome, gettone: l.gettone, id: l.id };
  };

  const uno = await negozio('Negozio Esempio Uno', 'Roma', 30, {}, 0, null);
  // A metà, nel Magazzino. Vendite «Da approfondire»: 60 × 8 × 6 × 52 / 12 = 12.480 €, oltre 10.000 × 1,2.
  const due = await negozio('Negozio Esempio Due', 'Milano', 26, { tipo: 'donna', punti: 'uno', anni: 'da6a15', priorita: 'tornare', fascia: 'f5_10', scontrino: 6000, vendite: 8, giorni: 6, merce: 2_500_000 }, 9, 25);
  // L'esempio calcolato a mano in SPEC.md.
  const tre = await negozio('Negozio Esempio Tre', 'Napoli', 22, {
    tipo: 'misto', punti: 'uno', anni: 'oltre15', fascia: 'f10_25', scontrino: 4500, vendite: 10, giorni: 6, merce: 4_000_000, vecchia: 'f10_30',
    canali: ['passaggio', 'passaparola'], pubblicita: 'niente', contatti: 'lista', quanti: 350, margine: 'circa', priorita: 'magazzino',
  }, 15, 20);
  // Tutto «Punto di forza» tranne il Magazzino, «Da scoprire» (merce e quota «Non lo so»). Prenotata.
  const quattro = await negozio('Negozio Esempio Quattro', 'Torino', 10, {
    tipo: 'calzature', punti: 'due_tre', anni: 'da6a15', fascia: 'oltre50', scontrino: 9000, vendite: 30, giorni: 6, merce: 'non_so', vecchia: 'non_so',
    canali: ['social', 'inserzioni'], pubblicita: 'f300_1000', contatti: 'gestionale', quanti: 2400, margine: 'si', priorita: 'nuovi',
  }, 15, 9);
  // Molti «Da guardare subito», scontrino e canali «Non lo so», priorità «Lavorare meno ore».
  const cinque = await negozio('Negozio Esempio Cinque', 'Bologna', 6, {
    tipo: 'uomo', punti: 'uno', anni: 'da2a5', fascia: 'f25_50', scontrino: 'non_so', vendite: 25, giorni: 6, merce: 12_000_000, vecchia: 'oltre50',
    canali: ['non_so'], pubblicita: 'meno300', contatti: 'no', quanti: null, margine: 'no', priorita: 'ore',
  }, 15, 5);
  if (quattro) {
    const g4 = await una(db, chi, quattro.id);
    const orario = orari(adesso)[1];
    if (!g4 || !orario) throw new Error('Prenotazione di prova impossibile');
    await prenota(db, g4, orario, fa(8));
  }
  return [uno, due, tre, quattro, cinque].filter((n) => n !== null);
}

const riga = (n: { negozio: string; gettone: string }) => `  ${n.negozio.padEnd(24)} http://127.0.0.1:${PORTA}/r/${n.gettone}`;
const FILE = join(CARTELLA_DATI, 'codici-di-prova.txt');

if (import.meta.main) {
  // Dati inventati solo nel database del Mac: mai in quello online, anche se DATABASE_URL nel .env punta lì (revisione del 14/12/2026).
  const url = (process.env['DATABASE_URL'] ?? '').trim() || urlLocale();
  if (new URL(url).hostname !== '127.0.0.1') {
    console.error('I dati inventati vanno solo nel database del Mac (127.0.0.1). DATABASE_URL punta altrove: toglila dal .env per questo comando.');
    process.exit(1);
  }
  const db = apri(url, { massimo: 1 });
  const consulente = await rigaDb(db, 'select id from persone where nome = $1', ['Consulente Prova']);
  if (process.argv.includes('--aggiungi')) {
    // Aggiunge ai dati che ci sono i negozi di prova nuovi, senza toccare codici, link e radiografie già fatte.
    if (!consulente) throw new Error('Manca «Consulente Prova»: senza dati si parte con «npm run esempio»');
    const gia = new Set((await righeDb(db, 'select negozio from radiografie where negozio is not null')).map((r) => testo(r, 'negozio')));
    const nuovi = await datiDiProva(db, { id: intero(consulente, 'id'), nome: 'Consulente Prova' }, Temporal.Now.instant(), gia);
    const prima = readFileSync(FILE, 'utf8').split('\n').filter((r) => r !== '');
    const dove = prima.findIndex((r) => r.startsWith('Lead nuovo'));
    const righe = [...prima.slice(0, dove), ...nuovi.map(riga), ...prima.slice(dove)];
    writeFileSync(FILE, `${righe.join('\n')}\n`, { mode: 0o600 });
    console.log(nuovi.length === 0 ? 'Nessun negozio di prova da aggiungere.' : `Dati inventati aggiunti:\n${nuovi.map(riga).join('\n')}`);
    await db.end();
    process.exit(0);
  }
  if (await rigaDb(db, 'select 1 from persone')) {
    console.error('Ci sono già dei dati: per ripartire da zero spegni Radiografia e sposta la cartella «dati». Per aggiungere i negozi di prova nuovi: npm run esempio -- --aggiungi');
    process.exit(1);
  }
  const codice = await creaPersona(db, 'Consulente Prova');
  const chi: Persona = { id: intero(await rigaDb(db, 'select id from persone where nome = $1', ['Consulente Prova']), 'id'), nome: 'Consulente Prova' };
  const negozi = await datiDiProva(db, chi, Temporal.Now.instant());
  const righe = [
    'Dati inventati.',
    `Regia: http://127.0.0.1:${PORTA}/regia  codice di Consulente Prova: ${codice}`,
    'Link personali dei lead di prova:',
    ...negozi.map(riga),
    `Lead nuovo, senza link: http://127.0.0.1:${PORTA}/r/nuova`,
  ];
  writeFileSync(FILE, `${righe.join('\n')}\n`, { mode: 0o600 });
  console.log(righe.join('\n'));
  await db.end();
}
