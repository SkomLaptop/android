const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/config/db');
const { createOrder } = require('../src/controllers/orderController');

test('checkout does not create an order when no destination bank account exists', async () => {
  const originalQuery = pool.query;
  const originalGetConnection = pool.getConnection;
  let transactionStarted = false;
  let released = false;
  pool.query = async () => [[], []];
  pool.getConnection = async () => ({
    async beginTransaction() { transactionStarted = true; },
    async rollback() {},
    release() { released = true; },
  });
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

  try {
    await createOrder(
      {
        body: {
          alamat_pengiriman: 'Alamat lengkap',
          items: [{ product_id: 3, jumlah: 1 }],
        },
        user: { id: 8, role: 'member' },
      },
      response,
      (error) => { throw error; }
    );
    assert.equal(response.statusCode, 503);
    assert.equal(response.payload.success, false);
    assert.equal(transactionStarted, false);
    assert.equal(released, true);
  } finally {
    pool.query = originalQuery;
    pool.getConnection = originalGetConnection;
  }
});
