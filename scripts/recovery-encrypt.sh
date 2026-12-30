#!/usr/bin/env bash
# Encrypt only to the separately confirmed Owner recovery fingerprint.
# Never treats encryption success as database recovery verification.
set -euo pipefail
umask 077
if [ "$#" -ne 4 ]; then
  echo 'Expected archive, output, public-key file and confirmed fingerprint.' >&2
  exit 2
fi
archive=$1
output=$2
public_key=$3
fingerprint=$4
if [[ ! "$fingerprint" =~ ^[A-F0-9]{40}$ ]] || [ ! -f "$archive" ] || [ ! -f "$public_key" ] || [ -e "$output" ]; then
  echo 'Invalid encryption inputs or output already exists.' >&2
  exit 2
fi
home=$(mktemp -d)
success=false
cleanup() {
  rm -rf "$home"
  if [ "$success" != true ]; then rm -f "$output"; fi
}
trap cleanup EXIT
if ! gpg --batch --no-tty --homedir "$home" --import "$public_key" >"$home/import.log" 2>&1; then
  echo 'Recovery public key could not be imported.' >&2
  exit 1
fi
actual=$(gpg --batch --homedir "$home" --with-colons --list-keys 2>"$home/list.log" | awk -F: '$1=="pub"{primary=1} $1=="fpr" && primary {print $10; primary=0}')
if [ "$actual" != "$fingerprint" ]; then
  echo 'Recovery recipient does not match the confirmed Owner fingerprint.' >&2
  exit 1
fi
if ! gpg --batch --no-tty --homedir "$home" --trust-model always \
  --cipher-algo AES256 --compress-algo none --no-encrypt-to \
  --recipient "$fingerprint" --output "$output" --encrypt -- "$archive" >"$home/encrypt.log" 2>&1; then
  echo 'Archive encryption failed; no archive may be uploaded.' >&2
  exit 1
fi
chmod 600 "$output"
success=true
echo 'Encrypted archive created. Restore acceptance remains separate.'
