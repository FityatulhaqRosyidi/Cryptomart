# Cryptomart

Aplikasi belanja dengan saldo dan transaksi terenkripsi menggunakan CKKS.

Cryptomart adalah Tugas 4 IF4020 Kriptografi, yaitu simulasi toko daring yang
menghitung tagihan dan saldo langsung pada *ciphertext*. Pembangkitan kunci,
enkripsi, dan dekripsi dilakukan di *browser*. *Server* hanya menerima parameter,
kunci publik, kunci *relinearization*, dan *ciphertext*.

| Nama | NIM |
|---|---|
| Abdullah Farhan | 13523042 |
| Brian Aibar Hadian | 13523048 |
| Fityatul Haq Rosyidi | 13523116 |

## Teknologi

| Bagian | Teknologi |
|---|---|
| Bahasa | TypeScript |
| Pustaka CKKS | [node-seal](https://github.com/s0l0ist/node-seal), yaitu [Microsoft SEAL](https://github.com/microsoft/SEAL) dalam bentuk WebAssembly |
| *Frontend* | Vue 3 dan Vite |
| *Backend* | Fastify, zod, dan `node:sqlite` |
| Penyimpanan | SQLite di *server*, IndexedDB di *browser* |
| Pengujian | Vitest |

## Dependensi

Node.js 22.18 atau lebih baru diperlukan. Docker bersifat opsional. Versi yang
dikunci di `package-lock.json` adalah sebagai berikut.

| *Backend* | Versi | *Frontend* | Versi |
|---|---|---|---|
| node-seal | 5.1.7 | node-seal | 5.1.7 |
| fastify | 5.12.8 | vue | 3.5.46 |
| @fastify/cors | 11.4.3 | lucide-vue-next | 0.460.0 |
| zod | 4.6.7 | vite | 6.4.6 |
| tsx | 4.23.15 | @vitejs/plugin-vue | 5.2.4 |
| typescript | 5.6.3 | vue-tsc | 2.2.12 |
| vitest | 2.1.9 | vitest | 2.1.9 |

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

- [Dokumentasi API](https://fityatulhaqrosyidi.github.io/Cryptomart/)
- [Frontend](http://localhost:5173)
- [API katalog](http://localhost:3000/api/catalog)

*Server* dapat diatur dengan variabel lingkungan `PORT`, `HOST`, `DB_PATH`, dan
`FRONTEND_ORIGIN`. Secara bawaan, CORS hanya mengizinkan `localhost` dan
`127.0.0.1` pada *port* 5173 dan 4173.

## Parameter CKKS

| Parameter | `standard_8192` | `high_precision_16384` |
|---|---|---|
| Derajat polinomial | 8192 | 16384 |
| Rantai modulus (bit) | 60, 40, 40, 60 | 60, 45, 45, 45, 60 |
| Skala | 2⁴⁰ | 2⁴⁵ |
| Tingkat keamanan | tc128 | tc128 |
| Jumlah *slot* | 4096 | 8192 |
| Kedalaman perkalian | 2 | 3 |
| Kompresi serialisasi | zstd | zstd |

Konfigurasinya berada di `frontend/src/config/ckksProfiles.ts` dan
`backend/profiles.json`. *Server* menolak parameter di luar kedua profil.

## Penggunaan GUI

Alamat *backend* dapat diubah lewat tombol **Set Backend API**. Akun yang sedang
dipakai dipilih pada daftar **Account**.

1. **Wallet & Activate.** Isi *User ID*, pilih profil, lalu tekan
   **Generate Keys Locally & Activate Account**. Saldo diperiksa dengan tombol
   **CheckBalance** dan diisi dengan tombol **Encrypt & Topup**.
2. **Storefront (Transact).** Pilih produk, kuantitas, dan aturan diskon, lalu
   tekan tombol **Checkout**. Tagihan dan saldo ditampilkan sesudah didekripsi,
   berdampingan dengan potongan *ciphertext* Base64.
3. **History (GetTransact).** Tekan **Fetch & Decrypt History** untuk mengambil
   dan mendekripsi riwayat.
4. **Key Vault (Export/Import).** Ekspor berkas kunci, hapus akun dari *browser*,
   atau impor kembali lewat **Validate & Import Account Into Vault**.
5. **SIMD Batch (Bonus).** Tambah baris dengan **Add Slot Item**, lalu hitung
   seluruh tagihan dalam satu *ciphertext*. Saldo dan riwayat tidak berubah.
6. **Metrics & API Inspector.** Lihat waktu operasi, galat, serta muatan JSON
   permintaan dan respons.

Saldo tidak diperiksa sebelum transaksi sehingga saldo dapat menjadi negatif.
*Browser* menampilkan peringatan jika saldo hasil dekripsi negatif.

## Berkas kunci dan serialisasi

Objek diserialisasi dengan format biner bawaan Microsoft SEAL dari node-seal
5.1.7, dikompresi dengan zstd, lalu dikodekan sebagai Base64 standar. Versi
pustaka yang sama dipakai untuk memuatnya kembali.

| Berkas | Isi | Dikirim ke *server* |
|---|---|---|
| `<user_id>_params.json` | Parameter CKKS dan ID profil | Ya |
| `<user_id>_secret.key` | Kunci rahasia | Tidak |
| `<user_id>_public.key` | Kunci publik | Ya |
| `<user_id>_relin.key` | Kunci *relinearization* | Ya |
| `<user_id>_local_vault_bundle.json` | Gabungan seluruh berkas, termasuk kunci rahasia | Tidak |

Kunci disimpan di IndexedDB pada *browser* tanpa dienkripsi. Berkas yang memuat
kunci rahasia harus disimpan sendiri dan tidak boleh dimasukkan ke repositori.
`backend/tests/fixture.json` memuat kunci yang dibangkitkan khusus untuk
pengujian.

## Kontrak REST API

Seluruh *path* diawali `/api`. Muatan berupa JSON, dan *field* yang berakhiran
`_b64` berupa Base64.

| Layanan | Metode dan *path* | Masukan | Keluaran |
|---|---|---|---|
| `Activate` | `POST /api/activate` | `user_id`, `ckks_profile`, `params_b64`, `public_key_b64`, `relin_key_b64`, `initial_balance_ct_b64` | 201: `status`, `user_id`, `balance_ct_b64` |
| `CheckBalance` | `GET /api/balance/:id` | ID pengguna pada *path* | 200: `user_id`, `balance_ct_b64`, `ckks_profile` |
| `Topup` | `POST /api/topup` | `user_id`, `amount_ct_b64` | 200: `user_id`, `balance_ct_b64` |
| `Transact` | `POST /api/transact` | `user_id`, `product_id`, `discount_code`, `quantity_ct_b64`, `metadata_ct_b64` | 200: `user_id`, `transaction_id`, `timestamp`, `bill_ct_b64`, `balance_ct_b64` |
| `GetTransact` | `GET /api/transactions/:id` | ID pengguna pada *path* | 200: `user_id`, `transactions` berisi `transaction_id`, `timestamp`, `metadata_ct_b64`, `bill_ct_b64` |
| Katalog | `GET /api/catalog` | | 200: `products`, `discounts` |
| SIMD (bonus) | `POST /api/batch-transact` | `user_id`, `batch_size`, `items`, `quantities_ct_b64` | 200: `user_id`, `batch_size`, `bills_ct_b64` |

Respons `Activate`, `Topup`, `Transact`, dan SIMD juga memuat `server_eval_ms`.
Transaksi tanpa diskon memakai `discount_code` bernilai `NONE`. Isi
`metadata_ct_b64` adalah enkripsi vektor ID numerik produk, kuantitas, dan ID
numerik diskon.

Permintaan yang ditolak tidak mengubah saldo dan riwayat. Respons galat berbentuk
`{ "error": "..." }`.

| Kode | Keadaan |
|---|---|
| 400 | Struktur JSON, tipe data, Base64, objek biner, parameter, produk, atau kode diskon tidak valid, serta *field* yang tidak dikenal |
| 404 | Akun belum aktif |
| 409 | Akun sudah aktif |
| 500 | Kesalahan internal *server* |

Contoh muatan tiap layanan ada di
[`frontend/API_DOCUMENTATION.md`](frontend/API_DOCUMENTATION.md).

## Data katalog dan basis data

Katalog produk dan aturan diskon berada di
`frontend/src/config/catalogDefaults.ts` dan dipakai juga oleh *server*. Skema
SQLite dibuat otomatis saat *server* dijalankan (`backend/src/store.ts`).

## Pengujian

Dependensi kedua folder harus sudah terpasang karena sebagian tes *backend*
memakai modul kripto *frontend*.

```sh
cd frontend
npm ci
npm test
cd ../backend
npm ci
npm test
```

Tes *backend* juga dapat dijalankan di kontainer.

```sh
docker compose --profile test run --rm backend-test
```

Skenario U01 sampai U10 dijalankan pada kedua profil dari folder `backend`.
Hasilnya disimpan di `backend/tests/system/results/`.

```sh
SAVE_RESULTS=1 npx vitest run tests/system tests/u07 tests/u09 --maxWorkers=1 --minWorkers=1
```

Pengukuran waktu, ukuran artefak, dan galat dijalankan dari folder `backend`.
Data mentahnya disimpan di `backend/bench/results/`.

```sh
RUN_BENCH=1 npx vitest run bench --maxWorkers=1 --minWorkers=1
node bench/context-split.mjs
```

Penulisan `SAVE_RESULTS=1` dan `RUN_BENCH=1` di atas berlaku untuk Bash. Di
PowerShell, variabelnya diatur lebih dulu, misalnya `$env:RUN_BENCH = "1"`.
Rincian pengukuran dijelaskan di [`backend/README.md`](backend/README.md).

## Batasan

- Belum ada autentikasi dan perlindungan terhadap *replay* serta *rollback*, dan
  komunikasi masih memakai HTTP.
- CKKS tidak menjamin integritas. *Ciphertext* yang diubah dapat tetap diterima.
- Rentang nilai belum ditegakkan aplikasi. Pada `standard_8192`, `Transact` lolos
  pengujian sampai saldo awal 2 × 10⁹ dan menghasilkan nilai yang salah mulai
  3 × 10⁹.

## Lisensi

[GNU GPL v3](LICENSE).
