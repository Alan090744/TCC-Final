#!/usr/bin/env sh
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
BACKUP_DIR="$ROOT/backups"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/cps-academy-$STAMP.sql"

mkdir -p "$BACKUP_DIR"
cd "$ROOT"

docker compose exec -T mysql sh -c 'mysqldump --single-transaction --quick --routines --events -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' > "$BACKUP_FILE"

echo "Backup criado em $BACKUP_FILE"
