const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/config/db');
const {
  isExpoPushToken,
  sendProductCreatedPush,
} = require('../src/services/pushNotificationService');
const { createProduct } = require('../src/controllers/productController');

test('Expo push token validation accepts Expo token formats only', () => {
  assert.equal(isExpoPushToken('ExponentPushToken[abc123_XYZ-9]'), true);
  assert.equal(isExpoPushToken('ExpoPushToken[abc123_XYZ-9]'), true);
  assert.equal(isExpoPushToken('not-a-push-token'), false);
  assert.equal(isExpoPushToken('ExpoPushToken[invalid token]'), false);
});

test('new product push sends data to members and removes unregistered devices', async () => {
  const originalQuery = pool.query;
  const originalFetch = global.fetch;
  const queries = [];
  let sentMessages;

  pool.query = async (sql, params) => {
    queries.push({ sql: String(sql), params });
    if (String(sql).includes('SELECT upt.expo_push_token')) {
      return [[
        { expo_push_token: 'ExponentPushToken[registered1]' },
        { expo_push_token: 'ExponentPushToken[unregistered]' },
      ], []];
    }
    return [{ affectedRows: 1 }, []];
  };
  global.fetch = async (_url, options) => {
    sentMessages = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        data: [
          { status: 'ok' },
          {
            status: 'error',
            message: 'The recipient device is not registered.',
            details: { error: 'DeviceNotRegistered' },
          },
        ],
      }),
    };
  };

  try {
    const result = await sendProductCreatedPush({
      id: 42,
      nama_produk: 'Laptop baru',
    });

    assert.deepEqual(result, { sent: 1, failed: 1, removed: 1 });
    assert.equal(sentMessages.length, 2);
    assert.equal(sentMessages[0].title, 'Produk baru di katalog');
    assert.deepEqual(sentMessages[0].data, {
      type: 'product_created',
      productId: '42',
    });
    assert.match(queries[0].sql, /u\.role = 'member'/);
    assert.match(queries[0].sql, /u\.is_active = 1/);
    assert.match(queries[0].sql, /u\.deleted_at IS NULL/);
    assert.match(queries[1].sql, /DELETE FROM user_push_tokens/);
    assert.deepEqual(queries[1].params, [[
      'ExponentPushToken[unregistered]',
    ]]);
  } finally {
    pool.query = originalQuery;
    global.fetch = originalFetch;
  }
});

test('product creation commits before push and succeeds if Expo delivery fails', async () => {
  const originalQuery = pool.query;
  const originalGetConnection = pool.getConnection;
  const originalConsoleError = console.error;
  const events = [];
  const errors = [];
  const product = {
    id: 42,
    nama_produk: 'Laptop baru',
    kategori: 'Laptop',
    deskripsi: null,
    harga: 10000000,
    stok: 2,
    foto_url: null,
    created_at: '2025-01-01 00:00:00',
  };
  const response = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };

  pool.query = async (sql) => {
    const query = String(sql);
    if (query.includes('SELECT id FROM categories WHERE nama=?')) {
      return [[{ id: 1 }], []];
    }
    if (query.includes('SELECT upt.expo_push_token')) {
      events.push('push');
      throw new Error('Expo is unavailable');
    }
    if (query.includes('SELECT id, nama_produk, kategori, deskripsi')) {
      return [[product], []];
    }
    if (query.includes('SELECT product_id, foto_url')) return [[], []];
    return [{ affectedRows: 0 }, []];
  };
  pool.getConnection = async () => ({
    beginTransaction: async () => {},
    query: async (sql) => {
      if (String(sql).includes('INSERT INTO products')) {
        return [{ insertId: product.id }, []];
      }
      return [{ affectedRows: 0 }, []];
    },
    commit: async () => {
      events.push('commit');
    },
    rollback: async () => {},
    release: () => {},
  });
  console.error = (...args) => errors.push(args);

  try {
    await createProduct(
      {
        body: {
          nama_produk: product.nama_produk,
          kategori: product.kategori,
          harga: product.harga,
          stok: product.stok,
        },
      },
      response,
      (error) => {
        throw error;
      }
    );
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(response.statusCode, 201);
    assert.equal(response.payload.success, true);
    assert.ok(events.indexOf('commit') >= 0);
    assert.ok(events.indexOf('push') > events.indexOf('commit'));
    assert.equal(errors.length, 1);
    assert.match(errors[0][0], /Gagal mengirim notifikasi produk baru/);
  } finally {
    pool.query = originalQuery;
    pool.getConnection = originalGetConnection;
    console.error = originalConsoleError;
  }
});

test('new product rejects categories that are not active in the database', async () => {
  const originalQuery = pool.query;
  const originalGetConnection = pool.getConnection;
  const response = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };
  let connectionRequested = false;

  pool.query = async (sql) => {
    if (String(sql).includes('SELECT id FROM categories WHERE nama=?')) {
      return [[], []];
    }
    return [{ affectedRows: 0 }, []];
  };
  pool.getConnection = async () => {
    connectionRequested = true;
    throw new Error('Product transaction should not start');
  };

  try {
    await createProduct(
      {
        body: {
          nama_produk: 'Laptop baru',
          kategori: 'Tidak Ada',
          harga: 10000000,
          stok: 2,
        },
      },
      response,
      (error) => {
        throw error;
      }
    );

    assert.equal(response.statusCode, 400);
    assert.match(response.payload.message, /Kategori tidak tersedia/);
    assert.equal(connectionRequested, false);
  } finally {
    pool.query = originalQuery;
    pool.getConnection = originalGetConnection;
  }
});
