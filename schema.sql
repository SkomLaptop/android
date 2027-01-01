-- ============================================================
-- SkomLaptop Database Schema (MySQL 8.0+ / MariaDB 10.4+)
-- Aplikasi Android Penjualan Online & Forum Konsultasi 2 Arah
-- ============================================================

CREATE DATABASE IF NOT EXISTS skomlaptop
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE skomlaptop;

-- 0. Tabel categories (Kategori Produk Dinamis)
CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL UNIQUE,
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_categories_nama (nama),
  INDEX idx_categories_aktif (aktif)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1. Tabel users (Akun Member & Admin)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama_lengkap VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  google_sub VARCHAR(255) NULL UNIQUE,
  no_whatsapp VARCHAR(30) NOT NULL,
  profile_photo_url VARCHAR(255) NULL,
  role ENUM('member', 'admin') NOT NULL DEFAULT 'member',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  email_verified_at DATETIME NULL,
  whatsapp_verified_at DATETIME NULL,
  admin_disabled_at DATETIME NULL,
  deleted_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bank_accounts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  bank VARCHAR(100) NOT NULL,
  nomor_rekening VARCHAR(100) NOT NULL,
  atas_nama VARCHAR(150) NOT NULL,
  kode_bank VARCHAR(20) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_bank_accounts_bank (bank)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO bank_accounts (bank, nomor_rekening, atas_nama, kode_bank)
SELECT 'BCA', '1234567890', 'PT SkomLaptop Nusantara', '014'
WHERE NOT EXISTS (SELECT 1 FROM bank_accounts WHERE bank='BCA');

INSERT INTO bank_accounts (bank, nomor_rekening, atas_nama, kode_bank)
SELECT 'Mandiri', '1400098765432', 'PT SkomLaptop Nusantara', '008'
WHERE NOT EXISTS (SELECT 1 FROM bank_accounts WHERE bank='Mandiri');

INSERT INTO bank_accounts (bank, nomor_rekening, atas_nama, kode_bank)
SELECT 'BRI', '009901234567501', 'PT SkomLaptop Nusantara', '002'
WHERE NOT EXISTS (SELECT 1 FROM bank_accounts WHERE bank='BRI');

CREATE TABLE IF NOT EXISTS store_profile (
  id TINYINT UNSIGNED PRIMARY KEY,
  deskripsi TEXT NULL,
  alamat TEXT NULL,
  no_whatsapp VARCHAR(30) NULL,
  linkedin_url VARCHAR(500) NULL,
  facebook_url VARCHAR(500) NULL,
  google_review_url VARCHAR(500) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS store_profile_photos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  foto_url VARCHAR(255) NOT NULL,
  urutan INT NOT NULL DEFAULT 0,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_store_profile_photos_urutan (urutan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS store_profile_certifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(150) NOT NULL,
  deskripsi TEXT NOT NULL,
  urutan INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_store_profile_certifications_urutan (urutan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS service_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  member_id INT NOT NULL,
  merk_laptop VARCHAR(100) NOT NULL,
  spesifikasi TEXT NOT NULL,
  keluhan_pelanggan TEXT NOT NULL,
  solusi TEXT NOT NULL,
  lampiran_tanda_terima VARCHAR(255) NULL,
  lampiran_invoice VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_service_history_member_created (member_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS member_verifications (
  user_id INT PRIMARY KEY,
  email_token_hash CHAR(64) NULL,
  email_token_expires_at DATETIME NULL,
  email_code_hash CHAR(64) NULL,
  email_code_expires_at DATETIME NULL,
  email_code_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  whatsapp_code_hash CHAR(64) NULL,
  whatsapp_code_expires_at DATETIME NULL,
  whatsapp_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  email_sent_at DATETIME NULL,
  whatsapp_sent_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_member_verifications_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_push_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  expo_push_token VARCHAR(255) NOT NULL UNIQUE,
  platform ENUM('android') NOT NULL DEFAULT 'android',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_push_tokens_user (user_id),
  CONSTRAINT fk_user_push_tokens_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Tabel articles (Artikel Informasi untuk Member)
CREATE TABLE IF NOT EXISTS articles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  judul VARCHAR(255) NOT NULL,
  ringkasan TEXT NULL,
  isi TEXT NOT NULL,
  gambar_url VARCHAR(255) NULL,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_articles_status (status),
  INDEX idx_articles_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS regulations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  jenis ENUM('ketentuan_layanan', 'hapus_akun', 'kebijakan_privasi') NOT NULL,
  nama VARCHAR(255) NOT NULL,
  tanggal_diperbarui DATE NOT NULL,
  isi TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_regulations_jenis (jenis)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7b. Tabel article_images (Galeri Multi-Foto per Artikel)
CREATE TABLE IF NOT EXISTS article_images (
  id INT AUTO_INCREMENT PRIMARY KEY,
  article_id INT NOT NULL,
  gambar_url VARCHAR(255) NOT NULL,
  urutan INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_article_images_article (article_id),
  CONSTRAINT fk_article_images_article
    FOREIGN KEY (article_id) REFERENCES articles(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Tabel promos (Promo dan Diskon untuk Member)
CREATE TABLE IF NOT EXISTS promos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(255) NOT NULL,
  deskripsi TEXT NULL,
  ketentuan TEXT NULL,
  diskon_persen DECIMAL(5,2) NOT NULL DEFAULT 0,
  diskon_nominal DECIMAL(12,2) NOT NULL DEFAULT 0,
  gambar_url VARCHAR(255) NULL,
  mulai_pada DATETIME NULL,
  berakhir_pada DATETIME NULL,
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_promos_aktif (aktif),
  INDEX idx_promos_periode (mulai_pada, berakhir_pada)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel products (Katalog Laptop & Aksesoris)
CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama_produk VARCHAR(200) NOT NULL,
  kategori VARCHAR(100) NOT NULL,
  deskripsi TEXT NULL,
  harga DECIMAL(12,2) NOT NULL,
  stok INT NOT NULL DEFAULT 0,
  foto_url VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_products_kategori (kategori),
  INDEX idx_products_nama (nama_produk)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2b. Tabel product_images (Galeri Multi-Foto per Produk)
CREATE TABLE IF NOT EXISTS product_images (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  foto_url VARCHAR(255) NOT NULL,
  urutan INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_product_images_product (product_id),
  CONSTRAINT fk_product_images_product
    FOREIGN KEY (product_id) REFERENCES products(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel orders (Pesanan & Bukti Transfer Manual)
CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  total_harga DECIMAL(12,2) NOT NULL,
  alamat_pengiriman TEXT NOT NULL,
  catatan TEXT NULL,
  status ENUM(
    'menunggu_pembayaran',
    'menunggu_verifikasi',
    'diproses',
    'selesai',
    'dibatalkan'
  ) NOT NULL DEFAULT 'menunggu_pembayaran',
  bukti_transfer_url VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_orders_user (user_id),
  INDEX idx_orders_status (status),
  CONSTRAINT fk_orders_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabel order_items (Detail Item per Pesanan)
CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  nama_produk VARCHAR(200) NOT NULL,
  harga_satuan DECIMAL(12,2) NOT NULL,
  jumlah INT NOT NULL,
  INDEX idx_order_items_order (order_id),
  INDEX idx_order_items_product (product_id),
  CONSTRAINT fk_order_items_order
    FOREIGN KEY (order_id) REFERENCES orders(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_order_items_product
    FOREIGN KEY (product_id) REFERENCES products(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabel konsultasi_posts (Postingan Forum Konsultasi 2 Arah)
CREATE TABLE IF NOT EXISTS konsultasi_posts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  judul VARCHAR(255) NOT NULL,
  isi_pertanyaan TEXT NOT NULL,
  foto_url VARCHAR(255) NULL,
  status ENUM('terbuka', 'selesai') NOT NULL DEFAULT 'terbuka',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_konsultasi_posts_user (user_id),
  INDEX idx_konsultasi_posts_status (status),
  CONSTRAINT fk_konsultasi_posts_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Tabel konsultasi_komentar (Balasan Komentar Forum)
CREATE TABLE IF NOT EXISTS konsultasi_komentar (
  id INT AUTO_INCREMENT PRIMARY KEY,
  post_id INT NOT NULL,
  user_id INT NOT NULL,
  isi_komentar TEXT NOT NULL,
  foto_url VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_konsultasi_komentar_post (post_id),
  INDEX idx_konsultasi_komentar_user (user_id),
  CONSTRAINT fk_konsultasi_komentar_post
    FOREIGN KEY (post_id) REFERENCES konsultasi_posts(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_konsultasi_komentar_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
