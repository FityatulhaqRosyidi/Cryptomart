# Hasil uji *frontend*, *build*, dan Docker

Pengujian dilakukan pada 3 Desember 2026 di Ubuntu pada WSL2 dengan Node
`v22.23.1`, Docker 29.1.3, dan Docker Compose v5.1.0.

## *Frontend* dan dependensi

| Pemeriksaan | Perintah | Hasil |
|---|---|---|
| Tes klien | `cd frontend && npm test` | 2 dari 2 tes lulus |
| *Build* | `cd frontend && npm run build` | Berhasil, dengan peringatan ukuran *chunk* di atas 500 kB |
| Audit dependensi *frontend* | `npm audit --omit=dev` | 0 kerentanan |
| Audit dependensi *backend* | `npm audit --omit=dev` | 0 kerentanan |

## Docker

| Pemeriksaan | Hasil | Status |
|---|---|---|
| *Build* kedua *image* | Berhasil | Lulus |
| `docker compose up` | Kedua kontainer berjalan, katalog dan halaman web menjawab HTTP 200, *backend* berjalan sebagai pengguna `node`, basis data di `/data/cryptomart.sqlite` | Lulus |
| Alur lewat antarmuka web | Top up 100000 lalu transaksi: tagihan 22000, saldo 78000 | Lulus |
| `down` lalu `up` | Saldo dan riwayat tetap ada | Lulus |
| `docker compose --profile test run --rm backend-test` | 14 berkas tes dan 61 tes lulus dalam 604,8 detik | Lulus |

Pada laptop penguji, *port* 5173 dipakai proyek lain dan *address pool* Docker
sudah penuh. Karena itu pengujian memakai berkas *override* sementara yang
memindahkan *frontend* ke *port* 4173 dan menetapkan *subnet* jaringan.
`docker-compose.yml` tidak diubah.
