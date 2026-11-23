# Tabel Pengujian U01-U10

`npm test` yang dijalankan menghasilkan 36 pengujian lulus dan 2 benchmark
dilewati tanpa pengujian gagal. Bukti: keluaran `npm test` yang dijalankan pada
23 November 2026.

| ID | Kategori | Masukan | Langkah | Hasil diharapkan | Hasil aktual | Bukti |
|---|---|---|---|---|---|---|
| U01 | Aktivasi akun dan saldo awal nol | Akun baru, parameter profil, kunci publik, kunci relinearisasi, dan saldo awal | Aktivasi akun lalu baca saldo awal | Akun aktif dan saldo awal bernilai nol | Belum diuji menunggu backend dan frontend terhubung | Tabel 2.5 dan 2.6 spesifikasi, serta keluaran `npm test` yang tidak menjalankan integrasi backend |
| U02 | Persistensi kunci dan sesi | Parameter, kunci rahasia, kunci publik, kunci relinearisasi, dan identitas sesi | Simpan artefak, buka sesi kembali, lalu muat ulang kunci yang sama | Kunci dan sesi yang dipakai tetap konsisten setelah pemuatan ulang | Belum diuji menunggu backend dan frontend terhubung | Tabel 2.5 dan 2.6 spesifikasi |
| U03 | Isolasi antarpengguna | Dua akun berkunci berbeda, misalnya Alice dan Bob | Enkripsi saldo dengan Alice lalu dekripsi dengan kunci Alice dan kunci Bob | Kunci Bob tidak dapat memulihkan ciphertext milik Alice | Teruji pada tingkat kripto lewat `frontend/tests/ckksFlow.test.ts`: kunci Bob tidak memulihkan nilai Alice, belum teruji pada tingkat sistem | `frontend/tests/ckksFlow.test.ts`, pengujian isolasi kunci Alice/Bob |
| U04 | Top up berulang | Saldo awal 50.000, nominal 1.000, 2345,67, 500,5, 1234, dan 19,83 | Jalankan lima top up berurutan lalu dekripsi saldo setelah tiap top up | Saldo akhir mengikuti jumlah acuan dan galat tetap di bawah 0,05 | Lulus pada kedua profil; pada keluaran terbaru, urutan lima Topup pada `standard_8192` menghasilkan galat terbesar 4,58·10⁻⁹ pada langkah kelima, sedangkan urutan pada `high_precision_16384` menghasilkan galat terbesar 1,46·10⁻¹⁰ pada urutan kelima | `tests/topup.test.ts`, keluaran `npm test` terbaru |
| U05 | Transaksi dan riwayat | Saldo 100.000, kuantitas 2, harga 12500, diskon 0,1, dan potongan 500 | Jalankan transaksi, hitung tagihan dan saldo, lalu ambil riwayat transaksi | Tagihan sekitar 22000, saldo sekitar 78000, dan riwayat dapat dibaca | Bagian perhitungan transaksi lulus dengan galat sekitar 2,92·10⁻⁶ pada pengukuran terbaru; pengujian riwayat lintas backend/frontend belum diuji | `tests/transact.test.ts`, keluaran `npm test` terbaru; tidak ada pengujian riwayat backend pada keluaran evaluator |
| U06 | Saldo tidak mencukupi | Saldo 100.000, kuantitas 10, harga 12500, diskon 0, dan potongan 500 | Jalankan transaksi tanpa pemeriksaan kecukupan lalu dekripsi tagihan dan saldo | Tidak ada penolakan kecukupan, tagihan sekitar 124500, dan saldo menjadi sekitar -24500 | Lulus pada kedua profil; pada pengukuran terbaru galat tagihan dan saldo `standard_8192` masing-masing 9,50·10⁻⁵ dan 9,50·10⁻⁵, sedangkan `high_precision_16384` masing-masing 3,29·10⁻⁶ dan 3,29·10⁻⁶ | `tests/transact.test.ts`, keluaran `npm test` terbaru |
| U07 | Batas kedalaman perkalian | Nilai awal 1,5 dan faktor berulang 1,1 untuk empat tahap perkalian | Kalikan, relinearisasi, dan rescale pada setiap tahap lalu dekripsi hasil | `standard_8192` mendukung dua perkalian; `high_precision_16384` mendukung tiga perkalian | Pada pengukuran terbaru, `standard_8192` berhasil tahap 1 dan 2 lalu tahap 3 dan 4 gagal; `high_precision_16384` berhasil tahap 1 sampai 3 lalu tahap 4 gagal. Pesan tahap gagal adalah `scale out of bounds` | `tests/u07.test.ts`, keluaran `npm test` terbaru |
| U08 | Muatan dan ciphertext tidak valid | String Base64 rusak, ciphertext terpotong, dan ciphertext hasil mutasi karakter | Panggil `load` atau evaluator lalu dekripsi hasil bila muatan diterima | Muatan rusak ditolak dengan baik; muatan yang lolos tidak boleh dianggap utuh secara integritas | Base64 rusak ditolak. Ciphertext terpotong ditolak pada kedua profil dalam keluaran terbaru. Mutasi karakter kadang diterima dan menghasilkan nilai sampah. Pada pengukuran terbaru, mutasi Topup menghasilkan 5 penerimaan pada `standard_8192` dan 14 penerimaan pada `high_precision_16384`; jumlah penerimaan dan penolakan dapat berubah antarjalankan karena enkripsi acak | `tests/topup.test.ts`, `tests/transact.test.ts`, keluaran `npm test` terbaru |
| U09 | Kunci evaluasi berbeda | Akun Alice dan Bob pada profil yang sama | Muat kunci relinearisasi Bob pada konteks Alice, jalankan Transact, lalu dekripsi dengan kunci rahasia Alice dan bandingkan dengan kunci Alice yang benar | Kunci evaluasi Bob harus tidak menghasilkan tagihan atau saldo Alice yang benar | Pustaka tidak melempar galat pada pengujian. Pada pengukuran terbaru, `standard_8192` menghasilkan galat tagihan dan saldo sekitar 3,71·10⁶. Pada `high_precision_16384`, galat tagihan dan saldo sekitar 3,23·10¹⁹. Kunci Alice menghasilkan galat kurang dari 0,05 | `tests/u09.test.ts`, keluaran `npm test` terbaru |
| U10 | Akun belum aktif | Permintaan data atau operasi untuk akun yang belum diaktifkan | Aktifkan atau akses akun lalu periksa respons backend | Akun belum aktif menghasilkan HTTP 400 atau 404 | Belum diuji menunggu backend dan frontend terhubung | Tabel 2.5 dan 2.6 spesifikasi |
| Batas galat | Ambang ketepatan numerik | Nilai acuan dan hasil dekripsi | Bandingkan galat absolut hasil dekripsi dengan ambang tes | Hasil dianggap lolos jika galat absolut kurang dari 0,05 | Ambang tertulis pada tes adalah 0,05 | `tests/topup.test.ts`, `tests/transact.test.ts`, `tests/u07.test.ts`, `tests/u09.test.ts`, `tests/valueRange.test.ts`, dan `tests/tamper.test.ts` |

## Uji tambahan integritas

Pergeseran saldo diuji dengan saldo awal 80.000 dan ciphertext konstanta 5000
yang dienkripsi oleh kunci publik Alice. Hasil dekripsi bernilai
85000,00000000154 pada keluaran terbaru dan galatnya
1,57·10⁻⁹. Uji ini tidak mengungkap manipulasi kepada klien.

Pemutaran ulang saldo lama diuji dengan menyimpan saldo 85000 setelah top up
lalu menjalankan Transact sehingga saldo terbaru sekitar 63000. Saldo lama
didekripsi sebagai 84999,99999999991 dengan galat
8,73·10⁻¹¹, sedangkan saldo terbaru didekripsi sebagai
63000,00002232987 dengan galat 2,23·10⁻⁵. Klien menerima kedua
nilai sebagai ciphertext yang sah dan tidak dapat membedakan rollback.

Bukti uji tambahan:
`tests/tamper.test.ts`, keluaran `npm test` terbaru.

## Hasil akurasi rangkaian

Pengukuran lima belas operasi pada lima rangkaian masing-masing tercatat pada
`bench/results/accuracy.json`. Galat absolut terbesar pada data tersebut adalah
2,99·10⁻⁴ untuk `standard_8192` dan
2,84·10⁻⁵ untuk `high_precision_16384`.

Pengukuran rentang nilai tercatat pada `bench/results/value-range.json`.
Pada `standard_8192`, Transact lolos sampai 2·10^9 dan gagal pada 3·10^9.
Pada `high_precision_16384`, Transact dan Topup serta Topup pada
`standard_8192` lolos sampai 10^15 dalam daftar uji.
