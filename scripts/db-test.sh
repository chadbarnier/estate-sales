#!/usr/bin/env bash
# Runs every migration from scratch, then the seed, then the SQL tests.
#
#   DATABASE_URL=postgres://... scripts/db-test.sh          # Supabase DB (auth schema already exists)
#   DATABASE_URL=postgres://... scripts/db-test.sh --stub   # plain Postgres + PostGIS: creates a scratch DB with an auth stub
#
# With --stub the target database named in DATABASE_URL is dropped and recreated.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${DATABASE_URL:?set DATABASE_URL}"
PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -X)

if [[ "${1:-}" == "--stub" ]]; then
  db_name="${DATABASE_URL##*/}"; db_name="${db_name%%\?*}"
  admin_url="${DATABASE_URL%/*}/postgres"
  psql "$admin_url" -q -X -v ON_ERROR_STOP=1 -c "drop database if exists \"$db_name\" with (force)" -c "create database \"$db_name\""
  "${PSQL[@]}" -f supabase/tests/_auth_stub.sql
  for f in supabase/migrations/*.sql; do
    echo "migrate: $f"
    "${PSQL[@]}" -f "$f"
  done
  "${PSQL[@]}" -f supabase/seed.sql
fi

for f in supabase/tests/[0-9]*.sql; do
  echo "test: $f"
  "${PSQL[@]}" -f "$f"
done
echo "test: supabase/tests/concurrency.sh"
supabase/tests/concurrency.sh
echo "All database tests passed."
