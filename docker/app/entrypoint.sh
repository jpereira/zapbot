#!/bin/bash
export UID=$(id -u)
export GID=$(id -g)

echo "Starting with UID=$UID e GID=$GID"

# cleanup
rm -vf \
  .wwebjs_auth/**/SingletonLock \
  .wwebjs_auth/**/SingletonSocket \
  .wwebjs_auth/**/SingletonCookie

mkdir -vp $PWD/.wwebjs_auth
mkdir -vp $PWD/cache
mkdir -vp $PWD/models

chown -R node:node $PWD/.wwebjs_auth || true
chown -R node:node $PWD/cache || true
chown node:node $PWD/models || true

# Egress firewall (runs as root, before gosu): blocks access to the network
# internal. No-op if ZAPBOT_EGRESS_FIREWALL != 1. Closes yt-dlp's SSRF (/get).
. /app/docker/app/egress-firewall.sh || true

# HTTPS in front of the web (runs as root, before gosu): nginx on 3200, Node on 127.0.0.1. Off with
# ZAPBOT_WEB_TLS=false; if nginx fails, the web stays plain HTTP.
. /app/docker/app/nginx/nginx.sh || true

# busyloop
echo "Starting as node:"
echo "CMD: $@"
exec gosu node "$@"
