// I due video dei suoni (design/schermate/v6/), con l'audio vero. Dati inventati.
// Metodo del designer (docs/markup-v2.md, «Terzo giro»): i suoni si rendono con lo stesso codice della pagina (window.avSuoni.disegna
// in un OfflineAudioContext) e si mettono ai tempi in cui la pagina li ha fatti partire (evento «av-suono»).
// Server su una porta sua (4793, o PORTA_VIDEO; 4799 è di Life OS) con un database temporaneo: non tocca 4791 né la cartella dati.
// Si lancia dalla cartella del progetto: node design/video-suoni.mjs   (servono ffmpeg e il Chromium di Playwright)
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, globSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const PROGETTO = new URL('..', import.meta.url).pathname;
const USCITA = join(PROGETTO, 'design/schermate/v6');
const PORTA = Number(process.env.PORTA_VIDEO ?? 4793);
const HZ = 48000;
const { chromium } = createRequire(join(PROGETTO, 'package.json'))('playwright-core');
const { apri, intero } = await import(join(PROGETTO, 'src/database.ts'));
const { creaPersona } = await import(join(PROGETTO, 'src/accesso.ts'));
const { creaLink } = await import(join(PROGETTO, 'src/radiografie.ts'));
const { creaServer } = await import(join(PROGETTO, 'src/server.ts'));

const lavoro = mkdtempSync(join(tmpdir(), 'radiografia-video-'));
mkdirSync(USCITA, { recursive: true });
const db = apri(join(lavoro, 'r.db'));
await creaPersona(db, 'Consulente Prova');
const chi = { id: intero(db.prepare('select id from persone').get(), 'id'), nome: 'Consulente Prova' };
const server = creaServer(db);
await new Promise((ok) => { server.listen(PORTA, '127.0.0.1', ok); });
const base = `http://127.0.0.1:${PORTA}`;
const lead = () => creaLink(db, chi, { nome: 'Titolare Prova', negozio: 'Negozio Esempio Tre', citta: 'Napoli' }, randomUUID(), Date.now()).gettone;

const eseguibile = globSync(join(homedir(), 'Library/Caches/ms-playwright/chromium*/chrome-*/**/chrome-headless-shell')).find((p) => existsSync(p));
if (!eseguibile) throw new Error('Manca il Chromium di Playwright');
const browser = await chromium.launch({ executablePath: eseguibile });

/** I suoni resi dalla pagina, per nome (campioni a 48 kHz). */
let resi = {};

/** Un file WAV mono a 16 bit. */
function wav(campioni, file) {
  const n = campioni.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(HZ, 24); buf.writeUInt32LE(HZ * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  campioni.forEach((x, i) => buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x * 32767))), 44 + i * 2));
  writeFileSync(file, buf);
}
/** Una traccia lunga `secondi`, con ogni suono sommato al suo istante. */
function traccia(secondi, eventi) {
  const t = new Float32Array(Math.ceil(secondi * HZ));
  for (const { nome, ms } of eventi) {
    const s = resi[nome];
    if (!s) throw new Error(`Suono sconosciuto: ${nome}`);
    const da = Math.round((ms / 1000) * HZ);
    for (let i = 0; i < s.length && da + i < t.length; i++) t[da + i] += s[i];
  }
  return t;
}
const ffmpeg = (...a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);

try {
  // 1. Ogni suono, reso una volta dal codice della pagina.
  const pr = await browser.newPage();
  await pr.goto(`${base}/r/${lead()}`);
  resi = await pr.evaluate(async () => {
    const fuori = {};
    for (const nome of window.avSuoni.nomi) {
      const c = new OfflineAudioContext(1, 48000 * 0.7, 48000);
      window.avSuoni.disegna(c, nome, 0.01);
      fuori[nome] = Array.from((await c.startRendering()).getChannelData(0));
    }
    return fuori;
  });
  await pr.close();

  // I colori dei cartelli sono i token della lastra in pubblico/radiografia.css: qui non se ne scrive nessuno a mano.
  const css = readFileSync(join(PROGETTO, 'pubblico/radiografia.css'), 'utf8');
  const tok = (nome) => {
    const v = new RegExp(`--${nome}:\\s*([^;}\\s]+)`).exec(css)?.[1];
    if (!v) throw new Error(`Manca il token --${nome} in radiografia.css`);
    return v;
  };
  // 2. «suoni-di-stato»: un cartello per suono, 2,4 s ciascuno, il suono a 0,3 s.
  //    Le fini: una nota per vertebra ogni 70 ms (+60), l'accordo a 5 × 70 + 260 ms, come in pubblico/radiografia.js.
  const vertebre = (stati, chiusura) => [...stati.map((s, n) => ({ nome: `v-${s}`, ms: 300 + n * 70 + 60 })), { nome: chiusura, ms: 300 + 5 * 70 + 260 }];
  const cartelli = [
    ['forza', 'Punto di forza', 'positivo: tre note che salgono', tok('rx-forza'), [{ nome: 'forza', ms: 300 }]],
    ['approfondire', 'Da approfondire', 'negativo, più leggero: due note che scendono', tok('rx-approfondire'), [{ nome: 'approfondire', ms: 300 }]],
    ['subito', 'Da guardare subito', 'negativo, il più marcato: tre note gravi che scendono', tok('rx-subito'), [{ nome: 'subito', ms: 300 }]],
    ['scoprire', 'Da scoprire', '«Non lo so»: una nota neutra', null, [{ nome: 'scoprire', ms: 300 }]],
    ['fine-negativa', 'Fine negativa', 'almeno un’area da guardare: una nota per vertebra, poi l’accordo grave', tok('rx-subito'), vertebre(['forza', 'approfondire', 'subito', 'forza', 'approfondire'], 'chiusura-negativa')],
    ['fine-positiva', 'Fine positiva', 'tutte punti di forza: una nota per vertebra, poi l’accordo che sale', tok('rx-forza'), vertebre(['forza', 'forza', 'forza', 'forza', 'forza'], 'chiusura-positiva')],
  ];
  const foglio = await browser.newPage({ viewport: { width: 780, height: 440 } });
  // Il font del marchio dentro la pagina: da about:blank un file:// non si carica.
  const font = `data:font/woff2;base64,${readFileSync(join(PROGETTO, 'pubblico/font/PlusJakartaSans.woff2')).toString('base64')}`;
  const pezzi = [];
  for (const [file, titolo, sotto, colore, eventi] of cartelli) {
    const spia = colore ? `background:${colore}` : `border:3px dashed ${tok('rx-schermo-fioco')};box-sizing:border-box`;
    await foglio.setContent(`<style>@font-face{font-family:J;src:url("${font}")}body{margin:0;height:440px;display:grid;place-content:center;gap:14px;padding:0 40px;background:${tok('rx-schermo')};color:${tok('rx-schermo-testo')};font-family:J,sans-serif;text-align:center}b{font-size:46px;font-weight:800}span{font-size:24px;color:${tok('rx-schermo-fioco')}}i{display:inline-block;width:22px;height:22px;border-radius:50%;${spia};margin-right:14px}small{position:absolute;bottom:18px;left:0;right:0;font-size:18px;color:${tok('rx-schermo-fioco')}}</style><b><i></i>${titolo}</b><span>${sotto}</span><small>Radiografia · suoni di prova · dati inventati</small>`);
    await foglio.evaluate(() => document.fonts.ready);
    const png = join(lavoro, `cartello-${file}.png`);
    const audio = join(lavoro, `suono-${file}.wav`);
    const pezzo = join(lavoro, `pezzo-${file}.mp4`);
    await foglio.screenshot({ path: png });
    wav(traccia(2.4, eventi), audio);
    ffmpeg('-loop', '1', '-framerate', '25', '-t', '2.4', '-i', png, '-i', audio, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000', '-b:a', '128k', '-shortest', pezzo);
    pezzi.push(pezzo);
  }
  await foglio.close();
  const lista = join(lavoro, 'lista.txt');
  writeFileSync(lista, pezzi.map((p) => `file '${p}'`).join('\n'));
  ffmpeg('-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', join(USCITA, 'suoni-di-stato.mp4'));

  // 3. «percorso-390-con-suoni»: tutto il percorso dal telefono, registrando quando la pagina fa partire ogni suono.
  const g = lead();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'it-IT', recordVideo: { dir: lavoro, size: { width: 390, height: 844 } } });
  const eventi = [];
  await ctx.exposeFunction('registraSuono', (nome, quando) => { eventi.push({ nome, quando }); });
  await ctx.addInitScript(() => { document.addEventListener('av-suono', (e) => { window.registraSuono(e.detail.nome, Date.now() + e.detail.tra * 1000); }); });
  const p = await ctx.newPage();
  const inizio = Date.now();
  const pausa = (ms = 900) => p.waitForTimeout(ms);
  // Ogni tocco arriva almeno 900 ms dopo la pagina: prima di 450 ms radiografia.js lo ignorerebbe (doppio tocco).
  const tocca = async (t) => { await p.getByRole('button', { name: t, exact: true }).click(); await p.waitForLoadState('load'); await pausa(); };
  const avanti = async () => { await p.getByRole('button', { name: 'Avanti' }).click(); await p.waitForLoadState('load'); await pausa(); };
  const continua = async () => { await pausa(1600); await p.getByRole('link', { name: 'Continua' }).click(); await p.waitForLoadState('load'); await pausa(); };
  await p.goto(`${base}/r/${g}`); await pausa(1500);
  await p.getByRole('link', { name: 'Inizia' }).click(); await p.waitForLoadState('load'); await pausa();
  await tocca('Abbigliamento misto'); await tocca('1'); await tocca('più di 15'); await tocca('Svuotare il magazzino'); await tocca('10.000-25.000 €');
  await p.getByLabel('Euro').fill('45'); await pausa(400); await avanti();
  await p.getByLabel('Vendite al giorno').fill('10'); await pausa(400); await avanti();
  await tocca('6'); await continua();
  await p.getByLabel('Euro').fill('40.000'); await pausa(400); await avanti();
  await tocca('10-30%'); await continua();
  await p.getByLabel('Passano davanti').check(); await pausa(250); await p.getByLabel('Passaparola').check(); await pausa(400); await avanti();
  await tocca('Niente'); await continua();
  await tocca('Una lista WhatsApp o una carta fedeltà');
  await p.getByLabel('Clienti nei contatti').fill('350'); await pausa(400); await avanti(); await continua();
  await tocca('Più o meno'); await pausa(1600);
  await p.getByRole('link', { name: 'Vedi la tua radiografia' }).click(); await p.waitForLoadState('load'); await pausa(2400);
  await p.locator(".area-link[href='#spunto-magazzino']").click(); await pausa(2000);
  await ctx.close();
  const webm = readdirSync(lavoro).find((x) => x.endsWith('.webm'));
  if (!webm) throw new Error('Il video non c’è');
  const durata = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(lavoro, webm)]).toString());
  const tempi = eventi.map((e) => ({ nome: e.nome, ms: Math.max(0, Math.round(e.quando - inizio)) }));
  const audio = join(lavoro, 'percorso.wav');
  wav(traccia(durata, tempi), audio);
  ffmpeg('-i', join(lavoro, webm), '-i', audio, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-c:a', 'aac', '-ar', '48000', '-b:a', '128k', '-shortest', join(USCITA, 'percorso-390-con-suoni.mp4'));
  console.log(`${tempi.length} suoni nel percorso:`, tempi.map((e) => `${e.nome}@${e.ms}`).join(' '));
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise((ok) => { server.close(ok); });
  db.close();
  rmSync(lavoro, { recursive: true });
}
