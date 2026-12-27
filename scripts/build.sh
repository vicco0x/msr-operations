#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/php-env.sh
output=${1:-dist/site}
[[ "$output" == dist/* && "$output" =~ ^dist/[a-zA-Z0-9_-]+$ && ! -e "$output" ]] || {
  echo 'Indicare una nuova directory dist/<nome>.' >&2
  exit 2
}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
python3 scripts/verify.py stage "$work"
php_env "$work" '
  php -r "exit(PHP_VERSION_ID >= 80500 && PHP_VERSION_ID < 80600 ? 0 : 1);"
  cd operations/private
  composer validate --strict --no-check-publish
  composer install --prefer-dist --no-dev --no-interaction --no-progress --no-plugins --no-scripts --optimize-autoloader
  composer audit --locked --no-dev --no-plugins --no-interaction
  php -r '\''$sample = require "config.sample.php"; if (($sample["invites_enabled"] ?? null) !== false) exit(1);
    foreach ($sample as $key=>$value) if ($key !== "invites_enabled" && $value !== "") exit(1);'\''
'
python3 scripts/verify.py prepare "$work" "$work/site"
python3 scripts/verify.py verify "$work/site"
docker run --network=none --rm -v "$work/site:/src:ro" -v "$PWD/tools/gitleaks-runtime.ignore:/ignore:ro" -w /src "$scanner_image" dir --gitleaks-ignore-path /ignore --redact=100 --no-banner .
docker run --network=none --rm -v "$work/site:/src:ro" -w /src/operations/private "$composer_image" sh -ec '
  for file in ../index.php ./*.php; do php -l "$file"; done
  php -r '\''require "vendor/autoload.php";
    foreach ([Firebase\JWT\JWT::class,Firebase\JWT\JWK::class,phpseclib3\Crypt\PublicKeyLoader::class] as $class)
      if(!class_exists($class)) exit(1);'\''
'
mkdir -p "$(dirname "$output")"
mv "$work/site" "$output"
