#!/usr/bin/env bash
# TabGis — reload leve da API (shared-env safe).
# Preferência: node --watch (compose) → touch em ficheiro montado.
# Sem --watch activo: NÃO reinicia contentores; imprime a frase de autorização.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
API_NAME="${TABGIS_API_CONTAINER:-infra-api-1}"
COMPOSE="$ROOT/infra/docker-compose.yml"

if ! docker ps --format '{{.Names}}' | grep -qx "$API_NAME"; then
  echo "ERRO: contentor $API_NAME não está a correr." >&2
  exit 1
fi

CMD="$(docker inspect -f '{{json .Config.Cmd}}' "$API_NAME" 2>/dev/null || true)"
ARGS="$(docker inspect -f '{{json .Args}}' "$API_NAME" 2>/dev/null || true)"
HAS_WATCH=0
if echo "$CMD $ARGS" | grep -q -- '--watch'; then
  HAS_WATCH=1
fi

if [[ "$HAS_WATCH" -eq 1 ]]; then
  # Trigger de watch: mtime do ficheiro montado (host → contentor).
  # Volumes são :ro no contentor; o host pode tocar o ficheiro.
  touch "$ROOT/backend/server.js"
  echo "OK: --watch activo — touch em backend/server.js (reload sem recreate)."
  exit 0
fi

echo "AVISO: $API_NAME não corre com node --watch."
echo "O compose já declara command: [node --watch server.js], mas o contentor"
echo "ainda não foi recriado. Sem recreate, o require cache do Node mantém código antigo."
echo ""
echo "Para aplicar --watch + mounts (só API, DB/web intactos), diga na conversa:"
echo "  autorizo recreate da API"
echo "Depois: docker compose -f $COMPOSE up -d --no-deps --force-recreate api"
echo "Ou: $0 --apply-recreate   (exige TABGIS_ALLOW_API_RECREATE=1)"
echo ""

if [[ "${1:-}" == "--apply-recreate" ]]; then
  if [[ "${TABGIS_ALLOW_API_RECREATE:-}" != "1" ]]; then
    echo "Bloqueado: defina TABGIS_ALLOW_API_RECREATE=1 após autorização explícita." >&2
    exit 2
  fi
  echo "Validação prévia (git status -sb):"
  git -C "$ROOT" status -sb | head -20
  echo "Recreate só do serviço api…"
  docker compose -f "$COMPOSE" up -d --no-deps --force-recreate api
  echo "OK: API recriada com --watch."
  exit 0
fi

exit 3
