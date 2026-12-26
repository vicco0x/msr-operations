set -eu
cd /src
mkdir -p /tmp/web/applicazione/private
cp applicazione/index.php applicazione/style.css applicazione/ui.js /tmp/web/applicazione/
for f in applicazione/private/*.php; do
    case "$f" in */config.php) continue;; esac
    cp "$f" /tmp/web/applicazione/private/
done
cd /tmp/web
ln -s /src/applicazione/private/vendor applicazione/private/vendor
sed -i 's/function request(/function unusedRequest(/;s/function exchange(/function unusedExchange(/' applicazione/private/core.php
echo "<?php return ['origin'=>'https://example.invalid','hook_secret'=>str_repeat('x',32)]+require __DIR__.'/config.sample.php';" >applicazione/private/config.php
sed -i 's/function graphAccess(/function unusedGraphAccess(/' applicazione/private/invites.php
ln -s /src/aruba aruba
sed -i "s/function records(/function unusedRecords(/" applicazione/private/core.php
php aruba/invite-test.php
sed -i "s/function unusedRecords(/function records(/" applicazione/private/core.php
exec php -S 0.0.0.0:8000 /src/aruba/fixture.php
