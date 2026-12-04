# Hasil U02 lewat antarmuka web

Pengujian dilakukan pada 3 Desember 2026 melalui antarmuka web di *browser*
bawaan aplikasi desktop (Chrome/156) dengan *server* lokal dan basis data
sementara. Nilai acuan: top up 100000, lalu satu transaksi `CAKE-STRW` 2 dengan
`REF10_500`, sehingga tagihan 22000 dan saldo 78000.

Menjalankan ulang berarti tab ditutup, *server* klien dan *server* API
dihentikan, lalu keduanya dinyalakan lagi.

| Profil | Langkah | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| `standard_8192` | Jalankan ulang klien dan *server*, CheckBalance, GetTransact | Saldo dan riwayat tetap terdekripsi | Saldo 78000,0000314772. Riwayat 1 transaksi `9d1ef7dd-b18a-4ed4-a3bc-60b008f2d467`, tagihan 21999,99996852 | Lulus |
| `standard_8192` | Ekspor kunci, hapus akun dari *browser*, impor berkas, CheckBalance, GetTransact | Saldo dan riwayat terdekripsi tanpa kunci baru | Impor diterima, `keygen_ms` 0. Saldo 78000,0000314772 dan riwayat yang sama | Lulus |
| `high_precision_16384` | Jalankan ulang klien dan *server*, CheckBalance, GetTransact | Saldo dan riwayat tetap terdekripsi | Saldo 78000,0000007773. Riwayat 1 transaksi `c2d40b36-ed33-462e-a94e-a7acca4be906`, tagihan 21999,99999922 | Lulus |
| `high_precision_16384` | Ekspor kunci, hapus akun dari *browser*, impor berkas, CheckBalance, GetTransact | Saldo dan riwayat terdekripsi tanpa kunci baru | Impor diterima, `keygen_ms` 0. Saldo 78000,0000007773 dan riwayat yang sama | Lulus |

## Cakupan

- Isi berkas ekspor diambil langsung dari tombol ekspor aplikasi dan dimasukkan
  ke kolom impor lewat skrip. Penyimpanan berkas ke diska dan dialog pemilihan
  berkas tidak diuji.
- Penutupan seluruh aplikasi *browser* tidak diuji.

## Kapasitas penyimpanan klien

Kunci disimpan di `localStorage`. Satu akun `standard_8192` memakai sekitar 3
juta karakter, sedangkan satu akun `high_precision_16384` sekitar 9,9 juta
karakter. Di *browser* yang dipakai pada pengujian ini kedua akun tersimpan.
Di Google Chrome biasa, akun sebesar itu tidak tersimpan. Hasil pengujiannya
dicatat di `uji-antarmuka-chrome.md`.
