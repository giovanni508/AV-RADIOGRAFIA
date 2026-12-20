// «Aggiungi al calendario» (20/12/2026): un file .ics con la call prenotata, generato al volo dal server, solo per chi ha il suo link.
// Dentro ci sono solo giorno, ora e durata: nessun dato del lead e nessun suo link (un calendario si può condividere, il gettone no).
import { MINUTI_CALL, ROMA } from './regole.ts';

/** Il testo a capo di 75 byte come vuole RFC 5545 (le righe lunghe continuano con uno spazio). */
function piega(riga: string): string {
  const parti: string[] = [];
  let corrente = '';
  let byte = 0;
  for (const c of riga) {
    const n = Buffer.byteLength(c);
    if (byte + n > (parti.length === 0 ? 75 : 74)) {
      parti.push(corrente);
      corrente = '';
      byte = 0;
    }
    corrente += c;
    byte += n;
  }
  parti.push(corrente);
  return parti.join('\r\n ');
}
const scappa = (t: string) => t.replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replaceAll('\n', '\\n');
/** 20261221T100000Z */
const utc = (i: Temporal.Instant) => i.toString({ smallestUnit: 'second' }).replaceAll(/[-:]/g, '');

/**
 * L'evento della call 1: inizio in ora di Roma (com'è salvato), durata `MINUTI_CALL`, promemoria mezz'ora prima.
 * `id` è l'identificativo della radiografia: serve solo perché riscaricando il file il calendario aggiorni l'evento invece di duplicarlo.
 */
export function eventoIcs(id: string, inizio: Temporal.PlainDateTime, adesso: Temporal.Instant): string {
  const da = inizio.toZonedDateTime(ROMA).toInstant();
  const a = da.add({ minutes: MINUTI_CALL });
  const righe = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Abbigliamento Vincente//Radiografia//IT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:call-${id}@radiografia.abbigliamentovincente.com`,
    `DTSTAMP:${utc(adesso)}`,
    `DTSTART:${utc(da)}`,
    `DTEND:${utc(a)}`,
    `SUMMARY:${scappa('Call con Abbigliamento Vincente: la tua radiografia')}`,
    `DESCRIPTION:${scappa(`${MINUTI_CALL} minuti, gratuita. Guardiamo insieme la radiografia del tuo negozio.`)}`,
    'STATUS:CONFIRMED',
    'TRANSP:OPAQUE',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${scappa('Fra mezz’ora: call con Abbigliamento Vincente')}`,
    'TRIGGER:-PT30M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${righe.map(piega).join('\r\n')}\r\n`;
}
