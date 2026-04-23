# 02. Dashboard / Ringkasan

**URL:** `/admin/dashboard`

Ini halaman pertama yang muncul setelah login. Fungsinya: **melihat
angka-angka penting toko dalam sekilas**.

## Yang Ditampilkan

| Kartu | Arti | Dari Mana Angkanya |
|-------|------|---------------------|
| **Total Revenue** | Total pendapatan dari semua pesanan (Rp) | Jumlah kolom `total` semua `Order` |
| **Total Orders** | Jumlah pesanan yang masuk | Hitungan baris di tabel `Order` |
| **Total Products** | Jumlah produk di katalog | Hitungan baris di tabel `Product` |

## Yang Perlu Staff Lakukan

**Dashboard hanya untuk dilihat (read-only). Tidak ada tombol apapun di sini.**

Cara pakai:
1. Login.
2. Lihat 3 kartu: Revenue, Orders, Products.
3. Kalau angka **Total Orders** naik → cek menu **Orders** untuk proses pesanan baru.
4. Kalau angka **Total Products** beda dari yang di ekspektasi → cek menu **Products**.

## Catatan Penting

- **Total Revenue** mencakup semua pesanan (termasuk yang belum dibayar/`pending`).
  Kalau mau lihat revenue yang benar-benar masuk (paid only), buka menu **Orders**
  dan filter manual.
- Angka di dashboard **auto-update** setiap kali halaman direfresh.
- Kalau angka terlihat salah (misal: revenue minus, order count 0 padahal ada order),
  **laporkan ke developer** dengan screenshot.

## Kapan Buka Dashboard

- Pagi hari sebelum mulai kerja → cek ada order baru atau tidak
- Sebelum tutup toko → rekap revenue harian
- Kapanpun diminta owner untuk update singkat
