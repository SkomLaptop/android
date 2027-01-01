const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/config/db');
const userSchema = require('../src/services/userSchema');
const { OAuth2Client } = require('google-auth-library');

userSchema.ensureUserSchema = async () => {};
const { loginWithGoogle } = require('../src/controllers/authController');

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

function mockGooglePayload(payload) {
  OAuth2Client.prototype.verifyIdToken = async () => ({
    getPayload: () => payload,
  });
}

function mockConnection(rows = []) {
  const queries = [];
  let committed = false;
  let rolledBack = false;
  const connection = {
    async beginTransaction() {},
    async commit() { committed = true; },
    async rollback() { rolledBack = true; },
    release() {},
    async query(sql) {
      queries.push(String(sql));
      if (String(sql).startsWith('SELECT')) return [rows, []];
      if (String(sql).startsWith('INSERT')) return [{ insertId: 31 }, []];
      return [{ affectedRows: 1 }, []];
    },
  };
  return { connection, queries, get committed() { return committed; }, get rolledBack() { return rolledBack; } };
}

test('new Google member requires WhatsApp before creating an active verified account', async () => {
  const originalGetConnection = pool.getConnection;
  const originalClientIds = process.env.GOOGLE_CLIENT_IDS;
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalVerify = OAuth2Client.prototype.verifyIdToken;
  process.env.GOOGLE_CLIENT_IDS = 'google-web-client';
  process.env.JWT_SECRET = 'test-jwt-secret';
  mockGooglePayload({
    sub: 'google-sub-31',
    email: 'new-member@example.com',
    email_verified: true,
    name: 'New Member',
    picture: 'https://google.example/photo.jpg',
  });
  const db = mockConnection();
  pool.getConnection = async () => db.connection;

  try {
    const response = createResponse();
    await loginWithGoogle({ body: { id_token: 'valid-google-token' } }, response, (error) => { throw error; });
    assert.equal(response.statusCode, 400);
    assert.equal(response.payload.code, 'PHONE_REQUIRED');
    assert.equal(db.rolledBack, true);
    assert.equal(db.queries.some((sql) => sql.startsWith('INSERT')), false);

    const signupDb = mockConnection();
    pool.getConnection = async () => signupDb.connection;
    const signupResponse = createResponse();
    await loginWithGoogle(
      { body: { id_token: 'valid-google-token', no_whatsapp: '081234567890' } },
      signupResponse,
      (error) => { throw error; }
    );
    assert.equal(signupResponse.payload.success, true);
    assert.equal(signupResponse.payload.user.role, 'member');
    assert.equal(signupResponse.payload.user.is_active, 1);
    assert.ok(signupResponse.payload.user.email_verified_at);
    assert.equal(signupResponse.payload.user.whatsapp_verified_at, null);
    assert.match(signupDb.queries[1], /'member', 1, NOW\(\), NULL/);
    assert.equal(signupDb.committed, true);
  } finally {
    pool.getConnection = originalGetConnection;
    OAuth2Client.prototype.verifyIdToken = originalVerify;
    if (originalClientIds === undefined) delete process.env.GOOGLE_CLIENT_IDS;
    else process.env.GOOGLE_CLIENT_IDS = originalClientIds;
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
  }
});

test('Google login links a verified existing member but never logs in an admin', async () => {
  const originalGetConnection = pool.getConnection;
  const originalClientIds = process.env.GOOGLE_CLIENT_IDS;
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalVerify = OAuth2Client.prototype.verifyIdToken;
  process.env.GOOGLE_CLIENT_IDS = 'google-web-client';
  process.env.JWT_SECRET = 'test-jwt-secret';
  mockGooglePayload({
    sub: 'google-sub-42',
    email: 'member@example.com',
    email_verified: true,
    name: 'Google Name',
  });
  const existingMember = {
    id: 42,
    nama_lengkap: 'Existing Member',
    email: 'member@example.com',
    no_whatsapp: '628123456789',
    google_sub: null,
    role: 'member',
    is_active: 1,
    email_verified_at: new Date(),
    whatsapp_verified_at: null,
    created_at: new Date(),
  };
  const db = mockConnection([existingMember]);
  pool.getConnection = async () => db.connection;

  try {
    const response = createResponse();
    await loginWithGoogle({ body: { id_token: 'valid-google-token' } }, response, (error) => { throw error; });
    assert.equal(response.payload.success, true);
    assert.equal(response.payload.user.no_whatsapp, '628123456789');
    assert.equal(db.committed, true);
    assert.equal(db.queries.some((sql) => sql.startsWith('INSERT')), false);

    const adminDb = mockConnection([{ ...existingMember, role: 'admin' }]);
    pool.getConnection = async () => adminDb.connection;
    const adminResponse = createResponse();
    await loginWithGoogle(
      { body: { id_token: 'valid-google-token' } },
      adminResponse,
      (error) => { throw error; }
    );
    assert.equal(adminResponse.statusCode, 403);
    assert.equal(adminResponse.payload.token, undefined);
    assert.equal(adminDb.rolledBack, true);

    const disabledDb = mockConnection([{
      ...existingMember,
      is_active: 0,
      admin_disabled_at: new Date(),
    }]);
    pool.getConnection = async () => disabledDb.connection;
    const disabledResponse = createResponse();
    await loginWithGoogle(
      { body: { id_token: 'valid-google-token' } },
      disabledResponse,
      (error) => { throw error; }
    );
    assert.equal(disabledResponse.statusCode, 403);
    assert.equal(disabledResponse.payload.code, 'ACCOUNT_DEACTIVATED');
    assert.equal(disabledDb.rolledBack, true);
  } finally {
    pool.getConnection = originalGetConnection;
    OAuth2Client.prototype.verifyIdToken = originalVerify;
    if (originalClientIds === undefined) delete process.env.GOOGLE_CLIENT_IDS;
    else process.env.GOOGLE_CLIENT_IDS = originalClientIds;
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
  }
});

test('Google login rejects unverified Google email and invalid ID token', async () => {
  const originalGetConnection = pool.getConnection;
  const originalClientIds = process.env.GOOGLE_CLIENT_IDS;
  const originalVerify = OAuth2Client.prototype.verifyIdToken;
  process.env.GOOGLE_CLIENT_IDS = 'google-web-client';

  try {
    mockGooglePayload({ sub: 'google-sub', email: 'member@example.com', email_verified: false });
    const unverifiedResponse = createResponse();
    await loginWithGoogle(
      { body: { id_token: 'unverified-token' } },
      unverifiedResponse,
      (error) => { throw error; }
    );
    assert.equal(unverifiedResponse.statusCode, 401);

    OAuth2Client.prototype.verifyIdToken = async () => { throw new Error('invalid token'); };
    const invalidResponse = createResponse();
    await loginWithGoogle(
      { body: { id_token: 'invalid-token' } },
      invalidResponse,
      (error) => { throw error; }
    );
    assert.equal(invalidResponse.statusCode, 401);
    assert.equal(pool.getConnection, originalGetConnection);
  } finally {
    OAuth2Client.prototype.verifyIdToken = originalVerify;
    if (originalClientIds === undefined) delete process.env.GOOGLE_CLIENT_IDS;
    else process.env.GOOGLE_CLIENT_IDS = originalClientIds;
  }
});
