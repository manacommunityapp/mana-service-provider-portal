#!/bin/sh
set -eu

if ! printf '%s' "${MANA_API_UPSTREAM:-}" | grep -Eq '^https?://([A-Za-z0-9][A-Za-z0-9.-]*|\[[0-9A-Fa-f:]+\])(:[0-9]+)?$'; then
  echo "MANA_API_UPSTREAM must be an HTTP or HTTPS origin without a path." >&2
  exit 1
fi

envsubst '${MANA_API_UPSTREAM}' < /etc/mana/nginx.conf.template > /etc/nginx/conf.d/default.conf
nginx -t
exec nginx -g 'daemon off;'
