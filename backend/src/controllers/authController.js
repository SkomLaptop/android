const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

async function register(req, res, next) {
  try {
    const nama_lengkap = String(req.body.nama_lengkap || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const no_whatsapp = String(req.body.no_whatsapp || '').trim();

    if (!nama_lengkap || !email || !password || !no_whatsapp) {
      return res.status(400).json({
        success: false,
        message: 'Nama lengkap, email, password, dan nomor WhatsApp wajib diisi.',
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Format email tidak valid.',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password minimal 6 karakter.',
      });
    }

    const [existing] = await pool.query(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [email]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Email sudah terdaftar. Silakan gunakan email lain atau login.',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Pendaftaran publik selalu ber-role 'member' demi keamanan
    const [result] = await pool.query(
      `INSERT INTO users (nama_lengkap, email, password, no_whatsapp, role)
       VALUES (?, ?, ?, ?, 'member')`,
      [nama_lengkap, email, hashedPassword, no_whatsapp]
    );

    const [rows] = await pool.query(
      'SELECT id, nama_lengkap, email, no_whatsapp, role, created_at FROM users WHERE id = ? LIMIT 1',
      [result.insertId]
    );

    const user = rows[0];
    const token = signToken(user);

    return res.status(201).json({
      success: true,
      message: 'Registrasi berhasil! Selamat datang di SkomLaptop.',
      token,
      user,
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email dan password wajib diisi.',
      });
    }

    const [rows] = await pool.query(
      'SELECT id, nama_lengkap, email, password, no_whatsapp, role, created_at FROM users WHERE email = ? LIMIT 1',
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah.',
      });
    }

    const userRow = rows[0];
    const isMatch = await bcrypt.compare(password, userRow.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah.',
      });
    }

    const user = {
      id: userRow.id,
      nama_lengkap: userRow.nama_lengkap,
      email: userRow.email,
      no_whatsapp: userRow.no_whatsapp,
      role: userRow.role,
      created_at: userRow.created_at,
    };

    const token = signToken(user);

    return res.json({
      success: true,
      message: 'Login berhasil.',
      token,
      user,
    });
  } catch (err) {
    return next(err);
  }
}

async function getMe(req, res) {
  return res.json({
    success: true,
    user: req.user,
  });
}

module.exports = {
  register,
  login,
  getMe,
};
