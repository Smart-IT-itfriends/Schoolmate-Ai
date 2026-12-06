#!/bin/sh
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is not set" >&2
  exit 1
fi

backup_dir="${BACKUP_DIR:-backups}"
mkdir -p "$backup_dir"
stamp=$(date +%Y%m%d-%H%M%S)
outfile="${backup_dir}/schoolmate-${stamp}.dump"

pg_dump "$DATABASE_URL" --format=custom --file="$outfile"
echo "$outfile"
