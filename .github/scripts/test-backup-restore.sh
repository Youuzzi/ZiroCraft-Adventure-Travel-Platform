#!/usr/bin/env bash
set -euo pipefail

: "${GITHUB_RUN_ID:?GITHUB_RUN_ID is required}"
RUN_ID="${GITHUB_RUN_ID}_${GITHUB_RUN_ATTEMPT:-1}"
ROLE="nun_restore_owner_${RUN_ID}"
DB_NAME="nun_restore_db_${RUN_ID}"
PASSWORD="$(openssl rand -hex 24)"
ADMIN_URL="postgresql://ci:ci@localhost:5432/postgres"
OWNER_URL="postgresql://${ROLE}:${PASSWORD}@localhost:5432/${DB_NAME}"
CONTROL_URL="postgresql://${ROLE}:${PASSWORD}@localhost:5432/postgres"
BACKUP_ROOT="$RUNNER_TEMP/nun-restore-backup-${RUN_ID}"
MEDIA_ROOT="$RUNNER_TEMP/nun-restore-media-${RUN_ID}"
LATEST_MIGRATION="$(find packages/database/prisma/migrations -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort | tail -n 1)"

cleanup() {
  local original_status=$?
  local cleanup_failed=0
  local databases
  trap - EXIT
  set +e

  databases="$(psql "$ADMIN_URL" -At -v ON_ERROR_STOP=1 -c "SELECT datname FROM pg_database WHERE datdba = (SELECT oid FROM pg_roles WHERE rolname = '$ROLE') ORDER BY datname")"
  if [[ $? -ne 0 ]]; then
    echo "Backup/restore cleanup could not enumerate temporary databases." >&2
    cleanup_failed=1
  else
    while IFS= read -r db; do
      [[ -z "$db" ]] && continue
      psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$db' AND pid <> pg_backend_pid()" >/dev/null
      if [[ $? -ne 0 ]]; then
        echo "Backup/restore cleanup could not terminate connections for database: $db" >&2
        cleanup_failed=1
        continue
      fi
      if ! dropdb --force --if-exists --maintenance-db="$ADMIN_URL" "$db"; then
        echo "Backup/restore cleanup could not drop temporary database: $db" >&2
        cleanup_failed=1
      fi
    done <<< "$databases"

    local remaining
    remaining="$(psql "$ADMIN_URL" -At -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_database WHERE datdba = (SELECT oid FROM pg_roles WHERE rolname = '$ROLE')")"
    if [[ $? -ne 0 || "$remaining" != "0" ]]; then
      echo "Backup/restore cleanup left temporary databases behind: ${remaining:-unknown}" >&2
      cleanup_failed=1
    fi
  fi

  if [[ "$cleanup_failed" -eq 0 ]]; then
    if ! psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "REVOKE pg_signal_backend FROM \"$ROLE\"; DROP ROLE IF EXISTS \"$ROLE\""; then
      echo "Backup/restore cleanup could not remove the temporary database owner role." >&2
      cleanup_failed=1
    fi
  else
    echo "Skipping temporary role removal because owned databases may remain." >&2
  fi

  rm -rf "$BACKUP_ROOT" "$MEDIA_ROOT"
  if [[ "$original_status" -eq 0 && "$cleanup_failed" -ne 0 ]]; then
    exit 1
  fi
  exit "$original_status"
}
trap cleanup EXIT

if [[ ! "$LATEST_MIGRATION" =~ ^[0-9]{14}_[a-z0-9_]{1,100}$ ]]; then
  echo "Latest Prisma migration name is invalid." >&2
  exit 1
fi

psql "$ADMIN_URL" -v ON_ERROR_STOP=1 <<SQL
CREATE ROLE "$ROLE" LOGIN PASSWORD '$PASSWORD' CREATEDB;
GRANT pg_signal_backend TO "$ROLE";
CREATE DATABASE "$DB_NAME" OWNER "$ROLE";
SQL

mkdir -p "$BACKUP_ROOT" "$MEDIA_ROOT"
printf 'snapshot-before-restore' > "$MEDIA_ROOT/fixture.txt"

export DATABASE_URL="$OWNER_URL"
export BACKUP_DATABASE_URL="$CONTROL_URL"
export MEDIA_STORAGE_ROOT="$MEDIA_ROOT"
export BACKUP_STORAGE_ROOT="$BACKUP_ROOT"
export BACKUP_INSTALLATION_ID="ci-restore-test-${RUN_ID}"
export BACKUP_ENCRYPTION_KEY="$(openssl rand -base64 32)"
export BACKUP_SCHEMA_VERSION="$LATEST_MIGRATION"
export BACKUP_RESTORE_ENABLED="true"
export BACKUP_RESTORE_TOPOLOGY_CONFIRMED="true"
export BACKUP_MAINTENANCE_CONFIRMED="true"
export MEDIA_STORAGE_ADAPTER="local"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<SQL
CREATE TABLE public._prisma_migrations (
  id varchar(36) PRIMARY KEY,
  checksum varchar(64) NOT NULL,
  finished_at timestamptz,
  migration_name varchar(255) NOT NULL,
  logs text,
  rolled_back_at timestamptz,
  started_at timestamptz NOT NULL DEFAULT now(),
  applied_steps_count integer NOT NULL DEFAULT 1
);
INSERT INTO public._prisma_migrations (id, checksum, finished_at, migration_name, started_at)
VALUES ('ci-restore-migration', 'ci', now(), '$LATEST_MIGRATION', now());
CREATE TABLE public.sessions (id text PRIMARY KEY, revoked_at timestamptz);
CREATE TABLE public.public_booking_access_grants (id text PRIMARY KEY, revoked_at timestamptz);
CREATE TABLE public.public_private_trip_request_access_grants (id text PRIMARY KEY, revoked_at timestamptz);
CREATE TABLE public.outbox_messages (
  id text PRIMARY KEY,
  status text NOT NULL,
  dead_lettered_at timestamptz,
  last_error text,
  lease_owner text,
  lease_until timestamptz
);
INSERT INTO public.sessions (id) VALUES ('snapshot-session');
INSERT INTO public.public_booking_access_grants (id) VALUES ('snapshot-booking-grant');
INSERT INTO public.public_private_trip_request_access_grants (id) VALUES ('snapshot-private-trip-grant');
INSERT INTO public.outbox_messages (id, status, lease_owner, lease_until)
VALUES ('snapshot-pending-event', 'PENDING', 'old-worker', now() + interval '1 minute');
SQL

BACKUP_OUTPUT="$(node apps/backend/dist/commands/backup-runtime.js create)"
BACKUP_BUNDLE="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).bundlePath)' "$BACKUP_OUTPUT")"
node apps/backend/dist/commands/backup-runtime.js preflight "$BACKUP_BUNDLE"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "INSERT INTO public.outbox_messages (id, status) VALUES ('current-pending-event', 'PENDING')"
printf 'current-state-after-backup' > "$MEDIA_ROOT/fixture.txt"
printf 'current-only-file' > "$MEDIA_ROOT/current-only.txt"

ROLLBACK_JOB="$(node -e 'process.stdout.write(require("node:crypto").randomUUID())')"
node apps/backend/dist/commands/backup-runtime.js restore "$BACKUP_BUNDLE" "$ROLLBACK_JOB"
RESTORE_OUTBOX_COUNT="$(psql "$DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM public.outbox_messages WHERE status = 'DEAD_LETTER' AND last_error = 'RESTORE_RECONCILIATION_REQUIRED'")"
if [[ "$RESTORE_OUTBOX_COUNT" != "1" ]]; then echo "Restore must quarantine exactly one pending Outbox event." >&2; exit 1; fi
if [[ "$(psql "$DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "SELECT revoked_at IS NOT NULL FROM public.sessions WHERE id = 'snapshot-session'")" != "t" ]]; then
  echo "Restore must revoke sessions from the restored snapshot." >&2; exit 1
fi
if [[ "$(cat "$MEDIA_ROOT/fixture.txt")" != "snapshot-before-restore" || -e "$MEDIA_ROOT/current-only.txt" ]]; then
  echo "Restore must replace media with the verified snapshot." >&2; exit 1
fi

node apps/backend/dist/commands/backup-runtime.js recover "$ROLLBACK_JOB"
if [[ "$(psql "$DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM public.outbox_messages WHERE id = 'current-pending-event' AND status = 'PENDING'")" != "1" ]]; then
  echo "Rollback must restore the database state that existed immediately before restore." >&2; exit 1
fi
if [[ "$(cat "$MEDIA_ROOT/fixture.txt")" != "current-state-after-backup" || ! -e "$MEDIA_ROOT/current-only.txt" ]]; then
  echo "Rollback must restore the previous media tree." >&2; exit 1
fi

RELEASE_JOB="$(node -e 'process.stdout.write(require("node:crypto").randomUUID())')"
node apps/backend/dist/commands/backup-runtime.js restore "$BACKUP_BUNDLE" "$RELEASE_JOB"
node apps/backend/dist/commands/backup-runtime.js finalize "$RELEASE_JOB"
if [[ "$(psql "$DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM public.outbox_messages WHERE id = 'snapshot-pending-event' AND status = 'DEAD_LETTER' AND last_error = 'RESTORE_RECONCILIATION_REQUIRED'")" != "1" ]]; then
  echo "Finalized restore must retain Outbox quarantine." >&2; exit 1
fi
if [[ "$(cat "$MEDIA_ROOT/fixture.txt")" != "snapshot-before-restore" || -e "$MEDIA_ROOT/current-only.txt" ]]; then
  echo "Finalized restore must keep the restored media snapshot." >&2; exit 1
fi
