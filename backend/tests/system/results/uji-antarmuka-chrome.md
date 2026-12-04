# Hasil uji antarmuka web di Google Chrome

Pengujian dilakukan pada 3 Desember 2026 di Chrome 158 pada Windows, dengan
*server* lokal dan basis data sementara. Kontrol antarmuka dijalankan lewat
skrip pada halaman aplikasi.

## Penyimpanan kunci di `localStorage` (temuan)

Kapasitas yang terukur pada satu *origin* adalah 5.000.000 karakter. Penulisan
5.250.000 karakter ditolak dengan `QuotaExceededError`.

| Kasus | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|
| Aktivasi akun pertama `high_precision_16384` | Akun aktif dan kunci tersimpan | *Server* mengaktifkan akun (CheckBalance HTTP 200), tetapi klien menampilkan galat kuota. Sesudah halaman dimuat ulang, akun tidak ada di klien | Gagal |
| Aktivasi akun kedua `standard_8192` | Akun aktif dan kunci tersimpan | Galat kuota yang sama. Sesudah halaman dimuat ulang, hanya akun pertama yang tersisa | Gagal |
| Aktivasi ulang ID yang kuncinya hilang | | HTTP 409 "Akun sudah aktif.", sehingga ID tersebut tidak dapat dipakai lagi | Tercatat |

Satu akun `standard_8192` memakai sekitar 3 juta karakter.

## Alur dengan satu akun `standard_8192`

| Skenario | Masukan dan langkah | Hasil aktual | Status |
|---|---|---|---|
| U01 | Aktivasi, CheckBalance | Rp 0,00 (nilai mentah 0,0000000003) | Lulus |
| U04 | Top up 100000 lalu 12345,67 | Rp 100.000,00 lalu Rp 112.345,67 | Lulus |
| Validasi klien | Top up 0 dan -500, kuantitas 0 | Ditolak di klien, saldo tidak berubah | Lulus |
| U05 | `CAKE-STRW` 2 `REF10_500`, `CAKE-MTC` 1 `PERCENT15`, `COFF-ESP` 2 `FLAT2500`, `TEA-EARL` 3 `VIP20_1000`, `CAKE-CHOC` 1 `NONE`, lalu GetTransact | Tagihan 22000,0000226, 27625,4250057, 35000,4999568, 35000,0000060, dan 25000,0000086. Lima entri riwayat dengan metadata sesuai | Lulus |
| U06 | Dua transaksi terakhir melampaui saldo | Peringatan saldo negatif, nilai mentah akhir -32280,2549996 (acuan -32280,255) | Lulus |
| U03 | Saldo akun A didekripsi dengan kunci akun B pada tab Key Vault | 6979812,17, tidak sama dengan saldo A. Akun B hanya ada di memori karena galat kuota | Tercatat |
| U02 | Muat ulang halaman, lalu ekspor, hapus akun, dan impor | Saldo dan lima entri riwayat tetap terdekripsi | Lulus |
| U10 | Kunci diimpor dengan ID yang belum aktif, lalu CheckBalance dan Topup | "Akun belum aktif." pada keduanya | Lulus |
| Bonus SIMD | 8 tagihan dalam satu *ciphertext* | Delapan tagihan sesuai acuan, galat absolut terbesar 1,447·10⁻⁴ | Lulus |
| Tab metrik | Buka sesudah aktivasi dan CheckBalance | Baris `keygen` dan `check_balance` tampil | Lulus |

## Sesudah kunci dipindahkan ke IndexedDB

Kunci akun kemudian disimpan di IndexedDB (`frontend/src/services/accountStorage.ts`)
dan diuji ulang pada 3 Desember 2026 di Chrome yang sama.

| Kasus | Hasil aktual | Status |
|---|---|---|
| Aktivasi `high_precision_16384`, lalu dua akun `standard_8192` | Ketiganya aktif dan tersimpan (sekitar 9,9 juta, 3,3 juta, dan 3,3 juta karakter) | Lulus |
| Muat ulang halaman | Ketiga akun dan akun aktif tetap ada | Lulus |
| Top up 100000, transaksi `CAKE-STRW` 2 `REF10_500`, GetTransact pada akun `high_precision_16384` | Tagihan 22000, saldo 78000, satu riwayat terdekripsi | Lulus |
| Aktivasi ulang ID yang sudah ada | "Akun sudah aktif.", kunci lama tidak tertimpa dan saldo tetap terdekripsi | Lulus |
| Hapus akun, lalu impor berkas gabungan | Akun hilang dari daftar, kemudian saldo 0 terdekripsi sesudah impor | Lulus |
| Permintaan Topup dan Transact yang sama dikirim ulang | Keduanya diproses lagi: saldo 78000 menjadi 156000 dan riwayat menjadi dua | Tercatat |

Pemindahan akun lama dari `localStorage` diperiksa di *browser* berbasis
Chromium 156 yang masih menyimpan dua akun `standard_8192`. Keduanya berpindah ke
IndexedDB beserta kuncinya dan entri `localStorage` terhapus.

## Tidak dicakup

Penyimpanan berkas ekspor ke diska dan dialog pemilihan berkas tidak diuji. Isi
ekspor diambil langsung dari tombol aplikasi dan dimasukkan ke kolom impor lewat
skrip.
