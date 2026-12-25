#!/usr/bin/env bash
# Carregado por init.sh, stop.sh e run-gates.sh. Cada branch tem projeto do
# Compose, banco e porta próprios, para as worktrees rodarem ao mesmo tempo.
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PIDS_DIR="$PROJECT_DIR/.pids"
MAIN_PORT=3100

_branch="$(git -C "$PROJECT_DIR" symbolic-ref --quiet --short HEAD 2>/dev/null || echo main)"
if [ "$_branch" = "main" ]; then
  COMPOSE_PROJECT_NAME="catraca"
  APP_PORT="${APP_PORT:-$MAIN_PORT}"
else
  _slug="$(printf '%s' "$_branch" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9]/-/g' | cut -c1-40)"
  _hash="$(printf '%s' "$_branch" | cksum | awk '{print $1}')"
  COMPOSE_PROJECT_NAME="catraca-${_slug}"
  APP_PORT="${APP_PORT:-$((MAIN_PORT + 1 + _hash % 800))}"
fi
export COMPOSE_PROJECT_NAME APP_PORT PROJECT_DIR PIDS_DIR
