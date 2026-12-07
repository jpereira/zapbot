#!/bin/bash
#
# nginx.sh — HTTPS in front of the web interface (sourced by entrypoint.sh, as root, before gosu).
#
# ZAPBOT_WEB_TLS (on by default; false turns it off): nginx answers on 0.0.0.0:$ZAPBOT_WEB_PORT (3200) with TLS
# and passes to Node, moved to 127.0.0.1:$ZAPBOT_WEB_BACKEND_PORT (3000), out of reach from outside. The certificate
# is self-signed (the browser warns once; for a valid one, put cert and key in cache/nginx/certs; a name with a
# certificate of its own, such as Tailscale's by scripts/tailscale-cert.sh: <name>.crt + .key, names.sh). The logs go to
# cache/nginx/logs (info, error, access), rotated by cron (docker/app/cron/crontab).
#
# If nginx cannot start, it only warns: the web stays as before, plain HTTP on 0.0.0.0.

set -u

case "$(echo "${ZAPBOT_WEB_TLS:-true}" | tr '[:upper:]' '[:lower:]')" in
    0|false|no|off)
        echo "🌐 web-tls: off (ZAPBOT_WEB_TLS): the web answers plain HTTP"
        return 0 2>/dev/null || exit 0
        ;;
esac

if ! command -v nginx >/dev/null 2>&1; then
    echo "⚠️  web-tls: nginx missing from the image; the web answers plain HTTP" >&2
    return 0 2>/dev/null || exit 0
fi

NGINX_DIR=/app/cache/nginx
CERTS=$NGINX_DIR/certs
PUBLIC_PORT=${ZAPBOT_WEB_PORT:-3200}
BACKEND_PORT=${ZAPBOT_WEB_BACKEND_PORT:-3000}
mkdir -p "$NGINX_DIR/logs" "$CERTS"

# The certificate: kept in the volume (the same across deploys); made once, with the host of ZAPBOT_WEB_URL
if [ ! -s "$CERTS/zapbot.crt" ] || [ ! -s "$CERTS/zapbot.key" ]; then
    host=$(echo "${ZAPBOT_WEB_URL:-}" | sed -E 's#^[a-zA-Z]+://##; s#[:/].*$##')
    san="DNS:localhost,IP:127.0.0.1"
    if echo "$host" | grep -Eq '^[0-9]+(\.[0-9]+){3}$'; then san="$san,IP:$host"; elif [ -n "$host" ]; then san="$san,DNS:$host"; fi
    openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=${host:-ZapBot}/O=ZapBot/OU=ZapBot web" \
        -addext "subjectAltName=$san" -keyout "$CERTS/zapbot.key" -out "$CERTS/zapbot.crt" 2>/dev/null \
        && echo "🔐 web-tls: self-signed certificate made ($san)"
    chmod 600 "$CERTS/zapbot.key" 2>/dev/null
fi

# The version of /version, for the Server header ("1.0.29 (git+b1fd80c/v1.0.29)"); quotes and | out of it
VERSION=$(cd /app && node -e "process.stdout.write(require('./src/version').versionWithCommit())" 2>/dev/null | tr -d '"|\\')
sed -e "s/@PORT@/$PUBLIC_PORT/g" -e "s/@BACKEND@/$BACKEND_PORT/g" -e "s|@VERSION@|${VERSION:-unknown}|g" \
    /app/docker/app/nginx/nginx.conf.template > /etc/nginx/nginx.conf
sed -e "s/@BACKEND@/$BACKEND_PORT/g" /app/docker/app/nginx/proxy.conf.template > /etc/nginx/zapbot-proxy.conf
ZAPBOT_WEB_TLS_PORT=$PUBLIC_PORT bash /app/docker/app/nginx/names.sh
# a broken certificate of its own: without them (the self-signed one answers), rather than no HTTPS at all
if ! nginx -t -q 2>/dev/null; then
    echo "⚠️  web-tls: a certificate of its own was refused; only the self-signed one" >&2
    : > /etc/nginx/zapbot-names.conf
fi

if ! nginx -t -q || ! nginx; then
    echo "⚠️  web-tls: nginx did not start; the web answers plain HTTP" >&2
    return 0 2>/dev/null || exit 0
fi
cron

# Node behind nginx: only on the loopback, trusting it for the client address and the https of the cookie
export ZAPBOT_WEB_HOST=127.0.0.1
export ZAPBOT_WEB_PORT=$BACKEND_PORT
export ZAPBOT_WEB_TLS_PORT=$PUBLIC_PORT
export ZAPBOT_WEB_TRUST_PROXY=true
export ZAPBOT_WEB_TRUSTED_PROXIES="127.0.0.1${ZAPBOT_WEB_TRUSTED_PROXIES:+,$ZAPBOT_WEB_TRUSTED_PROXIES}"
echo "🔒 web-tls: nginx on https://0.0.0.0:$PUBLIC_PORT → http://127.0.0.1:$BACKEND_PORT"
