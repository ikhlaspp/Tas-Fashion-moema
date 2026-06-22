# 04. Kelola Pesanan (Orders)

**URL:** `/admin/dashboard/orders`

Menu ini untuk **melihat dan memproses pesanan** yang masuk dari website.

## Alur Pesanan di MOEMA

```
Pelanggan checkout di website
         ↓
Pesanan masuk ke Admin (status: pending)
         ↓
Pelanggan transfer + konfirmasi via WhatsApp
         ↓
Staff ubah Payment Status → paid
         ↓
Staff packing & kirim
         ↓
Staff input Tracking Number
Staff ubah Shipping Status → shipped
         ↓
Paket sampai
         ↓
Staff ubah Shipping Status → delivered
```

## Halaman List Orders

Tabel berisi semua pesanan, diurutkan dari **paling baru di atas**.

Kolom:
| Kolom | Arti |
|-------|------|
| **Order ID** | ID unik pesanan (8 char pertama ditampilkan) |
| **Customer** | Nama & email pelanggan |
| **Total** | Total pesanan (Rp) |
| **Payment** | Status pembayaran: `pending` / `paid` / `failed` |
| **Shipping** | Status pengiriman: `idle` / `processing` / `shipped` / `delivered` |
| **Date** | Tanggal pesanan |
| **Actions** | Tombol **View** → buka detail |

## Halaman Detail Order

Klik **View** pada baris order → masuk ke halaman detail. Ada 4 bagian:

### 1. Customer Information
- Nama, Email, Phone, Alamat, Tanggal order.
- **Data ini read-only.** Kalau pelanggan minta ganti alamat, catat terpisah,
  jangan edit di database.

### 2. Order Summary
- Subtotal, Shipping Fee, Total
- Payment Status, Shipping Status, Tracking Number

### 3. Ordered Items
Tabel barang yang dipesan: foto, nama produk, qty, harga, total per item.

### 4. Update Order Status (Form)
**Bagian paling penting — tempat staff kerja.**

Field yang bisa diubah:
- **Payment Status**: dropdown `pending / paid / failed`
- **Shipping Status**: dropdown `idle / processing / shipped / delivered`
- **Tracking Number**: input text (nomor resi ekspedisi)

Klik **Save** untuk simpan.

## SOP Harian: Proses Pesanan Baru

### Pagi (cek pesanan semalam)

1. Buka **Orders** → urutkan berdasarkan Date terbaru.
2. Cari yang **Payment: pending**.
3. Cek WhatsApp / rekening: apakah sudah ada bukti transfer?
4. Kalau **SUDAH transfer**:
   - Klik **View** → di form Update, ubah **Payment Status** ke `paid`.
   - Ubah **Shipping Status** ke `processing`.
   - Klik **Save**.
   - Sistem mengecek dan mengurangi stok secara atomik. Kalau stok sudah tidak
     cukup, status tidak berubah; jangan menjanjikan barang sebelum koordinasi
     dengan owner.
5. Kalau **BELUM transfer** setelah 24 jam:
   - Follow up via WhatsApp.
   - Kalau 48 jam masih belum → konfirmasi ke owner, bisa di-set `failed`.

### Siang (proses pengiriman)

1. Pesanan yang `paid` + `processing` → siap dikirim.
2. Packing barang sesuai **Ordered Items**.
3. Bawa ke ekspedisi, dapat nomor resi.
4. Buka order di admin → isi **Tracking Number**.
5. Ubah **Shipping Status** ke `shipped`.
6. Klik **Save**.
7. Kirim nomor resi ke pelanggan via WhatsApp.

### Setelah Paket Sampai

1. Konfirmasi dari pelanggan / cek status resi di website ekspedisi.
2. Buka order → ubah **Shipping Status** ke `delivered`.
3. Klik **Save**.

## Arti Setiap Status

### Payment Status
| Status | Arti | Kapan Dipakai |
|--------|------|---------------|
| `pending` | Belum bayar | Default saat order masuk |
| `paid` | Sudah lunas | Setelah bukti transfer diverifikasi |
| `failed` | Gagal bayar | Pelanggan batal / timeout |

### Shipping Status
| Status | Arti | Kapan Dipakai |
|--------|------|---------------|
| `idle` | Belum diproses | Default saat order masuk |
| `processing` | Sedang disiapkan/packing | Setelah payment paid |
| `shipped` | Sudah dikirim, ada resi | Setelah dibawa ke ekspedisi |
| `delivered` | Sudah sampai pelanggan | Setelah konfirmasi diterima |

## Aturan Penting

- **Jangan hapus order.** Kalau ada kesalahan, set status ke `failed` saja.
- **Stok belum berkurang saat checkout.** Stok baru berkurang otomatis setelah
  staff memverifikasi transfer dan mengubah payment menjadi `paid`.
- Shipping selain `idle` hanya boleh dipilih jika payment `paid`.
- Jangan mengembalikan status `paid` ke `pending`; gunakan `failed` untuk
  pembatalan sebelum barang dikirim.
- **Tracking number harus diisi** sebelum `shipped`.
- **Kalau ragu soal status** → tanya owner sebelum ubah.
- **Screenshot bukti transfer disimpan** di folder terpisah (bukan di admin).

## Skenario Khusus

### Pelanggan Batal

1. Buka order → ubah Payment Status ke `failed`.
2. Shipping Status biarkan `idle`.
3. Tambah catatan internal (catat di spreadsheet terpisah kalau perlu).
4. Kalau sebelumnya sudah `paid` tetapi belum dikirim, stok otomatis
   dikembalikan saat status berubah ke `failed`.

### Barang Rusak di Ekspedisi

1. Kontak pelanggan, minta foto.
2. Order status tetap (jangan ubah).
3. Koordinasi retur/replace — ini kebijakan owner, bukan teknis admin.

### Salah Input Produk

Kalau pelanggan salah pilih warna/model:
1. Hubungi via WhatsApp.
2. Kalau belum `shipped` → kesepakatan tukar produk.
3. Admin: biarkan order as-is, dokumentasikan di luar sistem.
