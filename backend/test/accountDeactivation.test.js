const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const pool = require('../src/config/db');
const userSchema = require('../src/services/userSchema');

userSchema.ensureUserSchema = async () => {};
const { deactivateOwnAccount, login } = require('../src/controllers/authController');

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

test('account deactivation requires the current password and preserves member data', async () => {
  const originalGetConnection = pool.getConnection;
  const passwordHash = await bcrypt.hash('correct-password', 4);
  const queries = [];
  let committed = false;
  const connection = {
    async beginTransaction() {},
    async commit() { committed = true; },
    async rollback() {},
    release() {},
    async query(sql) {
      queries.push(String(sql));
      if (String(sql).startsWith('SELECT password')) return [[{ password: passwordHash, is_active: 1 }], []];
      return [{ affectedRows: 1 }, []];
    },
  };
  pool.getConnection = async () => connection;
  const response = createResponse();

  try {
    await deactivateOwnAccount(
      { body: { current_password: 'correct-password' }, user: { id: 17 } },
      response,
      (error) => { throw error; }
    );
    assert.equal(response.statusCode, undefined);
    assert.equal(response.payload.success, true);
    assert.equal(committed, true);
    assert.match(queries[1], /SET is_active=0, admin_disabled_at=NOW\(\)/);
    assert.doesNotMatch(queries[1], /deleted_at\s*=/);
    assert.match(queries[2], /DELETE FROM user_push_tokens/);
    assert.doesNotMatch(queries.join('\n'), /DELETE FROM orders|DELETE FROM users/);
  } finally {
    pool.getConnection = originalGetConnection;
  }
});

test('incorrect password does not deactivate the account', async () => {
  const originalGetConnection = pool.getConnection;
  const passwordHash = await bcrypt.hash('correct-password', 4);
  const queries = [];
  let committed = false;
  const connection = {
    async beginTransaction() {},
    async commit() { committed = true; },
    async rollback() {},
    release() {},
    async query(sql) {
      queries.push(String(sql));
      return [[{ password: passwordHash, is_active: 1 }], []];
    },
  };
  pool.getConnection = async () => connection;
  const response = createResponse();

  try {
    await deactivateOwnAccount(
      { body: { current_password: 'incorrect-password' }, user: { id: 17 } },
      response,
      (error) => { throw error; }
    );
    assert.equal(response.statusCode, 400);
    assert.equal(response.payload.success, false);
    assert.equal(committed, false);
    assert.equal(queries.length, 1);
  } finally {
    pool.getConnection = originalGetConnection;
  }
});

test('deactivated accounts cannot log in', async () => {
  const originalQuery = pool.query;
  const passwordHash = await bcrypt.hash('correct-password', 4);
  pool.query = async () => [[{
    id: 17,
    nama_lengkap: 'Member',
    email: 'member@example.com',
    password: passwordHash,
    no_whatsapp: '08123456789',
    role: 'member',
    is_active: 0,
    email_verified_at: new Date(),
    admin_disabled_at: new Date(),
    deleted_at: null,
  }], []];
  const response = createResponse();

  try {
    await login(
      { body: { email: 'member@example.com', password: 'correct-password' } },
      response,
      (error) => { throw error; }
    );
    assert.equal(response.statusCode, 403);
    assert.equal(response.payload.code, 'ACCOUNT_DEACTIVATED');
    assert.equal(response.payload.token, undefined);
  } finally {
    pool.query = originalQuery;
  }
});
