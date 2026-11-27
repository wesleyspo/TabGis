#!/usr/bin/env bash
# TabGis — descarrega Leaflet 1.9.4 para frontend/vendor/leaflet/ (CDN local).
# Requer DNS externo. Em falha, o bridge offline (leaflet-offline-bridge.js) mantém Operação.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/frontend/vendor/leaflet"
VER="${LEAFLET_VERSION:-1.9.4}"
BASE="https://cdn.jsdelivr.net/npm/leaflet@${VER}/dist"

mkdir -p "$OUT/images"
echo "A descarregar Leaflet ${VER} → $OUT"
curl -fsSL -o "$OUT/leaflet.js" "$BASE/leaflet.js"
curl -fsSL -o "$OUT/leaflet.css" "$BASE/leaflet.css"
for f in marker-icon.png marker-icon-2x.png marker-shadow.png layers.png layers-2x.png; do
  curl -fsSL -o "$OUT/images/$f" "$BASE/images/$f"
done
wc -c "$OUT/leaflet.js" "$OUT/leaflet.css"
echo "OK. Opcional: em index.html preferir ./vendor/leaflet/leaflet.js antes do unpkg."
