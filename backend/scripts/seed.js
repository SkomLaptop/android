require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../src/config/db');

async function seed() {
  const connection = await pool.getConnection();
  try {
    console.log('🌱 Memulai proses seed database SkomLaptop...');

    // 1. Seed akun Admin & Member contoh
    const adminPassword = await bcrypt.hash('admin123', 10);
    const memberPassword = await bcrypt.hash('member123', 10);

    await connection.query(
      `INSERT INTO users (nama_lengkap, email, password, no_whatsapp, role)
       VALUES (?, ?, ?, ?, 'admin')
       ON DUPLICATE KEY UPDATE nama_lengkap = VALUES(nama_lengkap), role = 'admin'`,
      ['Admin SkomLaptop', 'admin@skomlaptop.id', adminPassword, '081234567890']
    );

    await connection.query(
      `INSERT INTO users (nama_lengkap, email, password, no_whatsapp, role)
       VALUES (?, ?, ?, ?, 'member')
       ON DUPLICATE KEY UPDATE nama_lengkap = VALUES(nama_lengkap)`,
      ['Budi Santoso', 'budi@skomlaptop.id', memberPassword, '085612345678']
    );

    const [[adminUser]] = await connection.query(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      ['admin@skomlaptop.id']
    );
    const [[memberUser]] = await connection.query(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      ['budi@skomlaptop.id']
    );

    // 2. Seed produk contoh (hanya jika tabel masih kosong)
    const [[productCount]] = await connection.query(
      'SELECT COUNT(*) AS total FROM products'
    );

    if (Number(productCount.total) === 0) {
      const sampleProducts = [
        [
          'ASUS ROG Zephyrus G14 OLED',
          'Gaming',
          'Ryzen 9 8945HS, RTX 4060 8GB, RAM 16GB LPDDR5X, SSD 1TB NVMe, Layar 14" 3K OLED 120Hz. Cocok untuk gaming AAA dan editing video profesional.',
          26499000,
          7,
          'https://images.unsplash.com/photo-1603302576837-37561b2e2302?w=800&q=80',
        ],
        [
          'Lenovo IdeaPad Slim 5 14"',
          'Ultrabook',
          'Intel Core Ultra 5 125H, RAM 16GB DDR5, SSD 512GB, Layar 14" WUXGA IPS. Bobot ringan 1.46 kg dengan baterai tahan seharian.',
          12299000,
          12,
          'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=800&q=80',
        ],
        [
          'Apple MacBook Air M3 13"',
          'Ultrabook',
          'Chip Apple M3 8-Core CPU, GPU 8-Core, RAM 8GB Unified, SSD 256GB, Liquid Retina 13.6". Garansi resmi iBox 1 tahun.',
          16499000,
          5,
          'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=800&q=80',
        ],
        [
          'Acer Nitro V 15 ANV15',
          'Gaming',
          'Intel Core i5-13420H, RTX 4050 6GB, RAM 16GB DDR5, SSD 512GB, Layar 15.6" FHD IPS 144Hz. Dual fan cooling system.',
          13999000,
          9,
          'https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=800&q=80',
        ],
        [
          'HP Pavilion 14-dv2001TU',
          'Office',
          'Intel Core i5-1235U, RAM 8GB DDR4, SSD 512GB, Layar 14" FHD IPS, Backlit Keyboard, Windows 11 Home + OHS 2021.',
          8799000,
          15,
          'https://images.unsplash.com/photo-1525547719571-a2d4ac8945e2?w=800&q=80',
        ],
        [
          'Dell Precision 3581 Workstation',
          'Workstation',
          'Intel Core i7-13700H, NVIDIA RTX A1000 6GB, RAM 32GB DDR5, SSD 1TB. Dirancang khusus untuk CAD, 3D rendering, dan engineering.',
          29500000,
          3,
          'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=800&q=80',
        ],
        [
          'ASUS Vivobook Go 14 E1404FA',
          'Office',
          'AMD Ryzen 3 7320U, RAM 8GB, SSD 512GB, Layar 14" FHD. Pilihan terbaik untuk pelajar, mahasiswa, dan kebutuhan administrasi.',
          6199000,
          20,
          'https://images.unsplash.com/photo-1484788984921-03950022c9ef?w=800&q=80',
        ],
        [
          'Logitech MX Master 3S Wireless',
          'Aksesoris',
          'Mouse ergonomis profesional dengan sensor 8000 DPI, klik senyap (Quiet Clicks), USB-C fast charging, multi-device hingga 3 laptop.',
          1499000,
          25,
          'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=800&q=80',
        ],
      ];

      await connection.query(
        `INSERT INTO products (nama_produk, kategori, deskripsi, harga, stok, foto_url)
         VALUES ?`,
        [sampleProducts]
      );
      await connection.query(
        `INSERT INTO product_images (product_id, foto_url, urutan)
         SELECT p.id, p.foto_url, 0
         FROM products p
         LEFT JOIN product_images pi ON pi.product_id = p.id
         WHERE p.foto_url IS NOT NULL
           AND TRIM(p.foto_url) <> ''
           AND pi.id IS NULL`
      );
      console.log(`✅ ${sampleProducts.length} produk contoh berhasil ditambahkan.`);
    }

    // 3. Seed forum konsultasi contoh (hanya jika tabel masih kosong)
    const [[postCount]] = await connection.query(
      'SELECT COUNT(*) AS total FROM konsultasi_posts'
    );

    if (Number(postCount.total) === 0 && adminUser && memberUser) {
      const [post1] = await connection.query(
        `INSERT INTO konsultasi_posts (user_id, judul, isi_pertanyaan, status)
         VALUES (?, ?, ?, 'terbuka')`,
        [
          memberUser.id,
          'Rekomendasi laptop budget 12 jutaan untuk kuliah IT & coding',
          'Halo admin dan teman-teman SkomLaptop! Saya mahasiswa Teknik Informatika dengan budget sekitar 12-13 jutaan. Lebih baik pilih Lenovo IdeaPad Slim 5 atau Acer Nitro V 15 ya? Fokus utama untuk coding Android Studio, Docker, dan sesekali editing ringan.',
        ]
      );

      await connection.query(
        `INSERT INTO konsultasi_komentar (post_id, user_id, isi_komentar)
         VALUES (?, ?, ?)`,
        [
          post1.insertId,
          adminUser.id,
          'Halo Kak Budi! Untuk fokus kuliah IT (coding, Android Studio, Docker) dan mobilitas tinggi, Lenovo IdeaPad Slim 5 14" sangat direkomendasikan karena RAM sudah 16GB DDR5, prosesor Core Ultra 5 hemat daya, dan bobot ringan hanya 1.46 kg. Kalau Kakak butuh GPU diskrit untuk main game berat atau 3D rendering, baru ambil Acer Nitro V 15.',
        ]
      );

      await connection.query(
        `INSERT INTO konsultasi_komentar (post_id, user_id, isi_komentar)
         VALUES (?, ?, ?)`,
        [
          post1.insertId,
          memberUser.id,
          'Siap min, terima kasih penjelasannya! Kalau begitu saya condong ke IdeaPad Slim 5 karena sering dibawa ke kampus.',
        ]
      );

      const [post2] = await connection.query(
        `INSERT INTO konsultasi_posts (user_id, judul, isi_pertanyaan, status)
         VALUES (?, ?, ?, 'selesai')`,
        [
          memberUser.id,
          'Apakah bisa upgrade RAM sebelum dikirim?',
          'Min, kalau saya pesan laptop dari SkomLaptop, apakah bisa sekalian request upgrade RAM dan instalasi Windows/driver sebelum dikirim ke alamat saya?',
        ]
      );

      await connection.query(
        `INSERT INTO konsultasi_komentar (post_id, user_id, isi_komentar)
         VALUES (?, ?, ?)`,
        [
          post2.insertId,
          adminUser.id,
          'Bisa sekali Kak! Silakan tulis di kolom catatan saat checkout (atau hubungi WhatsApp admin), tim teknisi kami akan bantu upgrade RAM/SSD dan pengecekan unit lengkap sebelum pengiriman dengan garansi tetap aman.',
        ]
      );

      console.log('✅ Postingan & komentar konsultasi contoh berhasil ditambahkan.');
    }

    console.log('\n🎉 Seed selesai!');
    console.log('   Akun Admin  : admin@skomlaptop.id  / admin123');
    console.log('   Akun Member : budi@skomlaptop.id   / member123');
  } catch (err) {
    console.error('❌ Seed gagal:', err.message);
    process.exitCode = 1;
  } finally {
    connection.release();
    await pool.end();
  }
}

seed();
