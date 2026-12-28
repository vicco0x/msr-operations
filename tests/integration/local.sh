set -eu
cd /src
mkdir -p /tmp/web/operations/private
cp operations/manifest.webmanifest operations/icon.svg operations/index.php operations/style.css operations/ui.js /tmp/web/operations/
for f in operations/private/*.php; do
    case "$f" in */config.php) continue;; esac
    cp "$f" /tmp/web/operations/private/
done
cd /tmp/web
ln -s /src/operations/private/vendor operations/private/vendor
sed -i 's/function streamAttachment(/function unusedStreamAttachment(/;s/function request(/function unusedRequest(/;s/function exchange(/function unusedExchange(/' operations/private/core.php
echo "<?php return ['origin'=>'https://example.invalid','hook_secret'=>str_repeat('x',32)]+require __DIR__.'/config.sample.php';" >operations/private/config.php
sed -i 's/function graphAccess(/function unusedGraphAccess(/' operations/private/invites.php
mkdir -p tests
ln -s /src/tests/integration tests/integration
sed -i "s/function records(/function unusedRecords(/" operations/private/core.php
php tests/integration/invite-test.php
sed -i "s/function unusedRecords(/function records(/" operations/private/core.php
sed -i 's/function connectInviteDb(/function unusedConnectInviteDb(/' operations/private/invites.php
cat >operations/private/config.php <<'PHP'
<?php
$availability=($_SERVER['HTTP_X_FIXTURE_CASE']??'')==='availability';
return ['origin'=>'https://example.invalid','hook_secret'=>str_repeat('x',32),
    'invites_enabled'=>$availability,'invite_token'=>'fixture-write']+require __DIR__.'/config.sample.php';
PHP
exec php -S 0.0.0.0:8000 /src/tests/integration/fixture.php
