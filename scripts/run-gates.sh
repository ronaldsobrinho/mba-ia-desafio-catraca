#!/usr/bin/env bash
# Roda todos os gates em container, com banco próprio. Não depende do produto no ar.
set -euo pipefail
source "$(dirname "$0")/resolve-env.sh"
cd "$PROJECT_DIR"

# O id do processo separa duas execuções simultâneas na mesma branch.
export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME}-gates-$$"
gates() { docker compose -f docker-compose.gates.yml "$@"; }
trap 'gates down --volumes --remove-orphans --rmi local > /dev/null 2>&1 || true' EXIT

gates build --quiet gates
gates run --rm gates
