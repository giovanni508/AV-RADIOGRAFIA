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
-- solo dopo il consenso: lo pretende anche il database.
create table radiografie (
  id text primary key,
  impronta blob not null unique check (length(impronta) = 32),
  origine text not null check (origine in ('link', 'nuova')),
  creata_ms integer not null,
  scade_ms integer not null check (scade_ms > creata_ms),
  creata_da integer references persone (id),
  chiave text unique,
  nome text check (nome is null or length(nome) between 1 and 80),
  negozio text check (negozio is null or length(negozio) between 1 and 80),
  citta text check (citta is null or length(citta) between 1 and 60),
  telefono text check (telefono is null or (telefono glob '[+0-9]*' and length(telefono) between 8 and 17)),
  consenso_ms integer,
  aperta_ms integer,
  finita_ms integer,
  check ((origine = 'link') = (creata_da is not null) and (origine = 'link') = (chiave is not null)),
  check (origine = 'nuova' or (nome is not null and negozio is not null and citta is not null and telefono is null and consenso_ms is null)),
  check (origine = 'link' or (
    (consenso_ms is null) = (nome is null) and (consenso_ms is null) = (negozio is null)
    and (consenso_ms is null) = (citta is null) and (consenso_ms is null) = (telefono is null)))
) strict;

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

-- Un orario si prende una volta sola (unique), una radiografia ha al massimo una prenotazione (chiave primaria).
-- L'appuntamento è un giorno e un'ora di Roma, non un istante: il fuso si scrive accanto.
create table prenotazioni (
  radiografia_id text primary key references radiografie (id),
  inizio text not null unique check (inizio glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:00'),
  fuso text not null default 'Europe/Rome' check (fuso = 'Europe/Rome'),
  minuti integer not null default 30 check (minuti = 30),
  fatta_ms integer not null
) strict;
