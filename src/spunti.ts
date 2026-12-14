// Le 5 aree, i loro stati e gli spunti della v2 (SPEC.md, «Versione 2»). Regole pure: niente database né orologio.
// Solo conti coi numeri del lead o deduzioni dalle sue risposte: mai medie di settore, mai promesse di risultato.
import { areaFatta, ELENCO_AREE, FASCE, type Area, type Canale, type Priorita, type Risposte } from './domande.ts';
import { calcola, circa, intero, testoGiorni, testoMerce, type Conti } from './regole.ts';

export const STATI = {
  'subito': 'Da guardare subito',
  'approfondire': 'Da approfondire',
  forza: 'Punto di forza',
  'scoprire': 'Da scoprire',
} as const;
export type StatoArea = keyof typeof STATI;

export const MANCANO = 'Qui mi mancano dei numeri: li ricostruiamo insieme in call.';
export const NON_GUADAGNO = 'È incasso, non guadagno.';

/** Lo stato di un'area secondo la tabella di SPEC.md; null finché le sue domande non hanno risposta. */
export function statoArea(a: Area, r: Risposte, c: Conti = calcola(r)): StatoArea | null {
  if (!areaFatta(a, r)) return null;
  switch (a) {
    case 'vendite':
      // Manca scontrino o vendite: «Da scoprire». Senza fascia («Preferisco non dirlo») e coi tre numeri: «Punto di forza».
      if (c.incasso.tipo === 'manca') return 'scoprire';
      return c.incasso.torna === false ? 'approfondire' : 'forza';
    case 'magazzino':
      if (r.vecchia === 'f30_50' || r.vecchia === 'oltre50') return 'subito';
      if (r.vecchia === 'f10_30') return 'approfondire';
      return r.vecchia === 'meno10' ? 'forza' : 'scoprire';
    case 'nuovi':
      return statoNuovi(r);
    case 'tornano':
      return r.contatti === 'no' ? 'subito' : r.contatti === 'rubrica' ? 'approfondire' : 'forza';
    case 'numeri':
      return r.margine === 'no' ? 'subito' : r.margine === 'circa' ? 'approfondire' : 'forza';
    default: { const mai: never = a; throw new Error(`Area sconosciuta: ${String(mai)}`); }
  }
}

const spende = (r: Risposte) => r.pubblicita !== null && r.pubblicita !== 'niente';
const soloPassaggio = (r: Risposte) => (r.canali ?? []).length > 0 && (r.canali ?? []).every((c) => c === 'passaggio' || c === 'passaparola');

/**
 * «Clienti nuovi». «Non lo so» alla 5a va sempre da solo (lo vuole il modulo), quindi «solo Non lo so» e «contiene Non lo so»
 * sono la stessa risposta: se spende vale la riga più precisa («Da approfondire»), altrimenti «Da scoprire».
 * La tabella non dice cosa fare con chi spende in pubblicità senza segnare «Inserzioni a pagamento»: «Da approfondire» (SPEC.md, I12).
 */
function statoNuovi(r: Risposte): StatoArea {
  const canali = r.canali ?? [];
  if (canali.includes('non_so')) return spende(r) ? 'approfondire' : 'scoprire';
  if (soloPassaggio(r)) return 'subito';
  if (canali.includes('inserzioni') && spende(r)) return 'forza';
  return 'approfondire';
}

export interface Spunto { id: string; area: Area; testo: string }

/**
 * La strada di N5a, dopo i due punti e quindi con la maiuscola (SPEC.md, «Correzione 10/12/2026»). Vale solo per N5a.
 * «Passano davanti» e «Passaparola» da soli sono già N1.
 */
const STRADA: Record<Exclude<Canale, 'non_so'>, string> = {
  passaggio: 'Chi passa davanti', passaparola: 'Il passaparola', social: 'Instagram e Facebook', inserzioni: 'Le inserzioni a pagamento', google: 'Google',
};

const maiuscola = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Gli spunti di un'area, nell'ordine in cui si mostrano. Vuoto finché le sue domande non hanno risposta. */
export function spuntiArea(a: Area, r: Risposte, c: Conti = calcola(r)): Spunto[] {
  if (!areaFatta(a, r)) return [];
  const s = (id: string, testo: string): Spunto => ({ id, area: a, testo });
  switch (a) {
    case 'vendite': {
      const tutti: Spunto[] = [];
      const i = c.incasso;
      // V3 prende il posto di V2 e viene prima di V1, sia qui sia nel risultato.
      const nonTorna = i.tipo === 'ok' && i.torna === false && i.fascia !== null;
      if (nonTorna && i.fascia !== null) {
        tutti.push(s('V3', `Coi tuoi numeri l’incasso sarebbe ${circa(i.meseCent)} al mese, ma hai indicato ${FASCE[i.fascia].testo}. Capire quale è vero è la prima cosa che facciamo in call.`));
      }
      if (c.vendita.tipo === 'ok') tutti.push(s('V1', `Una vendita in più al giorno vale ${circa(c.vendita.annoCent)} di incasso in un anno.`));
      if (c.vendita.tipo === 'ok' && c.cinque.tipo === 'ok' && !nonTorna) {
        tutti.push(s('V2', `Se ogni cliente spendesse 5 € in più, sarebbero ${circa(c.cinque.annoCent)} in un anno, senza un cliente in più.`));
      }
      return tutti;
    }
    case 'magazzino': {
      const tutti: Spunto[] = [];
      if (c.merce.tipo === 'ok') {
        // M2 continua M1 («quei soldi»): stanno nello stesso spunto, due frasi, così la schermata resta a 1-2 spunti.
        const m1 = `${maiuscola(testoMerce(c.merce.daCent, c.merce.aCent))} della tua merce sono di stagioni passate: soldi già spesi che oggi non lavorano.`;
        const giorni = c.rientro.tipo === 'ok' ? testoGiorni(c.rientro.da, c.rientro.a) : null;
        tutti.push(giorni === null
          ? s('M1', m1)
          : s('M1+M2', `${m1} Per rientrare di quei soldi ${giorni.endsWith('giorno') ? 'ti serve' : 'ti servono'} ${giorni} del tuo incasso.`));
      }
      if (r.vecchia === 'oltre50') tutti.push(s('M3', 'Più della metà della merce è ferma: è il primo punto da guardare in call.'));
      if (r.vecchia === 'meno10') tutti.push(s('M4', 'Hai poca merce ferma: è un punto di forza da cui partire.'));
      return tutti;
    }
    case 'nuovi': {
      const canali = r.canali ?? [];
      const strade = canali.filter((x) => x !== 'non_so').length;
      if (soloPassaggio(r)) return [s('N1', 'Oggi i clienti nuovi ti trovano solo se passano davanti o se qualcuno parla di te: due cose che non decidi tu. In call vediamo come portarne di nuovi senza aspettare che passino.')];
      if (spende(r) && canali.includes('non_so')) return [s('N2', 'Spendi in pubblicità ma non sai da dove arrivano i clienti nuovi: oggi non puoi sapere quale euro ti rende.')];
      if (canali.includes('social') && r.pubblicita === 'niente') return [s('N3', 'Usi Instagram senza pubblicità: chi vede i tuoi contenuti lo decide l’algoritmo, non tu.')];
      if (r.pubblicita === 'oltre1000') return [s('N4', 'Spendi più di 1.000 € al mese in pubblicità: in call guardiamo quanti clienti ti porta ogni euro.')];
      // N5 è l'ultimo caso, diviso in due (SPEC.md, «Correzione N5»). Senza strade (solo «Non lo so») non c'è spunto.
      const unica = canali.find((x) => x !== 'non_so');
      if (strade === 1 && unica !== undefined) {
        return [s('N5a', `Oggi i clienti nuovi ti trovano da una strada sola: ${STRADA[unica]}. Se si ferma, si fermano anche loro. In call vediamo quali altre aprire.`)];
      }
      if (strade >= 2) return [s('N5b', 'Hai già più strade per farti trovare: in call vediamo quale ti porta più clienti.')];
      return [];
    }
    case 'tornano':
      if (c.contatti !== null) return [s('T1', `Hai circa ${intero(c.contatti)} clienti nei contatti. Un messaggio al mese a ciascuno sono ${intero(c.contatti * 12)} occasioni l’anno per farli tornare, senza pagare pubblicità.`)];
      if (r.contatti !== 'no') return [s('T2', 'Hai già i contatti dei tuoi clienti: sono i più facili da far tornare.')];
      return [s('T3', 'Ogni cliente che esce senza lasciarti un contatto puoi solo sperare di rivederlo.')];
    case 'numeri':
      if (r.margine === 'no') return [s('U1', 'Senza sapere quanto ti resta, un mese di incassi alti può essere un mese in perdita, e non lo scopri.')];
      if (r.margine === 'circa') return [s('U2', '«Più o meno» vuol dire decidere a sensazione: in call mettiamo in fila i numeri da guardare ogni mese.')];
      return [s('U3', 'Sapere quanto ti resta è la base: in call partiamo da quel numero.')];
    default: { const mai: never = a; throw new Error(`Area sconosciuta: ${String(mai)}`); }
  }
}

/** La riga sotto gli spunti di un'area: solo «Vendite», e solo se c'è almeno uno spunto con l'incasso. */
export const notaArea = (a: Area, spunti: readonly Spunto[]) => (a === 'vendite' && spunti.length > 0 ? NON_GUADAGNO : null);

/** nuovi→Clienti nuovi, tornare→Clienti che tornano, magazzino→Magazzino, numeri→Numeri, ore→nessuna area. */
export function areaPriorita(p: Priorita | null): Area | null {
  switch (p) {
    case 'nuovi': return 'nuovi';
    case 'tornare': return 'tornano';
    case 'magazzino': return 'magazzino';
    case 'numeri': return 'numeri';
    default: return null;
  }
}

/** Le aree nell'ordine del risultato: la priorità, poi «Da guardare subito», poi «Da approfondire», poi le altre. */
function inOrdine(r: Risposte, c: Conti): Area[] {
  const p = areaPriorita(r.priorita);
  const con = (st: StatoArea) => ELENCO_AREE.filter((a) => a !== p && statoArea(a, r, c) === st);
  const prime = [...(p ? [p] : []), ...con('subito'), ...con('approfondire')];
  return [...prime, ...ELENCO_AREE.filter((a) => !prime.includes(a))];
}

/**
 * I 3 spunti più forti: quelli dell'area della priorità, poi delle aree «Da guardare subito», poi «Da approfondire».
 * Se non arrivano a 3, si completa con quelli delle altre aree (SPEC.md, I14).
 */
export function spuntiForti(r: Risposte, c: Conti = calcola(r)): Spunto[] {
  return inOrdine(r, c).flatMap((a) => spuntiArea(a, r, c)).slice(0, 3);
}

const RIGHE: Record<Area, (c: Conti) => string> = {
  vendite: () => 'Quale dei due incassi è vero, e da dove si parte.',
  magazzino: (c) => `Come liberare ${c.merce.tipo === 'ok' ? testoMerce(c.merce.daCent, c.merce.aCent) : 'i soldi fermi'} senza svendere tutto.`,
  nuovi: () => 'Da dove possono arrivare clienti nuovi, oltre a chi passa.',
  tornano: () => 'Come raccogliere i contatti e farli tornare.',
  numeri: () => 'I numeri da guardare ogni mese per sapere quanto ti resta.',
};
export const RIGA_ORE = 'Cosa puoi togliere dalla tua giornata in negozio.';
export const RIGA_CRESCERE = 'Come far crescere quello che già funziona.';

/**
 * «Cosa vediamo insieme in call»: una riga per area «Da guardare subito» o «Da approfondire», massimo 4, la priorità per prima.
 * Con «Lavorare meno ore» la sua riga va in cima; se nessuna area è da guardare, «Come far crescere quello che già funziona».
 */
export function righeCall(r: Risposte, c: Conti = calcola(r)): { area: Area | null; testo: string }[] {
  const daGuardare = inOrdine(r, c).filter((a) => {
    const st = statoArea(a, r, c);
    return st === 'subito' || st === 'approfondire';
  });
  const righe = [
    ...(r.priorita === 'ore' ? [{ area: null, testo: RIGA_ORE }] : []),
    ...daGuardare.map((a) => ({ area: a, testo: RIGHE[a](c) })),
    ...(daGuardare.length === 0 ? [{ area: null, testo: RIGA_CRESCERE }] : []),
  ];
  return righe.slice(0, 4);
}
