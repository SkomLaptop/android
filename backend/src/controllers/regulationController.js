const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const { hasArticleContent, sanitizeArticleContent } = require('../utils/articleContent');

const REGULATION_TYPES = ['ketentuan_layanan', 'hapus_akun', 'kebijakan_privasi'];
const REGULATION_FILES = {
  ketentuan_layanan: 'ketentuan_layanan.html',
  hapus_akun: 'delete_account.html',
  kebijakan_privasi: 'kebijakan_privasi.html',
};
const REGULATION_LABELS = {
  ketentuan_layanan: 'Ketentuan Layanan',
  hapus_akun: 'Hapus Akun',
  kebijakan_privasi: 'Kebijakan Privasi',
};

let setupPromise = null;

function readRegulationDraft(type) {
  const filePath = path.join(__dirname, '..', '..', '..', 'data', REGULATION_FILES[type]);
  if (!fs.existsSync(filePath)) return '';
  const html = fs.readFileSync(filePath, 'utf8');
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || html;
  const content = body
    .replace(/<p\b[^>]*class=["']last-updated["'][^>]*>[\s\S]*?<\/p>/i, '')
    .replace(/<img\b[^>]*>/gi, '');
  return sanitizeArticleContent(content);
}

async function setupRegulationTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS regulations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      jenis ENUM('ketentuan_layanan', 'hapus_akun', 'kebijakan_privasi') NOT NULL,
      nama VARCHAR(255) NOT NULL,
      tanggal_diperbarui DATE NOT NULL,
      isi TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_regulations_jenis (jenis)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  for (const type of REGULATION_TYPES) {
    const [existing] = await pool.query('SELECT id FROM regulations WHERE jenis=? LIMIT 1', [type]);
    if (existing.length) continue;
    const isi = readRegulationDraft(type);
    if (!hasArticleContent(isi)) continue;
    await pool.query(
      'INSERT INTO regulations (jenis, nama, tanggal_diperbarui, isi) VALUES (?, ?, ?, ?)',
      [type, REGULATION_LABELS[type], '2027-01-01', isi]
    );
  }
}

function ensureRegulationTable() {
  if (!setupPromise) {
    setupPromise = setupRegulationTable().catch((err) => {
      setupPromise = null;
      throw err;
    });
  }
  return setupPromise;
}

function parseRegulation(body, existing = null) {
  const jenis = String(body.jenis ?? existing?.jenis ?? '').trim();
  const nama = String(body.nama ?? existing?.nama ?? '').trim();
  const tanggal = String(body.tanggal_diperbarui ?? existing?.tanggal_diperbarui ?? '').slice(0, 10);
  const isi = sanitizeArticleContent(body.isi ?? existing?.isi ?? '');
  return { jenis, nama, tanggal, isi };
}

function validateRegulation(regulation) {
  const parsedDate = new Date(`${regulation.tanggal}T00:00:00.000Z`);
  return REGULATION_TYPES.includes(regulation.jenis)
    && Boolean(regulation.nama)
    && regulation.nama.length <= 255
    && /^\d{4}-\d{2}-\d{2}$/.test(regulation.tanggal)
    && !Number.isNaN(parsedDate.getTime())
    && parsedDate.toISOString().slice(0, 10) === regulation.tanggal
    && Buffer.byteLength(regulation.isi, 'utf8') <= 65535
    && hasArticleContent(regulation.isi);
}

function invalidRegulationResponse(res) {
  return res.status(400).json({
    success: false,
    message: 'Jenis, nama (maksimal 255 karakter), tanggal diperbarui, dan isi regulasi (maksimal 65 KB) wajib diisi dengan benar.',
  });
}

async function getRegulations(_req, res, next) {
  try {
    const [data] = await pool.query(
      'SELECT id, jenis, nama, tanggal_diperbarui, isi, created_at, updated_at FROM regulations ORDER BY FIELD(jenis, ?, ?, ?)',
      REGULATION_TYPES
    );
    return res.json({ success: true, data, total: data.length });
  } catch (err) {
    return next(err);
  }
}

async function getRegulationByType(req, res, next) {
  try {
    const jenis = String(req.params.jenis || '').trim();
    if (!REGULATION_TYPES.includes(jenis)) {
      return res.status(400).json({ success: false, message: 'Jenis regulasi tidak valid.' });
    }
    const [rows] = await pool.query(
      'SELECT id, jenis, nama, tanggal_diperbarui, isi, created_at, updated_at FROM regulations WHERE jenis=? LIMIT 1',
      [jenis]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Regulasi tidak ditemukan.' });
    }
    return res.json({ success: true, data: rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function getAdminRegulations(req, res, next) {
  return getRegulations(req, res, next);
}

async function createRegulation(req, res, next) {
  try {
    const regulation = parseRegulation(req.body);
    if (!validateRegulation(regulation)) return invalidRegulationResponse(res);
    const [result] = await pool.query(
      'INSERT INTO regulations (jenis, nama, tanggal_diperbarui, isi) VALUES (?, ?, ?, ?)',
      [regulation.jenis, regulation.nama, regulation.tanggal, regulation.isi]
    );
    const [rows] = await pool.query('SELECT * FROM regulations WHERE id=? LIMIT 1', [result.insertId]);
    return res.status(201).json({
      success: true,
      message: 'Regulasi berhasil ditambahkan.',
      data: rows[0],
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Regulasi untuk jenis tersebut sudah tersedia. Perbarui regulasi yang ada.',
      });
    }
    return next(err);
  }
}

async function updateRegulation(req, res, next) {
  try {
    const jenis = String(req.params.jenis || '').trim();
    if (!REGULATION_TYPES.includes(jenis)) {
      return res.status(400).json({ success: false, message: 'Jenis regulasi tidak valid.' });
    }
    const [existingRows] = await pool.query('SELECT * FROM regulations WHERE jenis=? LIMIT 1', [jenis]);
    if (!existingRows.length) {
      return res.status(404).json({ success: false, message: 'Regulasi tidak ditemukan.' });
    }
    const regulation = parseRegulation({ ...req.body, jenis }, existingRows[0]);
    if (!validateRegulation(regulation)) return invalidRegulationResponse(res);
    await pool.query(
      'UPDATE regulations SET nama=?, tanggal_diperbarui=?, isi=? WHERE jenis=?',
      [regulation.nama, regulation.tanggal, regulation.isi, jenis]
    );
    const [rows] = await pool.query('SELECT * FROM regulations WHERE jenis=? LIMIT 1', [jenis]);
    return res.json({ success: true, message: 'Regulasi berhasil diperbarui.', data: rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function deleteRegulation(req, res, next) {
  try {
    const jenis = String(req.params.jenis || '').trim();
    if (!REGULATION_TYPES.includes(jenis)) {
      return res.status(400).json({ success: false, message: 'Jenis regulasi tidak valid.' });
    }
    const [result] = await pool.query('DELETE FROM regulations WHERE jenis=?', [jenis]);
    if (!result.affectedRows) {
      return res.status(404).json({ success: false, message: 'Regulasi tidak ditemukan.' });
    }
    return res.json({ success: true, message: 'Regulasi berhasil dihapus.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  REGULATION_TYPES,
  REGULATION_LABELS,
  readRegulationDraft,
  ensureRegulationTable,
  getRegulations,
  getRegulationByType,
  getAdminRegulations,
  createRegulation,
  updateRegulation,
  deleteRegulation,
};
