#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/php-env.sh
php_env "$PWD" '
  php -r "exit(PHP_VERSION_ID >= 80500 && PHP_VERSION_ID < 80600 ? 0 : 1);"
  for dir in operations aruba tests; do
    find "$dir" -path "*/vendor" -prune -o -path "*/node_modules" -prune -o -name config.php -prune -o -name "*.php" -exec php -l {} \;
  done
  cd operations/private
  composer validate --strict --no-check-publish
  composer install --prefer-dist --no-dev --no-interaction --no-progress --no-plugins --no-scripts
  composer audit --locked --no-dev --no-plugins --no-interaction
  cd ../../tools
  composer install --prefer-dist --no-interaction --no-progress --no-plugins --no-scripts
  php vendor/bin/phpstan analyse ../operations/index.php ../operations/private/core.php ../operations/private/invites.php ../operations/private/projects.php ../operations/private/view.php --autoload-file=../operations/private/vendor/autoload.php --level=1 --no-progress --memory-limit=512M
'
npm ci --prefix tools --ignore-scripts --no-audit --no-fund
npm run --prefix tools lint
node --check aruba/browser.cjs
for file in airtable/*.js airtable/aruba/*.js; do
  { echo 'async function runAutomation() {'; cat "$file"; echo '}'; } | node --check
done
git diff --check
python3 scripts/scan.py
