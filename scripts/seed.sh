#!/usr/bin/env bash
# Roda a seed no produto que está no ar.
set -euo pipefail
source "$(dirname "$0")/resolve-env.sh"
cd "$PROJECT_DIR"

docker compose exec -T app node --import tsx prisma/seed.ts
