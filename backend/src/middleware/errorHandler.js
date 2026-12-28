const multer = require('multer');

function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    message: `Endpoint tidak ditemukan: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, _req, res, _next) {
  console.error('[API Error]', err);

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'Ukuran gambar maksimal 5 MB per foto.',
      });
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        success: false,
        message: 'Jumlah foto melebihi batas maksimal (10 foto per produk).',
      });
    }
    return res.status(400).json({
      success: false,
      message: `Gagal mengunggah file: ${err.message}`,
    });
  }

  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500
        ? 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.'
        : err.message,
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
