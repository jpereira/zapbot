#!/usr/bin/env bash
#
# Checks that the bot came up after a deploy: the container is running, loaded the commands
# ("Loaded N callers") and, if there is time, connected to WhatsApp ("ready!").
#
# Usage: scripts/smoke.sh "<docker --context X>" <service> [seconds]
# failure (1): the container stopped, or the commands did not load in time
# warns (0): WhatsApp is waiting for the QR Code (it stops waiting then), did not connect in time, or [*] lines in the log
#
set -u

DOCKER=${1:?uso: smoke.sh "<docker --context X>" <serviço> [segundos]}
SERVICE=${2:?falta o serviço}
PRAZO=${3:-120}

inicio=$(date +%s)
carregou=0
conectou=0
pedeqr=0
echo "smoke: esperando o bot subir (até ${PRAZO}s)..." >&2

while :; do
    # shellcheck disable=SC2086
    rodando=$($DOCKER inspect -f '{{.State.Running}}' "$SERVICE" 2>/dev/null)
    if [ "$rodando" != "true" ]; then
        echo "smoke: FALHOU, o container $SERVICE não está rodando" >&2
        $DOCKER logs --tail 20 "$SERVICE" 2>&1 | sed 's/^/  /' >&2
        exit 1
    fi

    # shellcheck disable=SC2086
    log=$($DOCKER logs --tail 400 "$SERVICE" 2>&1)
    echo "$log" | grep -Eq 'Loaded [0-9]+ callers' && carregou=1
    echo "$log" | grep -Eq 'ZapBot .* ready!' && conectou=1
    # WhatsApp waiting for the QR Code: "ready!" only comes after someone reads it, waiting is pointless
    # "QR Code received at" (terminal), "QR Code #N received at" (email) or "QR Code #N: waiting for" (every code,
    # also with the QR emails paused or between reminders)
    echo "$log" | grep -Eq 'QR Code (#[0-9]+ )?received|QR Code #[0-9]+: waiting for' && pedeqr=1

    [ "$conectou" = 1 ] && break
    [ "$carregou" = 1 ] && [ "$pedeqr" = 1 ] && break
    passou=$(($(date +%s) - inicio))
    [ "$passou" -ge "$PRAZO" ] && break
    # progress every ~10 s, so a slow start does not look stuck
    if [ $((passou / 10)) -gt "${avisou:-0}" ]; then
        avisou=$((passou / 10))
        if [ "$carregou" = 1 ]; then etapa="comandos ok, esperando o WhatsApp conectar"; else etapa="esperando os comandos carregarem"; fi
        echo "smoke: ${passou}s, $etapa..." >&2
    fi
    sleep 2
done

if [ "$carregou" != 1 ]; then
    echo "smoke: FALHOU, os comandos não carregaram em ${PRAZO}s" >&2
    echo "$log" | tail -20 | sed 's/^/  /' >&2
    exit 1
fi

n=$(echo "$log" | grep -Eo 'Loaded [0-9]+ callers' | tail -1 | grep -Eo '[0-9]+')
echo "smoke: ok, $n comandos carregados"

if [ "$pedeqr" = 1 ] && [ "$conectou" != 1 ]; then
    echo "smoke: aviso, o WhatsApp está esperando o QR Code (no log, ou na Saúde da web)" >&2
elif [ "$conectou" != 1 ]; then
    echo "smoke: aviso, não vi o WhatsApp conectar em ${PRAZO}s (esperando o QR code?)" >&2
fi

erros=$(echo "$log" | grep -c '\[\*\]')
if [ "$erros" -gt 0 ]; then
    echo "smoke: aviso, $erros linha(s) [*] no log:" >&2
    echo "$log" | grep '\[\*\]' | tail -5 | cut -c1-200 | sed 's/^/  /' >&2
fi
exit 0
