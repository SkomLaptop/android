const pool = require('../config/db');
const {
  MAX_PRODUCT_IMAGES,
  getPublicUploadPath,
  removeUploadedFiles,
} = require('../config/upload');
const { ensureCategoriesTable } = require('./categoryController');
const { sendProductCreatedPush } = require('../services/pushNotificationService');

let productImagesTablePromise = null;

function ensureProductImagesTable() {
  if (!productImagesTablePromise) {
    productImagesTablePromise = (async () => {
      await pool.query(`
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        INSERT INTO product_images (product_id, foto_url, urutan)
        SELECT p.id, p.foto_url, 0
        FROM products p
        LEFT JOIN product_images pi ON pi.product_id = p.id
        WHERE p.foto_url IS NOT NULL
          AND TRIM(p.foto_url) <> ''
          AND pi.id IS NULL
      `);
    })().catch((err) => {
      productImagesTablePromise = null;
      throw err;
    });
  }
  return productImagesTablePromise;
}

function collectUploadedFiles(req) {
  const files = [];
  if (req.file) {
    files.push(req.file);
  }
  if (Array.isArray(req.files)) {
    files.push(...req.files);
  } else if (req.files && typeof req.files === 'object') {
    if (Array.isArray(req.files.fotos)) files.push(...req.files.fotos);
    if (Array.isArray(req.files.foto)) files.push(...req.files.foto);
  }
  return files;
}

function parseUrlList(rawValue) {
  if (rawValue === undefined || rawValue === null) return [];
  if (Array.isArray(rawValue)) {
    return rawValue
      .map((item) => String(item || '').trim())
      .filter(Boolean);
  }
  const str = String(rawValue).trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => String(item || '').trim())
          .filter(Boolean);
      }
    } catch {
      return [];
    }
  }
  return [str];
}

function uniqueUrls(urls) {
  const seen = new Set();
  const result = [];
  for (const url of urls) {
    const cleaned = String(url || '').trim();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
    }
  }
  return result;
}

async function isActiveCategory(category) {
  const [rows] = await pool.query(
    'SELECT id FROM categories WHERE nama=? AND aktif=1 LIMIT 1',
    [category]
  );
  return rows.length > 0;
}

async function attachPhotosToProducts(products) {
  if (!products.length) return [];

  await ensureProductImagesTable();
  const productIds = products.map((p) => p.id);

  const [imageRows] = await pool.query(
    `SELECT product_id, foto_url
     FROM product_images
     WHERE product_id IN (?)
     ORDER BY urutan ASC, id ASC`,
    [productIds]
  );

  const imagesByProduct = new Map();
  for (const row of imageRows) {
    if (!imagesByProduct.has(row.product_id)) {
      imagesByProduct.set(row.product_id, []);
    }
    imagesByProduct.get(row.product_id).push(row.foto_url);
  }

  return products.map((product) => {
    const fromTable = imagesByProduct.get(product.id) || [];
    const fotos =
      fromTable.length > 0
        ? fromTable
        : product.foto_url
          ? [product.foto_url]
          : [];
    return {
      ...product,
      foto_url: fotos[0] || product.foto_url || null,
      fotos,
    };
  });
}

async function syncProductImages(connection, productId, fotoUrls) {
  await connection.query('DELETE FROM product_images WHERE product_id = ?', [
    productId,
  ]);
  if (fotoUrls.length > 0) {
    const values = fotoUrls.map((url, idx) => [productId, url, idx]);
    await connection.query(
      `INSERT INTO product_images (product_id, foto_url, urutan)
       VALUES ?`,
      [values]
    );
  }
}

async function getProducts(req, res, next) {
  try {
    await ensureProductImagesTable();
    await ensureCategoriesTable();

    const search = String(req.query.search || '').trim();
    const kategori = String(req.query.kategori || '').trim();
    const sort = String(req.query.sort || 'terbaru').trim().toLowerCase();

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(nama_produk LIKE ? OR deskripsi LIKE ? OR kategori LIKE ?)');
      const keyword = `%${search}%`;
      params.push(keyword, keyword, keyword);
    }

    if (kategori && kategori.toLowerCase() !== 'semua') {
      conditions.push('kategori = ?');
      params.push(kategori);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    let orderClause = 'ORDER BY created_at DESC, id DESC';
    if (sort === 'termurah') {
      orderClause = 'ORDER BY harga ASC, id DESC';
    } else if (sort === 'termahal') {
      orderClause = 'ORDER BY harga DESC, id DESC';
    }

    const [products] = await pool.query(
      `SELECT id, nama_produk, kategori, deskripsi, harga, stok, foto_url, created_at
       FROM products
       ${whereClause}
       ${orderClause}`,
      params
    );

    const enrichedProducts = await attachPhotosToProducts(products);

    const [catRows] = await pool.query(
      'SELECT nama FROM categories WHERE aktif=1 ORDER BY nama ASC'
    );
    const categories = catRows.map((row) => row.nama);

    return res.json({
      success: true,
      data: enrichedProducts,
      categories,
      total: enrichedProducts.length,
    });
  } catch (err) {
    return next(err);
  }
}

async function getProductById(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID produk tidak valid.',
      });
    }

    const [rows] = await pool.query(
      `SELECT id, nama_produk, kategori, deskripsi, harga, stok, foto_url, created_at
       FROM products
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Produk tidak ditemukan.',
      });
    }

    const [enriched] = await attachPhotosToProducts(rows);

    return res.json({
      success: true,
      data: enriched,
    });
  } catch (err) {
    return next(err);
  }
}

async function createProduct(req, res, next) {
  const uploadedFiles = collectUploadedFiles(req);
  let connection;

  try {
    await ensureProductImagesTable();
    await ensureCategoriesTable();

    const nama_produk = String(req.body.nama_produk || '').trim();
    const kategori = String(req.body.kategori || '').trim();
    const deskripsi = String(req.body.deskripsi || '').trim();
    const harga = Number(req.body.harga);
    const stok = Number(req.body.stok ?? 0);

    if (!nama_produk || !kategori || !Number.isFinite(harga) || harga < 0) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({
        success: false,
        message: 'Nama produk, kategori, dan harga valid wajib diisi.',
      });
    }

    if (!(await isActiveCategory(kategori))) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({
        success: false,
        message: 'Kategori tidak tersedia atau sudah tidak aktif.',
      });
    }

    if (!Number.isInteger(stok) || stok < 0) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({
        success: false,
        message: 'Stok harus berupa angka bulat minimal 0.',
      });
    }

    const uploadedUrls = uploadedFiles.map((file) =>
      getPublicUploadPath('products', file.filename)
    );
    const bodyUrls = [
      ...parseUrlList(req.body.foto_urls),
      ...parseUrlList(req.body.foto_url),
    ];
    const allFotos = uniqueUrls([...uploadedUrls, ...bodyUrls]);

    if (allFotos.length > MAX_PRODUCT_IMAGES) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({
        success: false,
        message: `Maksimal ${MAX_PRODUCT_IMAGES} foto per produk.`,
      });
    }

    const coverUrl = allFotos[0] || null;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [result] = await connection.query(
      `INSERT INTO products (nama_produk, kategori, deskripsi, harga, stok, foto_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [nama_produk, kategori, deskripsi || null, harga, stok, coverUrl]
    );

    const productId = result.insertId;
    await syncProductImages(connection, productId, allFotos);

    await connection.commit();

    sendProductCreatedPush({ id: productId, nama_produk }).catch((err) => {
      console.error('Gagal mengirim notifikasi produk baru:', err);
    });

    const [rows] = await pool.query(
      `SELECT id, nama_produk, kategori, deskripsi, harga, stok, foto_url, created_at
       FROM products WHERE id = ? LIMIT 1`,
      [productId]
    );

    const [enriched] = await attachPhotosToProducts(rows);

    return res.status(201).json({
      success: true,
      message: 'Produk berhasil ditambahkan.',
      data: enriched,
    });
  } catch (err) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }
    removeUploadedFiles(uploadedFiles);
    return next(err);
  } finally {
    if (connection) connection.release();
  }
}

async function updateProduct(req, res, next) {
  const uploadedFiles = collectUploadedFiles(req);
  let connection;

  try {
    await ensureProductImagesTable();
    await ensureCategoriesTable();

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({
        success: false,
        message: 'ID produk tidak valid.',
      });
    }

    const [existingRows] = await pool.query(
      'SELECT * FROM products WHERE id = ? LIMIT 1',
      [id]
    );

    if (existingRows.length === 0) {
      removeUploadedFiles(uploadedFiles);
      return res.status(404).json({
        success: false,
        message: 'Produk tidak ditemukan.',
      });
    }

    const existing = existingRows[0];
    const nama_produk =
      req.body.nama_produk !== undefined
        ? String(req.body.nama_produk).trim()
        : existing.nama_produk;
    const kategori =
      req.body.kategori !== undefined
        ? String(req.body.kategori).trim()
        : existing.kategori;
    const deskripsi =
      req.body.deskripsi !== undefined
        ? String(req.body.deskripsi).trim()
        : existing.deskripsi;
    const harga =
      req.body.harga !== undefined ? Number(req.body.harga) : Number(existing.harga);
    const stok =
      req.body.stok !== undefined ? Number(req.body.stok) : Number(existing.stok);

    if (!nama_produk || !kategori || !Number.isFinite(harga) || harga < 0) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({
        success: false,
        message: 'Nama produk, kategori, dan harga valid wajib diisi.',
      });
    }

    if (!(await isActiveCategory(kategori))) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({
        success: false,
        message: 'Kategori tidak tersedia atau sudah tidak aktif.',
      });
    }

    if (!Number.isInteger(stok) || stok < 0) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({
        success: false,
        message: 'Stok harus berupa angka bulat minimal 0.',
      });
    }

    const shouldUpdatePhotos =
      uploadedFiles.length > 0 ||
      req.body.photo_order !== undefined ||
      req.body.existing_fotos !== undefined ||
      req.body.foto_urls !== undefined ||
      req.body.foto_url !== undefined;

    let nextFotos = null;
    let foto_url = existing.foto_url;

    if (shouldUpdatePhotos) {
      const uploadedUrls = uploadedFiles.map((file) =>
        getPublicUploadPath('products', file.filename)
      );
      const bodyUrls = [
        ...parseUrlList(req.body.foto_urls),
        ...parseUrlList(req.body.foto_url),
      ];

      let orderedUrls = null;
      if (req.body.photo_order !== undefined) {
        try {
          const parsedOrder =
            typeof req.body.photo_order === 'string'
              ? JSON.parse(req.body.photo_order)
              : req.body.photo_order;
          if (Array.isArray(parsedOrder)) {
            orderedUrls = [];
            for (const entry of parsedOrder) {
              if (!entry || typeof entry !== 'object') continue;
              if (entry.type === 'existing' && typeof entry.url === 'string') {
                const cleaned = entry.url.trim();
                if (cleaned) orderedUrls.push(cleaned);
              } else if (entry.type === 'new') {
                const idx = Number(entry.index);
                if (Number.isInteger(idx) && idx >= 0 && idx < uploadedUrls.length) {
                  orderedUrls.push(uploadedUrls[idx]);
                }
              }
            }
          }
        } catch {
          orderedUrls = null;
        }
      }

      if (orderedUrls !== null) {
        nextFotos = uniqueUrls([...orderedUrls, ...bodyUrls]);
      } else {
        const retainedUrls =
          req.body.existing_fotos !== undefined
            ? parseUrlList(req.body.existing_fotos)
            : [];
        nextFotos = uniqueUrls([...retainedUrls, ...uploadedUrls, ...bodyUrls]);
      }

      if (nextFotos.length > MAX_PRODUCT_IMAGES) {
        removeUploadedFiles(uploadedFiles);
        return res.status(400).json({
          success: false,
          message: `Maksimal ${MAX_PRODUCT_IMAGES} foto per produk.`,
        });
      }

      foto_url = nextFotos[0] || null;
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    await connection.query(
      `UPDATE products
       SET nama_produk = ?, kategori = ?, deskripsi = ?, harga = ?, stok = ?, foto_url = ?
       WHERE id = ?`,
      [nama_produk, kategori, deskripsi || null, harga, stok, foto_url, id]
    );

    if (nextFotos !== null) {
      await syncProductImages(connection, id, nextFotos);
    }

    await connection.commit();

    const [updatedRows] = await pool.query(
      `SELECT id, nama_produk, kategori, deskripsi, harga, stok, foto_url, created_at
       FROM products WHERE id = ? LIMIT 1`,
      [id]
    );

    const [enriched] = await attachPhotosToProducts(updatedRows);

    return res.json({
      success: true,
      message: 'Produk berhasil diperbarui.',
      data: enriched,
    });
  } catch (err) {
    if (connection) {
      await connection.rollback().catch(() => {});
    }
    removeUploadedFiles(uploadedFiles);
    return next(err);
  } finally {
    if (connection) connection.release();
  }
}

async function deleteProduct(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID produk tidak valid.',
      });
    }

    const [existing] = await pool.query(
      'SELECT id FROM products WHERE id = ? LIMIT 1',
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Produk tidak ditemukan.',
      });
    }

    try {
      await pool.query('DELETE FROM products WHERE id = ?', [id]);
    } catch (dbErr) {
      if (dbErr.code === 'ER_ROW_IS_REFERENCED_2') {
        return res.status(409).json({
          success: false,
          message:
            'Produk tidak dapat dihapus karena sudah tercantum dalam riwayat pesanan.',
        });
      }
      throw dbErr;
    }

    return res.json({
      success: true,
      message: 'Produk berhasil dihapus.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  ensureProductImagesTable,
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
