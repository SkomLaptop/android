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

```bash
cd backend
npm install
# Sesuaikan DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET di file .env
npm run seed    # Membuat akun demo, 8 produk contoh, & postingan konsultasi
npm run dev     # Atau: npm start
```

Server akan berjalan di `http://0.0.0.0:5000` dan folder gambar statis tersedia di `http://localhost:5000/uploads`.

### Akun Demo (dari `npm run seed`)
- **Admin:** `admin@skomlaptop.id` / `admin123`
- **Member:** `budi@skomlaptop.id` / `member123`

## 3. Setup & Menjalankan Mobile Android (`/mobile`)

```bash
cd mobile
npm install
npx expo start
```

Tekan `a` untuk membuka di Android Emulator atau scan QR code dengan aplikasi **Expo Go** di HP Android fisik.

> **Penting (Koneksi API dari HP):**
> - Di **Android Emulator**, URL default sudah otomatis `http://10.0.2.2:5000`.
> - Di **HP fisik (Wi-Fi yang sama)**, buka tab **Member -> Server REST API -> Ubah**, lalu isi IP LAN komputer Anda, contoh: `http://192.168.1.10:5000`.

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

Portal admin menyediakan manajemen:
- Produk, termasuk pencarian, filter, stok, tambah/edit/hapus, dan galeri hingga 10 foto.
- Pesanan, termasuk filter status, detail pembeli, bukti transfer, verifikasi, pemrosesan, penyelesaian, dan pembatalan.
- Forum konsultasi, termasuk pencarian, perubahan status diskusi, dan balasan sebagai admin.

## 4. Daftar Endpoint REST API

### Auth (`/api/auth`)
- `POST /api/auth/register` — Registrasi akun member baru (mengembalikan JWT + user)
- `POST /api/auth/login` — Login (mengembalikan JWT + user termasuk `role`)
- `GET /api/auth/me` — Profil user yang sedang login (Bearer JWT)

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
- `GET /api/konsultasi?status=&search=` — Feed pertanyaan terbaru beserta `jumlah_komentar`
- `POST /api/konsultasi` *(Auth)* — Buat pertanyaan baru (`multipart/form-data`, lampiran `foto` opsional)
- `GET /api/konsultasi/:id` — Detail pertanyaan & komentar berurutan (lengkap dengan `role` pengirim)
- `POST /api/konsultasi/:id/komentar` *(Auth)* — Tambah balasan komentar (role `admin` tampil dengan lencana/badge **Admin** di mobile)
- `PUT /api/konsultasi/:id/status` *(Owner/Admin)* — Ubah status diskusi (`terbuka` / `selesai`)

### Artikel (`/api/articles`)
- `GET /api/articles?search=` — Daftar artikel yang sudah dipublikasikan untuk member
- `GET /api/articles/:id` — Detail artikel yang dipublikasikan
- `GET /api/articles/admin/all` *(Admin)* — Daftar seluruh artikel termasuk draft
- `POST /api/articles` *(Admin)* — Tambah artikel, mendukung upload hingga 10 foto dengan field multipart `fotos`
- `PUT /api/articles/:id` *(Admin)* — Edit atau ubah status artikel serta urutan/hapus foto menggunakan `photo_order`
- `DELETE /api/articles/:id` *(Admin)* — Hapus artikel

### Promo (`/api/promos`)
- `GET /api/promos` — Daftar promo aktif dan masih dalam periode berlaku
- `GET /api/promos/admin/all` *(Admin)* — Daftar seluruh promo
- `POST /api/promos` *(Admin)* — Tambah promo, mendukung diskon persen/nominal dan upload gambar
- `PUT /api/promos/:id` *(Admin)* — Edit promo, periode, status aktif, dan gambar
- `DELETE /api/promos/:id` *(Admin)* — Hapus promo
