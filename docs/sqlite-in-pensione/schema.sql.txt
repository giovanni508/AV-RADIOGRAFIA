-- Chi entra nella Regia: consulenti della call 1 e Riccardo. Il codice resta solo come impronta Argon2id.
create table persone (
  id integer primary key,
  nome text not null unique check (length(trim(nome)) between 1 and 80),
  sigla text not null unique,
  sale blob not null,
  impronta blob not null,
  attiva integer not null default 1 check (attiva in (0, 1))
) strict;

-- Gli errori si contano per sigla, che esista o no: così l'attesa non dice chi c'è.
create table tentativi (
  sigla text primary key,
  errori integer not null,
  fermo_fino_ms integer not null
) strict;

create table sessioni (
  impronta blob primary key,
  persona_id integer not null references persone (id),
  creata_ms integer not null,
  vista_ms integer not null
) strict;

-- Una radiografia = un link per un lead. Il gettone del link non si salva mai: resta solo la sua impronta SHA-256.
-- «link» nasce dalla Regia (nome, negozio e città già noti); «nuova» nasce da /r/nuova e ha dati personali
-- solo dopo il consenso: lo pretende anche il database. «ghl» nasce dall'automazione di GoHighLevel (10/12/2026) per un
-- contatto che è già nel CRM: si sa solo il suo id, nome, negozio e città arrivano dopo, letti da GoHighLevel.
-- Un contatto ha al massimo una radiografia «ghl» aperta (indice sotto): una scaduta si chiude prima di aprirne un'altra.
create table radiografie (
  id text primary key,
  impronta blob not null unique check (length(impronta) = 32),
  origine text not null check (origine in ('link', 'nuova', 'ghl')),
  creata_ms integer not null,
  scade_ms integer not null check (scade_ms > creata_ms),
  creata_da integer references persone (id),
  chiave text unique,
  ghl_contatto text check (ghl_contatto is null or (length(ghl_contatto) between 1 and 64 and ghl_contatto not glob '*[^A-Za-z0-9]*')),
  chiusa_ms integer,
  nome text check (nome is null or length(nome) between 1 and 80),
  negozio text check (negozio is null or length(negozio) between 1 and 80),
  citta text check (citta is null or length(citta) between 1 and 60),
  telefono text check (telefono is null or (telefono glob '[+0-9]*' and length(telefono) between 8 and 17)),
  consenso_ms integer,
  aperta_ms integer,
  finita_ms integer,
  check ((origine = 'link') = (creata_da is not null) and (origine = 'link') = (chiave is not null)),
  check ((origine = 'ghl') = (ghl_contatto is not null)),
  check (origine <> 'link' or (nome is not null and negozio is not null and citta is not null and telefono is null and consenso_ms is null)),
  check (origine <> 'ghl' or (telefono is null and consenso_ms is null)),
  check (origine <> 'nuova' or (
    (consenso_ms is null) = (nome is null) and (consenso_ms is null) = (negozio is null)
    and (consenso_ms is null) = (citta is null) and (consenso_ms is null) = (telefono is null)))
) strict;
create unique index una_aperta_per_contatto on radiografie (ghl_contatto) where finita_ms is null and chiusa_ms is null;

-- La scheda del negozio: una riga per radiografia, una colonna per risposta. null = non ancora risposto.
-- «Non lo so» ha la sua colonna e non è mai uno zero. Importi in centesimi di euro.
create table risposte (
  radiografia_id text primary key references radiografie (id),
  tipo text check (tipo in ('donna', 'uomo', 'bambino', 'misto', 'calzature', 'accessori', 'altro')),
  tipo_altro text check (tipo_altro is null or length(tipo_altro) between 1 and 60),
  punti text check (punti in ('uno', 'due_tre', 'quattro')),
  anni text check (anni in ('meno2', 'da2a5', 'da6a15', 'oltre15')),
  fascia text check (fascia in ('meno5', 'f5_10', 'f10_25', 'f25_50', 'oltre50', 'non_dico')),
  scontrino_cent integer check (scontrino_cent between 100 and 500000),
  scontrino_non_so integer not null default 0 check (scontrino_non_so in (0, 1)),
  vendite integer check (vendite between 1 and 1000),
  vendite_non_so integer not null default 0 check (vendite_non_so in (0, 1)),
  giorni integer check (giorni in (5, 6, 7)),
  merce_cent integer check (merce_cent between 10000 and 1000000000),
  merce_non_so integer not null default 0 check (merce_non_so in (0, 1)),
  vecchia text check (vecchia in ('meno10', 'f10_30', 'f30_50', 'oltre50', 'non_so')),
  canali text check (canali is null or length(canali) between 1 and 80),
  pubblicita text check (pubblicita in ('niente', 'meno300', 'f300_1000', 'oltre1000')),
  contatti text check (contatti in ('no', 'rubrica', 'lista', 'gestionale')),
  quanti integer check (quanti between 1 and 100000),
  margine text check (margine in ('si', 'circa', 'no')),
  priorita text check (priorita in ('nuovi', 'tornare', 'magazzino', 'numeri', 'ore')),
  aggiornata_ms integer,
  check (scontrino_non_so = 0 or scontrino_cent is null),
  check (vendite_non_so = 0 or vendite is null),
  check (merce_non_so = 0 or merce_cent is null),
  check ((tipo is not 'altro') = (tipo_altro is null)),
  check (quanti is null or contatti is not 'no')
) strict;

-- Una radiografia ha al massimo una prenotazione (chiave primaria). L'appuntamento è un giorno e un'ora di Roma, non un istante:
-- il fuso si scrive accanto. Senza GoHighLevel un orario si prende una volta sola (indice sotto); con GoHighLevel decide il suo
-- calendario (può avere più consulenti sullo stesso orario) e qui resta l'id del suo appuntamento.
create table prenotazioni (
  radiografia_id text primary key references radiografie (id),
  inizio text not null check (inizio glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-5][0-9]'),
  fuso text not null default 'Europe/Rome' check (fuso = 'Europe/Rome'),
  minuti integer not null default 30 check (minuti = 30),
  fatta_ms integer not null,
  ghl_evento text unique check (ghl_evento is null or length(ghl_evento) between 1 and 64)
) strict;
create unique index orario_unico_senza_ghl on prenotazioni (inizio) where ghl_evento is null;

-- Le scritture verso GoHighLevel (10/12/2026): una riga per radiografia e tipo, così lo stesso invio non parte due volte.
-- «dati» tiene quello che serve a riprendere a metà (id del contatto, passi già fatti); il link del lead resta solo finché non è inviato.
create table invii (
  id integer primary key,
  radiografia_id text not null references radiografie (id),
  tipo text not null check (tipo in ('contatto', 'link', 'appuntamento')),
  stato text not null check (stato in ('in_coda', 'in_corso', 'inviato', 'errore')),
  tentativi integer not null default 0 check (tentativi >= 0),
  prossimo_ms integer not null,
  creato_ms integer not null,
  aggiornato_ms integer not null,
  errore text check (errore is null or length(errore) between 1 and 300),
  dati text not null default '{}' check (json_valid(dati) and json_type(dati) = 'object'),
  unique (radiografia_id, tipo)
) strict;
create index invii_da_fare on invii (stato, prossimo_ms);

-- I contatti di GoHighLevel già trovati o creati da noi, per telefono E.164: la seconda radiografia dello stesso numero
-- trova il contatto qui anche se la ricerca dei doppioni di GoHighLevel non lo vede ancora. Una riga senza contatto è un lucchetto:
-- un invio sta cercando o creando quel contatto (da `preso_ms`), e gli altri aspettano. Sta nel database, non in memoria:
-- vale anche con più processi (online).
create table contatti_ghl (
  telefono text primary key check (telefono glob '+[1-9]*' and telefono not glob '+*[^0-9]*' and length(telefono) between 9 and 16),
  contatto_id text check (contatto_id is null or length(contatto_id) between 1 and 64),
  preso_da integer references invii (id),
  preso_ms integer not null,
  check ((contatto_id is null) = (preso_da is not null))
) strict;
