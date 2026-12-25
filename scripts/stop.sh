#!/usr/bin/env bash
# Derruba tudo que o init.sh iniciou. Com --clean, apaga também o banco.
set -euo pipefail
source "$(dirname "$0")/resolve-env.sh"
cd "$PROJECT_DIR"

case "${1:-}" in
  "") docker compose down --remove-orphans ;;
  --clean) docker compose down --remove-orphans --volumes ;;
  *) echo "uso: ./scripts/stop.sh [--clean]" >&2; exit 64 ;;
esac
echo "[stop] Pronto."
