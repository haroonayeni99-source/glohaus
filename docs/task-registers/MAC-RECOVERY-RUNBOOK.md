> Superseded: the Owner withdrew all local setup and execution on 27 December 2026. This file is retained as historical source only. Do not ask the Owner to run it. See HOSTED-RECOVERY-INVESTIGATION.md.

# One consolidated Mac recovery procedure

This is the Owner's unavoidable local authentication step. Do not reset the database password again. No hosted upgrade or new subscription is required by this procedure. It installs open-source tools locally when missing. Existing service quotas and network charges still apply.

## Run once on the trusted Mac

1. Check **System Settings → Privacy & Security → FileVault** is on. If it is off, enable it and let macOS complete the required setup first. Do not place backups in Desktop/Documents if those sync to iCloud.
2. Open **Terminal**. Paste this whole block. The dedicated directory refuses to overwrite an existing checkout. A previous failed download can be inspected and removed manually rather than silently overwritten.

```bash
umask 077
mkdir -p "$HOME/GLOHAUS-recovery-tools"
cd "$HOME/GLOHAUS-recovery-tools"
curl --proto '=https' --tlsv1.2 -fL 'https://raw.githubusercontent.com/haroonayeni99-source/glohaus/feat/simplified-owner-applications/scripts/recovery-macos.sh' -o recovery-macos.sh
/bin/bash recovery-macos.sh
```

The script detects Homebrew, PostgreSQL 17 clients, age, Supabase CLI and a container runtime. Missing packages are installed from official Homebrew sources. It uses Colima plus the Docker CLI if no container engine is running; it does not buy Docker Desktop, OrbStack or hosted compute. Homebrew/macOS installation may need your Mac login password locally. If installation is denied, stop and retain the non-secret error; do not disable security controls.

When the script displays its hidden database-password prompt, paste the password from your password manager into **Terminal only**. Terminal will show no characters. The script does not put the password in command arguments, files or shell history. It uses host-verified TLS and stops on connection/certificate errors; do not change verification to `require`, `prefer` or disable it.

It streams a consistent PostgreSQL custom archive and supplemental role/schema/data captures directly into age encryption. It creates a private recovery key on the FileVault-protected Mac. Copy that key into your password manager and retain it separately before moving the encrypted archives off the Mac. Do not send any of these contents through chat, GitHub or ordinary build artifacts. Roles are exported without password verifiers; preserve required application/payment credentials in their existing secure stores.

**A created archive is not yet a verified full recovery.** The helper verifies archive parsing only. It does not apply migrations or restore anything and must not be reported as an accepted restore.

## Capture the remaining recovery scope in the same window

- In the existing Supabase project preserve Auth provider settings, redirect URLs, required secret references, extensions, scheduled jobs, function sources, Realtime configuration and integration settings privately. Record what was captured and which secure store holds each required credential. If Vault or pgsodium-encrypted data is present, preserve the project encryption root key using the provider-supported private route; database dumps do not contain that key. Never print it or place it in this repository.
- In **Vercel → haroon-glohaus → glohaus1 → Storage**, preserve the existing Blob objects privately, together with paths, lengths, checksums and the production database references. Database SQL captures contain references and metadata, not object bytes. A dashboard listing or screenshot is not a media backup. Use the existing authorised store tooling; stop if no private byte-export route is available instead of publishing objects or purchasing a service.
- Record capture times and reconcile any writes between database, configuration and media captures. Retain any older verified recovery point until this candidate is accepted.

## Isolated restoration — one fresh local destination only

Do not restore into production or the existing hosted QA database. Initialise a fresh local Supabase recovery stack using the installed CLI/container engine, following the provider recovery guide below. Keep it bound to loopback. Keep application workers, outgoing mail, live payment keys, provider callbacks and scheduled jobs disabled. **Do not replay captured `cron.job` or outbound request queues into a running network-enabled service.** Review those entries offline and keep them disabled during recovery.

The native exports above preserve full database contents, while managed Supabase roles/extensions already exist in a local stack. They are not a promise that unedited native SQL can be replayed over those managed objects. Review managed roles and dependencies and use the provider-supported schema/data restore scope. If an error occurs, stop and correct it in a fresh disposable destination. Do not ignore restore errors, drop security constraints or replace the native exports with an incomplete application-only copy.

Use a directory outside the capture archive for the fresh local stack, run `supabase init` there and start the local services with a private local configuration. Preserve the source archives unchanged. Decrypt only into the FileVault-protected private workspace or directly into the local restore process. Record the exact reviewed restore commands and target identity. Use `ON_ERROR_STOP=1` and transactional restore where supported. Do not put production credentials into the local application configuration.

Run the repository's `scripts/recovery-inventory.sql` read-only against the source and restored copy before new migrations; compare grants, policies, routines and critical table counts. Also verify Auth recovery, actual records, constraints, sequences, extensions, migration history, configuration and representative restored media bytes. The compact inventory alone is insufficient. Verify least-privilege access, cross-account denial and actual application login with isolated accounts. Rehearse the precise new migration set and recovery/rollback there.

Only mark the production recovery requirement accepted after the genuine isolated restore, scope reconciliation and application/security checks pass. Supply only a redacted report with tool versions, capture/restore timestamps, counts, checksum results and pass/fail evidence; keep archive contents and key references private. The agent must inspect that evidence before applying production migrations.

## Scope and verified limits

The current helper is database capture automation and environment setup. Configuration/media export and a provider-aware full restore are described here but are **not automated or verified**. If these cannot be completed through the existing private tools, that remains a real release blocker; do not substitute the synthetic `rehearse-recovery.mjs` result.

Official references checked 27 December 2026:

- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/docs/guides/local-development/cli/getting-started
- https://www.postgresql.org/docs/17/libpq-ssl.html
- https://github.com/abiosoft/colima
