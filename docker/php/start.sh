#!/bin/sh
set -eu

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

echo "Preparando banco e tabelas..."
php /app/php/setup-database.php

echo "Backend PHP/MySQL em http://127.0.0.1:8020/api/docs/"
php -S 0.0.0.0:8020 -t /app/php/public /app/php/public/index.php
