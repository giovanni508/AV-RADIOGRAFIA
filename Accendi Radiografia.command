#!/bin/zsh
# Doppio clic: accende il Postgres del Mac e Radiografia, poi apre la Regia. Poi questa finestra si può chiudere.
# Dall'11/12/2026 il database è Postgres 17 (Homebrew), con i dati in dati/pg, su 127.0.0.1:54791 e senza socket: lo stesso motore di Supabase.
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:$PATH"
PG=/opt/homebrew/opt/postgresql@17/bin
PORTA=4791
PGPORTA=54791
mkdir -p dati && chmod 700 dati
if [ ! -x $PG/postgres ]; then echo "Manca Postgres 17 di Homebrew ($PG)."; exit 1; fi
if [ ! -d dati/pg ]; then
  echo "Prima accensione: preparo il database del Mac in dati/pg…"
  (umask 077; openssl rand -hex 24 > dati/pg-password)
  $PG/initdb -D dati/pg -U postgres --pwfile=dati/pg-password -A scram-sha-256 -E UTF8 --locale=C > dati/postgres-init.log 2>&1 || { echo "initdb non è riuscito: vedi dati/postgres-init.log"; exit 1; }
fi
if ! $PG/pg_isready -q -h 127.0.0.1 -p $PGPORTA; then
  $PG/pg_ctl -D dati/pg -l dati/postgres.log -w -o "-p $PGPORTA -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start > /dev/null || { echo "Postgres non è partito: vedi dati/postgres.log"; exit 1; }
fi
node src/locale.ts prepara || exit 1
if ! curl -s -o /dev/null http://127.0.0.1:$PORTA/regia/entra; then
  if lsof -ti tcp:$PORTA -s tcp:LISTEN > /dev/null; then echo "La porta $PORTA è occupata da un altro programma: chiudilo e riprova."; exit 1; fi
  if node src/gestione.ts elenco | grep -q '^Nessuno ha un codice'; then node src/esempio.ts > /dev/null || exit 1; fi
  nohup node --env-file-if-exists=.env src/avvio.ts > dati/radiografia.log 2>&1 &
  disown
  for i in {1..40}; do curl -s -o /dev/null http://127.0.0.1:$PORTA/regia/entra && break; sleep 0.2; done
fi
if curl -s http://127.0.0.1:$PORTA/regia/entra | grep -q 'Entra nella Regia'; then
  cat dati/codici-di-prova.txt 2>/dev/null
  echo "Radiografia è accesa. Puoi chiudere questa finestra."
  [ -n "$RADIOGRAFIA_SENZA_PAGINA" ] || open http://127.0.0.1:$PORTA/regia
elif lsof -ti tcp:$PORTA -s tcp:LISTEN > /dev/null; then
  echo "La porta $PORTA è occupata da un altro programma: chiudilo e riprova."
else
  echo "Radiografia non è partita. Il motivo è qui sotto:"; tail -5 dati/radiografia.log
fi
