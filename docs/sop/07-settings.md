# 07. Pengaturan Akun & Ganti Password

**URL:** `/admin/dashboard/settings`

Menu ini untuk **mengganti password** akun admin kamu sendiri.

## Kapan Harus Ganti Password

- **Wajib:** setelah pertama kali login dengan password dari owner/developer.
- **Wajib:** kalau kamu curiga password sudah bocor.
- **Wajib:** minimal **sekali per 3 bulan**.
- **Opsional:** kapanpun kamu mau (gak ada batasan).

## Cara Ganti Password

1. Klik menu **Settings** di sidebar kiri (icon ⚙️).
2. Halaman "Pengaturan Akun" muncul. Di atas ada info email akun kamu.
3. Di kotak "Ganti Password", isi:
   - **Password Lama**: password yang sedang dipakai sekarang.
   - **Password Baru**: password yang baru kamu buat.
   - **Konfirmasi Password Baru**: ketik ulang password baru (harus sama persis).
4. Klik tombol **Simpan Password Baru**.
5. Kalau berhasil → browser otomatis **logout**.
6. Login ulang dengan password baru.

## Aturan Password Baru

| Aturan | Detail |
|--------|--------|
| **Minimal 10 karakter** | Dihitung dari huruf, angka, simbol |
| **Harus beda dari password lama** | Tidak boleh sama persis |
| **Disarankan** | Campur huruf besar, huruf kecil, angka, simbol |

### Contoh Password yang BOLEH

```
MoemaStaff2026!
Warna#Tan2026
KerjaDenganTas2026
```

### Contoh Password yang DILARANG

```
password     ← terlalu pendek & gampang ditebak
12345678     ← terlalu pendek & pasti ditolak
moema2026    ← kurang panjang (kurang dari 10)
admin123     ← gampang ditebak
```

### Tips Bikin Password Kuat

1. **Gabungkan 3-4 kata** yang kamu ingat, misal: `MejaKursiTasMoema`.
2. **Tambahkan angka tahun**: `MejaKursiTasMoema2026`.
3. **Tambahkan simbol**: `MejaKursiTasMoema2026!`.

Panjang 15+ karakter tapi tetap mudah diingat.

## Pesan Error yang Mungkin Muncul

| Pesan | Arti | Solusi |
|-------|------|--------|
| `Password lama wajib diisi` | Field password lama kosong | Isi password lama |
| `Password baru minimal 10 karakter` | Password baru terlalu pendek | Tambah karakter minimal 10 |
| `Konfirmasi password tidak cocok` | "Password Baru" dan "Konfirmasi" beda | Ketik ulang keduanya, pastikan sama |
| `Password baru harus beda dari password lama` | Password baru = password lama | Bikin password yang berbeda |
| `Password lama salah` | Kamu ngetik password lama yang salah | Cek lagi, pastikan Caps Lock mati |
| `Terlalu banyak percobaan. Coba lagi dalam … detik.` | 5x gagal dalam 15 menit | Tunggu sesuai detik, baru coba lagi |
| `Akun tidak ditemukan` | Session bermasalah | Logout, login ulang |

## Setelah Ganti Password

- Password lama langsung **tidak berlaku**.
- Kalau ada device lain yang masih login dengan akun ini (laptop kantor, dll),
  semua akan **otomatis logout** saat refresh.
- **Catat password baru di tempat aman** (password manager, buku catatan pribadi
  yang aman). Jangan simpan di notes HP tanpa password.

## Kalau Lupa Password

**Tidak ada reset via email.** Sistem sengaja dibuat simpel untuk UMKM.

Kalau lupa:
1. **Jangan terus-terus coba login** — bisa kena rate-limit (diblokir 15 menit).
2. **Hubungi owner/developer** via WhatsApp.
3. Developer akan generate password random baru via script (`pnpm seed-admin`).
4. Password baru dikasih ke kamu lewat WhatsApp (sekali saja).
5. **WAJIB langsung ganti password** via menu Settings setelah login.

## Do's & Don'ts

| ✅ Lakukan | ❌ Jangan |
|------------|-----------|
| Ganti password berkala (3 bulan) | Pakai password yang sama di aplikasi lain |
| Simpan password di password manager | Simpan password di notes tanpa protect |
| Logout setelah selesai | Kasih password ke siapapun, termasuk owner |
| Pakai password 15+ karakter | Pakai tanggal lahir / nama sebagai password |
