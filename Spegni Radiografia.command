#!/bin/zsh
# Spegne Radiografia (sul Mac non c'è altro da spegnere: nessun database).
cd "${0:A:h}" || exit 1
P=$(lsof -ti tcp:4791 -s tcp:LISTEN)
if [ -n "$P" ] && ps -o command= -p "$P" | grep -q "src/avvio.ts"; then kill "$P" && echo "Radiografia è spenta."; else echo "Radiografia era già spenta."; fi
