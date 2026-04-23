# 08. FAQ & Troubleshooting

Pertanyaan umum dan cara mengatasinya. Kalau masalah tidak ada di sini,
**screenshot dan kirim ke developer**.

## A. Login & Akses

### Q: Password gak diterima padahal sudah benar
- Cek **Caps Lock** mati.
- Cek **Num Lock** (kalau ada angka).
- Copy-paste password dari notes, jangan ketik manual (hindari typo).
- Kalau masih gagal 3x → stop, hubungi owner untuk verifikasi password.

### Q: Muncul "Terlalu banyak percobaan. Coba lagi dalam X detik"
- Kamu sudah gagal login 5x dalam 15 menit.
- **Tunggu waktu yang ditampilkan**, baru coba lagi.
- Kalau urgent → hubungi developer untuk unblock.

### Q: Halaman admin error / blank putih
1. Refresh halaman (Ctrl+R atau Cmd+R).
2. Kalau masih blank → logout, tutup browser, login ulang.
3. Cek internet stabil.
4. Masih error → screenshot, kirim ke developer.

### Q: Tiba-tiba di-logout padahal lagi kerja
- Session sudah 7 hari, atau kamu ganti password dari device lain.
- Login ulang saja.

### Q: Akun orang lain bisa login dari HP aku?
- **JANGAN PERNAH** login akun orang lain.
- Setiap staff harus punya akun sendiri.
- Kalau terpaksa pakai akun bersama → hubungi owner untuk bikin akun terpisah.

## B. Produk

### Q: Upload foto terus-terusan gagal
- Cek ukuran file: **maksimal 5 MB per foto**.
- Cek format: hanya **JPG, PNG, WEBP**.
- Coba 1 foto dulu, jangan banyak sekaligus.
- Ganti WiFi / koneksi kalau lemah.

### Q: Produk sudah disave tapi tidak muncul di website
- Tunggu **10-30 detik** (cache).
- Refresh halaman katalog publik.
- Cek status produk: pastikan **Active**, bukan Archived.
- Cek stok: pastikan bukan 0 (atau memang dibolehkan pre-order).

### Q: Stok di admin beda dengan stok fisik di toko
- Kemungkinan ada penjualan offline yang belum dicatat.
- Hitung ulang stok fisik, update manual di admin (Edit Product → Stock).
- Kalau sering terjadi → bikin SOP input penjualan offline ke admin.

### Q: Salah input harga / nama, sudah disave
- Buka menu Products → Edit produk → ubah → Save.
- Perubahan **langsung aktif** di website.

### Q: Mau hapus produk tapi ada ordernya
- **Jangan hapus.**
- Archive saja (tombol oranye).
- Data order tetap aman, produk hilang dari katalog.

## C. Pesanan (Orders)

### Q: Order masuk tapi stok tidak berkurang
- Seharusnya otomatis berkurang saat checkout.
- Kalau tidak → screenshot order + laporkan ke developer (bug).

### Q: Pelanggan minta batalkan order
1. Ubah **Payment Status** ke `failed`.
2. Catat di luar sistem (spreadsheet / WhatsApp log).
3. **Minta developer restore stok manual** (stok tidak auto-restore saat failed).

### Q: Mau lihat order lama bulan ini
- Buka menu Orders → urutkan berdasarkan Date.
- Scroll ke bawah.
- (Fitur filter tanggal belum ada — minta developer kalau sering dibutuhkan.)

### Q: Cetak invoice / struk pengiriman
- **Belum ada fitur ini di admin.**
- Untuk sementara: screenshot halaman detail order + info pengiriman manual.

### Q: Nomor resi salah input
- Buka detail order → edit **Tracking Number** → Save.
- Boleh ulangi berapa kali pun.

## D. Showcase & Colors

### Q: Banner baru tidak muncul di homepage
- Cek **Is Active** dicentang.
- Refresh homepage, tunggu 10-30 detik.
- Cek **Position**: jangan bentrok dengan banner lain.

### Q: Hero jumbotron tiba-tiba ganti sendiri
- Ada yang edit showcase dengan position 0.
- Cek log aktivitas (kalau belum ada → minta ke developer).
- Koordinasi dengan tim siapa yang terakhir ubah.

### Q: Warna tidak bisa dihapus
- Warna masih dipakai produk aktif.
- Buka menu Products → cari yang pakai warna itu → ganti/archive.

### Q: Hex code salah, swatch jadi aneh
- Edit warna di menu Colors → ubah hex code → Save.

## E. Umum / Sistem

### Q: Admin tiba-tiba lambat / lemot
1. Refresh browser.
2. Tutup tab lain yang tidak perlu.
3. Restart browser.
4. Cek internet.
5. Masih lemot → laporkan jam kejadian ke developer (kemungkinan server issue).

### Q: Muncul error aneh dengan kata "500" atau "503"
- Server sedang bermasalah.
- Tunggu 5-10 menit, coba lagi.
- Kalau terus-terusan → laporkan ke developer.

### Q: Halaman stuck di "Loading..."
- Cek internet.
- Refresh (Ctrl+R).
- Cek status server (tanya developer).

### Q: Mau bikin akun admin buat staff baru
- **Tidak bisa lewat admin UI** (sengaja, untuk keamanan).
- Hubungi developer → developer yang jalankan script seed untuk bikin akun.

### Q: Backup data website
- Database Supabase auto-backup harian.
- Kalau butuh export manual (misal: export semua order ke Excel):
  - Belum ada fitur UI.
  - Minta developer bantu pakai SQL query.

## F. Keamanan

### Q: Curiga akun di-hack
1. **Langsung ganti password** via Settings.
2. Cek menu Orders & Products — ada perubahan aneh?
3. Laporkan ke owner + developer.
4. Cek device terakhir yang login (kalau curiga HP hilang, dll).

### Q: Staff resign
- Owner yang memberi tahu developer.
- Developer hapus akun staff tersebut dari database.
- Ganti password semua akun staff aktif (precaution).

### Q: Harus buka admin di komputer orang/warnet?
- **HINDARI.**
- Kalau urgent: pakai **Incognito/Private window**, **jangan save password**,
  dan **logout + clear browser data** setelah selesai.

## G. Cara Laporkan Bug ke Developer

Kalau ketemu error, laporkan dengan info ini:

1. **Screenshot** halaman error.
2. **URL** halaman saat itu (copy dari address bar).
3. **Langkah yang dilakukan** sebelum error muncul (step 1, 2, 3...).
4. **Waktu kejadian** (tanggal + jam).
5. **Device**: HP/laptop/tablet + browser (Chrome/Safari/dll).

Makin detail laporannya, makin cepat developer bisa fix.

## H. Kontak Darurat

| Masalah | Hubungi |
|---------|---------|
| Lupa password | Developer |
| Error teknis | Developer |
| Kebijakan / order cancel | Owner |
| Staff baru / resign | Owner → Developer |
| Bug / fitur baru | Developer |
