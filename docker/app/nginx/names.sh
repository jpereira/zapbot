#!/bin/bash
#
# names.sh — a server of nginx for each certificate of its own (<name>.crt + <name>.key): that name answers with it
# (SNI), the rest with the self-signed one. From /app/host-certs (the host's, every instance: scripts/tailscale-cert.sh)
# and cache/nginx/certs (this instance's own, besides zapbot's); a name in both: the host's. Run by nginx.sh on each
# boot and by scripts/tailscale-cert.sh after a new certificate: with "reload", nginx reads it again.

set -u
CERTS=/app/cache/nginx/certs
HOST_CERTS=/app/host-certs
PORT=${ZAPBOT_WEB_TLS_PORT:-${ZAPBOT_WEB_PORT:-3200}}
OUT=/etc/nginx/zapbot-names.conf

: > "$OUT.new"
seen=" "
for crt in "$HOST_CERTS"/*.crt "$CERTS"/*.crt; do
    [ -e "$crt" ] || continue
    dir=$(dirname "$crt")
    name=$(basename "$crt" .crt)
    [ "$name" = zapbot ] && continue
    [ -s "$dir/$name.key" ] || continue
    echo "$name" | grep -Eq '^[A-Za-z0-9.-]+$' || continue
    case "$seen" in *" $name "*) continue ;; esac
    seen="$seen$name "
    cat >> "$OUT.new" <<EOF
server {
    listen $PORT ssl;
    http2 on;
    server_name $name;
    ssl_certificate $dir/$name.crt;
    ssl_certificate_key $dir/$name.key;
    include /etc/nginx/zapbot-proxy.conf;
}
EOF
    echo "🔐 web-tls: $name with its own certificate ($dir)"
done
[ -f "$OUT" ] && cp "$OUT" "$OUT.old"
mv "$OUT.new" "$OUT"

if [ "${1:-}" = reload ]; then
    # a broken certificate must not stay: the previous names come back, so the next boot of nginx still starts
    if nginx -t -q; then
        nginx -s reload && echo "🔄 web-tls: nginx reloaded"
    else
        [ -f "$OUT.old" ] && mv "$OUT.old" "$OUT"
        echo "⚠️ web-tls: nginx refused the new certificates; kept the previous ones" >&2
        exit 1
    fi
fi
