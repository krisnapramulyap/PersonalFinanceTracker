#!/usr/bin/env bash
# Menjalankan tes SQL terhadap database Supabase lokal (supabase start).
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
psql "$DB_URL" -q -o /dev/null -f "$(dirname "$0")/financial_rules.sql"
