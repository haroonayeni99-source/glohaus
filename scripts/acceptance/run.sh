#!/usr/bin/env bash
# Run from the repository after a standalone Next build. Requires PostgreSQL 16
# binaries, OpenSSL and Playwright Chromium. All accounts and receipts are fictional.
set -euo pipefail
test -z "${VERCEL:-}"
test -f .next/standalone/server.js
work=$(mktemp -d)
trap 'pg_ctl -D "$work/data" -m fast stop >/dev/null 2>&1 || true; rm -rf -- "$work"' EXIT
umask 077
export GLOHAUS_FIXTURE_PASSWORD=$(openssl rand -hex 24)
echo "$GLOHAUS_FIXTURE_PASSWORD" > "$work/pass"
initdb -U postgres --pwfile="$work/pass" -A scram-sha-256 -D "$work/data" --no-locale -E UTF8 >/dev/null
openssl req -new -x509 -days 1 -nodes -subj '/CN=localhost' -addext 'subjectAltName=IP:127.0.0.1,DNS:localhost' -keyout "$work/data/server.key" -out "$work/data/server.crt" 2>/dev/null
chmod 600 "$work/data/server.key"
pg_ctl -D "$work/data" -l "$work/log" -o "-c unix_socket_directories= -p 5433 -h 127.0.0.1 -c ssl=on" -w start

export NODE_EXTRA_CA_CERTS="$work/data/server.crt"
node -e 'let c=new (require("pg").Client)({host:"127.0.0.1",port:5433,user:"postgres",password:process.env.GLOHAUS_FIXTURE_PASSWORD,ssl:{rejectUnauthorized:true},database:"postgres"});c.connect().then(()=>c.query("CREATE DATABASE glohaus_seller_validation")).then(()=>c.end())'
mkdir -p .next/standalone/.next/static
cp -r .next/static/. .next/standalone/.next/static/
node scripts/acceptance/release.mjs
