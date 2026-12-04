#!/usr/bin/env bash
# 使い方: restore_dumps.sh /dumps/<STAMP>
set -euo pipefail
DIR="${1:?ダンプのフォルダを指定してください}"
export PGHOST="${PGHOST:-db}" PGPORT="${PGPORT:-5432}" PGUSER="${PGUSER:-postgres}"

until pg_isready -q; do echo "waiting for db..."; sleep 1; done

for f in "$DIR"/*.dump; do
  db="$(basename "$f" .dump)"
  echo "== restore ${db}"
  psql -v ON_ERROR_STOP=1 -d postgres -qc \
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='${db}' AND pid<>pg_backend_pid();" >/dev/null
  dropdb --if-exists "$db"
  createdb "$db"
  pg_restore --no-owner --no-privileges -j 4 -d "$db" "$f"
done
echo "== done"
