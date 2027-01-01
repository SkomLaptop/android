const pool = require('../config/db');

async function ensureCategoriesTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nama VARCHAR(100) NOT NULL UNIQUE,
      aktif TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_categories_nama (nama),
      INDEX idx_categories_aktif (aktif)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

async function getCategories(req, res, next) {
  try {
    await ensureCategoriesTable();
    const [rows] = await pool.query(
      'SELECT id, nama, aktif, created_at FROM categories WHERE aktif=1 ORDER BY nama ASC'
    );
    return res.json({ success: true, data: rows, categories: rows.map((row) => row.nama), total: rows.length });
  } catch (err) {
    return next(err);
  }
}

async function getAdminCategories(req, res, next) {
  try {
    await ensureCategoriesTable();
    const [rows] = await pool.query(
      'SELECT id, nama, aktif, created_at FROM categories ORDER BY nama ASC'
    );
    return res.json({ success: true, data: rows, total: rows.length });
  } catch (err) {
    return next(err);
  }
}

async function createCategory(req, res, next) {
  try {
    await ensureCategoriesTable();
    const nama = String(req.body.nama || '').trim();
    if (!nama) return res.status(400).json({ success: false, message: 'Nama kategori wajib diisi.' });
    const aktif = req.body.aktif !== undefined ? (Number(req.body.aktif) ? 1 : 0) : 1;
    const [result] = await pool.query(
      'INSERT INTO categories (nama, aktif) VALUES (?, ?)',
      [nama, aktif]
    );
    const [rows] = await pool.query('SELECT * FROM categories WHERE id=? LIMIT 1', [result.insertId]);
    return res.status(201).json({ success: true, message: 'Kategori berhasil ditambahkan.', data: rows[0] });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Nama kategori sudah ada.' });
    }
    return next(err);
  }
}

async function updateCategory(req, res, next) {
  try {
    await ensureCategoriesTable();
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM categories WHERE id=? LIMIT 1', [id]);
    if (!existing.length) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan.' });
    const nama = req.body.nama !== undefined ? String(req.body.nama).trim() : existing[0].nama;
    const aktif = req.body.aktif !== undefined ? (Number(req.body.aktif) ? 1 : 0) : existing[0].aktif;
    if (!nama) return res.status(400).json({ success: false, message: 'Nama kategori wajib diisi.' });
    await pool.query('UPDATE categories SET nama=?, aktif=? WHERE id=?', [nama, aktif, id]);
    const [rows] = await pool.query('SELECT * FROM categories WHERE id=? LIMIT 1', [id]);
    return res.json({ success: true, message: 'Kategori berhasil diperbarui.', data: rows[0] });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Nama kategori sudah ada.' });
    }
    return next(err);
  }
}

async function deleteCategory(req, res, next) {
  try {
    await ensureCategoriesTable();
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT nama FROM categories WHERE id=? LIMIT 1', [id]);
    if (!existing.length) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan.' });
    const [products] = await pool.query(
      'SELECT id FROM products WHERE kategori=? LIMIT 1',
      [existing[0].nama]
    );
    if (products.length) {
      return res.status(409).json({
        success: false,
        message: 'Kategori masih digunakan produk. Ubah kategori produk sebelum menghapusnya.',
      });
    }
    await pool.query('DELETE FROM categories WHERE id=?', [id]);
    return res.json({ success: true, message: 'Kategori berhasil dihapus.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  ensureCategoriesTable,
  getCategories,
  getAdminCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
