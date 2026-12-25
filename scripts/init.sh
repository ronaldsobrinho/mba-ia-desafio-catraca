#!/usr/bin/env bash
# Sobe o produto inteiro. Precisa só de Docker e Git.
set -euo pipefail
source "$(dirname "$0")/resolve-env.sh"
cd "$PROJECT_DIR"

docker info > /dev/null 2>&1 || { echo "[init] ERRO: o Docker não está respondendo." >&2; exit 1; }

if ! docker compose up -d --build --wait --remove-orphans; then
  echo "[init] ERRO: o produto não subiu. Últimas linhas do log:" >&2
  docker compose logs --tail 40 >&2
  exit 1
fi

mkdir -p "$PIDS_DIR"
nohup docker compose logs -f --no-color app > "$PIDS_DIR/backend.log" 2>&1 < /dev/null &

echo "[init] Produto:          http://localhost:${APP_PORT}"
echo "[init] API de parceiros: http://localhost:${APP_PORT} (rotas em /api/partner)"
echo "[init] Log:              .pids/backend.log"
