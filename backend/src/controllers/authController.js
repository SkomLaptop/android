const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const pool = require('../config/db');
const { ensureUserSchema } = require('../services/userSchema');
const {
  createVerificationChallenge,
  hashCode,
  normalizeWhatsapp,
  sendEmailVerification,
  sendVerificationCode,
  getDeliveryFailureMessage,
} = require('../services/verificationService');

const googleClient = new OAuth2Client();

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

function publicUser(user) {
  return {
    id: user.id,
    nama_lengkap: user.nama_lengkap,
    email: user.email,
    no_whatsapp: user.no_whatsapp,
    profile_photo_url: user.profile_photo_url || null,
    role: user.role,
    is_active: user.is_active,
    email_verified_at: user.email_verified_at,
    whatsapp_verified_at: user.whatsapp_verified_at,
    created_at: user.created_at,
  };
}

async function saveNewChallenge(connection, userId, challenge) {
  await connection.query(
    `INSERT INTO member_verifications
      (user_id, email_token_hash, email_token_expires_at, email_code_hash, email_code_expires_at, email_code_attempts)
     VALUES (?, NULL, NULL, ?, ?, 0)`,
    [
      userId,
      challenge.emailCodeHash,
      challenge.emailExpiresAt,
    ]
  );
}

async function recordDelivery(userId, delivery) {
  if (delivery.sent) {
    await pool.query('UPDATE member_verifications SET email_sent_at=NOW() WHERE user_id=?', [userId]);
  }
}

async function register(req, res, next) {
  let connection;
  try {
    await ensureUserSchema();
    const nama_lengkap = String(req.body.nama_lengkap || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    let no_whatsapp;

    if (!nama_lengkap || !email || !password || !req.body.no_whatsapp) {
      return res.status(400).json({
        success: false,
        message: 'Nama lengkap, email, password, dan nomor WhatsApp wajib diisi.',
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ success: false, message: 'Format email tidak valid.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password minimal 6 karakter.' });
    }
    try {
      no_whatsapp = normalizeWhatsapp(req.body.no_whatsapp);
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const challenge = createVerificationChallenge();
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [result] = await connection.query(
      `INSERT INTO users
        (nama_lengkap, email, password, no_whatsapp, role, is_active, email_verified_at, whatsapp_verified_at)
       VALUES (?, ?, ?, ?, 'member', 0, NULL, NULL)`,
      [nama_lengkap, email, hashedPassword, no_whatsapp]
    );
    await saveNewChallenge(connection, result.insertId, challenge);
    await connection.commit();
    connection.release();
    connection = null;

    const user = { id: result.insertId, nama_lengkap, email, no_whatsapp, role: 'member' };
    const delivery = await sendVerificationCode(user, challenge.emailCode);
    await recordDelivery(user.id, delivery);
    const delivered = delivery.sent;
    return res.status(delivered ? 201 : 502).json({
      success: delivered,
      accountCreated: true,
      verificationRequired: true,
      delivery: {
        email: delivery.sent,
        errors: delivery.error ? { email: delivery.error } : {},
      },
      message: delivered
        ? 'Pendaftaran tercatat. Masukkan kode yang dikirim ke email untuk mengaktifkan akun.'
        : 'Akun sudah dibuat, tetapi kode verifikasi email belum terkirim. Periksa konfigurasi SMTP dan coba kirim ulang.',
    });
  } catch (err) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Email sudah terdaftar. Silakan gunakan email lain atau login.',
      });
    }
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    await ensureUserSchema();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email dan password wajib diisi.' });
    }

    const [rows] = await pool.query(
      `SELECT id, nama_lengkap, email, password, no_whatsapp, role, is_active,
              profile_photo_url, email_verified_at, whatsapp_verified_at, admin_disabled_at,
              deleted_at, created_at
       FROM users WHERE email = ? LIMIT 1`,
      [email]
    );
    if (rows.length === 0 || rows[0].deleted_at) {
      return res.status(401).json({ success: false, message: 'Email atau password salah.' });
    }

    const userRow = rows[0];
    const isMatch = await bcrypt.compare(password, userRow.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Email atau password salah.' });
    }
    if (!userRow.is_active) {
      return res.status(403).json({
        success: false,
        code: userRow.email_verified_at ? 'ACCOUNT_DEACTIVATED' : 'ACCOUNT_NOT_ACTIVE',
        message: userRow.email_verified_at
          ? 'Akun telah dinonaktifkan dan tidak dapat login.'
          : 'Akun belum aktif. Masukkan kode verifikasi yang dikirim ke email.',
      });
    }

    const user = publicUser(userRow);
    return res.json({
      success: true,
      message: 'Login berhasil.',
      token: signToken(user),
      user,
    });
  } catch (err) {
    return next(err);
  }
}

async function loginWithGoogle(req, res, next) {
  let connection;
  try {
    await ensureUserSchema();
    const idToken = String(req.body.id_token || '').trim();
    if (!idToken) {
      return res.status(400).json({ success: false, message: 'Token Google wajib diisi.' });
    }

    const audiences = String(process.env.GOOGLE_CLIENT_IDS || '')
      .split(',')
      .map((clientId) => clientId.trim())
      .filter(Boolean);
    if (!audiences.length) {
      return res.status(503).json({
        success: false,
        message: 'Login Google belum dikonfigurasi pada server.',
      });
    }

    let ticket;
    try {
      ticket = await googleClient.verifyIdToken({ idToken, audience: audiences });
    } catch (error) {
      if (error.response || ['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND'].includes(error.code)) {
        return res.status(503).json({
          success: false,
          message: 'Layanan verifikasi Google sementara tidak tersedia. Coba lagi nanti.',
        });
      }
      return res.status(401).json({ success: false, message: 'Token Google tidak valid atau kedaluwarsa.' });
    }
    const claims = ticket.getPayload();
    if (!claims?.sub || !claims.email || claims.email_verified !== true) {
      return res.status(401).json({
        success: false,
        message: 'Akun Google harus memiliki email yang sudah terverifikasi.',
      });
    }

    const email = String(claims.email).trim().toLowerCase();
    const googleSub = String(claims.sub);
    const namaLengkap = String(claims.name || claims.given_name || email.split('@')[0]).trim().slice(0, 150);
    const googlePhoto = typeof claims.picture === 'string' && /^https:\/\/[^/]+/i.test(claims.picture)
      ? claims.picture.slice(0, 255)
      : null;
    let noWhatsapp = null;
    if (req.body.no_whatsapp) {
      try {
        noWhatsapp = normalizeWhatsapp(req.body.no_whatsapp);
      } catch (error) {
        return res.status(400).json({ success: false, message: error.message });
      }
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT id, nama_lengkap, email, no_whatsapp, google_sub, role, is_active,
              profile_photo_url, email_verified_at, whatsapp_verified_at,
              admin_disabled_at, deleted_at, created_at
       FROM users
       WHERE email=? OR google_sub=?
       LIMIT 2 FOR UPDATE`,
      [email, googleSub]
    );
    if (rows.length > 1) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(409).json({ success: false, message: 'Akun Google sudah terhubung ke akun lain.' });
    }

    let userRow = rows[0];
    if (userRow) {
      if (String(userRow.email).toLowerCase() !== email || (userRow.google_sub && userRow.google_sub !== googleSub)) {
        await connection.rollback();
        connection.release();
        connection = null;
        return res.status(409).json({ success: false, message: 'Akun Google sudah terhubung ke akun lain.' });
      }
      if (userRow.role !== 'member') {
        await connection.rollback();
        connection.release();
        connection = null;
        return res.status(403).json({ success: false, message: 'Login Google hanya tersedia untuk akun Member.' });
      }
      if (userRow.deleted_at || userRow.admin_disabled_at || (!userRow.is_active && userRow.email_verified_at)) {
        await connection.rollback();
        connection.release();
        connection = null;
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_DEACTIVATED',
          message: 'Akun telah dinonaktifkan dan tidak dapat login.',
        });
      }
      if (!userRow.no_whatsapp && !noWhatsapp) {
        await connection.rollback();
        connection.release();
        connection = null;
        return res.status(400).json({
          success: false,
          code: 'PHONE_REQUIRED',
          message: 'Nomor WhatsApp wajib diisi untuk melengkapi akun Member.',
        });
      }
      await connection.query(
        `UPDATE users
         SET google_sub=?, email_verified_at=COALESCE(email_verified_at, NOW()),
             is_active=1, no_whatsapp=COALESCE(no_whatsapp, ?),
             profile_photo_url=COALESCE(profile_photo_url, ?)
         WHERE id=?`,
        [googleSub, noWhatsapp, googlePhoto, userRow.id]
      );
      userRow = {
        ...userRow,
        google_sub: googleSub,
        email_verified_at: userRow.email_verified_at || new Date(),
        is_active: 1,
        no_whatsapp: userRow.no_whatsapp || noWhatsapp,
        profile_photo_url: userRow.profile_photo_url || googlePhoto,
      };
    } else {
      if (!noWhatsapp) {
        await connection.rollback();
        connection.release();
        connection = null;
        return res.status(400).json({
          success: false,
          code: 'PHONE_REQUIRED',
          message: 'Masukkan nomor WhatsApp untuk membuat akun Member baru.',
        });
      }
      const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
      const [result] = await connection.query(
        `INSERT INTO users
          (nama_lengkap, email, password, google_sub, no_whatsapp, profile_photo_url,
           role, is_active, email_verified_at, whatsapp_verified_at)
         VALUES (?, ?, ?, ?, ?, ?, 'member', 1, NOW(), NULL)`,
        [namaLengkap, email, passwordHash, googleSub, noWhatsapp, googlePhoto]
      );
      userRow = {
        id: result.insertId,
        nama_lengkap: namaLengkap,
        email,
        no_whatsapp: noWhatsapp,
        google_sub: googleSub,
        profile_photo_url: googlePhoto,
        role: 'member',
        is_active: 1,
        email_verified_at: new Date(),
        whatsapp_verified_at: null,
        created_at: new Date(),
      };
    }

    await connection.commit();
    connection.release();
    connection = null;
    const user = publicUser(userRow);
    return res.json({
      success: true,
      message: 'Login Google berhasil.',
      token: signToken(user),
      user,
    });
  } catch (err) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Email atau akun Google sudah terdaftar.' });
    }
    return next(err);
  }
}

async function deactivateOwnAccount(req, res, next) {
  let connection;
  try {
    await ensureUserSchema();
    const currentPassword = String(req.body.current_password || '');
    if (!currentPassword) {
      return res.status(400).json({ success: false, message: 'Password saat ini wajib diisi.' });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT password, is_active
       FROM users
       WHERE id=? AND role='member' AND deleted_at IS NULL
       LIMIT 1 FOR UPDATE`,
      [req.user.id]
    );
    if (!rows.length) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(404).json({ success: false, message: 'Akun member tidak ditemukan.' });
    }
    if (!(await bcrypt.compare(currentPassword, rows[0].password))) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(400).json({ success: false, message: 'Password saat ini tidak benar.' });
    }

    await connection.query(
      `UPDATE users
       SET is_active=0, admin_disabled_at=NOW()
       WHERE id=? AND role='member' AND deleted_at IS NULL`,
      [req.user.id]
    );
    await connection.query('DELETE FROM user_push_tokens WHERE user_id=?', [req.user.id]);
    await connection.commit();
    connection.release();
    connection = null;
    return res.json({
      success: true,
      message: 'Akun dinonaktifkan. Anda tidak dapat login dan riwayat transaksi tetap tersimpan.',
    });
  } catch (err) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    return next(err);
  }
}

async function verifyEmailCode(req, res, next) {
  let connection;
  try {
    await ensureUserSchema();
    const email = String(req.body.email || '').trim().toLowerCase();
    const code = String(req.body.code || '').trim();
    if (!email || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ success: false, message: 'Email dan kode verifikasi 6 digit wajib diisi.' });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT u.id, u.email_verified_at, u.admin_disabled_at,
              v.email_code_hash, v.email_code_expires_at, v.email_code_attempts
       FROM users u
       JOIN member_verifications v ON v.user_id=u.id
       WHERE u.email=? AND u.deleted_at IS NULL
       LIMIT 1 FOR UPDATE`,
      [email]
    );
    if (!rows.length || !rows[0].email_code_hash) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(400).json({ success: false, message: 'Kode email tidak valid atau kedaluwarsa. Minta kode baru.' });
    }

    const account = rows[0];
    const submittedHash = hashCode(code);
    const storedHash = String(account.email_code_hash);
    const matches = /^[a-f0-9]{64}$/i.test(storedHash) && crypto.timingSafeEqual(
      Buffer.from(submittedHash, 'hex'),
      Buffer.from(storedHash, 'hex')
    );
    const expired = !account.email_code_expires_at
      || new Date(account.email_code_expires_at).getTime() <= Date.now();
    const attemptsUsed = Number(account.email_code_attempts);
    if (!matches || expired || attemptsUsed >= 5) {
      const attempts = Math.min(attemptsUsed + 1, 5);
      await connection.query(
        `UPDATE member_verifications
         SET email_code_attempts=?, email_code_hash=IF(? >= 5, NULL, email_code_hash),
             email_code_expires_at=IF(? >= 5, NULL, email_code_expires_at)
         WHERE user_id=?`,
        [attempts, attempts, attempts, account.id]
      );
      await connection.commit();
      connection.release();
      connection = null;
      return res.status(400).json({
        success: false,
        message: expired
          ? 'Kode verifikasi email sudah kedaluwarsa. Minta kode baru.'
          : attempts >= 5
            ? 'Terlalu banyak percobaan. Minta kode email baru.'
            : 'Kode verifikasi email salah.',
      });
    }

    await connection.query(
      `UPDATE users
       SET email_verified_at=COALESCE(email_verified_at, NOW()),
           is_active=IF(admin_disabled_at IS NULL AND deleted_at IS NULL, 1, 0)
       WHERE id=?`,
      [account.id]
    );
    await connection.query(
      `UPDATE member_verifications
       SET email_code_hash=NULL, email_code_expires_at=NULL, email_code_attempts=0,
           email_token_hash=NULL, email_token_expires_at=NULL
       WHERE user_id=?`,
      [account.id]
    );
    await connection.commit();
    connection.release();
    connection = null;
    const active = !account.admin_disabled_at;
    return res.json({
      success: true,
      active,
      emailVerified: true,
      message: active
        ? 'Email terkonfirmasi. Akun Anda sudah aktif.'
        : 'Email terkonfirmasi, tetapi akun dinonaktifkan oleh admin.',
    });
  } catch (err) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    return next(err);
  }
}

async function resendVerification(req, res, next) {
  let connection;
  try {
    await ensureUserSchema();
    const email = String(req.body.email || '').trim().toLowerCase();
    const channel = String(req.body.channel || 'email');
    if (!email || channel !== 'email') {
      return res.status(400).json({ success: false, message: 'Verifikasi akun hanya tersedia melalui email.' });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT u.id, u.nama_lengkap, u.email, u.is_active, u.email_verified_at,
              v.email_sent_at
       FROM users u
       LEFT JOIN member_verifications v ON v.user_id=u.id
       WHERE u.email=? AND u.deleted_at IS NULL
       LIMIT 1 FOR UPDATE`,
      [email]
    );
    if (!rows.length || rows[0].is_active || rows[0].email_verified_at) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.json({ success: true, message: 'Jika akun menunggu verifikasi, kode akan dikirim ke email terdaftar.' });
    }
    const user = rows[0];
    const sentAt = user.email_sent_at;
    if (sentAt && Date.now() - new Date(sentAt).getTime() < 60 * 1000) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(429).json({ success: false, message: 'Tunggu satu menit sebelum meminta instruksi baru.' });
    }

    const challenge = createVerificationChallenge();
    const [verificationRows] = await connection.query(
      'SELECT user_id FROM member_verifications WHERE user_id=? LIMIT 1',
      [user.id]
    );
    if (!verificationRows.length) {
      await connection.query(
        'INSERT INTO member_verifications (user_id) VALUES (?)',
        [user.id]
      );
    }
    await connection.query(
      `UPDATE member_verifications
       SET email_token_hash=NULL, email_token_expires_at=NULL,
           email_code_hash=?, email_code_expires_at=?, email_code_attempts=0,
           email_sent_at=NOW()
       WHERE user_id=?`,
      [challenge.emailCodeHash, challenge.emailExpiresAt, user.id]
    );
    await connection.commit();
    connection.release();
    connection = null;

    try {
      await sendEmailVerification(user, challenge.emailCode);
    } catch (err) {
      await pool.query('UPDATE member_verifications SET email_sent_at=NULL WHERE user_id=?', [user.id]);
      const message = getDeliveryFailureMessage(err);
      console.error(`[Verification delivery] email: ${message}`);
      return res.status(err.statusCode || 502).json({
        success: false,
        message,
      });
    }

    return res.json({
      success: true,
      message: 'Kode verifikasi berhasil dikirim ke email.',
    });
  } catch (err) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    return next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    await ensureUserSchema();
    const currentPassword = String(req.body.current_password || '');
    const newPassword = String(req.body.new_password || '');
    const confirmation = String(req.body.confirm_password || '');
    if (!currentPassword || !newPassword || !confirmation) {
      return res.status(400).json({ success: false, message: 'Semua kolom password wajib diisi.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Password baru minimal 6 karakter.' });
    }
    if (newPassword !== confirmation) {
      return res.status(400).json({ success: false, message: 'Konfirmasi password baru tidak cocok.' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ success: false, message: 'Password baru harus berbeda dari password saat ini.' });
    }
    const [rows] = await pool.query(
      'SELECT password FROM users WHERE id=? AND deleted_at IS NULL LIMIT 1',
      [req.user.id]
    );
    if (!rows.length || !(await bcrypt.compare(currentPassword, rows[0].password))) {
      return res.status(400).json({ success: false, message: 'Password saat ini tidak benar.' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password=? WHERE id=?', [passwordHash, req.user.id]);
    return res.json({ success: true, message: 'Password berhasil diperbarui.' });
  } catch (err) {
    return next(err);
  }
}

async function getMe(req, res) {
  return res.json({ success: true, user: req.user });
}

module.exports = {
  ensureUserSchema,
  register,
  login,
  loginWithGoogle,
  verifyEmailCode,
  resendVerification,
  changePassword,
  deactivateOwnAccount,
  publicUser,
  saveNewChallenge,
  recordDelivery,
  getMe,
};
