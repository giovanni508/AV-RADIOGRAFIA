// «Aggiungi al calendario» (20/12/2026): un file .ics con la call prenotata, generato al volo dal server da `/grazie.ics?inizio=`.
// Dentro ci sono solo giorno, ora e durata: nessun dato del lead e nessun suo link. L'orario arriva dall'indirizzo (testo di altri):
// `leggiInizio` lo controlla severamente.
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
 * `?inizio=` di /grazie: un istante ISO con il suo scarto («2026-12-22T11:00:00+01:00» o con la Z), valido, fra ieri e fra un anno.
 * Torna l'orario in ora di Roma, oppure null: un orario storto o strano non si mostra e non entra in un calendario.
 */
export function leggiInizio(testo: string | null, adesso: Temporal.Instant): Temporal.PlainDateTime | null {
  if (testo === null || testo.length > 40) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(testo)) return null;
  let istante: Temporal.Instant;
  try {
    istante = Temporal.Instant.from(testo);
  } catch { // controllo:ok un orario che non esiste (30 febbraio, ora 25) è un valore storto: si butta
    return null;
  }
  const ms = istante.epochMilliseconds;
  const ora = adesso.epochMilliseconds;
  if (ms < ora - 86_400_000 || ms > ora + 366 * 86_400_000) return null;
  return istante.toZonedDateTimeISO(ROMA).toPlainDateTime().round({ smallestUnit: 'minute' });
}

/** L'evento della call 1: inizio in ora di Roma, durata `MINUTI_CALL`, promemoria mezz'ora prima. L'UID dipende solo dall'orario: riscaricando il file il calendario non duplica. */
export function eventoIcs(inizio: Temporal.PlainDateTime, adesso: Temporal.Instant): string {
  const da = inizio.toZonedDateTime(ROMA).toInstant();
  const a = da.add({ minutes: MINUTI_CALL });
  const righe = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Abbigliamento Vincente//Radiografia//IT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:call-${utc(da)}@radiografia.abbigliamentovincente.com`,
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
