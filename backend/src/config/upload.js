const path = require('path');
const fs = require('fs');
const multer = require('multer');

const UPLOAD_ROOT = path.join(__dirname, '..', '..', 'uploads');

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

function createImageUploader(subfolder, filePrefix) {
  const targetDir = path.join(UPLOAD_ROOT, subfolder);
  ensureDir(targetDir);

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      ensureDir(targetDir);
      cb(null, targetDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
      const safeExt = ALLOWED_EXT.has(ext) ? ext : '.jpg';
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, `${filePrefix}-${unique}${safeExt}`);
    },
  });

  const fileFilter = (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const validMime = ALLOWED_MIME.has((file.mimetype || '').toLowerCase());
    const validExt = !ext || ALLOWED_EXT.has(ext);
    if (validMime || validExt) {
      return cb(null, true);
    }
    const err = new Error('Format file tidak didukung. Gunakan JPG, PNG, atau WEBP.');
    err.statusCode = 400;
    return cb(err, false);
  };

  return multer({
    storage,
    fileFilter,
    limits: {
      fileSize: 5 * 1024 * 1024, // 5 MB
    },
  });
}

const MAX_PRODUCT_IMAGES = 10;

const uploadProductImage = createImageUploader('products', 'product');
const uploadBuktiTransfer = createImageUploader('bukti-transfer', 'bukti');
const uploadKonsultasiImage = createImageUploader('konsultasi', 'konsultasi');
const uploadArticleImage = createImageUploader('articles', 'article');
const uploadPromoImage = createImageUploader('promos', 'promo');

function getPublicUploadPath(subfolder, filename) {
  return `/uploads/${subfolder}/${filename}`;
}

function removeUploadedFiles(files = []) {
  for (const file of files) {
    if (file?.path) {
      fs.unlink(file.path, () => {
        // Abaikan error saat cleanup file sementara
      });
    }
  }
}

module.exports = {
  UPLOAD_ROOT,
  MAX_PRODUCT_IMAGES,
  ensureDir,
  uploadProductImage,
  uploadBuktiTransfer,
  uploadKonsultasiImage,
  uploadArticleImage,
  uploadPromoImage,
  getPublicUploadPath,
  removeUploadedFiles,
};
