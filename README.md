# Cryptomart

Aplikasi belanja dengan saldo dan transaksi terenkripsi menggunakan CKKS.

## Menjalankan secara lokal

Gunakan Node.js 22.18 atau lebih baru. Buka dua terminal dari root proyek.

**Terminal 1 — Backend**

```sh
cd backend
npm ci
npm run dev
```

**Terminal 2 — Frontend**

```sh
cd frontend
npm ci
npm run dev
```

Untuk penggunaan berikutnya, cukup jalankan `npm run dev` di masing-masing folder. Ulangi `npm ci` jika `package-lock.json` berubah.

## Menjalankan dengan Docker

Dari root proyek, jalankan:

```sh
docker compose up --build
```

## Akses

- [Frontend](http://localhost:5173)
- [API katalog](http://localhost:3000/api/catalog)