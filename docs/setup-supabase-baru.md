# Menyiapkan project Supabase baru

## 1. Buat tabel

Di project Supabase yang URL-nya sesuai `.env.local`, buka **SQL Editor → New query**. Salin seluruh isi `supabase/bootstrap/new-project.sql`, lalu Run sebagai role `postgres`.

File ini berisi schema awal aplikasi dan migration 001–006, dibungkus dalam satu transaksi. Jika ada tabel MOEMA yang sudah tersedia, proses berhenti tanpa menimpa data. Jangan menjalankan bagian SQL secara terpisah atau menjalankan ulang migration 001–006 setelah bootstrap ini.

Hasil terakhir menampilkan tujuh tabel dengan `rowsecurity = true`: Product, Color, Showcase, AdminUser, Order, OrderItem, dan rate_limit_buckets. Pengunjung hanya mendapat SELECT untuk katalog, warna, dan showcase aktif; tabel sensitif hanya dapat diakses backend melalui service role.

Ini adalah snapshot inisialisasi manual, bukan catatan migration Supabase CLI. Jika kelak menggunakan `supabase db push`, sinkronkan riwayat migration dahulu; jangan menganggap CLI sudah mengetahui SQL yang dijalankan manual.

Setelah bootstrap berhasil, jalankan seluruh isi [migrasi 007](../supabase/migrations/007_midtrans_sandbox.sql) di database pengujian yang sama. Jika proyek sudah menggunakan migrasi 001?006, langsung jalankan 007. Migrasi ini membuat tabel privat MidtransPayment serta fungsi pembaruan status pembayaran dan pengiriman. Untuk konfigurasi Snap dan webhook, ikuti [panduan Midtrans Sandbox](midtrans-sandbox.md).

## 2. Siapkan gambar

Buka **Storage**, buat dua bucket dengan nama persis:

- `product-images` — Public.
- `showcase-images` — Public.

Public diperlukan karena aplikasi menggunakan URL publik untuk gambar. Upload dilakukan backend admin; tidak perlu memberi pengunjung izin upload/delete. Tidak ada file gambar dari project lama yang otomatis disalin.

Alternatif otomatis dari terminal proyek:

```powershell
npm.cmd run seed:storage
```

Untuk sekaligus mengisi delapan gambar tas dan satu banner contoh dari `public`:

```powershell
npm.cmd run seed:storage -- --demo-images
```

Script membaca `.env.local`, membuat bucket yang belum tersedia, mengompresi gambar ke WebP, dan mengunggahnya ke folder `demo/`. File yang sudah ada dilewati. Bucket private yang sudah ada tidak diubah otomatis. URL gambar dicetak di terminal; tidak ada data Product/Showcase yang dibuat oleh script ini. Untuk preview rencana tanpa koneksi atau perubahan, tambahkan `--dry-run`.

Untuk membuat produk yang langsung tampil di katalog, tambahkan produk beserta gambarnya melalui dashboard admin; aplikasi mengunggah gambar dan menyimpan URL pada data produk secara otomatis.

## 3. Buat akun admin

Untuk presentasi dengan seluruh data contoh, gunakan seed demo di bawah sebagai pengganti langkah admin manual:

```powershell
npm.cmd run seed:demo
```

Seed ini membuat bucket/gambar jika belum ada, 4 warna, 8 produk (6 kategori dengan contoh varian), 3 showcase, 5 pesanan admin beserta itemnya, serta admin `demo-admin@example.com`. Password acak disimpan di `.env.demo-admin` yang diabaikan Git, tidak ditampilkan di log. Akun admin lain dan password yang sudah ada tidak diubah.

ID seed bersifat tetap. Menjalankan ulang hanya menambahkan ID yang belum tersedia; perubahan demo yang sudah kamu edit tetap dipertahankan. Warna yang memiliki nama sama digunakan kembali. Seed mengecek schema dan benturan ID sebelum menulis, tetapi operasi Storage dan tabel bukan satu transaksi; bila gagal di tengah, perbaiki penyebabnya dan jalankan ulang.

`npm.cmd run seed:demo -- --dry-run` menampilkan rencana tanpa jaringan. `npm.cmd run seed:demo -- --check` hanya memeriksa schema/ID melalui Supabase.

Produk dan pelanggan contoh diberi label DEMO. Pesanan ini mengisi dashboard admin; checkout pelanggan membuat pesanan baru melalui API pembayaran Midtrans Sandbox. Tidak ada pembayaran, pengiriman, email, atau pesan WhatsApp yang dikirim oleh seed. Tabel teknis `rate_limit_buckets` tidak diisi contoh karena digunakan aplikasi saat berjalan.

Untuk kembali ke data asli nanti, hapus hanya data demo setelah ditinjau; jangan mengosongkan seluruh tabel. Sebelum memakai checkout asli, hapus/set `COMMERCE_DEMO=false` dan siapkan integrasi produksi secara terpisah.

### Admin manual (opsional jika tidak menggunakan seed demo)

Dari terminal di root proyek, jalankan:

```powershell
node --env-file=.env.local --import=tsx scripts/seed-admin.ts
```

Script yang sudah tersedia membuat akun `admin@moema.com` dan menampilkan password acak di terminal. Simpan password, login melalui `/admin/login`, lalu ganti melalui Settings. Jalankan sekali untuk setup: menjalankan ulang script ini akan mereset password admin dengan email yang sama.

## 4. Jalankan aplikasi dan isi produk

```powershell
npm.cmd run dev:demo
```

Tambahkan warna, produk, serta gambar melalui dashboard admin, kemudian buka katalog. Database baru tidak berisi produk/pesanan dari project lama. Mode demo menyediakan sesi pelanggan lokal. Pembayaran membutuhkan konfigurasi Midtrans Sandbox di server.

## Verifikasi file

Schema awal dicocokkan dengan tipe dan repository aplikasi. Keenam migration disertakan tanpa perubahan, lalu izin tabel ditetapkan secara eksplisit. File belum dieksekusi ke Supabase dan belum diuji pada PostgreSQL lokal; periksa hasil SQL Editor sebelum melanjutkan setup admin.

Referensi: [SQL dan tabel](https://supabase.com/docs/guides/database/tables), [Storage](https://supabase.com/docs/guides/storage/quickstart).
