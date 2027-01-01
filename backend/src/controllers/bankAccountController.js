const pool = require('../config/db');

const DEFAULT_BANK_ACCOUNTS = [
  { bank: 'BCA', nomor_rekening: '1234567890', atas_nama: 'PT SkomLaptop Nusantara', kode_bank: '014' },
  { bank: 'Mandiri', nomor_rekening: '1400098765432', atas_nama: 'PT SkomLaptop Nusantara', kode_bank: '008' },
  { bank: 'BRI', nomor_rekening: '009901234567501', atas_nama: 'PT SkomLaptop Nusantara', kode_bank: '002' },
];

let setupPromise = null;

async function setupBankAccountTable() {
  const [existingTables] = await pool.query("SHOW TABLES LIKE 'bank_accounts'");
  const isNewTable = existingTables.length === 0;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bank_accounts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      bank VARCHAR(100) NOT NULL,
      nomor_rekening VARCHAR(100) NOT NULL,
      atas_nama VARCHAR(150) NOT NULL,
      kode_bank VARCHAR(20) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_bank_accounts_bank (bank)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  if (isNewTable) {
    await pool.query(
      'INSERT INTO bank_accounts (bank, nomor_rekening, atas_nama, kode_bank) VALUES ?',
      [DEFAULT_BANK_ACCOUNTS.map((account) => [
        account.bank,
        account.nomor_rekening,
        account.atas_nama,
        account.kode_bank,
      ])]
    );
  }
}

function ensureBankAccountTable() {
  if (!setupPromise) {
    setupPromise = setupBankAccountTable().catch((err) => {
      setupPromise = null;
      throw err;
    });
  }
  return setupPromise;
}

async function getActiveBankAccounts() {
  const [rows] = await pool.query(
    'SELECT id, bank, nomor_rekening, atas_nama, kode_bank FROM bank_accounts ORDER BY id ASC'
  );
  return rows;
}

function parseBankAccount(body, existing = null) {
  const value = (key) => String(body[key] ?? existing?.[key] ?? '').trim();
  return {
    bank: value('bank'),
    nomor_rekening: value('nomor_rekening'),
    atas_nama: value('atas_nama'),
    kode_bank: value('kode_bank') || null,
  };
}

function validateBankAccount(account) {
  return Boolean(
    account.bank
    && account.bank.length <= 100
    && account.nomor_rekening
    && account.nomor_rekening.length <= 100
    && account.atas_nama
    && account.atas_nama.length <= 150
    && (!account.kode_bank || account.kode_bank.length <= 20)
  );
}

async function getBankAccounts(_req, res, next) {
  try {
    const data = await getActiveBankAccounts();
    return res.json({ success: true, data, total: data.length });
  } catch (err) {
    return next(err);
  }
}

async function getAdminBankAccounts(req, res, next) {
  return getBankAccounts(req, res, next);
}

async function createBankAccount(req, res, next) {
  try {
    const account = parseBankAccount(req.body);
    if (!validateBankAccount(account)) {
      return res.status(400).json({
        success: false,
        message: 'Nama bank, nomor rekening, dan nama pemilik wajib diisi sesuai batas panjang kolom.',
      });
    }
    const [result] = await pool.query(
      'INSERT INTO bank_accounts (bank, nomor_rekening, atas_nama, kode_bank) VALUES (?, ?, ?, ?)',
      [account.bank, account.nomor_rekening, account.atas_nama, account.kode_bank]
    );
    const [rows] = await pool.query('SELECT * FROM bank_accounts WHERE id=? LIMIT 1', [result.insertId]);
    return res.status(201).json({
      success: true,
      message: 'Rekening berhasil ditambahkan.',
      data: rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function updateBankAccount(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: 'ID rekening tidak valid.' });
    }
    const [existingRows] = await pool.query('SELECT * FROM bank_accounts WHERE id=? LIMIT 1', [id]);
    if (!existingRows.length) {
      return res.status(404).json({ success: false, message: 'Rekening tidak ditemukan.' });
    }
    const account = parseBankAccount(req.body, existingRows[0]);
    if (!validateBankAccount(account)) {
      return res.status(400).json({
        success: false,
        message: 'Nama bank, nomor rekening, dan nama pemilik wajib diisi sesuai batas panjang kolom.',
      });
    }
    await pool.query(
      'UPDATE bank_accounts SET bank=?, nomor_rekening=?, atas_nama=?, kode_bank=? WHERE id=?',
      [account.bank, account.nomor_rekening, account.atas_nama, account.kode_bank, id]
    );
    const [rows] = await pool.query('SELECT * FROM bank_accounts WHERE id=? LIMIT 1', [id]);
    return res.json({ success: true, message: 'Rekening berhasil diperbarui.', data: rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function deleteBankAccount(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: 'ID rekening tidak valid.' });
    }
    const [result] = await pool.query('DELETE FROM bank_accounts WHERE id=?', [id]);
    if (!result.affectedRows) {
      return res.status(404).json({ success: false, message: 'Rekening tidak ditemukan.' });
    }
    return res.json({ success: true, message: 'Rekening berhasil dihapus.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  ensureBankAccountTable,
  getActiveBankAccounts,
  getBankAccounts,
  getAdminBankAccounts,
  createBankAccount,
  updateBankAccount,
  deleteBankAccount,
};
