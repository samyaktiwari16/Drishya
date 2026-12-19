#!/bin/sh
set -e

mkdir -p /app/media /app/staticfiles

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "Applying Django migrations..."
  python manage.py migrate --noinput
  if [ "${SEED_DEMO_ACCOUNTS:-true}" = "true" ]; then
    echo "Ensuring demo Principal & private admin accounts..."
    python manage.py init_demo_accounts
  fi
  echo "Collecting static files..."
  python manage.py collectstatic --noinput
fi

exec "$@"
