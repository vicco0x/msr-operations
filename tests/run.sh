#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
net="msr-ci-$$"
web="$net-web"
db="$net-db"
image=msr-rc-apache
mysql=mysql:8.0@sha256:7dcddc01f13bab2f15cde676d44d01f61fc9f99fe7785e86196dfc07d358ae2b
tmp=$(mktemp -d)
cleanup(){
  docker rm -fv "$web" "$db" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT
docker build -t "$image" - <tests/Dockerfile
npm ci --prefix tests/integration --ignore-scripts --no-audit --no-fund
test -f operations/private/vendor/autoload.php || { echo 'Run bash scripts/check.sh first'; exit 1; }
mkdir -p "$tmp/operations/private" "$tmp/tests/integration"
cp -R operations/private/vendor "$tmp/operations/private/"
for file in operations/private/*.php; do
  [[ "$file" == operations/private/config.php ]] || cp "$file" "$tmp/operations/private/"
done
cp operations/index.php operations/style.css operations/ui.js operations/icon.svg operations/manifest.webmanifest "$tmp/operations"
cp tests/integration/*.php tests/integration/local.sh "$tmp/tests/integration/"
cp tests/unit.php "$tmp/"
docker run --rm --network none -v "$tmp:/src:ro" -w /src "$image" php unit.php
docker network create "$net" >/dev/null
docker run --rm -d --name "$db" --network "$net" --network-alias msr-test-db -e MYSQL_ROOT_PASSWORD=fixture -e MYSQL_DATABASE=Sql1031595_2 "$mysql" >/dev/null
sql(){ docker exec -i -e MYSQL_PWD=fixture "$db" mysql -h127.0.0.1 -uroot Sql1031595_2; }
for i in {1..90}; do
  if echo 'SELECT 1' | sql >/dev/null 2>&1; then break; fi
  sleep 1
done
sql <database/install.sql
sql <database/install.sql
sql <database/migrations/002_invite_events.sql
sql <database/migrations/003_availability.sql
sql <database/migrations/004_availability_assignment.sql
sql <database/migrations/004_availability_assignment.sql
sql <database/verify.sql >/dev/null
docker run --rm -d --name "$web" --network "$net" -p 127.0.0.1::8000 -v "$tmp:/src:ro" "$image" sh /src/tests/integration/local.sh >/dev/null
port=$(docker port "$web" 8000/tcp | cut -d: -f2)
export BASE_URL="http://127.0.0.1:$port/operations"
for i in {1..45}; do
  if curl --silent --max-time 1 "$BASE_URL/style.css" -o /dev/null; then break; fi
  sleep 1
done
docker logs "$web" 2>&1 | grep -E 'OK|passed|simulated|Fatal error' || true
node tests/integration/browser.cjs
