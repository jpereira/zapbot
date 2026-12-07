#!/bin/bash
#
# tailscale-cert.sh — on the host (root): the certificate of Tailscale (Let's Encrypt, valid on every device of the
# tailnet, no warning) for the name of this machine (homelab.<tailnet>.ts.net), in /var/lib/zapbot-tailscale-cert.
# docker/docker-compose.yml mounts that folder in every instance of the bot (/app/host-certs), and its nginx answers
# that name with it (docker/app/nginx/names.sh), on its own port: a new instance (config/zapbot-x.env) has it from
# its first boot, with nothing to run. tailscale cert only asks a new one when the kept one is near its end (90
# days), so it runs every week from cron; a new one: the nginx of every running instance reloaded.
#
#   install -m 755 scripts/tailscale-cert.sh /usr/local/sbin/zapbot-tailscale-cert.sh
#   echo '17 5 * * 1 root /usr/local/sbin/zapbot-tailscale-cert.sh >> /var/log/zapbot-tailscale-cert.log 2>&1' \
#       > /etc/cron.d/zapbot-tailscale-cert
#
# It needs MagicDNS and HTTPS certificates on in the Tailscale admin (DNS page).

set -eu
NAME=${1:-$(tailscale status --json | jq -r '.Self.DNSName' | sed 's/\.$//')}
[ -n "$NAME" ] && [ "$NAME" != null ] || { echo "no Tailscale name (MagicDNS off?)" >&2; exit 1; }
DIR=${ZAPBOT_HOST_CERTS:-/var/lib/zapbot-tailscale-cert}
mkdir -p "$DIR"
chmod 755 "$DIR"

before=$(sha256sum "$DIR/$NAME.crt" 2>/dev/null || true)
tailscale cert --cert-file "$DIR/$NAME.crt.new" --key-file "$DIR/$NAME.key.new" "$NAME"
chmod 644 "$DIR/$NAME.crt.new"
chmod 600 "$DIR/$NAME.key.new"
mv "$DIR/$NAME.crt.new" "$DIR/$NAME.crt"
mv "$DIR/$NAME.key.new" "$DIR/$NAME.key"
after=$(sha256sum "$DIR/$NAME.crt")
echo "$(date '+%F %T') $NAME: $(openssl x509 -noout -enddate -in "$DIR/$NAME.crt")"

# a new certificate, or asked by hand with --reload: every running instance that reads it reads it again
if [ "$before" != "$after" ] || [ "${2:-}" = --reload ]; then
    for instance in $(docker ps --format '{{.Names}}' | grep -E '^zapbot([A-Za-z0-9_.-]*)?$'); do
        docker exec "$instance" test -f /app/docker/app/nginx/names.sh 2>/dev/null || continue
        echo "  $instance: $(docker exec "$instance" bash /app/docker/app/nginx/names.sh reload 2>&1 | tail -1)"
    done
fi
