#!/bin/zsh
# Doppio clic: accende Radiografia sul Mac e apre la prima pagina. Poi questa finestra si può chiudere.
# Dal 20/12/2026 non c'è nessun database: si accende solo l'app (node src/avvio.ts), con le variabili di .env se ci sono.
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:$PATH"
PORTA=4791
if lsof -ti tcp:$PORTA -s tcp:LISTEN > /dev/null; then
  echo "La porta $PORTA è occupata (forse Radiografia è già accesa): http://127.0.0.1:$PORTA/"
  [ -n "$RADIOGRAFIA_SENZA_PAGINA" ] || open http://127.0.0.1:$PORTA/
  exit 0
fi
mkdir -p dati
nohup node --env-file-if-exists=.env src/avvio.ts > dati/radiografia.log 2>&1 &
disown
for i in {1..40}; do curl -s -o /dev/null http://127.0.0.1:$PORTA/ && break; sleep 0.2; done
if curl -s -o /dev/null http://127.0.0.1:$PORTA/; then
  cat dati/radiografia.log
  echo "Radiografia è accesa. Puoi chiudere questa finestra."
  [ -n "$RADIOGRAFIA_SENZA_PAGINA" ] || open http://127.0.0.1:$PORTA/
else
  echo "Radiografia non è partita. Il motivo è qui sotto:"; tail -5 dati/radiografia.log
fi
