#!/bin/sh
set -e

echo "Waiting for database..."
until npx prisma db push --skip-generate --accept-data-loss 2>/dev/null; do
  echo "Database not ready yet, retrying in 2s..."
  sleep 2
done

echo "Database schema synced. Seeding demo users..."
npm run seed

echo "Starting app..."
exec "$@"
