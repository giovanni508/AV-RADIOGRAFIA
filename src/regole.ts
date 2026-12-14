// Regole pure: niente rete, database o orologio. «Adesso» arriva sempre da fuori.
// Conti fatti solo coi numeri del lead, mai medie di settore (SPEC.md, «Il risultato»).
import { FASCE, PRIORITA, type Fascia, type Risposte, type Vecchia } from './domande.ts';

export const ROMA = 'Europe/Rome';
export const SETTIMANE_ANNO = 52;
export const MESI_ANNO = 12;

// ---------- testo e numeri scritti dal lead ----------

/** Testo di una riga: via i caratteri invisibili e gli spazi doppi. */
export function pulisci(testo: string): string {
  return testo
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/[‪-‮⁦-⁩]/g, '') // caratteri che rovesciano il verso del testo
    .replace(/\s+/g, ' ')
    .trim();
}

/** Da «1.234,50», «45», «45,5» o «40.000» ai centesimi. null se non è un importo fra min e max (in centesimi). */
export function leggiEuro(testo: string, minCent: number, maxCent: number): number | null {
  const t = testo.replace(/^[\s€]+|[\s€]+$/g, '');
  const m =
    /^([1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(t) ?? // 40.000 e 1.234,50
    /^(\d{1,8})(?:,(\d{1,2}))?$/.exec(t) ?? // 45 e 45,50
    /^(\d{1,8})\.(\d{1,2})$/.exec(t); // 45.50
  if (!m) return null;
  const cent = Number((m[1] ?? '').replaceAll('.', '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return cent >= minCent && cent <= maxCent ? cent : null;
}

/** Un numero intero scritto «1000», «1.000» o «1000 »: null se non è fra min e max. */
export function leggiIntero(testo: string, min: number, max: number): number | null {
  const t = testo.trim();
  if (!/^(?:[1-9]\d{0,2}(?:\.\d{3})+|\d{1,7})$/.test(t)) return null;
  const n = Number(t.replaceAll('.', ''));
  return n >= min && n <= max ? n : null;
}

/** Cifre, spazi e un + iniziale, da 8 a 16 cifre. Torna il numero senza spazi, oppure null. */
export function leggiTelefono(testo: string): string | null {
  const t = testo.trim();
  if (!/^\+?[0-9 ]+$/.test(t)) return null;
  const cifre = t.replace(/\D/g, '');
  if (cifre.length < 8 || cifre.length > 16) return null;
  return (t.startsWith('+') ? '+' : '') + cifre;
}

/**
 * Il numero in formato internazionale E.164, per cercare i doppioni in GoHighLevel (10/12/2026). Senza prefisso vale l'Italia:
 * «333 123 4567» → «+393331234567», «06 1234567» → «+39061234567» (lo zero dei fissi resta). «+41…» e «0041…» restano com'erano.
 * null se non può essere un numero E.164 (da 8 a 15 cifre, la prima non zero).
 */
export function e164(telefono: string): string | null {
  const t = telefono.replace(/[\s.\-/()]/g, '');
  if (!/^\+?\d+$/.test(t)) return null;
  const cifre = t.startsWith('+') ? t.slice(1) : t.startsWith('00') ? t.slice(2) : `39${t}`;
  return /^[1-9]\d{7,14}$/.test(cifre) ? `+${cifre}` : null;
}

// ---------- i conti del risultato ----------

export type Conto<T> = { tipo: 'manca'; manca: string[] } | ({ tipo: 'ok' } & T);

export interface Conti {
  /** Merce vecchia: «fino a» ha solo aCent, «più di» solo daCent. */
  merce: Conto<{ quota: Exclude<Vecchia, 'non_so'>; merceCent: number; daPct: number | null; aPct: number | null; daCent: number | null; aCent: number | null }>;
  /** torna = null se la fascia non è stata data. */
  incasso: Conto<{ scontrinoCent: number; vendite: number; giorni: number; meseCent: number; fascia: Fascia | null; torna: boolean | null }>;
  vendita: Conto<{ scontrinoCent: number; giorni: number; annoCent: number }>;
  /** `G` della v2: incasso di un giorno = scontrino × vendite al giorno. */
  giorno: Conto<{ scontrinoCent: number; vendite: number; giornoCent: number }>;
  /** 5 € in più a ogni cliente, in un anno = 5 × vendite × giorni × 52 (V2). */
  cinque: Conto<{ vendite: number; giorni: number; annoCent: number }>;
  /** Giorni d'incasso per rientrare della merce ferma (M2), non arrotondati: «fino a» ha solo `a`, «più di» solo `da`. */
  rientro: Conto<{ giornoCent: number; daCent: number | null; aCent: number | null; da: number | null; a: number | null }>;
  /** Solo se il lead l'ha scritto: altrimenti la scheda non c'è. */
  contatti: number | null;
}

export const CINQUE_EURO_CENT = 500;

const QUOTE: Record<Exclude<Vecchia, 'non_so'>, [number | null, number | null]> = {
  meno10: [null, 10], f10_30: [10, 30], f30_50: [30, 50], oltre50: [50, null],
};

const perCento = (cent: number, p: number | null) => (p === null ? null : Math.round((cent * p) / 100));

export function calcola(r: Risposte): Conti {
  const mancaMerce = [
    ...(typeof r.merce !== 'number' ? ['il valore della merce'] : []),
    ...(r.vecchia === null || r.vecchia === 'non_so' ? ['la quota di merce di stagioni passate'] : []),
  ];
  const merce: Conti['merce'] = typeof r.merce === 'number' && r.vecchia !== null && r.vecchia !== 'non_so'
    ? { tipo: 'ok', quota: r.vecchia, merceCent: r.merce, daPct: QUOTE[r.vecchia][0], aPct: QUOTE[r.vecchia][1], daCent: perCento(r.merce, QUOTE[r.vecchia][0]), aCent: perCento(r.merce, QUOTE[r.vecchia][1]) }
    : { tipo: 'manca', manca: mancaMerce };

  const mancaScontrino = typeof r.scontrino !== 'number' ? ['lo scontrino medio'] : [];
  const mancaVendite = typeof r.vendite !== 'number' ? ['le vendite al giorno'] : [];
  const mancaGiorni = r.giorni === null ? ['i giorni di apertura'] : [];

  let incasso: Conti['incasso'] = { tipo: 'manca', manca: [...mancaScontrino, ...mancaVendite, ...mancaGiorni] };
  if (typeof r.scontrino === 'number' && typeof r.vendite === 'number' && r.giorni !== null) {
    const meseCent = Math.round((r.scontrino * r.vendite * r.giorni * SETTIMANE_ANNO) / MESI_ANNO);
    const fascia = r.fascia === null || r.fascia === 'non_dico' ? null : r.fascia;
    incasso = { tipo: 'ok', scontrinoCent: r.scontrino, vendite: r.vendite, giorni: r.giorni, meseCent, fascia, torna: fascia === null ? null : torna(meseCent, fascia) };
  }

  const vendita: Conti['vendita'] = typeof r.scontrino === 'number' && r.giorni !== null
    ? { tipo: 'ok', scontrinoCent: r.scontrino, giorni: r.giorni, annoCent: r.scontrino * r.giorni * SETTIMANE_ANNO }
    : { tipo: 'manca', manca: [...mancaScontrino, ...mancaGiorni] };

  const giorno: Conti['giorno'] = typeof r.scontrino === 'number' && typeof r.vendite === 'number'
    ? { tipo: 'ok', scontrinoCent: r.scontrino, vendite: r.vendite, giornoCent: r.scontrino * r.vendite }
    : { tipo: 'manca', manca: [...mancaScontrino, ...mancaVendite] };

  const cinque: Conti['cinque'] = typeof r.vendite === 'number' && r.giorni !== null
    ? { tipo: 'ok', vendite: r.vendite, giorni: r.giorni, annoCent: CINQUE_EURO_CENT * r.vendite * r.giorni * SETTIMANE_ANNO }
    : { tipo: 'manca', manca: [...mancaVendite, ...mancaGiorni] };

  const rientro: Conti['rientro'] = merce.tipo === 'ok' && giorno.tipo === 'ok'
    ? {
      tipo: 'ok', giornoCent: giorno.giornoCent, daCent: merce.daCent, aCent: merce.aCent,
      da: merce.daCent === null ? null : merce.daCent / giorno.giornoCent, a: merce.aCent === null ? null : merce.aCent / giorno.giornoCent,
    }
    : { tipo: 'manca', manca: [...(merce.tipo === 'manca' ? merce.manca : []), ...(giorno.tipo === 'manca' ? giorno.manca : [])] };

  return { merce, incasso, vendita, giorno, cinque, rientro, contatti: r.contatti !== null && r.contatti !== 'no' ? r.quanti : null };
}

/** «Torna» se il calcolato è almeno il minimo della fascia × 0,8 e, se c'è un massimo, non oltre il massimo × 1,2. */
export function torna(meseCent: number, fascia: Exclude<Fascia, 'non_dico'>): boolean {
  const { minCent, maxCent } = FASCE[fascia];
  return meseCent * 10 >= minCent * 8 && (maxCent === null || meseCent * 10 <= maxCent * 12);
}

// ---------- come si scrivono gli importi ----------
const EURO = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
const EURO_CENT = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
const INTERO = new Intl.NumberFormat('it-IT', { useGrouping: 'always' });

/** Alle centinaia di euro: 1.170.000 centesimi → «11.700». */
export const centinaia = (cent: number) => EURO.format(Math.round(cent / 10_000) * 100);
/** «circa 11.700 €»; sotto i 100 € l'arrotondamento darebbe 0 o 100, quindi «meno di 100 €». */
export const circa = (cent: number) => (cent < 10_000 ? 'meno di 100 €' : `circa ${centinaia(cent)} €`);
/** L'importo esatto, per «Come l'ho calcolato»: «45 €», «45,50 €», «11.700 €». */
/** La merce vecchia a parole: «fino a circa 4.000 €», «fra circa 4.000 e 12.000 €», «più di circa 20.000 €». */
export function testoMerce(daCent: number | null, aCent: number | null): string {
  if (aCent !== null && aCent < 10_000) return 'meno di 100 €';
  if (daCent === null) return `fino a ${circa(aCent ?? 0)}`;
  if (aCent === null) return `più di circa ${centinaia(daCent)} €`;
  if (daCent < 5_000) return `fino a ${circa(aCent)}`; // il minimo arrotondato sarebbe 0
  const da = centinaia(daCent);
  const a = centinaia(aCent);
  return da === a ? `circa ${a} €` : `fra circa ${da} e ${a} €`;
}
/**
 * I giorni d'incasso a parole, arrotondati all'intero: «fra 9 e 27 giorni», «fino a 27 giorni», «più di 44 giorni»,
 * «circa 3 giorni», «meno di un giorno». `da`/`a` come in testoMerce.
 * null quando l'unico numero sarebbe «più di 0 giorni»: una frase che non dice niente non si mostra.
 */
export function testoGiorni(da: number | null, a: number | null): string | null {
  const g = (n: number) => (n === 1 ? '1 giorno' : `${INTERO.format(n)} giorni`);
  const ra = a === null ? null : Math.round(a);
  const rd = da === null ? null : Math.round(da);
  if (ra !== null && ra < 1) return 'meno di un giorno';
  if (rd === null) return `fino a ${g(ra ?? 0)}`;
  if (ra === null) return rd < 1 ? null : `più di ${g(rd)}`;
  if (rd < 1) return `fino a ${g(ra)}`;
  return rd === ra ? `circa ${g(ra)}` : `fra ${INTERO.format(rd)} e ${g(ra)}`;
}
const UN_DECIMALE = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1, useGrouping: 'always' });
/** Per «Come ho fatto i conti»: 8,888… → «8,9». */
export const decimale = (n: number) => UN_DECIMALE.format(n);
export const esatto = (cent: number) => `${cent % 100 === 0 ? EURO.format(cent / 100) : EURO_CENT.format(cent / 100)} €`;
export const intero = (n: number) => INTERO.format(n);

/** «manca lo scontrino medio», «mancano le vendite al giorno», «mancano lo scontrino medio e le vendite al giorno» */
export function manca(cose: string[]): string {
  if (cose.length === 0) return 'manca un dato';
  const plurale = cose.length > 1 || /^(le|i|gli) /.test(cose[0] ?? '');
  const elenco = cose.length === 1 ? (cose[0] ?? '') : `${cose.slice(0, -1).join(', ')} e ${cose.at(-1) ?? ''}`;
  return `${plurale ? 'mancano' : 'manca'} ${elenco}`;
}

// ---------- le 3 domande consigliate per la call ----------
export const DOMANDA_PRIORITA: Record<keyof typeof PRIORITA, string> = {
  nuovi: 'Oggi quanti clienti nuovi entrano in una settimana, e da dove arrivano?',
  tornare: 'Cosa fai oggi perché un cliente torni dopo il primo acquisto?',
  magazzino: 'Quale merce ti resta di più a fine stagione, e perché?',
  numeri: 'Quale numero del negozio vorresti sapere ogni mattina?',
  ore: 'Quali lavori fai tu in negozio che potrebbe fare qualcun altro?',
};

/** Le regole valgono in quest'ordine; si prendono le prime 3 che valgono (SPEC.md, «La Regia»). */
export function domandeConsigliate(r: Risposte, c: Conti = calcola(r)): string[] {
  const tutte: string[] = [];
  if (r.vecchia === 'f30_50' || r.vecchia === 'oltre50') tutte.push('Come ti liberi oggi della merce di stagioni passate?');
  if (c.incasso.tipo === 'ok' && c.incasso.torna === false && c.incasso.fascia !== null) {
    tutte.push(`Dai tuoi numeri l’incasso è ${circa(c.incasso.meseCent)}, hai indicato ${FASCE[c.incasso.fascia].testo}: quale è più vicino?`);
  }
  if (r.margine === 'no' || r.margine === 'circa') tutte.push('Quanto ti costano ogni mese affitto e personale?');
  if (r.canali?.length === 1 && r.canali[0] === 'passaggio' && r.pubblicita === 'niente') {
    tutte.push('Se domani passasse meno gente, da dove arriverebbero i clienti?');
  }
  if (r.contatti !== null && r.contatti !== 'no') tutte.push('Quando hai scritto l’ultima volta ai tuoi clienti?');
  if (r.priorita !== null) tutte.push(DOMANDA_PRIORITA[r.priorita]);
  return tutte.slice(0, 3);
}

// ---------- gli orari della call 1 (inventati nel prototipo) ----------
export const ORA_PRIMA = 10;
export const ORA_ULTIMA = 17; // l'ultima call parte alle 17 e finisce alle 17:30, dentro la fascia 10-18
export const GIORNI_AVANTI = 7;
export const MINUTI_CALL = 30;

export function giornoARoma(adesso: Temporal.Instant): Temporal.PlainDate {
  return adesso.toZonedDateTimeISO(ROMA).toPlainDate();
}

/** Dal giorno dopo, per 7 giorni, lunedì-sabato, ogni ora dalle 10 alle 17. Ora di Roma. */
export function orari(adesso: Temporal.Instant): Temporal.PlainDateTime[] {
  const domani = giornoARoma(adesso).add({ days: 1 });
  const tutti: Temporal.PlainDateTime[] = [];
  for (let g = 0; g < GIORNI_AVANTI; g++) {
    const giorno = domani.add({ days: g });
    if (giorno.dayOfWeek === 7) continue;
    for (let ora = ORA_PRIMA; ora <= ORA_ULTIMA; ora++) tutti.push(giorno.toPlainDateTime({ hour: ora }));
  }
  return tutti;
}

/** «2026-12-09T11:00» → un orario della lista di adesso, altrimenti null. */
export function leggiOrario(testo: string, adesso: Temporal.Instant): Temporal.PlainDateTime | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:00$/.test(testo)) return null;
  return orari(adesso).find((o) => chiaveOrario(o) === testo) ?? null;
}

export const chiaveOrario = (o: Temporal.PlainDateTime) => o.toString({ smallestUnit: 'minute' });

/**
 * Con GoHighLevel gli orari li decide il suo calendario (anche alle :30): «2026-12-09T11:30» vale se è un orario vero
 * dal giorno dopo per 7 giorni, ora di Roma. Se è ancora libero lo dice GoHighLevel, al momento di prenotare.
 */
export function leggiOrarioLibero(testo: string, adesso: Temporal.Instant): Temporal.PlainDateTime | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(testo)) return null;
  let o: Temporal.PlainDateTime;
  try {
    o = Temporal.PlainDateTime.from(testo, { overflow: 'reject' });
  } catch {
    return null;
  }
  const domani = giornoARoma(adesso).add({ days: 1 });
  const giorno = o.toPlainDate();
  return Temporal.PlainDate.compare(giorno, domani) >= 0 && Temporal.PlainDate.compare(giorno, domani.add({ days: GIORNI_AVANTI })) < 0 ? o : null;
}

const GIORNI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

/** «mer 9 dicembre» */
export const giornoBreve = (g: Temporal.PlainDate) => `${GIORNI[g.dayOfWeek - 1] ?? ''} ${g.day} ${MESI[g.month - 1] ?? ''}`;
/** «mer 9 dicembre, 11:00» */
export const orarioBreve = (o: Temporal.PlainDateTime) => `${giornoBreve(o.toPlainDate())}, ${ora(o)}`;
export const ora = (o: Temporal.PlainDateTime) => `${String(o.hour).padStart(2, '0')}:${String(o.minute).padStart(2, '0')}`;

/** Istante → «8/12/2026 alle 22:10», ora di Roma. */
export function quando(ms: number): string {
  const z = Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(ROMA);
  return `${z.day}/${z.month}/${z.year} alle ${String(z.hour).padStart(2, '0')}:${String(z.minute).padStart(2, '0')}`;
}

// ---------- accesso alla Regia ----------
/** Attesa dopo l'ennesimo errore di fila sul codice: dal quinto 1 minuto, poi il doppio, fino a 60. */
export function attesaMs(errori: number): number {
  return errori < 5 ? 0 : Math.min(60, 2 ** Math.min(errori - 5, 6)) * 60_000;
}
