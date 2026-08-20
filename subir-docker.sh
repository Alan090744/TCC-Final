#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")"
docker compose up --build -d

echo "Frontend: http://127.0.0.1:5520/html/site.html"
echo "Backend:  http://127.0.0.1:8020/api/docs/"
