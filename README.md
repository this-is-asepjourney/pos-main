# Bro-POS (NusaPOS) — Homelab Edition

Sistem POS kasir multitenant profesional berbasis Next.js App Router, TypeScript, Tailwind CSS, **PostgreSQL 16**, dan **MinIO / Silo S3** yang telah dikonfigurasi penuh untuk infrastruktur **Homelab** (`postgres`, `minio`, `homelab_router`, `homelab_dns`, `aaron-core`, `uptime-kuma`, dan `cloudflared`).

## Integrasi Homelab

| Komponen | Nilai |
|---|---|
| Container | `bro-pos-web` (Docker network eksternal `homelab`) |
| Port Host / Internal | `4000` (`http://bro-pos-web:4000`) |
| Database PostgreSQL | `bro_pos` di `postgres:5432` (pool `PG_POOL_MAX=5`) |
| Object Storage | Bucket `pos-bucket` (private, diproksi via `/api/files`) di `minio:9000` |
| Health Endpoint | `GET /api/health` (verifikasi app + koneksi PostgreSQL) |
| Akses LAN / Tailscale | `http://192.168.25.105:4000` / `http://100.78.113.53:4000` |
| Domain Lokal | `http://pos.homelab` / `http://pos.tailscale.homelab` |
| Domain Publik (CF) | `https://pos.homelabfa.online` |
| Resource Guardrail | `mem_limit: 256m`, `NODE_OPTIONS=--max-old-space-size=192`, `NEXT_BUILD_CPUS=1` |
| Aaron Core Labels | `aaron.layer=apps`, `aaron.connects_to=postgres:sql,minio:s3` |

## Deploy di Server Homelab

Pastikan stack homelab utama sudah berjalan (`cd ~/homelab && ./up_homelab.sh`), lalu:

```bash
cd ~/homelab/pos-main

# 1. Pastikan .env sesuai kredensial homelab
cp -n .env.example .env
nano .env

# 2. Jalankan setup otomatis (buat DB bro_pos, apply schema, buat bucket MinIO, build throttled & start)
chmod +x setup_homelab.sh
./setup_homelab.sh
```

### Opsional: Sinkronkan Rute Publik & Monitoring

Dari folder root `~/homelab`:

```bash
# Sync subdomain pos.homelabfa.online ke Cloudflare Tunnel
./scripts/sync-cloudflare-routes.sh

# Sync monitor bro-pos-web (/api/health) ke Uptime Kuma
./scripts/sync-uptime-kuma.sh
```

## Inisialisasi Database & Bucket Manual

Jika perlu menjalankan ulang inisialisasi schema PostgreSQL + bucket MinIO:

```bash
# Dari dalam container bro-pos-web (tidak butuh Node.js di host)
docker exec bro-pos-web node database/init-postgres.js

# Atau langsung di host/dev lokal
npm run db:init
```

## Development Lokal

```bash
npm install
cp .env.example .env
# Ubah POSTGRES_HOST & MINIO_ENDPOINT ke 192.168.25.105 (LAN) atau 100.78.113.53 (Tailscale)
npm run db:init
npm run dev
```

## Fitur Utama

- Kasir cepat dengan pencarian produk, filter kategori, cart sidebar, diskon/voucher, QRIS, pembayaran, kembalian, dan checkout.
- Multitenant & role-based access (`owner`, `admin`, `cashier`, serta panel `superadmin`).
- Manajemen cabang, shift/absensi kasir, kategori, produk, restock, dan riwayat transaksi + export Excel.
- Upload gambar & bukti pembayaran ke MinIO S3 melalui proxy internal `/api/files`.
- Autentikasi JWT + refresh session + proteksi brute-force di PostgreSQL.
