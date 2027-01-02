#!/usr/bin/env bash
# =============================================================================
# Bro-POS Homelab Setup & Throttled Deploy Script (setup_homelab.sh)
# Menyiapkan database PostgreSQL (`bro_pos`), bucket MinIO (`pos-bucket`),
# build & start container `bro-pos-web` di network `homelab`, dan reload Nginx.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}"

export COMPOSE_PARALLEL_LIMIT=1
export DOCKER_BUILDKIT=1
export COMPOSE_DOCKER_CLI_BUILD=1

run_throttled() {
  local use_slice=false
  if [ "${1:-}" = "--slice" ]; then
    use_slice=true
    shift
  fi

  if [ "$use_slice" = true ] \
    && command -v systemd-run >/dev/null 2>&1 \
    && systemctl is-active --quiet homelab-build.slice 2>/dev/null \
    && { [ "$(id -u)" -eq 0 ] || sudo -n true 2>/dev/null; }; then
    local run_prefix=""
    [ "$(id -u)" -ne 0 ] && run_prefix="sudo"
    $run_prefix systemd-run --wait --pipe --slice=homelab-build.slice \
      --setenv="COMPOSE_PARALLEL_LIMIT=1" \
      --setenv="DOCKER_BUILDKIT=1" \
      --setenv="COMPOSE_DOCKER_CLI_BUILD=1" \
      --working-directory="$(pwd)" \
      "$@"
  else
    nice -n 15 ionice -c 2 -n 7 "$@"
  fi
}

get_env() {
  local key="$1"
  local default_val="${2:-}"
  local val=""
  if [ -f ".env" ]; then
    val=$(grep -E "^${key}=" .env | tail -n 1 | cut -d '=' -f2- | tr -d '"' | tr -d "'" | tr -d '\r' || true)
  fi
  echo "${val:-$default_val}"
}

echo "=========================================================="
echo " Bro-POS (NusaPOS) — Homelab Setup & Deploy"
echo "=========================================================="

if [ ! -f ".env" ]; then
  echo "[!] File .env belum ada, menyalin dari .env.example..."
  cp .env.example .env
  echo "    Sesuaikan kredensial di .env lalu jalankan ulang script ini."
  exit 1
fi

PG_USER="$(get_env POSTGRES_USER fadb)"
PG_DB="$(get_env POSTGRES_DB bro_pos)"
MINIO_USER="$(get_env MINIO_ACCESS_KEY admin)"
MINIO_PASS="$(get_env MINIO_SECRET_KEY admin12345)"
MINIO_BUCKET="$(get_env MINIO_BUCKET_NAME pos-bucket)"
APP_PORT="$(get_env APP_PORT 4000)"

echo "[1/5] Memeriksa Docker network 'homelab'..."
if ! docker network inspect homelab >/dev/null 2>&1; then
  echo "ERROR: Docker network 'homelab' belum ada. Jalankan stack homelab utama dulu (../up_homelab.sh)."
  exit 1
fi

echo "[2/5] Menyiapkan database PostgreSQL '${PG_DB}' & schema..."
if docker ps --format '{{.Names}}' | grep -qx 'postgres'; then
  DB_EXISTS=$(docker exec postgres psql -U "${PG_USER}" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='${PG_DB}'" | tr -d '[:space:]')
  if [ "${DB_EXISTS}" != "1" ]; then
    docker exec postgres psql -U "${PG_USER}" -d postgres -c "CREATE DATABASE \"${PG_DB}\" OWNER \"${PG_USER}\";"
    docker exec postgres psql -U "${PG_USER}" -d postgres -c "GRANT ALL PRIVILEGES ON DATABASE \"${PG_DB}\" TO \"${PG_USER}\";"
    echo "      -> Database '${PG_DB}' dibuat."
  else
    echo "      -> Database '${PG_DB}' sudah ada."
  fi
  docker exec -i postgres psql -U "${PG_USER}" -d "${PG_DB}" < database/schema.postgres.sql >/dev/null
  echo "      -> Schema PostgreSQL diterapkan."
else
  echo "      -> WARNING: Container 'postgres' tidak aktif, melewati init DB otomatis."
fi

echo "[3/5] Menyiapkan bucket MinIO '${MINIO_BUCKET}'..."
if docker ps --format '{{.Names}}' | grep -qx 'minio'; then
  docker exec minio sh -c "
    MC=\$(command -v mc || command -v mcli || true)
    if [ -n \"\$MC\" ]; then
      \$MC alias set myminio http://127.0.0.1:9000 \"${MINIO_USER}\" \"${MINIO_PASS}\" >/dev/null
      \$MC mb --ignore-existing \"myminio/${MINIO_BUCKET}\" >/dev/null
      echo '      -> Bucket MinIO siap: ${MINIO_BUCKET} (private, proxied via /api/files).'
    else
      echo '      -> mc/mcli tidak ditemukan di container minio, bucket akan dibuat otomatis saat upload pertama.'
    fi
  "
else
  echo "      -> WARNING: Container 'minio' tidak aktif, bucket akan dibuat otomatis saat upload pertama."
fi

echo "[4/5] Build & jalankan container 'bro-pos-web' (throttled, anti-spike)..."
run_throttled --slice docker compose build web
run_throttled docker compose up -d web

echo "[5/5] Verifikasi healthcheck & reload Nginx homelab_router..."
HEALTH_OK=false
for i in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${APP_PORT}/api/health" >/dev/null 2>&1; then
    HEALTH_OK=true
    break
  fi
  sleep 2
done

if [ "${HEALTH_OK}" = true ]; then
  echo "      -> Healthcheck OK: http://127.0.0.1:${APP_PORT}/api/health"
else
  echo "      -> WARNING: Healthcheck belum merespons 200. Cek log: docker logs --tail 50 bro-pos-web"
fi

if docker ps --format '{{.Names}}' | grep -qx 'homelab_router'; then
  if docker exec homelab_router nginx -t >/dev/null 2>&1; then
    docker exec homelab_router nginx -s reload
    echo "      -> Nginx homelab_router berhasil di-reload."
  else
    echo "      -> WARNING: Konfigurasi Nginx gagal tes, cek: docker exec homelab_router nginx -t"
  fi
fi

echo ""
echo "=========================================================="
echo " Bro-POS aktif di Homelab!"
echo "   LAN       : http://192.168.25.105:${APP_PORT}"
echo "   Tailscale : http://100.78.113.53:${APP_PORT}"
echo "   Lokal DNS : http://pos.homelab  |  http://pos.tailscale.homelab"
echo "   Publik CF : https://pos.homelabfa.online (setelah sync cloudflared)"
echo "=========================================================="
