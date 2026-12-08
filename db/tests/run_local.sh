#!/usr/bin/env bash
# Menjalankan tes SQL pada database uji yang dibuat ulang dari migrasi.
# Default: Postgres lokal (postgres/postgres @127.0.0.1:5432, database sft_test).
set -euo pipefail
export DATABASE_URL="${TEST_DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:5432/sft_test}"
psql "$DATABASE_URL" -q -c "drop schema if exists public cascade; create schema public;" >/dev/null 2>&1
node "$(dirname "$0")/../../scripts/migrate.cjs" >/dev/null
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/financial_rules.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap3.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap4.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap6.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap7.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap8.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap9.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap10.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap11.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap12.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap13.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap14.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap15.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap22.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap23.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap24.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap25.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap26.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap27.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap28.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap29.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap31.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap30.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap32.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap33.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap34.sql"
psql "$DATABASE_URL" -q -o /dev/null -f "$(dirname "$0")/tahap35.sql"
