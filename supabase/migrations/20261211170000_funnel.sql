-- Radiografia, seconda migrazione: il quiz funnel misurabile per il marketing. 11/12/2026, proposta da Mako in un'altra sessione,
-- riletta e adottata nella fetta «online» (VERSIONE_SCHEMA in src/database.ts = '20261211170000').
-- Si applica DOPO 20261211120000_radiografia.sql, come «postgres».
--
-- Cosa aggiunge:
-- 1. attribuzioni: da quale inserzione arriva ogni radiografia (utm_*, fbclid, gclid, sito di provenienza). Una riga per radiografia.
-- 2. passi: ogni schermata vista la prima volta. Dice dove il lead abbandona il quiz, domanda per domanda.
-- 3. on delete cascade: cancellare una radiografia (diritto alla cancellazione, art. 17) cancella anche risposte, prenotazione,
--    invii, attribuzione e passi in un colpo solo. Prima Postgres lo rifiutava.
-- 4. pulizia_privacy(): l'informativa promette 24 mesi dall'ultimo contatto. Gli id dei clic (fbclid, gclid) durano 90 giorni.
--    Gira ogni notte con pg_cron su Supabase; dove pg_cron non c'è (Mac, prove) la può chiamare il cron dell'app.
-- 5. Due viste per Riccardo e Mako (si leggono dall'editor SQL o dal connettore, come «postgres»): funnel_giorni e abbandoni.
--    Nessun permesso all'app né alle chiavi di Supabase.

begin;

do $$
begin
  if exists (select 1 from radiografia.migrazioni where versione = '20261211170000') then
    raise exception 'Migrazione 20261211170000 già applicata: non c''è niente da fare' using errcode = 'P0001', hint = 'radiografia-gia-applicata';
  end if;
end $$;

-- ---------- 1. attribuzioni ----------
-- Si scrive una volta, quando nasce la radiografia (dal link dell'inserzione, da /r/nuova o dal workflow di GHL), e non si cambia più.
-- Valori come arrivano nell'indirizzo, tagliati alla lunghezza massima dall'app. Mai l'indirizzo IP.
create table radiografia.attribuzioni (
  radiografia_id text primary key references radiografia.radiografie (id) on delete cascade,
  utm_source text check (utm_source is null or length(utm_source) between 1 and 200),
  utm_medium text check (utm_medium is null or length(utm_medium) between 1 and 200),
  utm_campaign text check (utm_campaign is null or length(utm_campaign) between 1 and 200),
  utm_content text check (utm_content is null or length(utm_content) between 1 and 200),
  utm_term text check (utm_term is null or length(utm_term) between 1 and 200),
  fbclid text check (fbclid is null or length(fbclid) between 1 and 500),
  gclid text check (gclid is null or length(gclid) between 1 and 500),
  provenienza text check (provenienza is null or provenienza ~ '^[a-z0-9.-]{1,253}$'), -- solo il dominio del Referer, es. l.instagram.com
  arrivata_ms bigint not null
);
create index attribuzioni_per_campagna on radiografia.attribuzioni (utm_campaign, arrivata_ms);

-- ---------- 2. passi ----------
-- Una riga per radiografia e schermata, alla prima visita (insert … on conflict do nothing): rivedere una schermata non conta due volte.
-- «passo» = nome della schermata come lo usa l'app (indirizzo con «_» al posto di «-»): apertura, tipo, punti, anni, priorita, fascia,
-- scontrino, …, ecco_vendite, …, ecco_numeri, dati, risultato, prenota, prenotata.
create table radiografia.passi (
  radiografia_id text not null references radiografia.radiografie (id) on delete cascade,
  passo text not null check (passo ~ '^[a-z0-9_]{1,40}$'),
  visto_ms bigint not null,
  primary key (radiografia_id, passo)
);
create index passi_per_passo on radiografia.passi (passo, visto_ms);

-- ---------- 3. cancellazioni a cascata ----------
alter table radiografia.risposte drop constraint risposte_radiografia_id_fkey,
  add constraint risposte_radiografia_id_fkey foreign key (radiografia_id) references radiografia.radiografie (id) on delete cascade;
alter table radiografia.prenotazioni drop constraint prenotazioni_radiografia_id_fkey,
  add constraint prenotazioni_radiografia_id_fkey foreign key (radiografia_id) references radiografia.radiografie (id) on delete cascade;
alter table radiografia.invii drop constraint invii_radiografia_id_fkey,
  add constraint invii_radiografia_id_fkey foreign key (radiografia_id) references radiografia.radiografie (id) on delete cascade;
-- Un lucchetto su un telefono vive quanto l'invio che lo tiene.
alter table radiografia.contatti_ghl drop constraint contatti_ghl_preso_da_fkey,
  add constraint contatti_ghl_preso_da_fkey foreign key (preso_da) references radiografia.invii (id) on delete cascade;
alter table radiografia.sessioni drop constraint sessioni_persona_id_fkey,
  add constraint sessioni_persona_id_fkey foreign key (persona_id) references radiografia.persone (id) on delete cascade;
-- Chiavi esterne senza indice: servono per cancellare e per la Regia (radiografie di un consulente, invii che tengono un lucchetto).
create index radiografie_per_persona on radiografia.radiografie (creata_da) where creata_da is not null;
create index contatti_ghl_per_invio on radiografia.contatti_ghl (preso_da) where preso_da is not null;
create index sessioni_per_persona on radiografia.sessioni (persona_id);

-- Il telefono già associato a un contatto GHL (contatti_ghl) non è legato a un invio dopo che l'invio è riuscito, quindi la cascata
-- non lo tocca: va via con l'ultima radiografia che usa quel contatto (revisione del 14/12/2026, diritto alla cancellazione).
create function radiografia.togli_contatto_ghl()
returns trigger
language plpgsql
set search_path = radiografia, pg_temp
as $$
begin
  delete from contatti_ghl c
    where c.contatto_id in (select i.dati ->> 'contatto' from invii i where i.radiografia_id = old.id and i.dati ? 'contatto')
      and not exists (select 1 from invii j where j.radiografia_id <> old.id and j.dati ->> 'contatto' = c.contatto_id);
  return old;
end $$;
create trigger togli_contatto_ghl before delete on radiografia.radiografie
  for each row execute function radiografia.togli_contatto_ghl();
revoke all on function radiografia.togli_contatto_ghl() from public;
grant execute on function radiografia.togli_contatto_ghl() to radiografia_app;

-- ---------- 4. privacy: 24 mesi dall'ultimo contatto, id dei clic 90 giorni ----------
-- «Ultimo contatto» = il più recente fra nascita, apertura, fine, consenso e prenotazione della radiografia.
-- Torna quante radiografie ha cancellato. Il contatto in GoHighLevel resta: lì vale la conservazione del CRM.
create function radiografia.pulizia_privacy(adesso_ms bigint default (extract(epoch from clock_timestamp()) * 1000)::bigint)
returns integer
language plpgsql
set search_path = radiografia, pg_temp
as $$
declare
  limite_ms constant bigint := adesso_ms - 730::bigint * 86400000; -- 24 mesi, contati 730 giorni
  clic_ms constant bigint := adesso_ms - 90::bigint * 86400000;
  via integer;
begin
  update attribuzioni set fbclid = null, gclid = null
    where arrivata_ms < clic_ms and (fbclid is not null or gclid is not null);

  delete from radiografie r
    where greatest(r.creata_ms, r.aperta_ms, r.finita_ms, r.consenso_ms,
                   (select p.fatta_ms from prenotazioni p where p.radiografia_id = r.id)) < limite_ms;
  get diagnostics via = row_count;

  -- Telefoni già associati a un contatto GHL e fermi da 24 mesi; i lucchetti senza invio li toglie la cascata.
  delete from contatti_ghl where contatto_id is not null and preso_ms < limite_ms;
  return via;
end $$;
revoke all on function radiografia.pulizia_privacy(bigint) from public;
grant execute on function radiografia.pulizia_privacy(bigint) to radiografia_app;

-- Su Supabase: ogni notte alle 03:15 UTC. pg_cron va attivato una volta (Database > Extensions > pg_cron); se non c'è, si salta.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('radiografia-privacy', '15 3 * * *', 'select radiografia.pulizia_privacy()');
  end if;
end $$;

-- ---------- 5. viste per leggere il funnel ----------
-- Giorno di Roma della nascita della radiografia, per campagna. «finite» = arrivate al risultato; «con_contatto» = consenso dato
-- o radiografia nata già legata a un lead (link della Regia, GHL).
create view radiografia.funnel_giorni with (security_invoker = true) as
select
  (to_timestamp(r.creata_ms / 1000.0) at time zone 'Europe/Rome')::date as giorno,
  coalesce(a.utm_source, '(nessuna)') as fonte,
  coalesce(a.utm_campaign, '(nessuna)') as campagna,
  count(*) as nate,
  count(r.aperta_ms) as aperte,
  count(r.finita_ms) as finite,
  count(*) filter (where r.consenso_ms is not null or r.origine <> 'nuova') as con_contatto,
  count(p.radiografia_id) as prenotate
from radiografia.radiografie r
left join radiografia.attribuzioni a on a.radiografia_id = r.id
left join radiografia.prenotazioni p on p.radiografia_id = r.id
group by 1, 2, 3;

-- L'ultima schermata vista da chi non ha finito: dove si perde la gente. Esclude le radiografie aperte da meno di un'ora.
create view radiografia.abbandoni with (security_invoker = true) as
select ultimo.passo, count(*) as fermi_qui
from radiografia.radiografie r
join lateral (
  select s.passo from radiografia.passi s where s.radiografia_id = r.id order by s.visto_ms desc, s.passo desc limit 1
) ultimo on true
where r.finita_ms is null
  and r.creata_ms < (extract(epoch from clock_timestamp()) * 1000)::bigint - 3600000
group by ultimo.passo;

-- ---------- permessi e regole di riga, come per la prima migrazione ----------
revoke all on radiografia.attribuzioni, radiografia.passi, radiografia.funnel_giorni, radiografia.abbandoni from public;
grant select, insert, update, delete on radiografia.attribuzioni, radiografia.passi to radiografia_app;
do $$
declare
  r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on radiografia.attribuzioni, radiografia.passi, radiografia.funnel_giorni, radiografia.abbandoni from %I', r);
      execute format('revoke all on function radiografia.pulizia_privacy(bigint) from %I', r);
      execute format('revoke all on function radiografia.togli_contatto_ghl() from %I', r);
    end if;
  end loop;
end $$;
alter table radiografia.attribuzioni enable row level security;
alter table radiografia.passi enable row level security;
create policy app on radiografia.attribuzioni for all to radiografia_app using (true) with check (true); -- controllo:ok solo il ruolo dell'app, un negozio solo
create policy app on radiografia.passi for all to radiografia_app using (true) with check (true); -- controllo:ok solo il ruolo dell'app, un negozio solo

insert into radiografia.migrazioni (versione) values ('20261211170000');

commit;
