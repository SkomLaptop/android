const pool = require('../config/db');
const { ORDER_STATUSES } = require('../config/constants');
const { getPublicUploadPath } = require('../config/upload');
const { getActiveBankAccounts } = require('./bankAccountController');

async function attachItemsToOrders(orders) {
  if (!orders.length) return [];
  const orderIds = orders.map((o) => o.id);
  const [items] = await pool.query(
    `SELECT oi.id, oi.order_id, oi.product_id, oi.nama_produk, oi.harga_satuan, oi.jumlah,
            p.foto_url
     FROM order_items oi
     LEFT JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id IN (?)
     ORDER BY oi.id ASC`,
    [orderIds]
  );

  const itemsByOrder = new Map();
  for (const item of items) {
    if (!itemsByOrder.has(item.order_id)) {
      itemsByOrder.set(item.order_id, []);
    }
    itemsByOrder.get(item.order_id).push(item);
  }

  return orders.map((order) => ({
    ...order,
    items: itemsByOrder.get(order.id) || [],
  }));
}

async function createOrder(req, res, next) {
  const connection = await pool.getConnection();
  try {
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
    const alamat_pengiriman = String(req.body.alamat_pengiriman || '').trim();
    const catatan = req.body.catatan ? String(req.body.catatan).trim() : null;

    if (!alamat_pengiriman) {
      return res.status(400).json({
        success: false,
        message: 'Alamat pengiriman wajib diisi.',
      });
    }

    if (rawItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Keranjang belanja kosong. Tambahkan produk terlebih dahulu.',
      });
    }

    // Gabungkan item duplikat jika ada product_id yang sama
    const mergedMap = new Map();
    for (const entry of rawItems) {
      const productId = Number(entry.product_id);
      const jumlah = Number(entry.jumlah);
      if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(jumlah) || jumlah <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Data item pesanan tidak valid.',
        });
      }
      mergedMap.set(productId, (mergedMap.get(productId) || 0) + jumlah);
    }

    const rekeningTujuan = await getActiveBankAccounts();
    if (!rekeningTujuan.length) {
      return res.status(503).json({
        success: false,
        message: 'Rekening tujuan belum tersedia. Silakan hubungi admin sebelum checkout.',
      });
    }

    await connection.beginTransaction();

    let totalHarga = 0;
    const preparedItems = [];

    for (const [productId, jumlah] of mergedMap.entries()) {
      const [rows] = await connection.query(
        'SELECT id, nama_produk, harga, stok FROM products WHERE id = ? FOR UPDATE',
        [productId]
      );

      if (rows.length === 0) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: `Produk dengan ID ${productId} tidak ditemukan.`,
        });
      }

      const product = rows[0];
      if (product.stok < jumlah) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Stok "${product.nama_produk}" tidak mencukupi (sisa ${product.stok}).`,
        });
      }

      const hargaSatuan = Number(product.harga);
      totalHarga += hargaSatuan * jumlah;

      preparedItems.push({
        product_id: product.id,
        nama_produk: product.nama_produk,
        harga_satuan: hargaSatuan,
        jumlah,
      });

      await connection.query(
        'UPDATE products SET stok = stok - ? WHERE id = ?',
        [jumlah, product.id]
      );
    }

    const [orderResult] = await connection.query(
      `INSERT INTO orders (user_id, total_harga, alamat_pengiriman, catatan, status)
       VALUES (?, ?, ?, ?, 'menunggu_pembayaran')`,
      [req.user.id, totalHarga, alamat_pengiriman, catatan]
    );

    const orderId = orderResult.insertId;

    for (const item of preparedItems) {
      await connection.query(
        `INSERT INTO order_items (order_id, product_id, nama_produk, harga_satuan, jumlah)
         VALUES (?, ?, ?, ?, ?)`,
        [orderId, item.product_id, item.nama_produk, item.harga_satuan, item.jumlah]
      );
    }

    await connection.commit();

    const [orderRows] = await pool.query(
      `SELECT o.*, u.nama_lengkap, u.email, u.no_whatsapp
       FROM orders o
       JOIN users u ON u.id = o.user_id
       WHERE o.id = ?
       LIMIT 1`,
      [orderId]
    );

    const [enriched] = await attachItemsToOrders(orderRows);

    return res.status(201).json({
      success: true,
      message: 'Pesanan berhasil dibuat. Silakan lakukan transfer dan unggah bukti pembayaran.',
      data: enriched,
      rekening_tujuan: rekeningTujuan,
    });
  } catch (err) {
    await connection.rollback();
    return next(err);
  } finally {
    connection.release();
  }
}

async function getOrders(req, res, next) {
  try {
    const statusFilter = String(req.query.status || '').trim();
    const isAdmin = req.user.role === 'admin';

    const conditions = [];
    const params = [];

    if (!isAdmin) {
      conditions.push('o.user_id = ?');
      params.push(req.user.id);
    }

    if (statusFilter && statusFilter !== 'semua') {
      if (!ORDER_STATUSES.includes(statusFilter)) {
        return res.status(400).json({
          success: false,
          message: 'Filter status pesanan tidak valid.',
        });
      }
      conditions.push('o.status = ?');
      params.push(statusFilter);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [orders] = await pool.query(
      `SELECT o.*, u.nama_lengkap, u.email, u.no_whatsapp
       FROM orders o
       JOIN users u ON u.id = o.user_id
       ${whereClause}
       ORDER BY o.created_at DESC, o.id DESC`,
      params
    );

    const data = await attachItemsToOrders(orders);
    const rekeningTujuan = await getActiveBankAccounts();

    return res.json({
      success: true,
      data,
      total: data.length,
      rekening_tujuan: rekeningTujuan,
    });
  } catch (err) {
    return next(err);
  }
}

async function getAdminOrders(req, res, next) {
  try {
    const statusFilter = String(req.query.status || '').trim();
    const conditions = [];
    const params = [];

    if (statusFilter && statusFilter !== 'semua') {
      if (!ORDER_STATUSES.includes(statusFilter)) {
        return res.status(400).json({
          success: false,
          message: 'Filter status pesanan tidak valid.',
        });
      }
      conditions.push('o.status = ?');
      params.push(statusFilter);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [orders] = await pool.query(
      `SELECT o.*, u.nama_lengkap, u.email, u.no_whatsapp
       FROM orders o
       JOIN users u ON u.id = o.user_id
       ${whereClause}
       ORDER BY o.created_at DESC, o.id DESC`,
      params
    );

    const data = await attachItemsToOrders(orders);

    return res.json({
      success: true,
      data,
      total: data.length,
    });
  } catch (err) {
    return next(err);
  }
}

async function getOrderById(req, res, next) {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID pesanan tidak valid.',
      });
    }

    const [orders] = await pool.query(
      `SELECT o.*, u.nama_lengkap, u.email, u.no_whatsapp
       FROM orders o
       JOIN users u ON u.id = o.user_id
       WHERE o.id = ?
       LIMIT 1`,
      [orderId]
    );

    if (orders.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan.',
      });
    }

    const order = orders[0];
    if (req.user.role !== 'admin' && order.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak memiliki akses ke pesanan ini.',
      });
    }

    const [enriched] = await attachItemsToOrders([order]);
    const rekeningTujuan = await getActiveBankAccounts();

    return res.json({
      success: true,
      data: enriched,
      rekening_tujuan: rekeningTujuan,
    });
  } catch (err) {
    return next(err);
  }
}

async function uploadBuktiTransferHandler(req, res, next) {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID pesanan tidak valid.',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'File foto bukti transfer wajib diunggah.',
      });
    }

    const [rows] = await pool.query(
      'SELECT * FROM orders WHERE id = ? LIMIT 1',
      [orderId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan.',
      });
    }

    const order = rows[0];
    if (req.user.role !== 'admin' && order.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak berhak mengunggah bukti untuk pesanan ini.',
      });
    }

    if (!['menunggu_pembayaran', 'menunggu_verifikasi'].includes(order.status)) {
      return res.status(400).json({
        success: false,
        message: `Bukti transfer tidak dapat diunggah karena status pesanan sudah "${order.status}".`,
      });
    }

    const buktiUrl = getPublicUploadPath('bukti-transfer', req.file.filename);

    await pool.query(
      `UPDATE orders
       SET bukti_transfer_url = ?, status = 'menunggu_verifikasi'
       WHERE id = ?`,
      [buktiUrl, orderId]
    );

    const [updatedRows] = await pool.query(
      `SELECT o.*, u.nama_lengkap, u.email, u.no_whatsapp
       FROM orders o
       JOIN users u ON u.id = o.user_id
       WHERE o.id = ?
       LIMIT 1`,
      [orderId]
    );

    const [enriched] = await attachItemsToOrders(updatedRows);

    return res.json({
      success: true,
      message: 'Bukti transfer berhasil diunggah. Menunggu verifikasi admin.',
      data: enriched,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateOrderStatus(req, res, next) {
  const connection = await pool.getConnection();
  try {
    const orderId = Number(req.params.id);
    const nextStatus = String(req.body.status || '').trim();

    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID pesanan tidak valid.',
      });
    }

    if (!ORDER_STATUSES.includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        message: `Status tidak valid. Pilihan: ${ORDER_STATUSES.join(', ')}.`,
      });
    }

    await connection.beginTransaction();

    const [rows] = await connection.query(
      'SELECT * FROM orders WHERE id = ? FOR UPDATE',
      [orderId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan.',
      });
    }

    const order = rows[0];
    const previousStatus = order.status;

    // Jika pesanan dibatalkan dari status aktif, kembalikan stok produk
    if (previousStatus !== 'dibatalkan' && nextStatus === 'dibatalkan') {
      const [items] = await connection.query(
        'SELECT product_id, jumlah FROM order_items WHERE order_id = ?',
        [orderId]
      );
      for (const item of items) {
        await connection.query(
          'UPDATE products SET stok = stok + ? WHERE id = ?',
          [item.jumlah, item.product_id]
        );
      }
    }

    // Jika pesanan diaktifkan kembali dari status dibatalkan, kurangi stok lagi
    if (previousStatus === 'dibatalkan' && nextStatus !== 'dibatalkan') {
      const [items] = await connection.query(
        'SELECT product_id, nama_produk, jumlah FROM order_items WHERE order_id = ?',
        [orderId]
      );
      for (const item of items) {
        const [prodRows] = await connection.query(
          'SELECT stok FROM products WHERE id = ? FOR UPDATE',
          [item.product_id]
        );
        if (prodRows.length === 0 || prodRows[0].stok < item.jumlah) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: `Stok "${item.nama_produk}" tidak cukup untuk mengaktifkan kembali pesanan ini.`,
          });
        }
        await connection.query(
          'UPDATE products SET stok = stok - ? WHERE id = ?',
          [item.jumlah, item.product_id]
        );
      }
    }

    await connection.query('UPDATE orders SET status = ? WHERE id = ?', [
      nextStatus,
      orderId,
    ]);

    await connection.commit();

    const [updatedRows] = await pool.query(
      `SELECT o.*, u.nama_lengkap, u.email, u.no_whatsapp
       FROM orders o
       JOIN users u ON u.id = o.user_id
       WHERE o.id = ?
       LIMIT 1`,
      [orderId]
    );

    const [enriched] = await attachItemsToOrders(updatedRows);

    return res.json({
      success: true,
      message: `Status pesanan berhasil diubah menjadi "${nextStatus}".`,
      data: enriched,
    });
  } catch (err) {
    await connection.rollback();
    return next(err);
  } finally {
    connection.release();
  }
}

module.exports = {
  createOrder,
  getOrders,
  getAdminOrders,
  getOrderById,
  uploadBuktiTransferHandler,
  updateOrderStatus,
};
