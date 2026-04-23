# 05. Kelola Showcase (Banner Homepage)

**URL:** `/admin/dashboard/showcase`

Showcase = **banner yang muncul di halaman depan** (homepage) website.
Ada 2 jenis:

## Jenis Showcase

### 1. Hero Jumbotron (position = 0)
- **Banner besar di paling atas homepage** (layar penuh).
- **Hanya boleh ada 1.**
- Rasio gambar: **21:9** (landscape panjang).
- Rekomendasi ukuran: **1920 x 820 px**.

### 2. Category Banners (position ≥ 1)
- **Banner kecil di bawah hero**, ditampilkan dalam grid.
- Bisa banyak (disarankan 3-6).
- Rasio gambar: **4:3**.
- Rekomendasi ukuran: **800 x 600 px**.
- **Position** menentukan urutan: 1 = paling kiri/atas, 2 = selanjutnya, dst.

## Halaman List Showcase

Tampilan kartu terpisah untuk Hero dan Category Banners.
Setiap kartu menampilkan:
- Preview gambar
- Badge **Active** (hijau) atau **Hidden** (abu-abu)
- Judul, subtitle, link URL
- Tombol **Edit** (pensil) dan **Delete** (merah)

## A. Tambah Showcase Baru

1. Klik tombol **Add Showcase** di pojok kanan atas.
2. Isi form:
   - **Title**: judul yang muncul di banner (contoh: `New Arrivals`).
   - **Subtitle**: opsional, teks kecil di bawah judul (contoh: `Spring Collection 2026`).
   - **Link URL**: ke mana banner akan mengarahkan kalau diklik.
     Contoh: `/catalog?category=handbag`
   - **Position**: angka urutan
     - `0` = Hero Jumbotron
     - `1, 2, 3, ...` = Category Banners (makin kecil makin depan)
   - **Is Active**: centang = muncul di website, tidak dicentang = sembunyi.
   - **Image**: upload gambar sesuai rasio di atas.
3. Klik **Save**.

### Tips Membuat Showcase yang Bagus

- **Title pendek**: maksimal 4-5 kata. Contoh bagus: `Spring Edit`, `New Arrivals`.
- **Subtitle deskriptif**: 1 kalimat singkat.
- **Gambar**:
  - Resolusi tinggi, tidak pecah saat dilihat di HP/laptop.
  - Fokus subjek di tengah (bisa terpotong di mobile).
  - Hindari teks yang dibakar ke gambar (lebih baik pakai Title/Subtitle).
- **Link URL** harus valid:
  - `/catalog` → semua katalog
  - `/catalog?category=handbag` → kategori tertentu
  - `/product/elakshi-black` → produk spesifik
  - Jangan link ke luar website kecuali diminta owner.

## B. Edit Showcase

1. Klik **Edit** (icon pensil) di kartu showcase.
2. Form edit muncul dengan data ter-isi.
3. Ubah field yang perlu.
4. Kalau **ganti gambar** → upload gambar baru di field Image (gambar lama otomatis diganti).
5. Kalau **tidak ganti gambar** → biarkan field Image kosong.
6. Klik **Save**.

## C. Sembunyikan Showcase (Tanpa Hapus)

Kalau showcase tidak dipakai sementara tapi mau dipakai lagi nanti:

1. Edit showcase.
2. **Uncheck** field **Is Active**.
3. Save.

Showcase akan jadi badge `Hidden` di admin dan **tidak muncul** di website.
Kapanpun dibutuhkan lagi → edit, centang Is Active, save.

## D. Hapus Showcase

1. Klik tombol **Delete** (merah) di kartu showcase.
2. Konfirmasi di popup → klik Delete lagi.

**Delete = permanen**, gambar juga ikut terhapus dari storage.
Kalau ragu → pakai **sembunyikan (Is Active off)** saja.

## Aturan Penting

- **Hero Jumbotron hanya boleh 1.** Kalau mau ganti hero:
  1. Delete hero lama, atau set position-nya ke ≥ 1.
  2. Buat/edit showcase baru dengan position 0.
- **Position tidak boleh duplikat** (kecuali uncheck Is Active yang tidak aktif).
- **Total showcase jangan terlalu banyak** (maksimal 6-8 category banners).
  Terlalu banyak → website jadi berat & tidak fokus.
- **Ganti banner untuk event**: hari raya, sale, koleksi baru, dll.
  Ganti minimal 1x sebulan agar homepage terlihat fresh.

## Troubleshooting

| Masalah | Solusi |
|---------|--------|
| Gambar upload gagal | Cek ukuran file (<5MB), format JPG/PNG/WEBP |
| Showcase sudah save tapi tidak muncul | Cek **Is Active** dicentang; refresh homepage |
| Dua showcase di position yang sama | Edit salah satu, ganti position-nya |
| Hero jumbotron tidak muncul | Cek ada showcase dengan `position = 0` dan Is Active |
