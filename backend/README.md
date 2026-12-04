# Evaluator CKKS untuk *Backend*

## Deskripsi

Modul evaluator CKKS ini berjalan di sisi *server* dan menggunakan pustaka
`node-seal` 5.1.7. Modul ini hanya memuat parameter enkripsi, kunci publik,
kunci relinearisasi, dan *ciphertext*. Tes memakai kunci rahasia uji hanya untuk
memverifikasi hasil dekripsi dan modul evaluator sendiri tidak pernah memuat
atau menurunkan kunci rahasia.

Pengujian dijalankan dengan Node `v22.23.1`.

## Antarmuka untuk *Backend*

*Backend* dapat mengimpor ekspor publik dari `src/index.ts`:

```ts
import {
  EvaluatorInputError,
  evaluateTopup,
  evaluateTransact,
  loadEvaluatorContext,
  type EvaluatorContext,
  type TransactResult,
} from './src/index'
```

Antarmuka yang tersedia memiliki tanda tangan berikut.

```ts
async function loadEvaluatorContext(
  paramsB64: string,
  publicKeyB64: string,
  relinKeyB64: string
): Promise<EvaluatorContext>
```

`loadEvaluatorContext` memuat `EncryptionParameters` dari Base64, membuat
`Context` pada level keamanan `tc128`, memeriksa profil yang diizinkan, dan
memuat kunci publik serta kunci relinearisasi. Fungsi ini bersifat *asynchronous*
karena menginisialisasi pustaka `node-seal`.

```ts
async function evaluateTopup(
  evaluatorContext: EvaluatorContext,
  balanceB64: string,
  nominalB64: string
): Promise<string>
```

`evaluateTopup` bersifat *asynchronous* dan mengembalikan saldo baru sebagai
Base64. Pemanggilan harus membuang objek konteks setelah penggunaan selesai
dengan `dispose()`.

```ts
interface TransactResult {
  billB64: string
  balanceB64: string
}

function evaluateTransact(
  evaluatorContext: EvaluatorContext,
  balanceB64: string,
  quantityB64: string,
  p: number,
  d: number,
  k: number
): TransactResult
```

`evaluateTransact` bersifat *sinkron* dan mengembalikan `billB64` serta
`balanceB64` sebagai Base64. Parameter `p` adalah harga, `d` adalah diskon
persentase antara 0 dan 1, dan `k` adalah potongan tetap yang dikurangkan dari
tagihan.

Contoh penggunaan:

```ts
const evaluatorContext = await loadEvaluatorContext(
  paramsB64,
  publicKeyB64,
  relinKeyB64
)

try {
  const balanceAfterTopup = await evaluateTopup(
    evaluatorContext,
    balanceB64,
    nominalB64
  )

  const transaction = evaluateTransact(
    evaluatorContext,
    balanceAfterTopup,
    quantityB64,
    12500,
    0.1,
    500
  )
} finally {
  evaluatorContext.dispose()
}
```

## Pemetaan Galat

`EvaluatorInputError` merupakan `Error` dengan `name =
'EvaluatorInputError'`.

| Kondisi | Respons *backend* |
|---|---|
| Base64 atau `ciphertext` gagal dimuat | HTTP 400 |
| Parameter gagal dimuat | HTTP 400 |
| Parameter tidak lolos pemeriksaan `tc128` | HTTP 400 |
| Parameter berada di luar daftar profil | HTTP 400 |
| Kunci publik gagal dimuat | HTTP 400 |
| Kunci relinearisasi gagal dimuat | HTTP 400 |
| Skala atau level operand tidak cocok | HTTP 400 |
| Galat internal seperti kegagalan pustaka yang tidak dikenali | HTTP 500 |

Pencocokan pesan spesifik dari pustaka dijelaskan pada bagian Batasan.
Galat lain tetap dilempar sebagai galat biasa.

## Profil Parameter

Daftar profil berasal dari `profiles.json`.

| Profil | Derajat polinomial | Rantai modulus dalam bit | Skala |
|---|---:|---|---:|
| `standard_8192` | 8192 | `[60, 40, 40, 60]` | 2^40 |
| `high_precision_16384` | 16384 | `[60, 45, 45, 45, 60]` | 2^45 |

`loadEvaluatorContext` membandingkan derajat polinomial dan prima
`coeffModulus` dengan hasil yang dibuat untuk setiap profil yang diizinkan.
Parameter dengan derajat atau rantai modulus lain ditolak meskipun aman secara
kriptografi.

## Catatan untuk *Backend*

### Ukuran Activate

*Endpoint* Activate membawa parameter, kunci publik, kunci relinearisasi, dan
saldo awal terenkripsi. Ukuran biner dan Base64 yang diukur untuk representasi
artefak adalah sebagai berikut.

| Artefak | `standard_8192` biner | `standard_8192` Base64 | `high_precision_16384` biner | `high_precision_16384` Base64 |
|---|---:|---:|---:|---:|
| Parameter | 85 byte | 116 byte | 86 byte | 116 byte |
| Kunci publik | 470522 byte | 627364 byte | 1185132 byte | 1580176 byte |
| Kunci relinearisasi | 1407134 byte | 1876180 byte | 4740754 byte | 6321008 byte |
| Saldo | 334474 byte | 445968 byte | 922920 byte | 1230560 byte |

Dengan memakai ukuran Base64 untuk empat artefak yang disebutkan,
gabungan `standard_8192` adalah 2949628 byte. Gabungan
`high_precision_16384` adalah 9131860 byte.

Total Base64 yang dikirim saat `Activate` sekitar 2,9 MB untuk
`standard_8192` dan sekitar 9,1 MB untuk `high_precision_16384`, sehingga
batas ukuran *body* JSON di *backend* harus di atas angka itu. Evaluator tidak
menentukan batas ukuran *body* JSON.

### Waktu Eksekusi

`evaluateTransact` *sinkron* dan menggabungkan perkalian, `relinearize`,
`rescaleToNext`, penyelarasan, serta pengurangan. Karena itu, pemanggilan
*sinkron* dapat memblokir *event loop* Node.

Konteks sebaiknya disimpan dalam *cache* per *user* agar parameter dan kunci
tidak dimuat berulang kali. Konteks wajib dipanggil `dispose()` agar objek
SEAL dibebaskan.
Evaluasi satu permintaan dapat memakai konteks yang sudah dimuat.

Pengukuran pada Node `v22.23.1`, Linux WSL2, CPU `11th Gen Intel(R) Core(TM)
i5-1155G7`, dan `node-seal` 5.1.7 menghasilkan data berikut.

| Kasus | Profil | Median | P95 *nearest-rank* |
|---|---|---:|---:|
| `evaluateTopup` | `standard_8192` | 16,5 ms | 23,3 ms |
| `evaluateTransact` | `standard_8192` | 68,5 ms | 78,7 ms |
| `evaluateTopup` | `high_precision_16384` | 55,7 ms | 114,4 ms |
| `evaluateTransact` | `high_precision_16384` | 197,3 ms | 241,7 ms |

Angka tersebut berasal dari 30 pengulangan setelah 5 pengulangan pemanasan.
Angka bukan jaminan waktu pada perangkat lain.

### Kedalaman dan Nilai

Profil `standard_8192` mendukung tepat dua perkalian dalam tes kedalaman.
Pada tahap ketiga, operasi gagal dengan `scale out of bounds`.
Profil `high_precision_16384` mendukung tepat tiga perkalian dalam tes yang sama
dan gagal pada tahap keempat dengan `scale out of bounds`.

Pengukuran pada daftar nilai dengan satu ulangan tercatat di
`bench/results/value-range.json`.

Pada `standard_8192`, operasi Transact lolos sampai saldo hasil akhir
2·10⁹ dengan galat 4,2·10⁻⁷ pada pengukuran terdekat yang tercatat.
Nilai Transact gagal pada 3·10⁹ dengan galat 3818335482,0944295.
Pada `standard_8192`, operasi Topup dan kedua kasus pada
`high_precision_16384` lolos sampai 10¹⁵ dalam daftar uji.

Batas Transact berlaku untuk saldo hasil akhir karena evaluateTransact memindahkan
saldo klien ke level modulus terakhir sebelum pengurangan. Evaluator tidak
dapat mendeteksi secara mandiri apabila nilai hasil akhir melewati batas.
Batas pasti profil `standard_8192` berada di antara 2·10^9 dan 3·10^9 pada
daftar pengukuran ini. Pengukuran memakai satu ulangan per nilai sehingga
tidak membuktikan batas kontinu.

## Pengujian dan Benchmark

Tes normal dijalankan dari direktori `backend` dengan:

```sh
npm test
```

Benchmark dijalankan tanpa mengubah *fixture* dan tanpa menyertakannya dalam
`npm test` biasa:

```sh
RUN_BENCH=1 npx vitest run bench/evaluator.bench.test.ts
```

Data mentah dan ringkasan disimpan di `bench/results/raw.json` dan
`bench/results/summary.json`. Ukuran artefak disimpan pada berkas
`bench/results/standard_8192-artifacts.json` dan
`bench/results/high_precision_16384-artifacts.json`.

Waktu pembangkitan kunci, kripto klien, dan *end-to-end* serta ukuran artefak
diukur oleh `bench/client.bench.test.ts` terhadap *server* yang dijalankan sebagai
proses terpisah. Pengukuran ini memakai modul kripto `frontend` dan hasilnya
disimpan di `bench/results/client-e2e.json`:

```sh
RUN_BENCH=1 npx vitest run bench/client.bench.test.ts
```

Pembagian waktu sisi klien menjadi pembangunan konteks SEAL, pemuatan kunci
publik, dan enkripsi diukur dengan perintah berikut. Hasilnya disimpan di
`bench/results/context-split.json`.

```sh
node bench/context-split.mjs
```

Level, skala, dan ukuran *ciphertext* setelah tiap operasi, galat penjumlahan
tanpa penyelarasan, serta uji `Topup` bernilai besar sesudah `Transact`
diperiksa oleh `tests/levelScale.test.ts`. Hasilnya disimpan di
`bench/results/level-scale.json` dengan perintah:

```sh
RUN_BENCH=1 npx vitest run tests/levelScale.test.ts
```

### Skenario U01 sampai U10

U01 sampai U06, U08, dan U10 diuji oleh `tests/system/scenarios.test.ts`
terhadap *server* yang dijalankan sebagai proses terpisah dengan basis data
sementara. U07 dan U09 diuji pada evaluator oleh `tests/u07.test.ts` dan
`tests/u09.test.ts`. Semua skenario dijalankan pada kedua profil dengan
dependensi `backend` dan `frontend` sudah terpasang. Hasilnya disimpan di
`tests/system/results/` dengan perintah:

```sh
SAVE_RESULTS=1 npx vitest run tests/system tests/u07 tests/u09 --maxWorkers=1 --minWorkers=1
```

Pada U02, *restart* klien disimulasikan dengan memuat ulang modul kripto dan
mengimpor berkas kunci. Penutupan *browser* tidak dicakup oleh tes ini.
Pemeriksaan U02 lewat antarmuka web dicatat di `tests/system/results/u02-gui.md`.

## Batasan

- Pencocokan pesan SEAL hanya mengenali `scale mismatch`,
  `encrypted1 and encrypted2 parameter mismatch`, dan `scale out of bounds`.
  Pesan ini bergantung pada versi `node-seal` 5.1.7.
- Kunci relinearisasi dari pasangan kunci lain tidak ditolak oleh pustaka.
  `tests/u09.test.ts` menunjukkan bahwa kunci Bob dapat dipakai pada konteks
  Alice dan menghasilkan penyimpangan besar setelah dekripsi pada kedua profil.
