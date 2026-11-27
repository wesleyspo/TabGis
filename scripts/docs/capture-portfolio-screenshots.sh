#!/usr/bin/env bash
# Captura prints do TabGis (host :8088) via Playwright Docker.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/docs/assets/portfolio"
mkdir -p "$OUT"

# Preferir IP/hostname do servidor (notebooks não alcançam 127.0.0.1 do host Docker remoto)
IMG="${TABGIS_PLAYWRIGHT_IMAGE:-mcr.microsoft.com/playwright:v1.59.1-jammy}"
BASE="${TABGIS_BASE_URL:-http://192.168.0.100:8088}"

docker run --rm --network host \
  -v "$ROOT:/work" -w /work/e2e \
  -e TABGIS_BASE_URL="$BASE" \
  "$IMG" \
  bash -lc 'npm install playwright@1.59.1 --no-save --silent; node capture-portfolio.mjs'

echo "Capturas em $OUT (BASE=$BASE)"
ls -la "$OUT"
