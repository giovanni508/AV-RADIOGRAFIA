// Modello di pagina: tutto ciò che non è già Html viene neutralizzato.
export class Html {
  readonly testo: string;
  constructor(testo: string) {
    this.testo = testo;
  }
}
type Pezzo = Html | string | number | false | null | readonly Html[];

const SEGNI: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function rendi(p: Pezzo): string {
  if (p === false || p === null) return '';
  if (p instanceof Html) return p.testo;
  if (typeof p === 'object') return p.map((x) => x.testo).join('');
  return String(p).replace(/[&<>"']/g, (c) => SEGNI[c] ?? '');
}

export function html(fisso: TemplateStringsArray, ...pezzi: Pezzo[]): Html {
  return new Html(fisso.reduce((tutto, f, i) => tutto + rendi(pezzi[i - 1] ?? '') + f));
}
