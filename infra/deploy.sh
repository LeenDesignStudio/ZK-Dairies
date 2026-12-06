#!/bin/sh
set -eu
stack=${1:-}
if [ "$stack" != "staging" ] && [ "$stack" != "production" ]; then
  echo "Usage: infra/deploy.sh staging|production" >&2
  exit 1
fi
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
env_file="$root/infra/env/${stack}.env"
if [ ! -f "$env_file" ]; then
  echo "Missing $env_file. Copy infra/env/${stack}.env.example and replace the placeholders." >&2
  exit 1
fi
node "$root/infra/scripts/deploy-check.mjs" "$env_file"
cert="$root/infra/certs/fullchain.pem"
key="$root/infra/certs/privkey.pem"
if [ ! -f "$cert" ] || [ ! -f "$key" ]; then
  if [ "$stack" = "production" ]; then
    echo "Put the TLS certificate at infra/certs/fullchain.pem and the key at infra/certs/privkey.pem." >&2
    exit 1
  fi
  mkdir -p "$root/infra/certs"
  openssl req -x509 -newkey rsa:2048 -nodes -keyout "$key" -out "$cert" -days 30 -subj "/CN=staging.local"
  echo "Wrote a 30-day staging certificate. Replace it before a public demo."
fi
docker compose -p "zk-${stack}" -f "$root/infra/compose.yml" --env-file "$env_file" up -d --build
if grep -E '^SEED=true$' "$env_file" >/dev/null; then
  docker compose -p "zk-${stack}" -f "$root/infra/compose.yml" --env-file "$env_file" exec -T api pnpm --filter @zk/db migrate
  docker compose -p "zk-${stack}" -f "$root/infra/compose.yml" --env-file "$env_file" exec -T api pnpm --filter @zk/db seed
fi
