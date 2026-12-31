#!/usr/bin/env bash
set -euo pipefail
umask 077
scratch=$(mktemp -d "$RUNNER_TEMP/recovery-ca.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
if [ -z "${PGPASSWORD:-}" ] || [ ! -s /etc/ssl/certs/ca-certificates.crt ]; then
  echo 'Recovery source binding or trusted CA bundle unavailable.' >&2
  exit 1
fi
if ! env -u PGPASSWORD curl --proto '=https' --tlsv1.2 --fail --silent --show-error \
  'https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt' \
  >"$scratch/provider.crt" 2>"$scratch/private-error"; then
  echo 'Official provider CA unavailable.' >&2; exit 1
fi
fingerprint=$(openssl x509 -in "$scratch/provider.crt" -outform DER 2>"$scratch/private-error" | sha256sum | cut -d' ' -f1)
if [ "$fingerprint" != '807025ad50d4ed219d2c9c7d299c004f824eb00cf7f65afef607d07b72e6cafa' ] || \
  ! openssl verify -CAfile "$scratch/provider.crt" "$scratch/provider.crt" >"$scratch/certificate-check" 2>&1; then
  echo 'Provider CA fingerprint or validity check failed.' >&2; exit 1
fi
cat /etc/ssl/certs/ca-certificates.crt "$scratch/provider.crt" >"$scratch/ca.pem"
chmod 644 "$scratch/ca.pem" # public CA only; private scratch directory remains0700
export RECOVERY_CA_FILE="$scratch/ca.pem"
node ops/recovery/backup-database.mjs
