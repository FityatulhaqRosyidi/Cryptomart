# Hasil u09-kunci-evaluasi

Evaluasi terisolasi dengan saldo 100000, p 12500, q 2, d 0,1, k 500. Batas galat absolut 0.05.

- waktu: 2026-12-03T11:38:48.280Z
- sistem: Linux 5.15.167.4-microsoft-standard-WSL2
- prosesor: 11th Gen Intel(R) Core(TM) i5-1155G7 @ 2.50GHz
- node: v22.23.1
- node_seal: 5.1.7

| Skenario | Profil | Masukan | Langkah | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|---|---|
| U09 | standard_8192 | Ciphertext akun A dengan relinearization key akun B | Evaluasi Transact, dekripsi dengan kunci A, bandingkan dengan kunci A yang benar | Ditolak pustaka atau hasil tidak sesuai acuan | Tanpa galat, galat tagihan 12127680.247626528, galat saldo 13159699.329461157. Dengan kunci yang benar, galat tagihan 0.000004666711902245879, galat saldo 0.000004665125743485987 | Tercatat |
| U09 | high_precision_16384 | Ciphertext akun A dengan relinearization key akun B | Evaluasi Transact, dekripsi dengan kunci A, bandingkan dengan kunci A yang benar | Ditolak pustaka atau hasil tidak sesuai acuan | Tanpa galat, galat tagihan 37659966411813910000, galat saldo 37659966411813910000. Dengan kunci yang benar, galat tagihan 6.303307600319386e-7, galat saldo 6.30388967692852e-7 | Tercatat |
