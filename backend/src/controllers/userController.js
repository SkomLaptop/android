const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { ensureUserSchema } = require('../services/userSchema');
const { getPublicUploadPath, removeUploadedFiles } = require('../config/upload');
const {
  createVerificationChallenge,
  normalizeWhatsapp,
  sendVerificationCode,
} = require('../services/verificationService');
const { publicUser, saveNewChallenge, recordDelivery } = require('./authController');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function updateOwnProfilePhoto(req, res, next) {
  const uploaded = req.file ? [req.file] : [];
  let photoSaved = false;
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Pilih foto profil terlebih dahulu.' });
    }
    await ensureUserSchema();
    const profilePhotoUrl = getPublicUploadPath('profile-photos', req.file.filename);
    const [result] = await pool.query(
      'UPDATE users SET profile_photo_url=? WHERE id=? AND deleted_at IS NULL',
      [profilePhotoUrl, req.user.id]
    );
    if (!result.affectedRows) {
      removeUploadedFiles(uploaded);
      return res.status(404).json({ success: false, message: 'Akun member tidak ditemukan.' });
    }
    photoSaved = true;
    const [rows] = await pool.query(
      `SELECT id, nama_lengkap, email, no_whatsapp, profile_photo_url, role, is_active,
              email_verified_at, whatsapp_verified_at, created_at
       FROM users WHERE id=? LIMIT 1`,
      [req.user.id]
    );
    return res.json({
      success: true,
      message: 'Foto profil berhasil diperbarui.',
      user: publicUser(rows[0]),
    });
  } catch (err) {
    if (!photoSaved) removeUploadedFiles(uploaded);
    return next(err);
  }
}

async function getAdminUsers(req, res, next) {
  try {
    await ensureUserSchema();
    const [rows] = await pool.query(
      `SELECT id, nama_lengkap, email, no_whatsapp, role, is_active,
              email_verified_at, whatsapp_verified_at, admin_disabled_at, created_at
       FROM users
       WHERE role='member' AND deleted_at IS NULL
       ORDER BY created_at DESC, id DESC`
    );
    return res.json({ success: true, data: rows, total: rows.length });
  } catch (err) {
    return next(err);
  }
}

async function getAdminAccounts(req, res, next) {
  try {
    await ensureUserSchema();
    const [rows] = await pool.query(
      `SELECT id, nama_lengkap, email, no_whatsapp, created_at
       FROM users
       WHERE role='admin' AND deleted_at IS NULL
       ORDER BY created_at DESC, id DESC`
    );
    return res.json({ success: true, data: rows, total: rows.length });
  } catch (err) {
    return next(err);
  }
}

async function createAdminAccount(req, res, next) {
  try {
    await ensureUserSchema();
    const nama_lengkap = String(req.body.nama_lengkap || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!nama_lengkap || !email || !password || !req.body.no_whatsapp) {
      return res.status(400).json({
        success: false,
        message: 'Nama lengkap, email, WhatsApp, dan password wajib diisi.',
      });
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ success: false, message: 'Format email tidak valid.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password minimal 6 karakter.' });
    }
    const no_whatsapp = normalizeWhatsapp(req.body.no_whatsapp);
    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO users
        (nama_lengkap, email, password, no_whatsapp, role, is_active, email_verified_at, whatsapp_verified_at)
       VALUES (?, ?, ?, ?, 'admin', 1, NOW(), NOW())`,
      [nama_lengkap, email, passwordHash, no_whatsapp]
    );
    const [rows] = await pool.query(
      `SELECT id, nama_lengkap, email, no_whatsapp, role, is_active,
              email_verified_at, whatsapp_verified_at, created_at
       FROM users WHERE id=? LIMIT 1`,
      [result.insertId]
    );
    return res.status(201).json({
      success: true,
      message: 'Akun admin berhasil dibuat.',
      data: rows[0],
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Email sudah digunakan akun lain.' });
    }
    if (err.message?.includes('Nomor WhatsApp')) {
      return res.status(400).json({ success: false, message: err.message });
    }
    return next(err);
  }
}

async function updateAdminAccount(req, res, next) {
  try {
    await ensureUserSchema();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: 'ID admin tidak valid.' });
    }

    const hasWhatsapp = req.body.no_whatsapp !== undefined;
    const no_whatsapp = hasWhatsapp ? normalizeWhatsapp(req.body.no_whatsapp) : null;
    const password = String(req.body.password || '');
    if (!hasWhatsapp && !password) {
      return res.status(400).json({
        success: false,
        message: 'Masukkan nomor WhatsApp atau password baru untuk diperbarui.',
      });
    }
    if (password && password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password minimal 6 karakter.' });
    }

    const [existingRows] = await pool.query(
      `SELECT id FROM users
       WHERE id=? AND role='admin' AND deleted_at IS NULL
       LIMIT 1`,
      [id]
    );
    if (!existingRows.length) {
      return res.status(404).json({ success: false, message: 'Akun admin tidak ditemukan.' });
    }

    const passwordHash = password ? await bcrypt.hash(password, 10) : null;
    await pool.query(
      `UPDATE users
       SET no_whatsapp=COALESCE(?, no_whatsapp),
           password=COALESCE(?, password)
       WHERE id=? AND role='admin' AND deleted_at IS NULL`,
      [no_whatsapp, passwordHash, id]
    );

    const [rows] = await pool.query(
      `SELECT id, nama_lengkap, email, no_whatsapp, created_at
       FROM users
       WHERE id=? AND role='admin' AND deleted_at IS NULL
       LIMIT 1`,
      [id]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Akun admin tidak ditemukan.' });
    }
    return res.json({
      success: true,
      message: password
        ? 'Nomor WhatsApp dan password admin berhasil diperbarui.'
        : 'Nomor WhatsApp admin berhasil diperbarui.',
      data: rows[0],
    });
  } catch (err) {
    if (err.message?.includes('Nomor WhatsApp')) {
      return res.status(400).json({ success: false, message: err.message });
    }
    return next(err);
  }
}

async function createMember(req, res, next) {
  let connection;
  try {
    await ensureUserSchema();
    const nama_lengkap = String(req.body.nama_lengkap || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!nama_lengkap || !email || !password || !req.body.no_whatsapp) {
      return res.status(400).json({
        success: false,
        message: 'Nama lengkap, email, WhatsApp, dan password wajib diisi.',
      });
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ success: false, message: 'Format email tidak valid.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password minimal 6 karakter.' });
    }
    const no_whatsapp = normalizeWhatsapp(req.body.no_whatsapp);
    const passwordHash = await bcrypt.hash(password, 10);
    const challenge = createVerificationChallenge();
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [result] = await connection.query(
      `INSERT INTO users
        (nama_lengkap, email, password, no_whatsapp, role, is_active, email_verified_at, whatsapp_verified_at)
       VALUES (?, ?, ?, ?, 'member', 0, NULL, NULL)`,
      [nama_lengkap, email, passwordHash, no_whatsapp]
    );
    await saveNewChallenge(connection, result.insertId, challenge);
    await connection.commit();
    connection.release();
    connection = null;

    const user = { id: result.insertId, nama_lengkap, email, no_whatsapp, role: 'member' };
    const delivery = await sendVerificationCode(user, challenge.emailCode);
    await recordDelivery(user.id, delivery);
    const [rows] = await pool.query(
      `SELECT id, nama_lengkap, email, no_whatsapp, role, is_active,
              email_verified_at, whatsapp_verified_at, created_at
       FROM users WHERE id=? LIMIT 1`,
      [user.id]
    );
    const delivered = delivery.sent;
    return res.status(201).json({
      success: true,
      accountCreated: true,
      data: rows[0],
      delivery: {
        email: delivery.sent,
        errors: delivery.error ? { email: delivery.error } : {},
      },
      message: delivered
        ? 'Member dibuat. Kode verifikasi email sudah dikirim.'
        : 'Member dibuat, tetapi kode verifikasi email belum terkirim. Periksa konfigurasi SMTP dan kirim ulang.',
    });
  } catch (err) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Email sudah terdaftar.' });
    }
    if (err.message?.includes('Nomor WhatsApp')) {
      return res.status(400).json({ success: false, message: err.message });
    }
    return next(err);
  }
}

async function updateMember(req, res, next) {
  let connection;
  try {
    await ensureUserSchema();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: 'ID member tidak valid.' });
    }
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT id, nama_lengkap, email, no_whatsapp, is_active,
             email_verified_at, whatsapp_verified_at, admin_disabled_at
       FROM users
       WHERE id=? AND role='member' AND deleted_at IS NULL
       LIMIT 1 FOR UPDATE`,
      [id]
    );
    if (!rows.length) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(404).json({ success: false, message: 'Member tidak ditemukan.' });
    }
    const current = rows[0];
    const nama_lengkap = req.body.nama_lengkap !== undefined
      ? String(req.body.nama_lengkap).trim()
      : current.nama_lengkap;
    const email = req.body.email !== undefined
      ? String(req.body.email).trim().toLowerCase()
      : current.email;
    const no_whatsapp = req.body.no_whatsapp !== undefined
      ? normalizeWhatsapp(req.body.no_whatsapp)
      : current.no_whatsapp;
    if (!nama_lengkap || !EMAIL_REGEX.test(email)) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(400).json({ success: false, message: 'Nama dan format email yang valid wajib diisi.' });
    }

    const emailChanged = email !== current.email;
    const verifiedEmail = Boolean(current.email_verified_at);
    if (req.body.is_active !== undefined && !['0', '1', 0, 1, false, true].includes(req.body.is_active)) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(400).json({ success: false, message: 'Status akun tidak valid.' });
    }
    const wantsActive = req.body.is_active === undefined
      ? Boolean(current.is_active)
      : Boolean(Number(req.body.is_active));
    if (wantsActive && (emailChanged || !verifiedEmail)) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(400).json({
        success: false,
        message: 'Member hanya dapat diaktifkan setelah email terverifikasi.',
      });
    }

    await connection.query(
      `UPDATE users
       SET nama_lengkap=?, email=?, no_whatsapp=?,
           is_active=?, email_verified_at=IF(?, NULL, email_verified_at),
           admin_disabled_at=IF(?, admin_disabled_at,
             IF(?, NULL, IF(?, NOW(), admin_disabled_at)))
       WHERE id=?`,
      [
        nama_lengkap,
        email,
        no_whatsapp,
        emailChanged ? 0 : (wantsActive ? 1 : 0),
        emailChanged ? 1 : 0,
        emailChanged ? 1 : 0,
        wantsActive ? 1 : 0,
        !wantsActive && current.is_active && verifiedEmail ? 1 : 0,
        id,
      ]
    );

    let challenge = null;
    if (emailChanged) {
      challenge = createVerificationChallenge();
      await connection.query(
        `INSERT INTO member_verifications
          (user_id, email_token_hash, email_token_expires_at, email_code_hash, email_code_expires_at,
           email_code_attempts, email_sent_at, whatsapp_code_hash, whatsapp_code_expires_at, whatsapp_attempts,
           whatsapp_sent_at)
         VALUES (?, NULL, NULL, ?, ?, 0, NULL, NULL, NULL, 0, NULL)
         ON DUPLICATE KEY UPDATE email_token_hash=NULL, email_token_expires_at=NULL,
           email_code_hash=VALUES(email_code_hash), email_code_expires_at=VALUES(email_code_expires_at),
           email_code_attempts=0, email_sent_at=NULL, whatsapp_code_hash=NULL,
           whatsapp_code_expires_at=NULL, whatsapp_attempts=0, whatsapp_sent_at=NULL`,
        [id, challenge.emailCodeHash, challenge.emailExpiresAt]
      );
    }
    await connection.commit();
    connection.release();
    connection = null;

    let delivery = null;
    if (emailChanged) {
      delivery = await sendVerificationCode(
        { id, nama_lengkap, email, no_whatsapp, role: 'member' },
        challenge.emailCode
      );
      await recordDelivery(id, delivery);
    }
    const [updatedRows] = await pool.query(
      `SELECT id, nama_lengkap, email, no_whatsapp, role, is_active,
              email_verified_at, whatsapp_verified_at, admin_disabled_at, created_at
       FROM users WHERE id=? LIMIT 1`,
      [id]
    );
    const delivered = !delivery || delivery.sent;
    return res.json({
      success: true,
      accountUpdated: true,
      data: publicUser(updatedRows[0]),
      ...(delivery ? {
        delivery: {
          email: delivery.sent,
          errors: delivery.error ? { email: delivery.error } : {},
        },
      } : {}),
      message: emailChanged
        ? (delivered
          ? 'Email diperbarui. Kode verifikasi ulang telah dikirim dan member dinonaktifkan sementara.'
          : 'Email diperbarui, tetapi kode verifikasi ulang belum terkirim.')
        : 'Data member berhasil diperbarui.',
    });
  } catch (err) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Email sudah digunakan akun lain.' });
    }
    if (err.message?.includes('Nomor WhatsApp')) {
      return res.status(400).json({ success: false, message: err.message });
    }
    return next(err);
  }
}

async function deleteMember(req, res, next) {
  try {
    await ensureUserSchema();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: 'ID member tidak valid.' });
    }
    const [result] = await pool.query(
      `UPDATE users SET is_active=0, deleted_at=NOW()
       WHERE id=? AND role='member' AND deleted_at IS NULL`,
      [id]
    );
    if (!result.affectedRows) {
      return res.status(404).json({ success: false, message: 'Member tidak ditemukan.' });
    }
    await pool.query('DELETE FROM member_verifications WHERE user_id=?', [id]);
    return res.json({ success: true, message: 'Member dinonaktifkan. Riwayat transaksi tetap tersimpan.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  updateOwnProfilePhoto,
  getAdminUsers,
  getAdminAccounts,
  createAdminAccount,
  updateAdminAccount,
  createMember,
  updateMember,
  deleteMember,
};
