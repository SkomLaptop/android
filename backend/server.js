require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const pool = require('./src/config/db');
const { UPLOAD_ROOT, ensureDir } = require('./src/config/upload');
const { REKENING_TUJUAN } = require('./src/config/constants');
const { notFoundHandler, errorHandler } = require('./src/middleware/errorHandler');
const { ensureProductImagesTable } = require('./src/controllers/productController');

const authRoutes = require('./src/routes/authRoutes');
const productRoutes = require('./src/routes/productRoutes');
const orderRoutes = require('./src/routes/orderRoutes');
const adminOrderRoutes = require('./src/routes/adminOrderRoutes');
const konsultasiRoutes = require('./src/routes/konsultasiRoutes');
const articleRoutes = require('./src/routes/articleRoutes');
const promoRoutes = require('./src/routes/promoRoutes');

const app = express();

// Pastikan folder uploads tersedia
ensureDir(path.join(UPLOAD_ROOT, 'products'));
ensureDir(path.join(UPLOAD_ROOT, 'bukti-transfer'));
ensureDir(path.join(UPLOAD_ROOT, 'konsultasi'));
ensureDir(path.join(UPLOAD_ROOT, 'articles'));
ensureDir(path.join(UPLOAD_ROOT, 'promos'));

// Middleware global
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Static file serving untuk gambar produk, bukti transfer, dan foto konsultasi
app.use('/uploads', express.static(UPLOAD_ROOT));

// Static file serving untuk Portal Admin Web (akses via http://localhost:5000/admin)
const ADMIN_PORTAL_DIR = path.join(__dirname, 'public', 'admin');
app.use(
  '/admin',
  express.static(ADMIN_PORTAL_DIR, {
    index: 'index.html',
    setHeaders: (res, filePath) => {
      if (/\.(?:html|css|js)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);

// Health check & info dasar API
app.get('/', (_req, res) => {
  res.json({
    success: true,
    app: 'SkomLaptop REST API',
    version: '1.0.0',
    endpoints: {
      adminPortal: '/admin',
      auth: '/api/auth',
      products: '/api/products',
      orders: '/api/orders',
      adminOrders: '/api/admin/orders',
      konsultasi: '/api/konsultasi',
      articles: '/api/articles',
      promos: '/api/promos',
      uploads: '/uploads',
    },
  });
});

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({
      success: true,
      status: 'ok',
      database: 'connected',
      rekening_tujuan: REKENING_TUJUAN,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      status: 'error',
      database: 'disconnected',
      message: err.message,
    });
  }
});

// Routes utama
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin/orders', adminOrderRoutes);
app.use('/api/konsultasi', konsultasiRoutes);
app.use('/api/articles', articleRoutes);
app.use('/api/promos', promoRoutes);

// 404 & Error handler
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = Number(process.env.PORT || 5000);
const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT, HOST, () => {
  console.log(`🚀 SkomLaptop API berjalan di http://${HOST}:${PORT}`);
  console.log(`🖥️  Portal Admin Web tersedia di http://localhost:${PORT}/admin`);
  console.log(`📁 Folder uploads statis tersedia di http://localhost:${PORT}/uploads`);
  ensureProductImagesTable()
    .then(() => {
      console.log('🖼️  Tabel product_images siap digunakan.');
    })
    .catch((err) => {
      console.warn('⚠️  Gagal menyiapkan tabel product_images saat startup:', err.message);
    });
});
