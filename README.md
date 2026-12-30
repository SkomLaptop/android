# SkomLaptop — Aplikasi Android Penjualan Online & Forum Konsultasi 2 Arah

Proyek full-stack JavaScript dari nol menggunakan arsitektur **REST API (Node.js + Express + MySQL2)** dan **React Native (Expo Router + NativeWind)**.

## Struktur Folder

```text
SkomLaptop/
├── schema.sql                    # Skrip SQL CREATE TABLE (6 tabel utama)
├── README.md                     # Panduan instalasi & daftar endpoint
├── backend/                      # REST API Express.js + MySQL2 + JWT + Multer
│   ├── server.js
│   ├── package.json
│   ├── .env.example
│   ├── .env
│   ├── scripts/seed.js           # Seeder akun Admin/Member, produk, & forum contoh
│   ├── uploads/                  # Penyimpanan statis gambar (/uploads)
│   │   ├── products/
│   │   ├── bukti-transfer/
│   │   └── konsultasi/
│   └── src/
│       ├── config/               # db.js, constants.js, upload.js
│       ├── middleware/           # auth.js (JWT & role guard), errorHandler.js
│       ├── controllers/          # auth, product, order, konsultasi
│       └── routes/               # Express routes
└── mobile/                       # Frontend Android React Native (Expo Router + NativeWind)
    ├── app.json
    ├── package.json
    ├── babel.config.js
    ├── metro.config.js
    ├── tailwind.config.js
    ├── global.css
    ├── app/
    │   ├── _layout.jsx
    │   ├── login.jsx
    │   ├── register.jsx
    │   ├── (tabs)/               # Navigasi tab utama
    │   │   ├── _layout.jsx
    │   │   ├── index.jsx         # Katalog Produk + Pencarian + Filter Kategori
    │   │   ├── cart.jsx          # Keranjang + Form Checkout Transfer Manual
    │   │   ├── orders.jsx        # Riwayat Pesanan Member / Panel Konfirmasi Admin
    │   │   ├── konsultasi.jsx    # Forum Konsultasi 2 Arah (Gaya Feed Facebook)
    │   │   └── profile.jsx       # Area Member & Pengaturan URL Server API
    │   ├── product/[id].jsx      # Detail Produk
    │   ├── checkout-success/[id].jsx # Instruksi Rekening + Upload Bukti Transfer
    │   ├── konsultasi/
    │   │   ├── create.jsx        # Buat Pertanyaan Baru (+ foto opsional)
    │   │   └── [id].jsx          # Detail Diskusi & Balasan (Badge "Admin")
    │   └── admin/
    │       ├── add-product.jsx   # Tambah Produk Baru (Admin)
    │       └── orders.jsx        # Verifikasi Bukti Transfer (Admin)
    └── src/
        ├── services/api.js       # Axios + interceptor otomatis JWT Bearer token
        ├── context/              # AuthContext & CartContext (AsyncStorage)
        ├── components/           # ProductCard, RoleBadge, StatusBadge, BankAccountCard, dll.
        └── utils/                # format.js & imagePicker.js
```

## 1. Setup Database MySQL

Pastikan layanan MySQL/MariaDB aktif (mis. XAMPP / Laragon / MySQL Service), lalu import `schema.sql`:

```bash
mysql -u root -p < schema.sql
```

(Atau import file `schema.sql` lewat phpMyAdmin / DBeaver / MySQL Workbench.)

## 2. Setup & Menjalankan Backend (`/backend`)

Backend memerlukan Node.js **22.12.0 atau lebih baru**. Di server online, periksa dengan `node --version` sebelum memasang dependensi dan menjalankan backend.

```bash
cd backend
npm install
# Salin .env.example ke .env dan isi konfigurasi database, JWT, serta SMTP email
npm run seed    # Membuat akun demo, 8 produk contoh, & postingan konsultasi
npm run dev     # Atau: npm start
```

Server akan berjalan di `http://0.0.0.0:5000` dan folder gambar statis tersedia di `http://localhost:5000/uploads`.

### Akun Demo (dari `npm run seed`)
- **Admin:** `admin@skomlaptop.id` / `admin123`
- **Member:** `budi@skomlaptop.id` / `member123`

### Verifikasi Akun Member

Registrasi member baru membuat akun nonaktif. Sistem mengirim kode verifikasi 6 digit ke email; kode berlaku 15 menit dan akun aktif setelah kode dimasukkan dengan benar. WhatsApp hanya disimpan sebagai informasi kontak dan tidak dipakai untuk verifikasi. Isi konfigurasi SMTP di `backend/.env`, ganti seluruh nilai contoh, dan gunakan alamat pengirim yang diizinkan SMTP. Setelah mengubah `.env`, restart backend. Kredensial layanan hanya disimpan di `.env`, bukan di source control.

Akun yang sudah ada saat migrasi tetap aktif dan dianggap sudah terverifikasi. Admin dapat mengelola akun member dari tab **Member** di portal admin; mengubah email memerlukan verifikasi ulang, sedangkan perubahan WhatsApp tidak. Penghapusan menonaktifkan akun tanpa menghapus riwayat transaksi.

Admin menggunakan tabel `users` dengan `role='admin'`. Ganti password melalui tombol **Ganti Password** di portal; akun baru dapat dibuat dari tab **Admin** dan langsung tersimpan di database. Akun demo dibuat oleh seeder untuk instalasi awal; mengulang seed tidak mengatur ulang password admin yang sudah diubah.

## 3. Setup & Menjalankan Mobile Android (`/mobile`)

```bash
cd mobile
npm install
```

Salin `mobile/.env.example` sebagai `mobile/.env` sebelum menjalankan aplikasi (PowerShell: `Copy-Item .env.example .env`; macOS/Linux: `cp .env.example .env`).

URL REST API mobile diatur melalui `EXPO_PUBLIC_API_URL` dalam `mobile/.env`. Nilai contoh yang disediakan adalah `https://laptop.skom.id`; sesuaikan untuk lingkungan lokal. Variabel `EXPO_PUBLIC_` akan disertakan dalam bundle aplikasi, jadi jangan masukkan kredensial atau rahasia ke dalamnya. Restart Expo setelah mengubah `.env`.

```bash
npx expo start
```

Tekan `a` untuk membuka di Android Emulator atau scan QR code dengan aplikasi **Expo Go** di HP Android fisik.

> Untuk pengembangan lokal, atur `EXPO_PUBLIC_API_URL` di `mobile/.env` ke alamat server backend yang bisa diakses dari perangkat. Contoh: `http://10.0.2.2:5000` untuk Android Emulator atau `http://IP_PC:5000` untuk HP fisik pada Wi-Fi yang sama.

## 3A. Setup & Menjalankan Portal Admin Web

Portal admin web sudah dilayani langsung oleh backend Express, tidak memerlukan proses build atau server frontend terpisah.

1. Jalankan backend:
   ```bash
   cd backend
   npm start
   ```
2. Buka `http://localhost:5000/admin` di browser.
3. Login menggunakan akun Admin demo:
   - Email: `admin@skomlaptop.id`
   - Password: `admin123`
4. Setelah masuk, ubah password awal melalui tombol **Ganti Password**. Buat akun admin tambahan melalui tab **Admin**.

Portal admin menyediakan manajemen:
- Produk, termasuk pencarian, filter, stok, tambah/edit/hapus, dan galeri hingga 10 foto.
- Pesanan, termasuk filter status, detail pembeli, bukti transfer, verifikasi, pemrosesan, penyelesaian, dan pembatalan.
- Forum konsultasi, termasuk pencarian, perubahan status diskusi, dan balasan sebagai admin.
- Artikel dengan editor format dasar, penyisipan gambar inline, serta foto sampul/galeri terpisah.
- Akun admin, termasuk membuat admin baru serta mengubah nomor WhatsApp dan password admin dari tabel Manajemen Admin.

## 4. Daftar Endpoint REST API

### Auth (`/api/auth`)
- `POST /api/auth/register` — Registrasi akun member baru dan mengirim kode OTP email (belum mengembalikan JWT)
- `POST /api/auth/login` — Login (mengembalikan JWT + user termasuk `role`)
- `GET /api/auth/me` — Profil user yang sedang login (Bearer JWT)
- `POST /api/auth/verify-email` — Verifikasi kode email (`email`, `code`)
- `POST /api/auth/resend-verification` — Kirim ulang kode email (`email`)
- `POST /api/auth/change-password` — Ganti password terautentikasi (`current_password`, `new_password`, `confirm_password`)

### Member (`/api/users`)
- `GET /api/users/admin/all` *(Admin)* — Daftar member beserta status aktivasi/verifikasi
- `POST /api/users` *(Admin)* — Tambah member nonaktif dan kirim instruksi verifikasi
- `PUT /api/users/:id` *(Admin)* — Ubah data member; perubahan email mengharuskan verifikasi ulang
- `DELETE /api/users/:id` *(Admin)* — Nonaktifkan member secara soft-delete agar riwayat transaksi terjaga
- `GET /api/users/admins` *(Admin)* — Daftar akun administrator
- `POST /api/users/admins` *(Admin)* — Membuat akun admin aktif dengan password tersimpan sebagai hash
- `PUT /api/users/admins/:id` *(Admin)* — Mengubah nomor WhatsApp admin dan password baru opsional

### Produk (`/api/products`)
- `GET /api/products?search=&kategori=&sort=` — Katalog produk, pencarian & filter
- `GET /api/products/:id` — Detail produk
- `POST /api/products` *(Admin)* — Tambah produk (mendukung `multipart/form-data` field `foto` atau JSON `foto_url`)
- `PUT /api/products/:id` *(Admin)* — Edit produk
- `DELETE /api/products/:id` *(Admin)* — Hapus produk

### Checkout & Transfer Manual (`/api/orders` & `/api/admin/orders`)
- `POST /api/orders` *(Auth)* — Buat pesanan baru (transaksi DB, cek & kurangi stok, status awal `menunggu_pembayaran`, mengembalikan info rekening tujuan)
- `POST /api/orders/:id/upload-bukti` *(Auth)* — Upload foto bukti transfer (`multipart/form-data` field `bukti_transfer`), status otomatis berubah menjadi `menunggu_verifikasi`
- `GET /api/orders` *(Auth)* — Member melihat pesanannya sendiri; Admin melihat seluruh pesanan
- `GET /api/orders/:id` *(Auth)* — Detail satu pesanan beserta rekening tujuan
- `GET /api/admin/orders` *(Admin)* — Daftar seluruh pesanan untuk verifikasi
- `PUT /api/admin/orders/:id/status` *(Admin)* — Ubah status (`diproses`, `selesai`, `dibatalkan`, dll.; otomatis mengembalikan stok saat dibatalkan)

### Forum Konsultasi 2 Arah (`/api/konsultasi`)
- Semua endpoint konsultasi memerlukan login. Member hanya melihat dan membalas diskusinya sendiri bersama Admin; Admin dapat mengakses seluruh diskusi.
- `GET /api/konsultasi?status=&search=` *(Auth)* — Daftar diskusi milik member yang login; Admin melihat semua diskusi
- `POST /api/konsultasi` *(Auth)* — Buat pertanyaan baru (`multipart/form-data`, lampiran `foto` opsional)
- `GET /api/konsultasi/:id` *(Auth, Owner/Admin)* — Detail pertanyaan & komentar berurutan (lengkap dengan `role` pengirim)
- `POST /api/konsultasi/:id/komentar` *(Auth, Owner/Admin)* — Tambah balasan teks dan/atau satu foto (`multipart/form-data`, lampiran `foto` opsional; maks. 5 MB). Member hanya dapat membalas saat diskusi terbuka; Admin tetap dapat membalas diskusi selesai dan tampil dengan lencana **Admin** di mobile.
- `PUT /api/konsultasi/:id/status` *(Owner/Admin)* — Ubah status diskusi (`terbuka` / `selesai`)

### Artikel (`/api/articles`)
- `GET /api/articles?search=` — Daftar artikel yang sudah dipublikasikan untuk member
- `GET /api/articles/:id` — Detail artikel yang dipublikasikan
- `GET /api/articles/admin/all` *(Admin)* — Daftar seluruh artikel termasuk draft
- `POST /api/articles/inline-image` *(Admin)* — Upload gambar untuk disisipkan pada isi artikel (`multipart/form-data` field `image`, JPG/PNG/WEBP maks. 5 MB); gambar isi tidak masuk ke galeri artikel
- `POST /api/articles` *(Admin)* — Tambah artikel, mendukung upload hingga 10 foto dengan field multipart `fotos`
- `PUT /api/articles/:id` *(Admin)* — Edit atau ubah status artikel serta urutan/hapus foto menggunakan `photo_order`
- `DELETE /api/articles/:id` *(Admin)* — Hapus artikel

Isi artikel portal admin disimpan sebagai HTML dengan format dasar (tebal, miring, garis bawah, judul bagian, daftar, dan kutipan). API membatasi tag dan gambar inline hanya ke file artikel yang diunggah.

### Promo (`/api/promos`)
- `GET /api/promos` — Daftar promo aktif dan masih dalam periode berlaku
- `GET /api/promos/admin/all` *(Admin)* — Daftar seluruh promo
- `POST /api/promos` *(Admin)* — Tambah promo, mendukung diskon persen/nominal dan upload gambar
- `PUT /api/promos/:id` *(Admin)* — Edit promo, periode, status aktif, dan gambar
- `DELETE /api/promos/:id` *(Admin)* — Hapus promo

### Kategori Produk (`/api/categories`)
- `GET /api/categories` — Daftar kategori aktif untuk filter dan formulir produk
- `GET /api/categories/admin/all` *(Admin)* — Daftar seluruh kategori termasuk yang tidak aktif
- `POST /api/categories` *(Admin)* — Tambah kategori dinamis
- `PUT /api/categories/:id` *(Admin)* — Ubah nama atau status aktif kategori
- `DELETE /api/categories/:id` *(Admin)* — Hapus kategori; produk kategori tersebut dipindahkan ke `Aksesoris`
