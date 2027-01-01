const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/config/db');
const { getBankAccounts } = require('../src/controllers/bankAccountController');
const {
  createRegulation,
  ensureRegulationTable,
  readRegulationDraft,
} = require('../src/controllers/regulationController');

function createResponse() {
  return {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };
}

test('bank account response is read from the database', async () => {
  const originalQuery = pool.query;
  const databaseAccounts = [{
    id: 6,
    bank: 'Contoh Bank',
    nomor_rekening: '99887766',
    atas_nama: 'Pemilik Akun',
    kode_bank: null,
  }];
  let sql = '';
  pool.query = async (statement) => {
    sql = String(statement);
    return [databaseAccounts, []];
  };
  const response = createResponse();

  try {
    await getBankAccounts({}, response, (error) => { throw error; });
    assert.match(sql, /FROM bank_accounts/);
    assert.deepEqual(response.payload.data, databaseAccounts);
  } finally {
    pool.query = originalQuery;
  }
});

test('regulation creation sanitizes rich HTML and rejects executable markup', async () => {
  const originalQuery = pool.query;
  const queries = [];
  pool.query = async (sql, params) => {
    queries.push({ sql: String(sql), params });
    if (String(sql).startsWith('INSERT')) return [{ insertId: 9 }, []];
    return [[{
      id: 9,
      jenis: 'ketentuan_layanan',
      nama: 'Ketentuan Layanan',
      tanggal_diperbarui: '2027-01-01',
      isi: params[0],
    }], []];
  };
  const response = createResponse();

  try {
    await createRegulation({
      body: {
        jenis: 'ketentuan_layanan',
        nama: 'Ketentuan Layanan',
        tanggal_diperbarui: '2027-01-01',
        isi: '<p>Isi <strong>penting</strong></p><script>alert(1)</script><img src=x onerror=alert(2)>',
      },
    }, response, (error) => { throw error; });

    assert.equal(response.statusCode, 201);
    assert.match(queries[0].params[3], /<strong>penting<\/strong>/);
    assert.doesNotMatch(queries[0].params[3], /script|onerror|src=x/);
    assert.equal(response.payload.success, true);
  } finally {
    pool.query = originalQuery;
  }
});

test('regulation creation rejects unsupported document types before database access', async () => {
  const originalQuery = pool.query;
  let queryCount = 0;
  pool.query = async () => {
    queryCount += 1;
    return [[], []];
  };
  const response = createResponse();

  try {
    await createRegulation({
      body: {
        jenis: 'unexpected',
        nama: 'Invalid',
        tanggal_diperbarui: '2027-01-01',
        isi: 'Content',
      },
    }, response, (error) => { throw error; });
    assert.equal(response.statusCode, 400);
    assert.equal(queryCount, 0);
  } finally {
    pool.query = originalQuery;
  }
});

test('regulation creation rejects invalid calendar dates before database access', async () => {
  const originalQuery = pool.query;
  let queryCount = 0;
  pool.query = async () => {
    queryCount += 1;
    return [[], []];
  };
  const response = createResponse();

  try {
    await createRegulation({
      body: {
        jenis: 'ketentuan_layanan',
        nama: 'Ketentuan Layanan',
        tanggal_diperbarui: '2027-02-31',
        isi: 'Content',
      },
    }, response, (error) => { throw error; });
    assert.equal(response.statusCode, 400);
    assert.equal(queryCount, 0);
  } finally {
    pool.query = originalQuery;
  }
});

test('regulation creation returns conflict when a document already exists for the type', async () => {
  const originalQuery = pool.query;
  pool.query = async () => {
    const error = new Error('Duplicate regulation type');
    error.code = 'ER_DUP_ENTRY';
    throw error;
  };
  const response = createResponse();

  try {
    await createRegulation({
      body: {
        jenis: 'ketentuan_layanan',
        nama: 'Ketentuan Layanan',
        tanggal_diperbarui: '2027-01-01',
        isi: 'Content',
      },
    }, response, (error) => { throw error; });
    assert.equal(response.statusCode, 409);
    assert.equal(response.payload.success, false);
  } finally {
    pool.query = originalQuery;
  }
});

test('initial account-deletion regulation describes deactivation and retained order history', () => {
  const content = readRegulationDraft('hapus_akun');
  assert.match(content, /bukan penghapusan permanen seluruh data/i);
  assert.match(content, /riwayat transaksi tetap disimpan/i);
  assert.doesNotMatch(content, /diproses untuk dihapus secara permanen/i);
});

test('regulation schema setup imports each existing draft only once', async () => {
  const originalQuery = pool.query;
  const inserted = [];
  pool.query = async (sql, params) => {
    const statement = String(sql).trim();
    if (statement.startsWith('CREATE TABLE')) return [[], []];
    if (statement.startsWith('SELECT id FROM regulations')) return [[], []];
    if (statement.startsWith('INSERT INTO regulations')) {
      inserted.push(params);
      return [{ insertId: inserted.length }, []];
    }
    throw new Error(`Unexpected setup query: ${statement}`);
  };

  try {
    await ensureRegulationTable();
    assert.deepEqual(inserted.map(([type]) => type), [
      'ketentuan_layanan',
      'hapus_akun',
      'kebijakan_privasi',
    ]);
    assert.ok(inserted.every(([, name, date, content]) => name && date === '2027-01-01' && content));
    assert.match(inserted.find(([type]) => type === 'hapus_akun')[3], /riwayat transaksi tetap disimpan/i);
  } finally {
    pool.query = originalQuery;
  }
});
