#!/usr/bin/env bash
# Smoke test contra la URL pública (lo usan cd.yml y rollback.yml).
#
#   scripts/smoke-test.sh <API_URL> <COMMIT_ESPERADO> [WEB_URL]
#
# 1. Espera a que /version reporte el commit recién desplegado. Así sabemos que
#    Render ya cambió de versión (y cubre el arranque en frío del plan gratis).
# 2. /health debe responder 200 con la base de datos arriba.
# 3. /catalogo debe responder los 3 tipos de la semilla (la API funciona de verdad).
# 4. /metrics expone métricas Prometheus.
# 5. Si se pasa WEB_URL: el frontend carga y su version.json es del mismo commit.
set -euo pipefail

API_URL="${1:?Falta API_URL}"
ESPERADO="${2:?Falta el commit esperado}"
WEB_URL="${3:-}"
ESPERA_MAX="${SMOKE_TIMEOUT:-600}"   # segundos
INTERVALO="${SMOKE_INTERVAL:-15}"

API_URL="${API_URL%/}"
WEB_URL="${WEB_URL%/}"

ok()    { echo "✅ $*"; }
falla() { echo "❌ $*" >&2; exit 1; }

# El commit puede venir completo o corto: comparamos por prefijo.
coincide() { [[ -n "$1" && ( "$1" == "$ESPERADO"* || "$ESPERADO" == "$1"* ) ]]; }

esperar_commit() {
  local url="$1" nombre="$2" inicio actual
  inicio=$(date +%s)
  echo "⏳ Esperando que $nombre ($url) sirva el commit ${ESPERADO:0:7}..."
  while :; do
    actual=$(curl -fsS --max-time 30 "$url" 2>/dev/null | jq -r '.commit // empty' 2>/dev/null || true)
    if coincide "$actual"; then
      ok "$nombre sirve el commit ${actual:0:7}"
      return 0
    fi
    if (( $(date +%s) - inicio >= ESPERA_MAX )); then
      falla "$nombre no llegó al commit ${ESPERADO:0:7} en ${ESPERA_MAX}s (sirve: '${actual:-sin respuesta}')"
    fi
    echo "   todavía no (sirve: '${actual:-sin respuesta}'), reintento en ${INTERVALO}s"
    sleep "$INTERVALO"
  done
}

# 1. Versión desplegada
esperar_commit "$API_URL/version" "La API"
curl -fsS "$API_URL/version" | jq -c .

# 2. Salud
salud=$(curl -sS --max-time 30 -w '\n%{http_code}' "$API_URL/health")
codigo=$(tail -n1 <<<"$salud")
cuerpo=$(sed '$d' <<<"$salud")
[[ "$codigo" == "200" ]] || falla "/health respondió $codigo: $cuerpo"
[[ $(jq -r .database <<<"$cuerpo") == "up" ]] || falla "/health sin base de datos: $cuerpo"
ok "/health → 200, base de datos arriba"

# 3. Funcionalidad básica
tipos=$(curl -fsS --max-time 30 "$API_URL/catalogo" | jq 'length')
(( tipos >= 3 )) || falla "/catalogo devolvió $tipos tipos (se esperaban al menos 3)"
ok "/catalogo → $tipos tipos de habitación"

# 4. Métricas
# Se guarda la respuesta antes de buscar: con `curl | grep -q`, grep cierra la
# tubería al primer resultado, curl falla con "Failed writing body" y pipefail
# marcaba el chequeo como fallido aunque /metrics estuviera bien.
metricas=$(curl -fsS --max-time 30 "$API_URL/metrics") || falla "/metrics no respondió"
grep -q "^http_requests_total" <<<"$metricas" || falla "/metrics no expone http_requests_total"
ok "/metrics → métricas Prometheus"

# 5. Frontend
if [[ -n "$WEB_URL" ]]; then
  esperar_commit "$WEB_URL/version.json" "El frontend"
  pagina=$(curl -fsS --max-time 30 "$WEB_URL/") || falla "El frontend no respondió"
  grep -qi "<app-root" <<<"$pagina" || falla "El frontend no devolvió la aplicación Angular"
  ok "Frontend → la aplicación carga"
fi

ok "Smoke test superado"
