// Dà i codici della Regia, da riga di comando. Il codice si vede una volta sola: nel database resta l'impronta.
import { cambiaCodice, creaPersona, spegni } from './accesso.ts';
import { apri, eDoppione, intero, riga, righe, testo, type Pool } from './database.ts';
import { urlLocale } from './locale.ts';
import { riprovaErrori } from './invii.ts';
import { riprovaErroriCrm } from './webhook.ts';
import { pulisci } from './regole.ts';

const USO = `Uso:
  npm run gestione -- elenco
  npm run gestione -- persona "Nome"     dà un codice a un consulente nuovo
  npm run gestione -- codice "Nome"      codice nuovo: il vecchio smette di valere
  npm run gestione -- spegni "Nome"      non entra più nella Regia
  npm run gestione -- riprova-invii      rimette in coda gli invii a GoHighLevel finiti in errore (dopo aver sistemato il token, per esempio)`;

async function esegui(db: Pool, [cosa = '', scritto = '']: string[]): Promise<string> {
  const nome = pulisci(scritto);
  if (cosa === 'elenco') {
    return (await righe(db, 'select nome, attiva from persone order by nome'))
      .map((r) => `${testo(r, 'nome')}${intero(r, 'attiva') ? '' : ' (spenta)'}`)
      .join('\n') || 'Nessuno ha un codice.';
  }
  if (cosa === 'riprova-invii') {
    const n = await riprovaErrori(db, Date.now()) + await riprovaErroriCrm(db, Date.now());
    return n === 0 ? 'Nessun invio in errore.' : `${n === 1 ? '1 invio rimesso' : `${n} invii rimessi`} in coda: partono alla prossima accensione o entro 15 secondi se Radiografia è accesa con GoHighLevel.`;
  }
  if (cosa === 'persona' && nome) return `Codice di ${nome}: ${await creaPersona(db, nome)}`;
  if ((cosa === 'codice' || cosa === 'spegni') && nome) {
    const p = await riga(db, 'select id from persone where nome = $1', [nome]);
    if (!p) throw new Error(`Non trovo «${nome}».`);
    if (cosa === 'codice') return `Codice nuovo di ${nome}: ${await cambiaCodice(db, intero(p, 'id'))}`;
    await spegni(db, intero(p, 'id'));
    return `${nome} non entra più.`;
  }
  throw new Error(`Comando incompleto o sbagliato.\n${USO}`);
}

if (import.meta.main) {
  // DATABASE_URL se c'è (anche quello di produzione, dal Mac); altrimenti il Postgres del Mac.
  const db = apri((process.env['DATABASE_URL'] ?? '').trim() || urlLocale(), { massimo: 1 });
  try {
    console.log(await esegui(db, process.argv.slice(2)));
  } catch (e) {
    console.error(eDoppione(e) ? 'Esiste già: scegli un altro nome.' : e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}
