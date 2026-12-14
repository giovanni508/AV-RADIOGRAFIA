-- Dalla versione 1 alla 2 (GoHighLevel, 10/12/2026). Si esegue con le chiavi esterne spente, dentro una transazione:
-- SQLite non cambia i vincoli di una tabella, quindi radiografie e prenotazioni si rifanno e si copiano riga per riga
-- (la procedura in 12 passi della documentazione di SQLite, «Making Other Kinds Of Table Schema Changes»).
-- Le definizioni sono le stesse di schema.sql: la prova «migrazione» confronta le due basi colonna per colonna.
create table radiografie_v2 (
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
insert into radiografie_v2 (id, impronta, origine, creata_ms, scade_ms, creata_da, chiave, nome, negozio, citta, telefono, consenso_ms, aperta_ms, finita_ms)
  select id, impronta, origine, creata_ms, scade_ms, creata_da, chiave, nome, negozio, citta, telefono, consenso_ms, aperta_ms, finita_ms from radiografie;
drop table radiografie;
alter table radiografie_v2 rename to radiografie;
create unique index una_aperta_per_contatto on radiografie (ghl_contatto) where finita_ms is null and chiusa_ms is null;

create table prenotazioni_v2 (
  radiografia_id text primary key references radiografie (id),
  inizio text not null check (inizio glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-5][0-9]'),
  fuso text not null default 'Europe/Rome' check (fuso = 'Europe/Rome'),
  minuti integer not null default 30 check (minuti = 30),
  fatta_ms integer not null,
  ghl_evento text unique check (ghl_evento is null or length(ghl_evento) between 1 and 64)
) strict;
insert into prenotazioni_v2 (radiografia_id, inizio, fuso, minuti, fatta_ms)
  select radiografia_id, inizio, fuso, minuti, fatta_ms from prenotazioni;
drop table prenotazioni;
alter table prenotazioni_v2 rename to prenotazioni;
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
