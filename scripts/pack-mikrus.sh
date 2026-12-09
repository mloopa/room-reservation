#!/usr/bin/env bash
# Buduje gotową aplikację i pakuje ją do rezerwacje-mikrus.tgz.
# Uruchamiaj na komputerze z zapasem RAM, nie na Mikrusie 2.1.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

npx next build

standalone="$root/.next/standalone"
mkdir -p "$standalone/.next" "$standalone/scripts" "$standalone/migrations" "$standalone/deploy/mikrus"
cp -a "$root/public/." "$standalone/public/"
cp -a "$root/.next/static/." "$standalone/.next/static/"
cp -a "$root/migrations/." "$standalone/migrations/"
cp "$root/scripts/migrate.mjs" "$standalone/scripts/migrate.mjs"
cp -a "$root/deploy/mikrus/." "$standalone/deploy/mikrus/"

tar -C "$standalone" -czf "$root/rezerwacje-mikrus.tgz" .
echo "Gotowe: $root/rezerwacje-mikrus.tgz"
