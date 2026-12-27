#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
site=${1:?Indicare la directory verificata}
stage=$(mktemp -d)
container=msr-apache-smoke-$$
trap 'docker rm -f "$container" >/dev/null 2>&1 || true; python3 -c "import shutil,sys;shutil.rmtree(sys.argv[1])" "$stage"' EXIT
python3 scripts/verify.py verify "$site"
cp -R "$site/operations" "$stage/"
docker build -q -t msr-rc-apache - <tests/Dockerfile
cat >"$stage/site.conf" <<'APACHE'
<Directory /var/www/html>
    AllowOverride All
    Require all granted
</Directory>
ServerName localhost
APACHE
cat >"$stage/prepend.php" <<'PHP'
<?php
$_SERVER['HTTPS']='on';
$_SERVER['HTTP_HOST']='example.invalid';
PHP
cat >"$stage/operations/private/config.php" <<'PHP'
<?php
return ['origin'=>'https://example.invalid']+require __DIR__.'/config.sample.php';
PHP
cat >"$stage/runtime.ini" <<'INI'
auto_prepend_file=/var/www/html/prepend.php
INI
mkdir "$stage/operations/private/sessions"
chmod 0777 "$stage/operations/private/sessions"
chmod 0755 "$stage"
docker run -d --rm --name "$container" -p 127.0.0.1::80 -v "$stage:/var/www/html" \
    -v "$stage/site.conf:/etc/apache2/conf-enabled/msr-test.conf:ro" \
    -v "$stage/runtime.ini:/usr/local/etc/php/conf.d/msr-test.ini:ro" msr-rc-apache >/dev/null
url=http://127.0.0.1:$(docker port "$container" 80/tcp | cut -d: -f2)
status(){ curl --max-time 3 --silent --output /dev/null --write-out '%{http_code}' "$url$1"; }
for i in {1..30}; do
  if curl --silent --max-time 1 "$url/operations/style.css" -o /dev/null; then break; fi
  sleep 1
done
[[ $(status /operations) == 301 ]]
[[ $(status /operations/) == 401 ]]
[[ $(status /operations/event/rec00000000000002) == 401 ]]
[[ $(status /operations/private/config.php) == 403 ]]
[[ $(status /operations/private/vendor/autoload.php) == 403 ]]
[[ $(status /operations/manifest.webmanifest) == 200 ]]
echo 'Apache runtime smoke OK: slash, dashboard, event, private deny and manifest'
