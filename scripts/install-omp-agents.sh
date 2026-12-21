#!/usr/bin/env bash
# Installs or refreshes the OMP-only agent profiles without exposing them to other hosts.
# Usage: scripts/install-omp-agents.sh [target-dir]
# Default target: ~/.omp/agent/agents. Only files shipped in omp/agents are replaced.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_DIR="$SCRIPT_DIR/../omp/agents"
if [ "$#" -gt 0 ]; then
  DEST="$1"
else
  HOME_DIR="${HOME:-${USERPROFILE:-}}"
  if [ -z "$HOME_DIR" ]; then
    printf 'Cannot resolve the home directory; pass the target explicitly.\n' >&2
    exit 2
  fi
  DEST="$HOME_DIR/.omp/agent/agents"
fi

mkdir -p "$DEST"
count=0
for src in "$SRC_DIR"/*.md; do
  target="$DEST/$(basename "$src")"
  if [ -f "$target" ] && cmp -s "$src" "$target"; then
    printf 'OK        %s\n' "$target"
  else
    cp "$src" "$target"
    printf 'INSTALLED %s\n' "$target"
  fi
  count=$((count + 1))
done
printf 'OMP agent profiles: %d\n' "$count"
