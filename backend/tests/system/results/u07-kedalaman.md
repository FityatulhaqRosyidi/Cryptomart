# Hasil u07-kedalaman

Perkalian beruntun pada evaluator tanpa bootstrapping, nilai awal 1,5 dikalikan 1,1 tiap tahap. Batas galat absolut 0.05.

- waktu: 2026-12-03T11:38:28.023Z
- sistem: Linux 5.15.167.4-microsoft-standard-WSL2
- prosesor: 11th Gen Intel(R) Core(TM) i5-1155G7 @ 2.50GHz
- node: v22.23.1
- node_seal: 5.1.7

| Skenario | Profil | Masukan | Langkah | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|---|---|
| U07 | standard_8192 | Perkalian ke-1 | Multiply, relinearize, rescale | Level dan skala tercatat, penolakan pustaka atau galat melampaui batas saat kapasitas habis | level 1, log2 skala 40.000000, nilai 1.6500002205917756, galat 2.21e-7 | Tercatat |
| U07 | standard_8192 | Perkalian ke-2 | Multiply, relinearize, rescale | Level dan skala tercatat, penolakan pustaka atau galat melampaui batas saat kapasitas habis | level 0, log2 skala 40.000000, nilai 1.8150014578848312, galat 1.46e-6 | Tercatat |
| U07 | standard_8192 | Perkalian ke-3 | Multiply, relinearize, rescale | Level dan skala tercatat, penolakan pustaka atau galat melampaui batas saat kapasitas habis | level 0, log2 skala 100.000000, ditolak pustaka: scale out of bounds | Tercatat |
| U07 | standard_8192 | Perkalian ke-4 | Multiply, relinearize, rescale | Level dan skala tercatat, penolakan pustaka atau galat melampaui batas saat kapasitas habis | level 0, log2 skala 160.000000, ditolak pustaka: scale out of bounds | Tercatat |
| U07 | high_precision_16384 | Perkalian ke-1 | Multiply, relinearize, rescale | Level dan skala tercatat, penolakan pustaka atau galat melampaui batas saat kapasitas habis | level 2, log2 skala 45.000000, nilai 1.6500000442771294, galat 4.43e-8 | Tercatat |
| U07 | high_precision_16384 | Perkalian ke-2 | Multiply, relinearize, rescale | Level dan skala tercatat, penolakan pustaka atau galat melampaui batas saat kapasitas habis | level 1, log2 skala 45.000000, nilai 1.8150001079519866, galat 1.08e-7 | Tercatat |
| U07 | high_precision_16384 | Perkalian ke-3 | Multiply, relinearize, rescale | Level dan skala tercatat, penolakan pustaka atau galat melampaui batas saat kapasitas habis | level 0, log2 skala 45.000000, nilai 1.996500217607191, galat 2.18e-7 | Tercatat |
| U07 | high_precision_16384 | Perkalian ke-4 | Multiply, relinearize, rescale | Level dan skala tercatat, penolakan pustaka atau galat melampaui batas saat kapasitas habis | level 0, log2 skala 105.000000, ditolak pustaka: scale out of bounds | Tercatat |
