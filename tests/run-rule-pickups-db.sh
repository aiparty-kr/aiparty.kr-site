#!/bin/sh
# Disposable local-only PostgreSQL cluster. Never contacts Supabase.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
PICKUPS_TMP=$(mktemp -d "${TMPDIR:-/tmp}/aip-rule-pickups-db.XXXXXX")
cleanup() {
  pg_ctl -D "$PICKUPS_TMP/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$PICKUPS_TMP"
}
trap cleanup EXIT HUP INT TERM
initdb -D "$PICKUPS_TMP/data" -A trust --no-locale -E UTF8 >/dev/null
pg_ctl -D "$PICKUPS_TMP/data" -l "$PICKUPS_TMP/postgres.log" -o "-k $PICKUPS_TMP -c listen_addresses=''" -w start >/dev/null
psql -X -v ON_ERROR_STOP=1 -h "$PICKUPS_TMP" -d postgres -f "$ROOT/tests/rule-pickups.sql"
