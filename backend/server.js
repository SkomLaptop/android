require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const pool = require('./src/config/db');
const { UPLOAD_ROOT, ensureDir, getPublicUploadPath } = require('./src/config/upload');
const { notFoundHandler, errorHandler } = require('./src/middleware/errorHandler');
const { verifyToken } = require('./src/middleware/auth');
const { ensureProductImagesTable } = require('./src/controllers/productController');
const { ensurePromoTable } = require('./src/controllers/contentController');
const { ensureKonsultasiCommentPhotoColumn } = require('./src/controllers/konsultasiController');
const { ensureUserSchema } = require('./src/services/userSchema');
const { ensureStoreProfileTables } = require('./src/controllers/storeProfileController');
const {
  ensureServiceHistoryTable,
  getServiceHistoryPdf,
} = require('./src/controllers/serviceHistoryController');
const { ensurePushTokenTable } = require('./src/services/pushNotificationService');

const authRoutes = require('./src/routes/authRoutes');
const productRoutes = require('./src/routes/productRoutes');
const orderRoutes = require('./src/routes/orderRoutes');
const adminOrderRoutes = require('./src/routes/adminOrderRoutes');
const konsultasiRoutes = require('./src/routes/konsultasiRoutes');
const articleRoutes = require('./src/routes/articleRoutes');
const promoRoutes = require('./src/routes/promoRoutes');
const categoryRoutes = require('./src/routes/categoryRoutes');
const userRoutes = require('./src/routes/userRoutes');
const storeProfileRoutes = require('./src/routes/storeProfileRoutes');
const serviceHistoryRoutes = require('./src/routes/serviceHistoryRoutes');
const notificationRoutes = require('./src/routes/notificationRoutes');
const bankAccountRoutes = require('./src/routes/bankAccountRoutes');
const regulationRoutes = require('./src/routes/regulationRoutes');
const {
  ensureBankAccountTable,
  getActiveBankAccounts,
} = require('./src/controllers/bankAccountController');
const { ensureRegulationTable } = require('./src/controllers/regulationController');

const app = express();

// Pastikan folder uploads tersedia
ensureDir(path.join(UPLOAD_ROOT, 'products'));
ensureDir(path.join(UPLOAD_ROOT, 'bukti-transfer'));
ensureDir(path.join(UPLOAD_ROOT, 'konsultasi'));
ensureDir(path.join(UPLOAD_ROOT, 'articles'));
ensureDir(path.join(UPLOAD_ROOT, 'promos'));
ensureDir(path.join(UPLOAD_ROOT, 'store-profile'));
ensureDir(path.join(UPLOAD_ROOT, 'profile-photos'));
ensureDir(path.join(UPLOAD_ROOT, 'service-history'));

// Middleware global
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/uploads/konsultasi/:filename', verifyToken, async (req, res, next) => {
  try {
    const filename = String(req.params.filename || '');
    if (!/^konsultasi-\d+-\d+\.(?:jpg|jpeg|png|webp)$/i.test(filename)) {
      return res.status(404).json({ success: false, message: 'Foto konsultasi tidak ditemukan.' });
    }

    const photoPath = getPublicUploadPath('konsultasi', filename);
    const ownerFilter = req.user.role === 'admin' ? '' : 'AND kp.user_id = ?';
    const params = [photoPath, photoPath, `%${photoPath}`, `%${photoPath}`];
    if (req.user.role !== 'admin') params.push(req.user.id);
    const [photos] = await pool.query(
      `SELECT kp.id
       FROM konsultasi_posts kp
       LEFT JOIN konsultasi_komentar kk ON kk.post_id = kp.id
       WHERE (
         kp.foto_url = ? OR kk.foto_url = ?
         OR kp.foto_url LIKE ? OR kk.foto_url LIKE ?
       ) ${ownerFilter}
       LIMIT 1`,
      params
    );
    if (photos.length === 0) {
      return res.status(404).json({ success: false, message: 'Foto konsultasi tidak ditemukan.' });
    }

    res.set('Cache-Control', 'private, no-store');
    return res.sendFile(path.join(UPLOAD_ROOT, 'konsultasi', filename), (err) => {
      if (err) next(err);
    });
  } catch (err) {
    return next(err);
  }
});

app.use('/uploads/konsultasi', (_req, res) => {
  return res.status(404).json({ success: false, message: 'Foto konsultasi tidak ditemukan.' });
});

app.get('/uploads/profile-photos/:filename', verifyToken, async (req, res, next) => {
  try {
    const filename = String(req.params.filename || '');
    if (!/^profile-\d+-\d+\.(?:jpg|jpeg|png|webp)$/i.test(filename)) {
      return res.status(404).json({ success: false, message: 'Foto profil tidak ditemukan.' });
    }

    const photoPath = getPublicUploadPath('profile-photos', filename);
    const [photos] = await pool.query(
      'SELECT id FROM users WHERE id=? AND profile_photo_url=? AND deleted_at IS NULL LIMIT 1',
      [req.user.id, photoPath]
    );
    if (photos.length === 0) {
      return res.status(404).json({ success: false, message: 'Foto profil tidak ditemukan.' });
    }

    res.set('Cache-Control', 'private, no-store');
    return res.sendFile(path.join(UPLOAD_ROOT, 'profile-photos', filename), (err) => {
      if (err) next(err);
    });
  } catch (err) {
    return next(err);
  }
});

app.use('/uploads/profile-photos', (_req, res) => {
  return res.status(404).json({ success: false, message: 'Foto profil tidak ditemukan.' });
});

app.get('/uploads/service-history/:filename', verifyToken, getServiceHistoryPdf);
app.use('/uploads/service-history', (_req, res) => {
  return res.status(404).json({ success: false, message: 'Lampiran servis tidak ditemukan.' });
});

// Static file serving untuk gambar produk dan bukti transfer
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
      bankAccounts: '/api/bank-accounts',
      regulations: '/api/regulations',
      products: '/api/products',
      orders: '/api/orders',
      adminOrders: '/api/admin/orders',
      konsultasi: '/api/konsultasi',
      articles: '/api/articles',
      promos: '/api/promos',
      categories: '/api/categories',
      uploads: '/uploads',
    },
  });
});

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    const rekeningTujuan = await getActiveBankAccounts();
    return res.json({
      success: true,
      status: 'ok',
      database: 'connected',
      rekening_tujuan: rekeningTujuan,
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
app.use('/api/categories', categoryRoutes);
app.use('/api/users', userRoutes);
app.use('/api/store-profile', storeProfileRoutes);
app.use('/api/service-history', serviceHistoryRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/bank-accounts', bankAccountRoutes);
app.use('/api/regulations', regulationRoutes);

// 404 & Error handler
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = Number(process.env.PORT || 5000);
const HOST = process.env.HOST || '0.0.0.0';

async function startServer() {
  try {
    await Promise.all([
      ensureProductImagesTable(),
      ensurePromoTable(),
      ensureKonsultasiCommentPhotoColumn(),
      ensureUserSchema(),
      ensureStoreProfileTables(),
      ensureServiceHistoryTable(),
      ensurePushTokenTable(),
      ensureBankAccountTable(),
      ensureRegulationTable(),
    ]);
  } catch (err) {
    console.error('Gagal menyiapkan database saat startup:', err);
    await pool.end();
    process.exitCode = 1;
    return;
  }

  app.listen(PORT, HOST, () => {
    console.log(`🚀 SkomLaptop API berjalan di http://${HOST}:${PORT}`);
    console.log(`🖥️  Portal Admin Web tersedia di http://localhost:${PORT}/admin`);
    console.log(`📁 Folder uploads statis tersedia di http://localhost:${PORT}/uploads`);
    console.log('🖼️  Tabel product_images siap digunakan.');
    console.log('🏷️  Tabel promos siap digunakan tanpa kolom product_id.');
    console.log('👤 Status akun dan verifikasi member siap digunakan.');
    console.log('🔔 Tabel token push notifikasi siap digunakan.');
  });
}

startServer();
