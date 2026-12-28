const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const { UPLOAD_ROOT, getPublicUploadPath, removeUploadedFiles } = require('../config/upload');

const MAX_TEXT_LENGTH = 10000;
const FILE_FIELDS = ['tanda_terima', 'invoice'];
let serviceHistorySetupPromise = null;

async function setupServiceHistoryTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS service_history (
      id INT AUTO_INCREMENT PRIMARY KEY,
      member_id INT NOT NULL,
      merk_laptop VARCHAR(100) NOT NULL,
      spesifikasi TEXT NOT NULL,
      keluhan_pelanggan TEXT NOT NULL,
      solusi TEXT NOT NULL,
      lampiran_tanda_terima VARCHAR(255) NULL,
      lampiran_invoice VARCHAR(255) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_service_history_member_created (member_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

function ensureServiceHistoryTable() {
  if (!serviceHistorySetupPromise) {
    serviceHistorySetupPromise = setupServiceHistoryTable().catch((err) => {
      serviceHistorySetupPromise = null;
      throw err;
    });
  }
  return serviceHistorySetupPromise;
}

function getUploadedFiles(req) {
  return FILE_FIELDS.map((field) => req.files?.[field]?.[0]).filter(Boolean);
}

function getUploadedFile(req, field) {
  return req.files?.[field]?.[0] || null;
}

function rejectUploads(req, res, message, status = 400) {
  removeUploadedFiles(getUploadedFiles(req));
  return res.status(status).json({ success: false, message });
}

async function isPdfFile(file) {
  const handle = await fs.promises.open(file.path, 'r');
  try {
    const signature = Buffer.alloc(5);
    const { bytesRead } = await handle.read(signature, 0, signature.length, 0);
    return bytesRead === signature.length && signature.toString('ascii') === '%PDF-';
  } finally {
    await handle.close();
  }
}

async function validateUploadedPdfs(req) {
  for (const file of getUploadedFiles(req)) {
    if (!(await isPdfFile(file))) return false;
  }
  return true;
}

function parseServiceRecord(body) {
  const memberId = Number(body.member_id);
  const merkLaptop = String(body.merk_laptop || '').trim();
  const spesifikasi = String(body.spesifikasi || '').trim();
  const keluhan = String(body.keluhan_pelanggan || '').trim();
  const solusi = String(body.solusi || '').trim();

  if (!Number.isInteger(memberId) || memberId < 1) {
    return { error: 'Pilih akun member yang memiliki riwayat servis.' };
  }
  if (!merkLaptop || merkLaptop.length > 100) {
    return { error: 'Merk laptop wajib diisi dan maksimal 100 karakter.' };
  }
  if (!spesifikasi || spesifikasi.length > MAX_TEXT_LENGTH) {
    return { error: 'Spesifikasi wajib diisi dan maksimal 10.000 karakter.' };
  }
  if (!keluhan || keluhan.length > MAX_TEXT_LENGTH) {
    return { error: 'Keluhan pelanggan wajib diisi dan maksimal 10.000 karakter.' };
  }
  if (!solusi || solusi.length > MAX_TEXT_LENGTH) {
    return { error: 'Solusi wajib diisi dan maksimal 10.000 karakter.' };
  }
  return {
    data: {
      memberId,
      merkLaptop,
      spesifikasi,
      keluhan,
      solusi,
    },
  };
}

async function findActiveMember(memberId) {
  const [members] = await pool.query(
    `SELECT id
     FROM users
     WHERE id=? AND role='member' AND deleted_at IS NULL
     LIMIT 1`,
    [memberId]
  );
  return members[0] || null;
}

async function getServiceRecord(id) {
  const [rows] = await pool.query(
    `SELECT sh.id, sh.member_id, sh.merk_laptop, sh.spesifikasi,
            sh.keluhan_pelanggan, sh.solusi, sh.lampiran_tanda_terima,
            sh.lampiran_invoice, sh.created_at, sh.updated_at,
            u.nama_lengkap AS nama_member, u.email AS email_member
     FROM service_history sh
     JOIN users u ON u.id=sh.member_id
     WHERE sh.id=?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function getMemberServiceHistory(req, res, next) {
  try {
    await ensureServiceHistoryTable();
    const [rows] = await pool.query(
      `SELECT id, member_id, merk_laptop, spesifikasi, keluhan_pelanggan,
              solusi, lampiran_tanda_terima, lampiran_invoice, created_at, updated_at
       FROM service_history
       WHERE member_id=?
       ORDER BY created_at DESC, id DESC`,
      [req.user.id]
    );
    return res.json({ success: true, data: rows, total: rows.length });
  } catch (err) {
    return next(err);
  }
}

async function getAllServiceHistory(_req, res, next) {
  try {
    await ensureServiceHistoryTable();
    const [rows] = await pool.query(
      `SELECT sh.id, sh.member_id, sh.merk_laptop, sh.spesifikasi,
              sh.keluhan_pelanggan, sh.solusi, sh.lampiran_tanda_terima,
              sh.lampiran_invoice, sh.created_at, sh.updated_at,
              u.nama_lengkap AS nama_member, u.email AS email_member
       FROM service_history sh
       JOIN users u ON u.id=sh.member_id
       ORDER BY sh.created_at DESC, sh.id DESC`
    );
    return res.json({ success: true, data: rows, total: rows.length });
  } catch (err) {
    return next(err);
  }
}

async function createServiceRecord(req, res, next) {
  const uploaded = getUploadedFiles(req);
  let saved = false;
  try {
    await ensureServiceHistoryTable();
    const parsed = parseServiceRecord(req.body);
    if (parsed.error) return rejectUploads(req, res, parsed.error);
    if (!(await validateUploadedPdfs(req))) {
      return rejectUploads(req, res, 'Lampiran harus berupa dokumen PDF yang valid.');
    }
    if (!(await findActiveMember(parsed.data.memberId))) {
      return rejectUploads(req, res, 'Akun member yang dipilih tidak ditemukan.');
    }

    const receipt = getUploadedFile(req, 'tanda_terima');
    const invoice = getUploadedFile(req, 'invoice');
    const [result] = await pool.query(
      `INSERT INTO service_history
        (member_id, merk_laptop, spesifikasi, keluhan_pelanggan, solusi,
         lampiran_tanda_terima, lampiran_invoice)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        parsed.data.memberId,
        parsed.data.merkLaptop,
        parsed.data.spesifikasi,
        parsed.data.keluhan,
        parsed.data.solusi,
        receipt ? getPublicUploadPath('service-history', receipt.filename) : null,
        invoice ? getPublicUploadPath('service-history', invoice.filename) : null,
      ]
    );
    saved = true;
    return res.status(201).json({
      success: true,
      message: 'Riwayat servis berhasil ditambahkan.',
      data: await getServiceRecord(result.insertId),
    });
  } catch (err) {
    if (!saved) removeUploadedFiles(uploaded);
    return next(err);
  }
}

async function updateServiceRecord(req, res, next) {
  const uploaded = getUploadedFiles(req);
  let saved = false;
  try {
    await ensureServiceHistoryTable();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return rejectUploads(req, res, 'ID riwayat servis tidak valid.');
    }
    const parsed = parseServiceRecord(req.body);
    if (parsed.error) return rejectUploads(req, res, parsed.error);
    if (!(await validateUploadedPdfs(req))) {
      return rejectUploads(req, res, 'Lampiran harus berupa dokumen PDF yang valid.');
    }
    if (!(await findActiveMember(parsed.data.memberId))) {
      return rejectUploads(req, res, 'Akun member yang dipilih tidak ditemukan.');
    }

    const existing = await getServiceRecord(id);
    if (!existing) return rejectUploads(req, res, 'Riwayat servis tidak ditemukan.', 404);

    const receipt = getUploadedFile(req, 'tanda_terima');
    const invoice = getUploadedFile(req, 'invoice');
    const removeReceipt = req.body.remove_tanda_terima === 'true';
    const removeInvoice = req.body.remove_invoice === 'true';
    const receiptUrl = receipt
      ? getPublicUploadPath('service-history', receipt.filename)
      : removeReceipt
        ? null
        : existing.lampiran_tanda_terima;
    const invoiceUrl = invoice
      ? getPublicUploadPath('service-history', invoice.filename)
      : removeInvoice
        ? null
        : existing.lampiran_invoice;

    await pool.query(
      `UPDATE service_history
       SET member_id=?, merk_laptop=?, spesifikasi=?, keluhan_pelanggan=?,
           solusi=?, lampiran_tanda_terima=?, lampiran_invoice=?
       WHERE id=?`,
      [
        parsed.data.memberId,
        parsed.data.merkLaptop,
        parsed.data.spesifikasi,
        parsed.data.keluhan,
        parsed.data.solusi,
        receiptUrl,
        invoiceUrl,
        id,
      ]
    );
    saved = true;

    const replacedUrls = [
      receiptUrl !== existing.lampiran_tanda_terima ? existing.lampiran_tanda_terima : null,
      invoiceUrl !== existing.lampiran_invoice ? existing.lampiran_invoice : null,
    ].filter(Boolean);
    const cleanupWarning = await removeStoredPdfs(replacedUrls);
    return res.json({
      success: true,
      message: 'Riwayat servis berhasil diperbarui.',
      warning: cleanupWarning,
      data: await getServiceRecord(id),
    });
  } catch (err) {
    if (!saved) removeUploadedFiles(uploaded);
    return next(err);
  }
}

async function removeStoredPdfs(urls) {
  let cleanupFailed = false;
  for (const url of urls) {
    const match = String(url).match(/^\/uploads\/service-history\/(service-\d+-\d+\.pdf)$/i);
    if (!match) continue;
    try {
      await fs.promises.unlink(path.join(UPLOAD_ROOT, 'service-history', match[1]));
    } catch (err) {
      if (err.code !== 'ENOENT') {
        cleanupFailed = true;
        console.error('Gagal menghapus lampiran servis yang sudah diganti:', err);
      }
    }
  }
  return cleanupFailed ? 'Sebagian file lama gagal dibersihkan dari penyimpanan.' : null;
}

async function deleteServiceRecord(req, res, next) {
  try {
    await ensureServiceHistoryTable();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: 'ID riwayat servis tidak valid.' });
    }
    const existing = await getServiceRecord(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Riwayat servis tidak ditemukan.' });
    }
    await pool.query('DELETE FROM service_history WHERE id=?', [id]);
    const cleanupWarning = await removeStoredPdfs([
      existing.lampiran_tanda_terima,
      existing.lampiran_invoice,
    ].filter(Boolean));
    return res.json({
      success: true,
      message: 'Riwayat servis berhasil dihapus.',
      warning: cleanupWarning,
    });
  } catch (err) {
    return next(err);
  }
}

async function getServiceHistoryPdf(req, res, next) {
  try {
    await ensureServiceHistoryTable();
    const filename = String(req.params.filename || '');
    if (!/^service-\d+-\d+\.pdf$/i.test(filename)) {
      return res.status(404).json({ success: false, message: 'Lampiran servis tidak ditemukan.' });
    }
    const fileUrl = getPublicUploadPath('service-history', filename);
    const roleFilter = req.user.role === 'admin' ? '' : 'AND member_id=?';
    const params = [fileUrl, fileUrl];
    if (req.user.role !== 'admin') params.push(req.user.id);
    const [rows] = await pool.query(
      `SELECT id FROM service_history
       WHERE (lampiran_tanda_terima=? OR lampiran_invoice=?) ${roleFilter}
       LIMIT 1`,
      params
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Lampiran servis tidak ditemukan.' });
    }

    res.set({
      'Cache-Control': 'private, no-store',
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'X-Content-Type-Options': 'nosniff',
    });
    return res.sendFile(path.join(UPLOAD_ROOT, 'service-history', filename), (err) => {
      if (err) next(err);
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  ensureServiceHistoryTable,
  getMemberServiceHistory,
  getAllServiceHistory,
  createServiceRecord,
  updateServiceRecord,
  deleteServiceRecord,
  getServiceHistoryPdf,
};
