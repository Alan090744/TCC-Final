#!/bin/sh
set -eu

BACKEND_LISTEN_PORT="${PORT:-${BACKEND_PORT:-8020}}"

echo "Aguardando MySQL em ${DB_HOST:-mysql}:${DB_PORT:-3306}..."

attempt=1
while [ "$attempt" -le 60 ]; do
  if php -r '
    $host = getenv("DB_HOST") ?: "mysql";
    $port = getenv("DB_PORT") ?: "3306";
    $managed = in_array(strtolower((string) getenv("DB_MANAGED")), ["1", "true", "yes", "on"], true);
    $user = $managed ? (getenv("DB_USERNAME") ?: "cps_academy") : (getenv("DB_ROOT_USERNAME") ?: "root");
    $pass = $managed ? (getenv("DB_PASSWORD") ?: "") : (getenv("DB_ROOT_PASSWORD") ?: "");
    $database = $managed ? ";dbname=" . (getenv("DB_DATABASE") ?: "cps_academy") : "";
    try {
      new PDO("mysql:host={$host};port={$port}{$database};charset=utf8mb4", $user, $pass);
      exit(0);
    } catch (Throwable $error) {
      exit(1);
    }
  '; then
    break
  fi

  attempt=$((attempt + 1))
  sleep 2
done

if [ "$attempt" -gt 60 ]; then
  echo "MySQL nao respondeu dentro do tempo esperado." >&2
  exit 1
fi

mkdir -p /app/php/storage/private/videos
chown -R www-data:www-data /app/php/storage
chown -R www-data:www-data /var/lib/nginx /var/log/nginx /run/nginx
sed -i "s/listen 8020;/listen ${BACKEND_LISTEN_PORT};/" /etc/nginx/nginx.conf

echo "Preparando banco e tabelas..."
php /app/php/setup-database.php
chown -R www-data:www-data /app/php/storage

echo "Backend PHP-FPM + Nginx escutando na porta ${BACKEND_LISTEN_PORT}."
php-fpm -D
exec nginx -g 'daemon off;'
