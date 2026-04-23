# 03. Kelola Produk

**URL:** `/admin/dashboard/products`

Ini menu paling sering dipakai. Untuk **menambah, mengubah, menyembunyikan,
dan menghapus produk** yang ditampilkan di katalog website.

## Struktur Produk MOEMA

Penting dipahami sebelum tambah produk:

- **1 produk = 1 warna dari 1 model.**
  Contoh: model "Elakshi" punya 3 warna (Black, Tan, Ivory) → itu = 3 produk.
- **Base Name (Model)** dipakai untuk mengelompokkan varian.
  Semua varian warna "Elakshi" pakai baseName yang sama: `Elakshi`.
- **SKU** biasanya beda per warna, misal: `ELK-BLK-001`, `ELK-TAN-001`.

## Halaman List Produk

Tampilan tabel berisi semua produk. Kolom yang ditampilkan:
- **Image** → thumbnail
- **Name** → nama produk
- **SKU** → kode produk
- **Price** → harga (Rp)
- **Stock** → jumlah stok tersedia
- **Status** → Active / Archived
- **Actions** → Edit, Archive/Unarchive, Delete

### Fitur di Halaman List

- **Search bar** di atas → cari produk berdasarkan nama/SKU
- **Filter** → tampilkan Active only, Archived only, atau semua
- **Tombol "Add Product"** (pojok kanan atas) → bikin produk baru

## A. Tambah Produk Baru (Satu Model, Banyak Warna Sekaligus)

1. Klik tombol **Add Product** di pojok kanan atas.
2. Halaman "Create New Product" akan muncul dengan form multi-varian.
3. Isi data **SHARED** (dipakai semua varian warna):
   - **Base Name (Model)**: nama model (contoh: `Elakshi`).
     Kalau model sudah pernah dibuat, pilih dari dropdown.
   - **SKU**: kode dasar (contoh: `ELK-001`).
   - **Dimensions**: ukuran tas (contoh: `30 x 20 x 10 cm`).
   - **Category**: pilih dari dropdown (Handbag, Tote, Clutch, dll).
   - **Description**: deskripsi panjang produk.
4. Tambah varian warna dengan tombol **+ Add Variant**. Untuk setiap varian:
   - **Color**: pilih warna dari dropdown (lihat SOP Colors kalau warna belum ada).
   - **Price**: harga jual (Rp, tanpa titik. Contoh: `850000`).
   - **Stock**: jumlah stok awal.
   - **Images**: upload minimal 1 foto (boleh banyak).
5. Ulangi step 4 untuk setiap warna (minimum 1 varian).
6. Klik **Save**.
7. Kalau berhasil → otomatis kembali ke halaman list, produk muncul di tabel.

### Aturan Penting Saat Tambah Produk

- **Foto WAJIB minimal 1 per varian**, format JPG/PNG/WEBP.
- **Price** harus angka positif, tanpa titik/koma. Contoh: `850000` bukan `850.000`.
- **Stock** boleh 0 (pre-order) tapi tidak boleh minus.
- **SKU harus unik.** Kalau SKU sudah ada → akan muncul error.
- Kalau error muncul → baca pesannya, perbaiki, lalu Save ulang.

## B. Edit Produk

1. Di halaman list, klik tombol **Edit** (icon pensil) di baris produk.
2. Halaman edit muncul dengan data ter-isi otomatis.
3. Ubah field yang perlu:
   - Harga naik/turun → ubah **Price**
   - Stok baru datang → ubah **Stock**
   - Foto baru → upload di **New Images**
   - Hapus foto lama → klik icon ❌ di foto
4. Klik **Save**.

### Yang Biasa Diubah Harian

| Skenario | Field yang Diubah |
|----------|-------------------|
| Stok baru datang dari supplier | **Stock** (tambah) |
| Ada yang beli via WA (offline) | **Stock** (kurangi manual) |
| Harga promo | **Price** |
| Foto baru (re-shoot) | **New Images** + hapus yang lama |
| Deskripsi typo | **Description** |

## C. Archive vs Delete — PENTING!

Ada dua cara "menghilangkan" produk:

### Archive (tombol oranye)
- Produk **disembunyikan** dari katalog publik.
- Data tetap ada di database.
- Bisa di-**unarchive** kapanpun → muncul lagi di katalog.
- **Pakai untuk**: stok habis permanen, produk musiman, produk yang di-hold.

### Delete (tombol merah) — HATI-HATI
- Produk **dihapus permanen** dari database.
- **Tidak bisa di-undo.**
- **Hanya pakai untuk**: produk salah input, duplikat, test data.
- Kalau ragu → **Archive saja**.

**Aturan:** *Selalu Archive dulu, Delete hanya kalau benar-benar yakin
dan sudah konfirmasi ke owner.*

## D. Troubleshooting Produk

| Masalah | Solusi |
|---------|--------|
| "SKU already exists" | Ganti SKU jadi unik |
| "At least one product image is required" | Upload minimal 1 foto per varian |
| "Price must be positive" | Harga minimal 1, tanpa titik/koma |
| Produk sudah disave tapi gak muncul di website | Tunggu 10-30 detik (cache), refresh halaman katalog |
| Foto upload gagal | Cek ukuran file (<5MB), format JPG/PNG/WEBP |
