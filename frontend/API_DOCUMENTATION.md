# Dokumentasi REST API Cryptomart

Cryptomart adalah layanan e-commerce yang memakai *homomorphic encryption* untuk menghitung saldo dan tagihan langsung pada *ciphertext* (data terenkripsi).

## Koneksi dan format data

- *Base URL* API adalah `http://localhost:3000/api`. Untuk menggantinya, atur `VITE_API_BASE_URL` atau ubah alamat di bilah atas aplikasi.
- Gunakan `application/json` untuk header `Content-Type` dan `Accept`. Batas ukuran *request body* adalah **16 MiB** (16.777.216 byte), termasuk data Base64.
- Secara bawaan, CORS mengizinkan akses dari `http://localhost` dan `http://127.0.0.1` pada port `5173` atau `4173`.

*Field* berakhiran `_b64` berisi data biner Microsoft SEAL yang dikompresi dengan `zstd` lalu dikodekan ke Base64. Ganti setiap `<...>` dalam contoh JSON dengan data Base64 yang sesuai. *Field* `server_eval_ms` menunjukkan waktu pemrosesan di server dalam milidetik.

### Profil enkripsi CKKS

Frontend Vue 3 memakai Microsoft SEAL melalui `node-seal` 5.1.7 (WebAssembly). Backend Node.js memakai versi yang sama. Untuk membaca data di C++ dengan Microsoft SEAL 4.x, dekode Base64 terlebih dahulu.

| Profil | Polynomial modulus degree | Coefficient modulus (bit) | Scale | Slot | Multiplicative depth |
| --- | ---: | --- | ---: | ---: | ---: |
| `standard_8192` | 8192 | [60, 40, 40, 60] | 2⁴⁰ | 4096 | 2 |
| `high_precision_16384` | 16384 | [60, 45, 45, 45, 60] | 2⁴⁵ | 8192 | 3 |

Kedua profil memakai *security level* `tc128` (128 bit). Konfigurasi frontend ada di `src/config/ckksProfiles.ts`.

## Kode status HTTP

| Kode | Artinya |
| --- | --- |
| `200 OK` | Request berhasil. |
| `201 Created` | Akun baru berhasil diaktifkan. |
| `400 Bad Request` | Format JSON, *field*, atau Base64 keliru. Kode ini juga berlaku jika data enkripsi tidak cocok, produk atau diskon tidak dikenal, atau susunan slot tidak valid. |
| `404 Not Found` | Akun belum aktif. |
| `409 Conflict` | ID pengguna sudah dipakai oleh akun aktif. |
| `413 Payload Too Large` | *Request body* melebihi 16 MiB. |

Jika request gagal, saldo dan riwayat tetap utuh. Client dapat membaca penyebabnya di *field* `error`. Berikut contoh response `409 Conflict` saat akun diaktifkan dua kali.

```json
{
  "error": "Akun sudah aktif."
}
```

## Endpoint

### Katalog produk dan diskon — `GET /api/catalog`

Ambil harga, ID numerik produk, dan aturan diskon sebelum membuat transaksi. Jika katalog gagal dimuat, frontend memakai data bawaan di `src/config/catalogDefaults.ts`.

**Contoh response `200 OK`** (sebagian isi katalog)

```json
{
  "products": [
    {
      "product_id": "CAKE-STRW",
      "numeric_id": 1,
      "name": "Strawberry Shortcake",
      "category": "Bakery",
      "unit_price": 12500,
      "description": "Reference test item (Rp 12.500) matching specification example."
    }
  ],
  "discounts": [
    {
      "discount_code": "NONE",
      "numeric_id": 0,
      "label": "No Discount (d = 0, k = 0)",
      "percentage_discount": 0,
      "fixed_cut": 0
    },
    {
      "discount_code": "REF10_500",
      "numeric_id": 1,
      "label": "Reference Promo: 10% + Rp 500 Cut",
      "percentage_discount": 0.1,
      "fixed_cut": 500
    }
  ]
}
```

### Aktivasi akun — `POST /api/activate`

Kirim profil CKKS, parameter, *public key*, *relinearization key*, dan ciphertext saldo awal nol. Server memeriksa kecocokan parameter, kunci, dan saldo dengan profil yang dipilih, lalu menyimpan data akun di SQLite. Jika `user_id` sudah aktif, server mengembalikan `409 Conflict`.

**Request body**

```json
{
  "user_id": "alice",
  "ckks_profile": "standard_8192",
  "params_b64": "<Base64 SEAL EncryptionParameters>",
  "public_key_b64": "<Base64 SEAL PublicKey>",
  "relin_key_b64": "<Base64 SEAL RelinKeys>",
  "initial_balance_ct_b64": "<Base64 SEAL Ciphertext Enc_pk(0.0)>"
}
```

**Response `201 Created`**

```json
{
  "status": "activated",
  "user_id": "alice",
  "balance_ct_b64": "<Base64 SEAL Ciphertext>",
  "server_eval_ms": 1.24
}
```

### Cek saldo — `GET /api/balance/:userId`

Ganti `:userId` dengan ID pengguna yang sudah di-*URL-encode*, misalnya `/api/balance/alice`. Dekripsi `balance_ct_b64` di browser untuk melihat saldo.

**Response `200 OK`**

```json
{
  "user_id": "alice",
  "balance_ct_b64": "<Base64 SEAL Ciphertext>",
  "ckks_profile": "standard_8192"
}
```

### Isi saldo — `POST /api/topup`

Enkripsi nominal isi saldo dengan *public key* akun. Server menyelaraskan *modulus level* dan *scale* sebelum menjumlahkan saldo lama dengan nominal tersebut, lalu menyimpan dan mengembalikan saldo baru.

**Request body**

```json
{
  "user_id": "alice",
  "amount_ct_b64": "<Base64 SEAL Ciphertext Enc_pk(amount)>"
}
```

**Response `200 OK`**

```json
{
  "user_id": "alice",
  "balance_ct_b64": "<Base64 SEAL Ciphertext>",
  "server_eval_ms": 2.15
}
```

### Pembelian — `POST /api/transact`

Kirim `product_id` dan `discount_code` sesuai katalog. Gunakan `NONE` untuk pembelian tanpa diskon. Enkripsi jumlah barang di `quantity_ct_b64`. Untuk `metadata_ct_b64`, enkripsi vektor `[ID numerik produk, jumlah barang, ID numerik diskon]` dalam urutan itu.

**Request body**

```json
{
  "user_id": "alice",
  "product_id": "CAKE-STRW",
  "discount_code": "REF10_500",
  "quantity_ct_b64": "<Base64 SEAL Ciphertext Enc_pk(q)>",
  "metadata_ct_b64": "<Base64 SEAL Ciphertext Enc_pk([prod_num_id, q, disc_num_id])>"
}
```

**Tagihan = harga satuan × jumlah barang × (1 − proporsi diskon) − potongan tetap.** Proporsi diskon berkisar dari 0 sampai 1 dan potongan tetap minimal 0. Server menjalankan *relinearization* dan *rescaling* setelah setiap perkalian ciphertext. Saldo kemudian berkurang sebesar tagihan dan bisa menjadi negatif. Server menyimpan saldo baru dan catatan pembelian dalam satu transaksi.

**Response `200 OK`**

```json
{
  "transaction_id": "3b65b523-cdd2-46fb-8841-27ebbd62194b",
  "user_id": "alice",
  "bill_ct_b64": "<Base64 SEAL Ciphertext c_t>",
  "balance_ct_b64": "<Base64 SEAL Ciphertext c_b'>",
  "timestamp": "2026-11-21T07:45:00.000Z",
  "server_eval_ms": 14.82
}
```

Server memberi setiap pembelian `transaction_id` berupa UUID v4. Gunakan ID ini untuk mencocokkan pembelian dengan entri riwayatnya.

> Pada Tabel 2.4 spesifikasi tugas, frasa “ciphertext nominal pengisian saldo” di baris `Transact` adalah salah tulis. Format pembelian mengikuti bagian 2.2 dan 2.4 (hlm. 14, 18–20, Algoritma 1).

### Riwayat pembelian — `GET /api/transactions/:userId`

Ganti `:userId` dengan ID pengguna, misalnya `/api/transactions/alice`. Setiap entri memuat ID transaksi, waktu pembelian, serta ciphertext metadata dan tagihan.

**Response `200 OK`**

```json
{
  "user_id": "alice",
  "transactions": [
    {
      "transaction_id": "3b65b523-cdd2-46fb-8841-27ebbd62194b",
      "timestamp": "2026-11-21T07:45:00.000Z",
      "metadata_ct_b64": "<Base64 SEAL Ciphertext>",
      "bill_ct_b64": "<Base64 SEAL Ciphertext>"
    }
  ]
}
```

### Hitung beberapa tagihan sekaligus (SIMD) — `POST /api/batch-transact`

Setiap slot mewakili satu pembelian. Enkripsi vektor jumlah barang menjadi satu ciphertext `quantities_ct_b64`. Slot sisanya diisi nol (*zero-padding*). Server menghitung tagihan per slot dengan rumus pembelian yang sama tanpa mengubah saldo atau riwayat.

Isi `batch_size` dengan jumlah entri di `items`, minimal 1 dan maksimal sebanyak slot profil. Nomor `slot_index` harus unik dan mencakup semua indeks dari 0 hingga `batch_size - 1`.

**Request body**

```json
{
  "user_id": "alice",
  "batch_size": 4,
  "items": [
    { "slot_index": 0, "product_id": "CAKE-STRW", "discount_code": "REF10_500" },
    { "slot_index": 1, "product_id": "CAKE-CHOC", "discount_code": "NONE" },
    { "slot_index": 2, "product_id": "CAKE-MTC", "discount_code": "PERCENT15" },
    { "slot_index": 3, "product_id": "COFF-ESP", "discount_code": "FLAT2500" }
  ],
  "quantities_ct_b64": "<Base64 SEAL Ciphertext Enc_pk([q0, q1, q2, q3, 0, ...])>"
}
```

**Response `200 OK`**

```json
{
  "user_id": "alice",
  "batch_size": 4,
  "bills_ct_b64": "<Base64 SEAL Ciphertext Enc([t0, t1, t2, t3, ...])>",
  "server_eval_ms": 15.10
}
```
