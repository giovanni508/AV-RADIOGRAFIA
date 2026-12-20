// I testi legali, in un posto solo: la cartella `contenuti/` (11/12/2026).
// - `titolare.txt`: la ragione sociale del piè di pagina, una riga. Dal 19/12/2026 RP SRL (prima Scaling Up Digital LLC); se cambia, si cambia qui
//   (e nell'informativa, paragrafo 1 e 6), poi si pubblica.
// - `informativa.md`: l'informativa privacy, mostrata in /privacy e sotto la casella del consenso.
// - `consenso.md`: il testo della casella del consenso, col link all'informativa.
// In produzione, se uno dei tre manca, contiene la parola SEGNAPOSTO o l'informativa non nomina il titolare del piè di pagina,
// Radiografia non accetta dati personali (blocco esplicito in server.ts) e lo dice nel registro all'avvio.
// Il testo è nostro, ma passa lo stesso dal modello che neutralizza l'HTML: si riconoscono solo titoli, elenchi, tabelle, grassetto e link.
import { existsSync, readFileSync } from 'node:fs';
import { html, Html } from './html.ts';

export interface Contenuti {
  titolare: string | null;
  informativa: Html | null;
  consenso: Html | null;
  /** Perché i dati personali non si possono accettare. Vuoto = tutto a posto. */
  problemi: string[];
}

export const CARTELLA_CONTENUTI = new URL('../contenuti/', import.meta.url);
const SEGNAPOSTO = 'SEGNAPOSTO';

function leggi(cartella: URL, nome: string): string | null {
  const f = new URL(nome, cartella);
  if (!existsSync(f)) return null;
  const t = readFileSync(f, 'utf8').replaceAll('\r\n', '\n').trim(); // (un checkout con gli a capo di Windows non cambia i testi)
  return t === '' ? null : t;
}

export function leggiContenuti(cartella: URL = CARTELLA_CONTENUTI): Contenuti {
  const problemi: string[] = [];
  const titolare = leggi(cartella, 'titolare.txt');
  const informativa = leggi(cartella, 'informativa.md');
  const consenso = leggi(cartella, 'consenso.md');
  if (titolare === null) problemi.push('manca contenuti/titolare.txt (la ragione sociale)');
  else if (titolare.includes(SEGNAPOSTO)) problemi.push('contenuti/titolare.txt è ancora un segnaposto');
  else if (titolare.includes('\n')) problemi.push('contenuti/titolare.txt deve stare su una riga');
  if (informativa === null) problemi.push('manca contenuti/informativa.md (l’informativa privacy)');
  else if (informativa.includes(SEGNAPOSTO)) problemi.push('contenuti/informativa.md è ancora un segnaposto');
  if (consenso === null) problemi.push('manca contenuti/consenso.md (il testo della casella del consenso)');
  else if (consenso.includes(SEGNAPOSTO)) problemi.push('contenuti/consenso.md è ancora un segnaposto');
  else if (!consenso.includes('](/privacy)')) problemi.push('contenuti/consenso.md non ha il link all’informativa: [informativa privacy](/privacy)');
  // Il titolare del piè di pagina e quello dell'informativa devono essere lo stesso (il cambio LLC → RP SRL tocca tutti e due).
  const nome = titolare?.split(/\s[–-]\s|,/)[0]?.trim() ?? '';
  if (titolare !== null && informativa !== null && nome !== '' && !informativa.includes(nome)) {
    problemi.push(`l’informativa non nomina il titolare del piè di pagina («${nome}»)`);
  }
  // Un segnaposto non si mostra mai come se fosse il testo vero: le pagine dicono che manca.
  const vero = (t: string | null) => (t === null || t.includes(SEGNAPOSTO) ? null : t);
  const t = vero(titolare), i = vero(informativa), c = vero(consenso);
  return {
    titolare: t?.split('\n')[0] ?? null,
    informativa: i === null ? null : daMarkdown(i),
    consenso: c === null ? null : inLinea(c.split('\n').join(' ')),
    problemi,
  };
}

/** Grassetto e link (solo verso le nostre pagine o https); tutto il resto è testo. */
function inLinea(t: string): Html {
  const pezzi = t.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/);
  return html`${pezzi.map((p, k) => {
    if (k % 2 === 0) return html`${p}`;
    if (p.startsWith('**')) return html`<b>${p.slice(2, -2)}</b>`;
    const m = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(p);
    const [, testo = '', dove = ''] = m ?? [];
    if (!/^(\/[a-z0-9/-]*|https:\/\/[^\s"'<>]+)$/.test(dove)) return html`${testo}`;
    return dove.startsWith('/') ? html`<a href="${dove}" target="_blank">${testo}</a>` : html`<a href="${dove}" rel="noopener noreferrer" target="_blank">${testo}</a>`;
  })}`;
}

/** Il poco di Markdown che serve a un'informativa: titoli (## e ###), paragrafi, elenchi a due livelli, tabelle, grassetto, link. */
export function daMarkdown(md: string): Html {
  const righe = md.split('\n');
  const fuori: Html[] = [];
  let i = 0;
  while (i < righe.length) {
    const r = righe[i] ?? '';
    if (r.trim() === '') { i++; continue; }
    const titolo = /^(#{1,4})\s+(.*)$/.exec(r);
    if (titolo) {
      const livello = Math.min(Math.max((titolo[1] ?? '#').length, 2), 4);
      fuori.push(new Html(`<h${livello}>${inLinea(titolo[2] ?? '').testo}</h${livello}>`));
      i++;
      continue;
    }
    if (r.startsWith('|')) {
      const tabella: string[][] = [];
      while (i < righe.length && (righe[i] ?? '').startsWith('|')) {
        const celle = (righe[i] ?? '').trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        if (!celle.every((c) => /^:?-{3,}:?$/.test(c))) tabella.push(celle);
        i++;
      }
      const [testa = [], ...corpo] = tabella;
      fuori.push(html`<table><thead><tr>${testa.map((c) => html`<th scope="col">${inLinea(c)}</th>`)}</tr></thead><tbody>${corpo.map((riga) => html`<tr>${riga.map((c) => html`<td>${inLinea(c)}</td>`)}</tr>`)}</tbody></table>`);
      continue;
    }
    if (r.startsWith('- ')) {
      const voci: { testo: string; sotto: string[] }[] = [];
      while (i < righe.length && /^( {2,4})?- /.test(righe[i] ?? '')) {
        const v = righe[i] ?? '';
        if (/^ {2,4}- /.test(v) && voci.length > 0) voci.at(-1)?.sotto.push(v.trim().slice(2));
        else voci.push({ testo: v.slice(2), sotto: [] });
        i++;
      }
      fuori.push(html`<ul>${voci.map((v) => html`<li>${inLinea(v.testo)}${v.sotto.length > 0 && html`<ul>${v.sotto.map((s) => html`<li>${inLinea(s)}</li>`)}</ul>`}</li>`)}</ul>`);
      continue;
    }
    fuori.push(html`<p>${inLinea(r.trim())}</p>`);
    i++;
  }
  return html`${fuori}`;
}
