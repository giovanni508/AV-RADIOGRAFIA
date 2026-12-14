// Le 8 schermate di SPEC.md: testi, risposte possibili e lo schema che legge ogni modulo.
// I testi delle domande sono decisi nella specifica: qui si copiano, non si riscrivono.
import { leggiEuro, leggiIntero, leggiTelefono, pulisci } from './regole.ts';

export const TIPI = {
  donna: 'Abbigliamento donna', uomo: 'Abbigliamento uomo', bambino: 'Abbigliamento bambino', misto: 'Abbigliamento misto',
  calzature: 'Calzature', accessori: 'Accessori e borse', altro: 'Altro',
} as const;
export const PUNTI = { uno: '1', due_tre: '2-3', quattro: '4 o più' } as const;
export const ANNI = { meno2: 'meno di 2', da2a5: '2-5', da6a15: '6-15', oltre15: 'più di 15' } as const;
/** Le stesse fasce del modulo delle inserzioni. Importi in centesimi. */
export const FASCE = {
  meno5: { testo: 'meno di 5.000 €', minCent: 0, maxCent: 500_000 },
  f5_10: { testo: '5.000-10.000 €', minCent: 500_000, maxCent: 1_000_000 },
  f10_25: { testo: '10.000-25.000 €', minCent: 1_000_000, maxCent: 2_500_000 },
  f25_50: { testo: '25.000-50.000 €', minCent: 2_500_000, maxCent: 5_000_000 },
  oltre50: { testo: 'più di 50.000 €', minCent: 5_000_000, maxCent: null },
  non_dico: { testo: 'Preferisco non dirlo', minCent: 0, maxCent: null },
} as const satisfies Record<string, { testo: string; minCent: number; maxCent: number | null }>;
export const GIORNI = { '5': '5', '6': '6', '7': '7' } as const;
export const VECCHIA = { meno10: 'meno del 10%', f10_30: '10-30%', f30_50: '30-50%', oltre50: 'più del 50%', non_so: 'Non lo so' } as const;
export const CANALI = {
  passaggio: 'Passano davanti', passaparola: 'Passaparola', social: 'Instagram e Facebook',
  inserzioni: 'Inserzioni a pagamento', google: 'Google', non_so: 'Non lo so',
} as const;
export const PUBBLICITA = { niente: 'Niente', meno300: 'meno di 300 €', f300_1000: '300-1.000 €', oltre1000: 'più di 1.000 €' } as const;
export const CONTATTI = {
  no: 'No', rubrica: 'Qualche numero in rubrica', lista: 'Una lista WhatsApp o una carta fedeltà', gestionale: 'Un gestionale con nomi e numeri',
} as const;
export const MARGINE = { si: 'Sì, lo calcolo ogni mese', circa: 'Più o meno', no: 'No' } as const;
export const PRIORITA = {
  nuovi: 'Più clienti nuovi', tornare: 'Far tornare i clienti che ho', magazzino: 'Svuotare il magazzino',
  numeri: 'Capire i miei numeri', ore: 'Lavorare meno ore in negozio',
} as const;

export type Tipo = keyof typeof TIPI;
export type Punti = keyof typeof PUNTI;
export type Anni = keyof typeof ANNI;
export type Fascia = keyof typeof FASCE;
export type Vecchia = keyof typeof VECCHIA;
export type Canale = keyof typeof CANALI;
export type Pubblicita = keyof typeof PUBBLICITA;
export type Contatti = keyof typeof CONTATTI;
export type Margine = keyof typeof MARGINE;
export type Priorita = keyof typeof PRIORITA;
export type NumeroONonSo = number | 'non_so';

/** null = non ancora risposto. «Non lo so» è un valore a sé, mai zero. Importi in centesimi. */
export interface Risposte {
  tipo: Tipo | null; tipoAltro: string | null; punti: Punti | null; anni: Anni | null;
  fascia: Fascia | null;
  scontrino: NumeroONonSo | null; vendite: NumeroONonSo | null; giorni: 5 | 6 | 7 | null;
  merce: NumeroONonSo | null; vecchia: Vecchia | null;
  canali: Canale[] | null; pubblicita: Pubblicita | null;
  contatti: Contatti | null; quanti: number | null;
  margine: Margine | null;
  priorita: Priorita | null;
}
export const NESSUNA: Risposte = {
  tipo: null, tipoAltro: null, punti: null, anni: null, fascia: null, scontrino: null, vendite: null, giorni: null,
  merce: null, vecchia: null, canali: null, pubblicita: null, contatti: null, quanti: null, margine: null, priorita: null,
};

export const eDi = <T extends object>(scelte: T, v: string | null): v is Extract<keyof T, string> => v !== null && Object.hasOwn(scelte, v);

// ---------- come si presenta ogni domanda (v2: una per schermata) ----------
/** Le 5 aree del negozio (SPEC.md, «Versione 2»). */
export const AREE = { vendite: 'Vendite', magazzino: 'Magazzino', nuovi: 'Clienti nuovi', tornano: 'Clienti che tornano', numeri: 'Numeri' } as const;
export type Area = keyof typeof AREE;
export const ELENCO_AREE = Object.keys(AREE) as readonly Area[];
/** Il gruppo di una domanda: le prime tre sono sul negozio, poi la priorità; le altre stanno in un'area (la fascia in «Vendite»). */
export type Blocco = Area | 'negozio' | 'priorita';

interface Base { nome: NomeDomanda; testo: string; perche: string; blocco: Blocco }
export type Domanda =
  | (Base & { tipo: 'una'; scelte: Record<string, string>; altro?: { nome: string; etichetta: string; massimo: number } })
  | (Base & { tipo: 'piu'; aiuto: string; scelte: Record<string, string> })
  | (Base & { tipo: 'numero'; etichetta: string; aiuto: string; tastiera: 'decimal' | 'numeric'; nonSo: boolean });

export type NomeDomanda =
  | 'tipo' | 'punti' | 'anni' | 'fascia' | 'scontrino' | 'vendite' | 'giorni' | 'merce' | 'vecchia'
  | 'canali' | 'pubblicita' | 'contatti' | 'quanti' | 'margine' | 'priorita';

const P_NEGOZIO = 'Per confrontarti con negozi come il tuo';
const P_VENDITE = 'Con questi tre numeri ricostruiamo il tuo incasso';
const P_MERCE = 'Sono soldi che hai già speso';
const P_NUOVI = 'Per capire da cosa dipende il negozio';
const P_TORNANO = 'I clienti che hai già sono i più facili da far tornare';

// Testi della tabella di SPEC.md. La 7 non ha «Perché te lo chiedo»: quella è mia, da confermare (SPEC.md, «Ipotesi», I1).
// Le righe senza «Perché» nella tabella prendono quella del loro gruppo.
export const DOMANDE: readonly Domanda[] = [
  { nome: 'tipo', blocco: 'negozio', perche: P_NEGOZIO, tipo: 'una', testo: 'Che negozio hai?', scelte: TIPI, altro: { nome: 'tipoAltro', etichetta: 'Che negozio?', massimo: 60 } },
  { nome: 'punti', blocco: 'negozio', perche: P_NEGOZIO, tipo: 'una', testo: 'Quanti punti vendita?', scelte: PUNTI },
  { nome: 'anni', blocco: 'negozio', perche: P_NEGOZIO, tipo: 'una', testo: 'Da quanti anni sei aperto?', scelte: ANNI },
  // La 8 subito dopo la 1c (SPEC.md, «Correzione v2»): così «La tua priorità» si vede già su «Ecco cosa vedo».
  { nome: 'priorita', blocco: 'priorita', perche: 'Partiamo da qui in call', tipo: 'una', testo: 'Cosa vuoi risolvere per primo?', scelte: PRIORITA },
  { nome: 'fascia', blocco: 'vendite', perche: 'Le stesse fasce del modulo delle inserzioni', tipo: 'una', testo: 'Quanto incassi in un mese normale, IVA inclusa?', scelte: Object.fromEntries(Object.entries(FASCE).map(([k, f]) => [k, f.testo])) },
  { nome: 'scontrino', blocco: 'vendite', perche: P_VENDITE, tipo: 'numero', testo: 'In media quanto spende un cliente quando compra?', etichetta: 'Euro', aiuto: 'Da 1 a 5.000 euro, per esempio 45', tastiera: 'decimal', nonSo: true },
  { nome: 'vendite', blocco: 'vendite', perche: P_VENDITE, tipo: 'numero', testo: 'In un giorno normale, quante vendite fai?', etichetta: 'Vendite al giorno', aiuto: 'Da 1 a 1.000', tastiera: 'numeric', nonSo: true },
  { nome: 'giorni', blocco: 'vendite', perche: P_VENDITE, tipo: 'una', testo: 'Quanti giorni a settimana sei aperto?', scelte: GIORNI },
  { nome: 'merce', blocco: 'magazzino', perche: P_MERCE, tipo: 'numero', testo: 'Quanto vale la merce fra negozio e magazzino, a prezzo di costo?', etichetta: 'Euro', aiuto: 'Da 100 a 10.000.000 euro, anche arrotondato, per esempio 40.000', tastiera: 'decimal', nonSo: true },
  { nome: 'vecchia', blocco: 'magazzino', perche: P_MERCE, tipo: 'una', testo: 'Di quella merce, quanta è di stagioni passate?', scelte: VECCHIA },
  { nome: 'canali', blocco: 'nuovi', perche: P_NUOVI, tipo: 'piu', testo: 'Da dove arrivano oggi i clienti nuovi?', aiuto: 'Puoi sceglierne più di una.', scelte: CANALI },
  { nome: 'pubblicita', blocco: 'nuovi', perche: P_NUOVI, tipo: 'una', testo: 'Quanto spendi al mese in pubblicità?', scelte: PUBBLICITA },
  { nome: 'contatti', blocco: 'tornano', perche: P_TORNANO, tipo: 'una', testo: 'Hai i contatti dei tuoi clienti?', scelte: CONTATTI },
  { nome: 'quanti', blocco: 'tornano', perche: P_TORNANO, tipo: 'numero', testo: 'Quanti, più o meno?', etichetta: 'Clienti nei contatti', aiuto: 'Da 1 a 100.000. Se non lo sai, lascia vuoto.', tastiera: 'numeric', nonSo: false },
  { nome: 'margine', blocco: 'numeri', perche: 'Per sapere da quali numeri partiamo in call', tipo: 'una', testo: 'Sai quanto ti resta a fine mese, dopo affitto, personale e merce?', scelte: MARGINE },
];
export const NOMI_DOMANDE = new Set<string>(DOMANDE.map((d) => d.nome));
export const MASSIMO_DOMANDE = DOMANDE.length;
export const eDomanda = (s: string): s is NomeDomanda => NOMI_DOMANDE.has(s);
export function domanda(nome: NomeDomanda): Domanda {
  const d = DOMANDE.find((x) => x.nome === nome);
  if (!d) throw new RangeError(`Domanda ${nome} inesistente`);
  return d;
}

/** Il percorso: ogni domanda, e dopo l'ultima domanda di ogni area la schermata «Ecco cosa vedo». */
export type Passo = { tipo: 'domanda'; nome: NomeDomanda } | { tipo: 'ecco'; area: Area };
export const PASSI: readonly Passo[] = DOMANDE.flatMap((d, i): Passo[] => {
  const b = d.blocco;
  if (b === 'negozio' || b === 'priorita' || DOMANDE[i + 1]?.blocco === b) return [{ tipo: 'domanda', nome: d.nome }];
  return [{ tipo: 'domanda', nome: d.nome }, { tipo: 'ecco', area: b }];
});
export const indirizzo = (p: Passo) => (p.tipo === 'domanda' ? p.nome : `ecco-${p.area}`);

/** La 6b compare solo se la 6a non è «No». */
export const visibile = (p: Passo, r: Risposte) => p.tipo === 'ecco' || p.nome !== 'quanti' || (r.contatti !== null && r.contatti !== 'no');

/** «tipo», «ecco-vendite»… → il passo, oppure null. */
export const passoDa = (via: string): Passo | null => PASSI.find((p) => indirizzo(p) === via) ?? null;
const indice = (p: Passo) => PASSI.findIndex((x) => indirizzo(x) === indirizzo(p));
/** Il passo che viene dopo (o prima), saltando la 6b quando non serve. null = fuori dal percorso. */
export function passoVicino(p: Passo, r: Risposte, verso: 1 | -1): Passo | null {
  for (let i = indice(p) + verso; i >= 0 && i < PASSI.length; i += verso) {
    const x = PASSI[i];
    if (x && visibile(x, r)) return x;
  }
  return null;
}
/** Si può aprire questo passo? Avanti della prima domanda senza risposta non si va (SPEC.md, I8). */
export function raggiungibile(p: Passo, r: Risposte): boolean {
  const prossima = prossimaDomanda(r);
  return visibile(p, r) && (prossima === null || indice(p) <= indice({ tipo: 'domanda', nome: prossima }));
}

/** Una domanda ha la sua risposta? La 6b è facoltativa: non resta mai «senza risposta». */
export function risposta(nome: NomeDomanda, r: Risposte): boolean {
  if (nome === 'quanti') return true;
  if (nome === 'tipo') return r.tipo !== null;
  return r[nome] !== null;
}

/** La prima domanda senza risposta, oppure null se sono tutte fatte. */
export function prossimaDomanda(r: Risposte): NomeDomanda | null {
  return DOMANDE.find((d) => !risposta(d.nome, r))?.nome ?? null;
}

/** Le risposte che servono a un'area ci sono tutte (la 6b è facoltativa). */
export function areaFatta(a: Area, r: Risposte): boolean {
  return DOMANDE.every((d) => d.blocco !== a || risposta(d.nome, r));
}

// ---------- lo schema dei moduli ----------
export type Errori = Record<string, string>;
export type Letto<T> = { ok: T } | { errori: Errori };

const SCEGLI = 'Scegli una risposta.';

function una<T extends object>(m: URLSearchParams, nome: string, scelte: T, errori: Errori): Extract<keyof T, string> | null {
  const v = m.get(nome);
  if (eDi(scelte, v)) return v;
  errori[nome] = SCEGLI;
  return null;
}

function numero(m: URLSearchParams, nome: string, leggi: (t: string) => number | null, messaggio: string, errori: Errori): NumeroONonSo | null {
  if (m.get(`${nome}NonSo`) === '1') return 'non_so'; // «Non lo so» scelto vale più del numero scritto
  const n = leggi(m.get(nome) ?? '');
  if (n === null) errori[nome] = messaggio;
  return n;
}

/** Da modulo qualunque ai campi di una domanda, oppure un messaggio per campo. Solo i campi di quella domanda. */
export function leggiDomanda(nome: NomeDomanda, m: URLSearchParams): Letto<Partial<Risposte>> {
  const e: Errori = {};
  let ok: Partial<Risposte>;
  switch (nome) {
    case 'tipo': {
      const tipo = una(m, 'tipo', TIPI, e);
      const tipoAltro = tipo === 'altro' ? pulisci(m.get('tipoAltro') ?? '') : '';
      if (tipo === 'altro' && !/[\p{L}\p{N}]/u.test(tipoAltro)) e['tipoAltro'] = 'Scrivi che negozio hai.';
      else if (tipoAltro.length > 60) e['tipoAltro'] = 'È troppo lungo: al massimo 60 caratteri.';
      ok = { tipo, tipoAltro: tipo === 'altro' ? tipoAltro : null };
      break;
    }
    case 'punti': ok = { punti: una(m, 'punti', PUNTI, e) }; break;
    case 'anni': ok = { anni: una(m, 'anni', ANNI, e) }; break;
    case 'fascia': ok = { fascia: una(m, 'fascia', FASCE, e) }; break;
    case 'scontrino':
      ok = { scontrino: numero(m, 'scontrino', (t) => leggiEuro(t, 100, 500_000), 'Scrivi un importo da 1 a 5.000 euro, oppure scegli «Non lo so».', e) };
      break;
    case 'vendite':
      ok = { vendite: numero(m, 'vendite', (t) => leggiIntero(t, 1, 1000), 'Scrivi un numero da 1 a 1.000, oppure scegli «Non lo so».', e) };
      break;
    case 'giorni': {
      const giorni = una(m, 'giorni', GIORNI, e);
      ok = { giorni: giorni === null ? null : giorni === '5' ? 5 : giorni === '6' ? 6 : 7 };
      break;
    }
    case 'merce':
      ok = { merce: numero(m, 'merce', (t) => leggiEuro(t, 10_000, 1_000_000_000), 'Scrivi un importo da 100 a 10.000.000 euro, oppure scegli «Non lo so».', e) };
      break;
    case 'vecchia': ok = { vecchia: una(m, 'vecchia', VECCHIA, e) }; break;
    case 'canali': {
      const scelti = [...new Set(m.getAll('canali'))];
      const canali = scelti.filter((c) => eDi(CANALI, c));
      if (canali.length === 0 || canali.length !== scelti.length) e['canali'] = 'Scegli almeno una risposta.';
      else if (canali.includes('non_so') && canali.length > 1) e['canali'] = '«Non lo so» va da solo: togli le altre risposte oppure «Non lo so».';
      ok = { canali: Object.keys(CANALI).filter((c): c is Canale => eDi(CANALI, c) && canali.includes(c)) };
      break;
    }
    case 'pubblicita': ok = { pubblicita: una(m, 'pubblicita', PUBBLICITA, e) }; break;
    case 'contatti': ok = { contatti: una(m, 'contatti', CONTATTI, e) }; break;
    case 'quanti': {
      const scritto = (m.get('quanti') ?? '').trim();
      const quanti = scritto === '' ? null : leggiIntero(scritto, 1, 100_000);
      if (scritto !== '' && quanti === null) e['quanti'] = 'Scrivi un numero da 1 a 100.000, oppure lascia vuoto.';
      ok = { quanti };
      break;
    }
    case 'margine': ok = { margine: una(m, 'margine', MARGINE, e) }; break;
    case 'priorita': ok = { priorita: una(m, 'priorita', PRIORITA, e) }; break;
    default: { const mai: never = nome; throw new RangeError(`Domanda ${String(mai)} inesistente`); }
  }
  return Object.keys(e).length > 0 ? { errori: e } : { ok };
}

/** Le risposte salvate, scritte come le manderebbe il modulo: per rimostrarle. */
export function valoriDa(r: Risposte): URLSearchParams {
  const v = new URLSearchParams();
  const metti = (nome: string, x: string | number | null) => { if (x !== null) v.set(nome, String(x)); };
  const numeroONonSo = (nome: string, x: NumeroONonSo | null, euro: boolean) => {
    if (x === 'non_so') v.set(`${nome}NonSo`, '1');
    else if (x !== null) v.set(nome, euro ? euroScritto(x) : String(x));
  };
  metti('tipo', r.tipo); metti('tipoAltro', r.tipoAltro); metti('punti', r.punti); metti('anni', r.anni);
  metti('fascia', r.fascia);
  numeroONonSo('scontrino', r.scontrino, true); numeroONonSo('vendite', r.vendite, false); metti('giorni', r.giorni);
  numeroONonSo('merce', r.merce, true); metti('vecchia', r.vecchia);
  for (const c of r.canali ?? []) v.append('canali', c);
  metti('pubblicita', r.pubblicita); metti('contatti', r.contatti); metti('quanti', r.quanti);
  metti('margine', r.margine); metti('priorita', r.priorita);
  return v;
}

/** 4550 → «45,50»; 4000000 → «40000» (si rilegge con leggiEuro). */
const euroScritto = (cent: number) => (cent % 100 === 0 ? String(cent / 100) : `${Math.trunc(cent / 100)},${String(cent % 100).padStart(2, '0')}`);

// ---------- dati di contatto, solo per /r/nuova ----------
export interface Dati { nome: string; negozio: string; citta: string; telefono: string }

export function leggiDati(m: URLSearchParams): Letto<Dati> {
  const e: Errori = {};
  const testo = (nome: string, massimo: number, vuoto: string) => {
    const t = pulisci(m.get(nome) ?? '');
    if (!/[\p{L}\p{N}]/u.test(t)) e[nome] = vuoto;
    else if (t.length > massimo) e[nome] = `È troppo lungo: al massimo ${massimo} caratteri.`;
    return t;
  };
  const nome = testo('nome', 80, 'Scrivi il tuo nome.');
  const negozio = testo('negozio', 80, 'Scrivi il nome del negozio.');
  const citta = testo('citta', 60, 'Scrivi la città.');
  const telefono = leggiTelefono(m.get('telefono') ?? '');
  if (telefono === null) e['telefono'] = 'Scrivi il numero con le cifre, da 8 a 16. Puoi mettere spazi e il + davanti.';
  if (m.get('consenso') !== '1') e['consenso'] = 'Senza il tuo consenso non salvo i tuoi dati.';
  return Object.keys(e).length > 0 || telefono === null ? { errori: e } : { ok: { nome, negozio, citta, telefono } };
}

/** Il lead creato dalla Regia: nome, negozio e città. */
export function leggiLead(m: URLSearchParams): Letto<Omit<Dati, 'telefono'>> {
  const e: Errori = {};
  const testo = (nome: string, massimo: number, vuoto: string) => {
    const t = pulisci(m.get(nome) ?? '');
    if (!/[\p{L}\p{N}]/u.test(t)) e[nome] = vuoto;
    else if (t.length > massimo) e[nome] = `È troppo lungo: al massimo ${massimo} caratteri.`;
    return t;
  };
  const dati = { nome: testo('nome', 80, 'Scrivi il nome del lead.'), negozio: testo('negozio', 80, 'Scrivi il nome del negozio.'), citta: testo('citta', 60, 'Scrivi la città.') };
  return Object.keys(e).length > 0 ? { errori: e } : { ok: dati };
}
