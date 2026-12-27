# Sourced by check.sh and build.sh. The host needs only Docker, Bash and Python.
composer_image='composer:2@sha256:7300b1d7254fa3d1db0d6b30f006f7898fc768f28db6720607cb66e59566032f'
scanner_image='zricethezav/gitleaks:v8.24.3@sha256:e1b35e12a8c6fa8901f060459cfb6b2fc4c484d3afbe3b029733a3bbfab07055'
php_env() {
  docker run --rm --user "$(id -u):$(id -g)" -e COMPOSER_HOME=/tmp/composer -e HOME=/tmp \
    -v "$1:/src" -w /src "$composer_image" sh -ec "$2"
}
