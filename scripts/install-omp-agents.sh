#!/usr/bin/env bash
# Installs or refreshes the OMP-only agent profiles without exposing them to other hosts.
# Usage: bash scripts/install-omp-agents.sh [target-dir]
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

shopt -s nullglob
sources=("$SRC_DIR"/*.md)
if [ "${#sources[@]}" -eq 0 ]; then
  printf 'No agent profiles found in %s: source directory is missing or empty (no *.md).\n' "$SRC_DIR" >&2
  exit 1
fi

mkdir -p "$DEST"
MANIFEST="$DEST/.specialist-omp-agents.manifest"

if [ -f "$MANIFEST" ]; then
  while IFS= read -r stale || [ -n "$stale" ]; do
    stale="${stale%$'\r'}"
    case "$stale" in
      ''|*/*|*..*) continue ;;
    esac
    current=0
    for src in "${sources[@]}"; do
      if [ "$(basename "$src")" = "$stale" ]; then
        current=1
        break
      fi
    done
    if [ "$current" -eq 0 ]; then
      rm -f -- "$DEST/$stale"
    fi
  done < "$MANIFEST"
fi

count=0
for src in "${sources[@]}"; do
  target="$DEST/$(basename "$src")"
  if [ -f "$target" ] && cmp -s "$src" "$target"; then
    printf 'OK        %s\n' "$target"
  else
    cp "$src" "$target"
    printf 'INSTALLED %s\n' "$target"
  fi
  count=$((count + 1))
done
{
  for src in "${sources[@]}"; do
    printf '%s\n' "$(basename "$src")"
  done
} > "$MANIFEST"
printf 'OMP agent profiles: %d\n' "$count"
