#!/bin/zsh
# Spegne Radiografia e il Postgres del Mac. I dati restano in dati/pg.
cd "${0:A:h}" || exit 1
P=$(lsof -ti tcp:4791 -s tcp:LISTEN)
if [ -n "$P" ] && ps -o command= -p "$P" | grep -q "src/avvio.ts"; then kill "$P" && echo "Radiografia è spenta."; else echo "Radiografia era già spenta."; fi
if [ -f dati/pg/postmaster.pid ]; then /opt/homebrew/opt/postgresql@17/bin/pg_ctl -D dati/pg -m fast stop > /dev/null && echo "Il database del Mac è spento."; fi
