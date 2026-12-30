const pool = require('../config/db');
const { getPublicUploadPath, removeUploadedFiles } = require('../config/upload');
const path = require('path');
const { hasArticleContent, sanitizeArticleContent } = require('../utils/articleContent');
let promoTableSetupPromise = null;

async function setupPromoTable() {
  await pool.query(`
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
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  const [promoProductForeignKeys] = await pool.query(`
    SELECT DISTINCT CONSTRAINT_NAME
    FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'promos'
      AND COLUMN_NAME = 'product_id'
      AND REFERENCED_TABLE_NAME IS NOT NULL
  `);
  for (const { CONSTRAINT_NAME: constraintName } of promoProductForeignKeys) {
    const escapedName = constraintName.replace(/`/g, '``');
    await pool.query(`ALTER TABLE promos DROP FOREIGN KEY \`${escapedName}\``);
  }
  const [promoProductColumn] = await pool.query(
    "SHOW COLUMNS FROM promos LIKE 'product_id'"
  );
  if (promoProductColumn.length) {
    await pool.query('ALTER TABLE promos DROP COLUMN product_id');
  }
  const [promoTermsColumn] = await pool.query(
    "SHOW COLUMNS FROM promos LIKE 'ketentuan'"
  );
  if (!promoTermsColumn.length) {
    await pool.query('ALTER TABLE promos ADD COLUMN ketentuan TEXT NULL AFTER deskripsi');
  }
}

function ensurePromoTable() {
  if (!promoTableSetupPromise) {
    promoTableSetupPromise = setupPromoTable().catch((err) => {
      promoTableSetupPromise = null;
      throw err;
    });
  }
  return promoTableSetupPromise;
}

async function ensureContentTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS articles (
      id INT AUTO_INCREMENT PRIMARY KEY,
      judul VARCHAR(255) NOT NULL,
      ringkasan TEXT NULL,
      isi TEXT NOT NULL,
      gambar_url VARCHAR(255) NULL,
      status ENUM('draft','published') NOT NULL DEFAULT 'draft',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_articles_status (status),
      INDEX idx_articles_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await ensurePromoTable();
  await pool.query(`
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
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    INSERT INTO article_images (article_id, gambar_url, urutan)
    SELECT a.id, a.gambar_url, 0
    FROM articles a
    LEFT JOIN article_images ai ON ai.article_id = a.id
    WHERE a.gambar_url IS NOT NULL
      AND TRIM(a.gambar_url) <> ''
      AND ai.id IS NULL
  `);
}

async function attachArticlePhotos(rows) {
  if (!rows.length) return rows;
  const ids = rows.map((row) => row.id);
  const [imageRows] = await pool.query(
    'SELECT article_id, gambar_url FROM article_images WHERE article_id IN (?) ORDER BY urutan ASC, id ASC',
    [ids]
  );
  const photosByArticle = new Map();
  for (const image of imageRows) {
    if (!photosByArticle.has(image.article_id)) photosByArticle.set(image.article_id, []);
    photosByArticle.get(image.article_id).push(image.gambar_url);
  }
  return rows.map((row) => {
    const fotos = photosByArticle.get(row.id) || (row.gambar_url ? [row.gambar_url] : []);
    return { ...row, gambar_url: fotos[0] || row.gambar_url || null, fotos };
  });
}

function sanitizeArticleRows(rows) {
  return rows.map((row) => ({ ...row, isi: sanitizeArticleContent(row.isi) }));
}

function collectArticleFiles(req) {
  if (Array.isArray(req.files)) return req.files;
  if (!req.files || typeof req.files !== 'object') return [];
  return [
    ...(Array.isArray(req.files.fotos) ? req.files.fotos : []),
    ...(Array.isArray(req.files.foto) ? req.files.foto : []),
  ];
}

async function getPublishedArticles(req, res, next) {
  try {
    await ensureContentTables();
    const search = String(req.query.search || '').trim();
    const params = [];
    let where = "WHERE status = 'published'";
    if (search) {
      where += ' AND (judul LIKE ? OR ringkasan LIKE ? OR isi LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    const [rows] = await pool.query(
      `SELECT id, judul, ringkasan, isi, gambar_url, status, created_at, updated_at
       FROM articles ${where} ORDER BY created_at DESC, id DESC`,
      params
    );
    const data = await attachArticlePhotos(sanitizeArticleRows(rows));
    return res.json({ success: true, data, total: data.length });
  } catch (err) {
    return next(err);
  }
}

async function getPublishedArticleById(req, res, next) {
  try {
    await ensureContentTables();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID artikel tidak valid.' });
    }
    const [rows] = await pool.query(
      "SELECT id, judul, ringkasan, isi, gambar_url, status, created_at, updated_at FROM articles WHERE id=? AND status='published' LIMIT 1",
      [id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Artikel tidak ditemukan.' });
    const [data] = await attachArticlePhotos(sanitizeArticleRows(rows));
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getAdminArticles(req, res, next) {
  try {
    await ensureContentTables();
    const search = String(req.query.search || '').trim();
    const params = [];
    let where = '';
    if (search) {
      where = 'WHERE judul LIKE ? OR ringkasan LIKE ? OR isi LIKE ?';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    const [rows] = await pool.query(
      `SELECT id, judul, ringkasan, isi, gambar_url, status, created_at, updated_at
       FROM articles ${where} ORDER BY created_at DESC, id DESC`,
      params
    );
    const data = await attachArticlePhotos(sanitizeArticleRows(rows));
    return res.json({ success: true, data, total: data.length });
  } catch (err) {
    return next(err);
  }
}

async function createArticle(req, res, next) {
  const uploaded = collectArticleFiles(req);
  try {
    await ensureContentTables();
    const judul = String(req.body.judul || '').trim();
    const isi = sanitizeArticleContent(req.body.isi || '');
    const ringkasan = String(req.body.ringkasan || '').trim();
    const status = String(req.body.status || 'draft').trim();
    if (!judul || !hasArticleContent(isi)) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Judul dan isi artikel wajib diisi.' });
    }
    if (!['draft', 'published'].includes(status)) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Status artikel tidak valid.' });
    }
    const fotoUrls = uploaded.map((file) => getPublicUploadPath('articles', file.filename));
    if (fotoUrls.length > 10) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Maksimal 10 foto per artikel.' });
    }
    const gambarUrl = fotoUrls[0] || null;
    const [result] = await pool.query(
      'INSERT INTO articles (judul, ringkasan, isi, gambar_url, status) VALUES (?, ?, ?, ?, ?)',
      [judul, ringkasan || null, isi, gambarUrl, status]
    );
    if (fotoUrls.length) {
      const values = fotoUrls.map((url, index) => [result.insertId, url, index]);
      await pool.query('INSERT INTO article_images (article_id, gambar_url, urutan) VALUES ?', [values]);
    }
    const [rows] = await pool.query('SELECT * FROM articles WHERE id=? LIMIT 1', [result.insertId]);
    const [data] = await attachArticlePhotos(sanitizeArticleRows(rows));
    return res.status(201).json({ success: true, message: 'Artikel berhasil ditambahkan.', data });
  } catch (err) {
    removeUploadedFiles(uploaded);
    return next(err);
  }
}

async function updateArticle(req, res, next) {
  const uploaded = collectArticleFiles(req);
  try {
    await ensureContentTables();
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM articles WHERE id=? LIMIT 1', [id]);
    if (!existing.length) {
      removeUploadedFiles(uploaded);
      return res.status(404).json({ success: false, message: 'Artikel tidak ditemukan.' });
    }
    const judul = req.body.judul !== undefined ? String(req.body.judul).trim() : existing[0].judul;
    const isi = req.body.isi !== undefined
      ? sanitizeArticleContent(req.body.isi)
      : sanitizeArticleContent(existing[0].isi);
    const ringkasan = req.body.ringkasan !== undefined ? String(req.body.ringkasan).trim() : (existing[0].ringkasan || '');
    const status = req.body.status !== undefined ? String(req.body.status).trim() : existing[0].status;
    if (!judul || !hasArticleContent(isi) || !['draft', 'published'].includes(status)) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Data artikel atau status tidak valid.' });
    }
    const uploadedUrls = uploaded.map((file) => getPublicUploadPath('articles', file.filename));
    let nextFotos = null;
    if (req.body.photo_order !== undefined) {
      try {
        const parsed = typeof req.body.photo_order === 'string'
          ? JSON.parse(req.body.photo_order)
          : req.body.photo_order;
        if (Array.isArray(parsed)) {
          nextFotos = [];
          for (const entry of parsed) {
            if (entry?.type === 'existing' && typeof entry.url === 'string' && entry.url.trim()) {
              nextFotos.push(entry.url.trim());
            } else if (entry?.type === 'new') {
              const index = Number(entry.index);
              if (Number.isInteger(index) && uploadedUrls[index]) nextFotos.push(uploadedUrls[index]);
            }
          }
        }
      } catch {
        nextFotos = null;
      }
    }
    if (nextFotos === null) {
      if (uploadedUrls.length) {
        nextFotos = uploadedUrls;
      } else {
        const [existingImages] = await pool.query(
          'SELECT gambar_url FROM article_images WHERE article_id=? ORDER BY urutan ASC, id ASC',
          [id]
        );
        nextFotos = existingImages.length
          ? existingImages.map((image) => image.gambar_url)
          : (existing[0].gambar_url ? [existing[0].gambar_url] : []);
      }
    }
    nextFotos = Array.from(new Set(nextFotos)).slice(0, 10);
    const gambarUrl = nextFotos[0] || null;
    await pool.query(
      'UPDATE articles SET judul=?, ringkasan=?, isi=?, gambar_url=?, status=? WHERE id=?',
      [judul, ringkasan || null, isi, gambarUrl, status, id]
    );
    await pool.query('DELETE FROM article_images WHERE article_id=?', [id]);
    if (nextFotos.length) {
      const values = nextFotos.map((url, index) => [id, url, index]);
      await pool.query('INSERT INTO article_images (article_id, gambar_url, urutan) VALUES ?', [values]);
    }
    const [rows] = await pool.query('SELECT * FROM articles WHERE id=? LIMIT 1', [id]);
    const [data] = await attachArticlePhotos(sanitizeArticleRows(rows));
    return res.json({ success: true, message: 'Artikel berhasil diperbarui.', data });
  } catch (err) {
    removeUploadedFiles(uploaded);
    return next(err);
  }
}

function uploadInlineArticleImage(req, res) {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Pilih gambar artikel yang akan diunggah.' });
  }
  const extension = path.extname(req.file.originalname || '').toLowerCase();
  const mimeType = String(req.file.mimetype || '').toLowerCase();
  const validTypes = {
    'image/jpeg': ['.jpg', '.jpeg'],
    'image/jpg': ['.jpg', '.jpeg'],
    'image/png': ['.png'],
    'image/webp': ['.webp'],
  };
  if (!validTypes[mimeType]?.includes(extension)) {
    removeUploadedFiles([req.file]);
    return res.status(400).json({ success: false, message: 'Format gambar tidak valid. Gunakan JPG, PNG, atau WEBP.' });
  }
  return res.status(201).json({
    success: true,
    message: 'Gambar isi artikel berhasil diunggah.',
    data: { url: getPublicUploadPath('articles', req.file.filename) },
  });
}

async function deleteArticle(req, res, next) {
  try {
    await ensureContentTables();
    const id = Number(req.params.id);
    const [result] = await pool.query('DELETE FROM articles WHERE id=?', [id]);
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Artikel tidak ditemukan.' });
    return res.json({ success: true, message: 'Artikel berhasil dihapus.' });
  } catch (err) {
    return next(err);
  }
}

async function getActivePromos(req, res, next) {
  try {
    await ensureContentTables();
    const [rows] = await pool.query(`
      SELECT pr.*
      FROM promos pr
      WHERE pr.aktif=1
        AND (pr.mulai_pada IS NULL OR pr.mulai_pada <= NOW())
        AND (pr.berakhir_pada IS NULL OR pr.berakhir_pada >= NOW())
      ORDER BY pr.created_at DESC, pr.id DESC
    `);
    return res.json({ success: true, data: rows, total: rows.length });
  } catch (err) {
    return next(err);
  }
}

async function getAdminPromos(req, res, next) {
  try {
    await ensureContentTables();
    const [rows] = await pool.query(`
      SELECT pr.*
      FROM promos pr
      ORDER BY pr.created_at DESC, pr.id DESC
    `);
    return res.json({ success: true, data: rows, total: rows.length });
  } catch (err) {
    return next(err);
  }
}

function parsePromoBody(body, existing = null) {
  const diskonPersen = Number(body.diskon_persen ?? existing?.diskon_persen ?? 0);
  const diskonNominal = Number(body.diskon_nominal ?? existing?.diskon_nominal ?? 0);
  return {
    nama: String(body.nama ?? existing?.nama ?? '').trim(),
    deskripsi: String(body.deskripsi ?? existing?.deskripsi ?? '').trim(),
    ketentuan: String(body.ketentuan ?? existing?.ketentuan ?? '').trim(),
    diskon_persen: Number.isFinite(diskonPersen) && diskonPersen >= 0 ? diskonPersen : -1,
    diskon_nominal: Number.isFinite(diskonNominal) && diskonNominal >= 0 ? diskonNominal : -1,
    mulai_pada: String(body.mulai_pada ?? existing?.mulai_pada ?? '').trim() || null,
    berakhir_pada: String(body.berakhir_pada ?? existing?.berakhir_pada ?? '').trim() || null,
    aktif: body.aktif !== undefined ? (Number(body.aktif) ? 1 : 0) : (existing?.aktif ?? 1),
  };
}

async function createPromo(req, res, next) {
  const uploaded = req.file ? [req.file] : [];
  try {
    await ensureContentTables();
    const promo = parsePromoBody(req.body);
    if (!promo.nama || promo.diskon_persen < 0 || promo.diskon_nominal < 0) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Nama promo dan nilai diskon wajib valid.' });
    }
    const gambarUrl = req.file ? getPublicUploadPath('promos', req.file.filename) : null;
    const [result] = await pool.query(
      `INSERT INTO promos (nama, deskripsi, ketentuan, diskon_persen, diskon_nominal, gambar_url, mulai_pada, berakhir_pada, aktif)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [promo.nama, promo.deskripsi || null, promo.ketentuan || null, promo.diskon_persen, promo.diskon_nominal, gambarUrl, promo.mulai_pada, promo.berakhir_pada, promo.aktif]
    );
    const [rows] = await pool.query('SELECT * FROM promos WHERE id=? LIMIT 1', [result.insertId]);
    return res.status(201).json({ success: true, message: 'Promo berhasil ditambahkan.', data: rows[0] });
  } catch (err) {
    removeUploadedFiles(uploaded);
    return next(err);
  }
}

async function updatePromo(req, res, next) {
  const uploaded = req.file ? [req.file] : [];
  try {
    await ensureContentTables();
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM promos WHERE id=? LIMIT 1', [id]);
    if (!existing.length) {
      removeUploadedFiles(uploaded);
      return res.status(404).json({ success: false, message: 'Promo tidak ditemukan.' });
    }
    const promo = parsePromoBody(req.body, existing[0]);
    if (!promo.nama || promo.diskon_persen < 0 || promo.diskon_nominal < 0) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Nama promo dan nilai diskon wajib valid.' });
    }
    const gambarUrl = req.file ? getPublicUploadPath('promos', req.file.filename) : existing[0].gambar_url;
    await pool.query(
      'UPDATE promos SET nama=?, deskripsi=?, ketentuan=?, diskon_persen=?, diskon_nominal=?, gambar_url=?, mulai_pada=?, berakhir_pada=?, aktif=? WHERE id=?',
      [promo.nama, promo.deskripsi || null, promo.ketentuan || null, promo.diskon_persen, promo.diskon_nominal, gambarUrl, promo.mulai_pada, promo.berakhir_pada, promo.aktif, id]
    );
    const [rows] = await pool.query('SELECT * FROM promos WHERE id=? LIMIT 1', [id]);
    return res.json({ success: true, message: 'Promo berhasil diperbarui.', data: rows[0] });
  } catch (err) {
    removeUploadedFiles(uploaded);
    return next(err);
  }
}

async function deletePromo(req, res, next) {
  try {
    await ensureContentTables();
    const id = Number(req.params.id);
    const [result] = await pool.query('DELETE FROM promos WHERE id=?', [id]);
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Promo tidak ditemukan.' });
    return res.json({ success: true, message: 'Promo berhasil dihapus.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  ensurePromoTable,
  getPublishedArticles,
  getPublishedArticleById,
  getAdminArticles,
  uploadInlineArticleImage,
  createArticle,
  updateArticle,
  deleteArticle,
  getActivePromos,
  getAdminPromos,
  createPromo,
  updatePromo,
  deletePromo,
};
