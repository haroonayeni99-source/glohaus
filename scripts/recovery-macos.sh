#!/bin/bash
# Owner-operated capture only. No production writes, restore or release approval.
set -euo pipefail
set +x
umask 077
if [ "$(uname -s)" != Darwin ]; then echo 'Run this only on the trusted Mac.' >&2; exit 1; fi
if ! /usr/bin/fdesetup status | /usr/bin/grep -q 'FileVault is On'; then
 echo 'Enable FileVault in System Settings > Privacy & Security > FileVault, then rerun. No capture started.' >&2; exit 1
fi
if ! command -v brew >/dev/null 2>&1; then
 if [ -x /opt/homebrew/bin/brew ]; then eval "$(/opt/homebrew/bin/brew shellenv)";
 elif [ -x /usr/local/bin/brew ]; then eval "$(/usr/local/bin/brew shellenv)";
 else
  echo 'Installing Homebrew from its official installer. macOS may require your local login password.'
  installer=$(mktemp)
  trap 'rm -f "$installer"' EXIT
  curl --proto '=https' --tlsv1.2 -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh -o "$installer"
  /bin/bash "$installer"
  rm -f "$installer"
  trap - EXIT
  if [ -x /opt/homebrew/bin/brew ]; then eval "$(/opt/homebrew/bin/brew shellenv)"; else eval "$(/usr/local/bin/brew shellenv)"; fi
 fi
fi
brew list --versions postgresql@17 >/dev/null 2>&1 || brew install postgresql@17
command -v age >/dev/null 2>&1 || brew install age
command -v supabase >/dev/null 2>&1 || brew install supabase/tap/supabase
command -v docker >/dev/null 2>&1 || brew install docker
if ! docker info >/dev/null 2>&1; then
 command -v colima >/dev/null 2>&1 || brew install colima
 colima start --runtime docker --cpu 2 --memory 4
fi
export PATH="$(brew --prefix postgresql@17)/bin:$PATH"
export PGHOST=aws-0-eu-west-2.pooler.supabase.com PGPORT=5432
export PGUSER=postgres.tyycrmmczsgnowditnii PGDATABASE=postgres
export PGSSLMODE=verify-full PGSSLROOTCERT=system PGCONNECT_TIMEOUT=20
unset PGSERVICE PGSERVICEFILE PGPASSFILE PGOPTIONS PGAPPNAME
export PGAPPNAME=glohaus-owner-recovery
# A hidden terminal prompt, never a connection-string argument or shell history.
printf 'Paste the saved production database password here (hidden): ' >/dev/tty
IFS= read -r -s PGPASSWORD </dev/tty
printf '\n' >/dev/tty
export PGPASSWORD
trap 'unset PGPASSWORD' EXIT
psql -X -w -v ON_ERROR_STOP=1 -Atqc 'BEGIN READ ONLY; SELECT 1; ROLLBACK' >/dev/null
root="$HOME/GLOHAUS-private-recovery"
if [ -L "$root" ]; then echo 'Recovery root must not be a symlink.' >&2; exit 1; fi
mkdir -p "$root"; chmod 700 "$root"
archive=$(mktemp -d "$root/capture-XXXXXXXX")
key=$(mktemp "$root/restore-key-XXXXXXXX")
# age-keygen requires a new filename; the created 0600 file is private.
age-keygen > "$key" 2>/dev/null
recipient=$(age-keygen -y "$key")
# pg_dump provides its own consistent database snapshot. Roles/config/media have
# separate capture times and still need reconciliation before the release gate.
pg_dump -w --format=custom | age -r "$recipient" -o "$archive/database.dump.age"
pg_dumpall -w --roles-only --no-role-passwords | age -r "$recipient" -o "$archive/roles.sql.age"
pg_dump -w --schema-only | age -r "$recipient" -o "$archive/schema.sql.age"
pg_dump -w --data-only --format=plain | age -r "$recipient" -o "$archive/data.sql.age"
psql -X -w -v ON_ERROR_STOP=1 -Atqc "BEGIN READ ONLY; SELECT json_build_object('serverVersion',current_setting('server_version'),'capturedAt',now(),'applicationTables',(SELECT count(*) FROM information_schema.tables WHERE table_schema='beauty' AND table_type='BASE TABLE')); ROLLBACK;" | age -r "$recipient" -o "$archive/source-summary.txt.age"
unset PGPASSWORD
age -d -i "$key" "$archive/database.dump.age" | pg_restore --list >/dev/null
(cd "$archive" && shasum -a 256 *.age > encrypted-files.sha256)
printf 'Encrypted database capture created in: %s\nPrivate recovery key: %s\n' "$archive" "$key"
echo 'Database archive structure checked. A full isolated restore, configuration capture and media verification are STILL REQUIRED. Production migration gate remains CLOSED.'
echo 'Keep all files private. Save the recovery key separately in your password manager. Never send archives, keys or passwords to chat.'
