#!/usr/bin/env bash
# Instaluje Node, PostgreSQL i usługę na Mikrusie 2.1.
# Aplikacja musi być już rozpakowana w /opt/rezerwacje.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Uruchom jako root: bash /opt/rezerwacje/deploy/mikrus/setup.sh"
  exit 1
fi

if [ ! -f /opt/rezerwacje/server.js ]; then
  echo "Brak /opt/rezerwacje/server.js. Najpierw rozpakuj rezerwacje-mikrus.tgz."
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y ca-certificates curl postgresql

node_major=0
if command -v node >/dev/null 2>&1; then
  node_major="$(node -p 'Number(process.versions.node.split(".")[0])')"
fi
if [ "$node_major" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

if ! swapon --show | grep -q '/swapfile'; then
  if ! fallocate -l 1G /swapfile 2>/dev/null; then
    dd if=/dev/zero of=/swapfile bs=1M count=1024 status=none
  fi
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  if swapon /swapfile; then
    grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  else
    echo "Plik wymiany jest wyłączony na tym serwerze. Usługa ruszy bez niego."
    swapoff /swapfile 2>/dev/null || true
    rm -f /swapfile
  fi
fi

pg_conf="$(find /etc/postgresql -path '*/main/postgresql.conf' | head -n 1)"
if [ -z "$pg_conf" ]; then
  echo "Nie znaleziono konfiguracji PostgreSQL."
  exit 1
fi
mkdir -p "$(dirname "$pg_conf")/conf.d"
cat > "$(dirname "$pg_conf")/conf.d/rezerwacje.conf" <<'EOF'
shared_buffers = 64MB
max_connections = 20
work_mem = 4MB
maintenance_work_mem = 32MB
effective_cache_size = 256MB
huge_pages = off
EOF
systemctl enable postgresql
systemctl restart postgresql

if [ ! -f /etc/rezerwacje.env ]; then
  db_pass="$(openssl rand -hex 24)"
  umask 077
  cat > /etc/rezerwacje.env <<EOF
APP_BASE_URL=https://UZUPELNIJ
DATABASE_URL=postgres://rezerwacje:${db_pass}@127.0.0.1:5432/rezerwacje
SMTP_HOST=poczta.agh.edu.pl
SMTP_PORT=465
SMTP_USER=srslab@agh.edu.pl
SMTP_FROM=srslab@agh.edu.pl
SMTP_PASSWORD=
ADMIN_NOTIFY_EMAIL=srslab@agh.edu.pl
ADMIN_PASSWORD=
EOF
  if runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_roles WHERE rolname = 'rezerwacje'" | grep -q 1; then
    runuser -u postgres -- psql -v ON_ERROR_STOP=1 -c "ALTER ROLE rezerwacje PASSWORD '${db_pass}'"
  else
    runuser -u postgres -- psql -v ON_ERROR_STOP=1 -c "CREATE ROLE rezerwacje LOGIN PASSWORD '${db_pass}'"
  fi
  if ! runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_database WHERE datname = 'rezerwacje'" | grep -q 1; then
    runuser -u postgres -- createdb --owner=rezerwacje rezerwacje
  fi
  echo "Zapisano /etc/rezerwacje.env. Uzupełnij APP_BASE_URL, SMTP_PASSWORD i ADMIN_PASSWORD."
else
  echo "Zostawiam istniejący /etc/rezerwacje.env."
fi
chmod 600 /etc/rezerwacje.env

if ! id rezerwacje >/dev/null 2>&1; then
  useradd --system --home /opt/rezerwacje --shell /usr/sbin/nologin rezerwacje
fi
chown -R rezerwacje:rezerwacje /opt/rezerwacje

install -m 644 /opt/rezerwacje/deploy/mikrus/rezerwacje.service /etc/systemd/system/rezerwacje.service
systemctl daemon-reload

set -a
# shellcheck disable=SC1091
source /etc/rezerwacje.env
set +a
cd /opt/rezerwacje
node scripts/migrate.mjs

systemctl enable rezerwacje
systemctl restart rezerwacje
echo "Usługa rezerwacje działa na porcie 3847 (IPv6)."
