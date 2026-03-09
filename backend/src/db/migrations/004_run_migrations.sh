#!/bin/bash
# Run all migrations in order
# Usage: DB_NAME=helpdesk DB_USER=helpdesk ./004_run_migrations.sh

DB_NAME=${DB_NAME:-helpdesk}
DB_USER=${DB_USER:-helpdesk}
DB_HOST=${DB_HOST:-localhost}

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "Running migrations for database: $DB_NAME"

for migration in "$SCRIPT_DIR"/0*.sql; do
  echo "Applying: $(basename "$migration")..."
  psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -f "$migration"
  if [ $? -ne 0 ]; then
    echo "ERROR: Migration failed: $migration"
    exit 1
  fi
done

echo "All migrations applied successfully."
