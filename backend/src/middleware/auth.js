const jwt = require('jsonwebtoken');
const pool = require('../config/db');

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function verifyToken(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Akses ditolak. Token autentikasi tidak ditemukan.',
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const [rows] = await pool.query(
      `SELECT id, nama_lengkap, email, no_whatsapp, profile_photo_url, role, is_active,
              email_verified_at, whatsapp_verified_at, admin_disabled_at, deleted_at, created_at
       FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
      [decoded.id]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Akun tidak ditemukan atau sudah dinonaktifkan.',
      });
    }
    if (!rows[0].is_active) {
      return res.status(401).json({
        success: false,
        message: 'Akun belum aktif atau telah dinonaktifkan.',
      });
    }

    req.user = rows[0];
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Sesi login telah berakhir. Silakan login kembali.',
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Token autentikasi tidak valid.',
    });
  }
}

async function optionalAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      req.user = null;
      return next();
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const [rows] = await pool.query(
      `SELECT id, nama_lengkap, email, no_whatsapp, profile_photo_url, role, is_active,
              email_verified_at, whatsapp_verified_at, deleted_at, created_at
       FROM users WHERE id = ? AND deleted_at IS NULL AND is_active=1 LIMIT 1`,
      [decoded.id]
    );
    req.user = rows[0] || null;
  } catch {
    req.user = null;
  }
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Akses khusus admin. Anda tidak memiliki izin untuk aksi ini.',
    });
  }
  return next();
}

module.exports = {
  verifyToken,
  optionalAuth,
  requireAdmin,
};
