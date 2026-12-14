// Pezzi comuni alle pagine del lead e della Regia.
import { html, Html } from './html.ts';

const ICONE = {
  ok: new Html('<polyline points="20 6 9 17 4 12"/>'),
  chiudi: new Html('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'),
  ora: new Html('<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>'),
  errore: new Html('<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'),
  indietro: new Html('<polyline points="15 18 9 12 15 6"/>'),
  avanti: new Html('<polyline points="9 18 15 12 9 6"/>'),
  piu: new Html('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>'),
  calendario: new Html('<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>'),
  elenco: new Html('<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>'),
  esci: new Html('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>'),
  lente: new Html('<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>'),
  domanda: new Html('<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>'),
  // stile «LED chiaro» (10/12/2026): icone nude dentro le vertebre della lastra, e la bandiera della priorità
  esclamativo: new Html('<line x1="12" y1="5" x2="12" y2="14"/><line x1="12" y1="19" x2="12.01" y2="19"/>'),
  puntoDomanda: new Html('<path d="M8.5 8.5a3.6 3.6 0 0 1 7 1.1c0 2.4-3.5 3-3.5 5.4"/><line x1="12" y1="19" x2="12.01" y2="19"/>'),
  bandiera: new Html('<line x1="5" y1="21" x2="5" y2="3.5"/><path d="M5 4h12.5l-2.6 4.5 2.6 4.5H5"/>'),
  stella: new Html('<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>'),
};
export type NomeIcona = keyof typeof ICONE;
export const icona = (nome: NomeIcona) => html`<svg class="av-ico" viewBox="0 0 24 24" aria-hidden="true">${ICONE[nome]}</svg>`;

export const avviso = (tipo: 'ok' | 'errore' | 'attesa', titolo: string, testo: string | Html) => html`
<div class="av-avviso av-avviso--${tipo}" role="${tipo === 'ok' ? 'status' : 'alert'}">${icona(tipo === 'ok' ? 'ok' : 'errore')}<div><b>${titolo}</b>${testo}</div></div>`;

export const PROVA = 'Prototipo con dati inventati';

/**
 * Cosa cambia da un sito all'altro (11/12/2026): la striscia di prova (sul Mac e nelle anteprime sì, in produzione no) e i testi legali
 * di `contenuti/`. Li imposta il server quando nasce; un processo ha un sito solo.
 */
export interface Aspetto {
  prova: boolean;
  titolare: string | null;
  informativa: Html | null;
  consenso: Html | null;
}
let aspetto: Aspetto = { prova: true, titolare: null, informativa: null, consenso: null };
export const impostaAspetto = (a: Aspetto) => { aspetto = a; };
export const aspettoAttuale = (): Aspetto => aspetto;

/**
 * Il lead vede sempre il registro chiaro del negozio; la Regia il registro «lavoro», che segue il tema del Mac.
 */
export function guscio(titolo: string, corpo: Html, registro: 'negozio' | 'lavoro'): Html {
  return html`<!doctype html>
<html lang="it"${registro === 'negozio' && new Html(' data-theme="light"')}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="theme-color" content="#013570">
<meta name="robots" content="noindex">
<title>${titolo} · Radiografia</title>
<link rel="icon" href="/logo/icona-app.svg">
<link rel="stylesheet" href="/stile/av.css">
<link rel="stylesheet" href="/radiografia.css">
<script src="/stile/av.js" defer></script>
<script src="/radiografia.js" defer></script>
</head>
<body class="av" data-registro="${registro}">
${aspetto.prova && html`<p class="av-prova">${PROVA}</p>`}
${corpo}
</body>
</html>`;
}

/** Campi di un modulo che tornano con un errore: segni per l'accessibilità e il fuoco sul primo. */
export function segniCampo(errori: Record<string, string>, primo: string | undefined, campo: string, aiuto: boolean): Html | false {
  if (errori[campo] !== undefined) return html` aria-invalid="true" aria-describedby="${campo}-err"${campo === primo && new Html(' autofocus')}`;
  return aiuto && html` aria-describedby="${campo}-aiuto"`;
}
export function sottoCampo(errori: Record<string, string>, campo: string, aiuto: string): Html | false {
  const e = errori[campo];
  if (e !== undefined) return html`<span class="av-err" id="${campo}-err">${icona('errore')}${e}</span>`;
  return aiuto !== '' && html`<span class="av-aiuto" id="${campo}-aiuto">${aiuto}</span>`;
}
