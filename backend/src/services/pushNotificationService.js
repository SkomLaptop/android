const pool = require('../config/db');
const { ensureUserSchema } = require('./userSchema');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_TOKEN_PATTERN = /^(?:ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{1,200}\]$/;

let pushTokenTablePromise = null;

function isExpoPushToken(token) {
  return typeof token === 'string' && EXPO_TOKEN_PATTERN.test(token);
}

function ensurePushTokenTable() {
  if (!pushTokenTablePromise) {
    pushTokenTablePromise = ensureUserSchema()
      .then(() => pool.query(`
        CREATE TABLE IF NOT EXISTS user_push_tokens (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
          expo_push_token VARCHAR(255) NOT NULL UNIQUE,
          platform ENUM('android') NOT NULL DEFAULT 'android',
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_user_push_tokens_user (user_id),
          CONSTRAINT fk_user_push_tokens_user
            FOREIGN KEY (user_id) REFERENCES users(id)
            ON DELETE CASCADE ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `))
      .then(() => undefined)
      .catch((err) => {
        pushTokenTablePromise = null;
        throw err;
      });
  }
  return pushTokenTablePromise;
}

async function savePushToken(userId, token) {
  await pool.query(
    `INSERT INTO user_push_tokens (user_id, expo_push_token, platform)
     VALUES (?, ?, 'android')
     ON DUPLICATE KEY UPDATE
       user_id = VALUES(user_id),
       platform = 'android',
       updated_at = CURRENT_TIMESTAMP`,
    [userId, token]
  );
}

async function removePushToken(userId, token) {
  await pool.query(
    'DELETE FROM user_push_tokens WHERE user_id = ? AND expo_push_token = ?',
    [userId, token]
  );
}

async function sendProductCreatedPush(product) {
  const [rows] = await pool.query(
    `SELECT upt.expo_push_token
     FROM user_push_tokens upt
     INNER JOIN users u ON u.id = upt.user_id
     WHERE u.role = 'member'
       AND u.is_active = 1
       AND u.deleted_at IS NULL`
  );
  const tokens = rows.map((row) => row.expo_push_token);
  if (tokens.length === 0) return { sent: 0, failed: 0, removed: 0 };

  let sent = 0;
  let failed = 0;
  const invalidTokens = [];

  for (let offset = 0; offset < tokens.length; offset += 100) {
    const batch = tokens.slice(offset, offset + 100);
    const messages = batch.map((token) => ({
      to: token,
      sound: 'default',
      title: 'Produk baru di katalog',
      body: `${product.nama_produk} sekarang tersedia.`,
      data: {
        type: 'product_created',
        productId: String(product.id),
      },
      channelId: 'default',
      priority: 'high',
    }));

    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });
    if (!response.ok) {
      throw new Error(`Expo Push API merespons HTTP ${response.status}.`);
    }

    const result = await response.json();
    if (!Array.isArray(result.data) || result.data.length !== batch.length) {
      throw new Error('Respons Expo Push API tidak sesuai dengan jumlah pesan.');
    }

    result.data.forEach((ticket, index) => {
      if (ticket.status === 'ok') {
        sent += 1;
      } else {
        failed += 1;
        if (ticket.details?.error === 'DeviceNotRegistered') {
          invalidTokens.push(batch[index]);
        } else {
          console.error(
            'Expo menolak push notification:',
            ticket.message || ticket.details?.error || 'Kesalahan tidak diketahui.'
          );
        }
      }
    });
  }

  if (invalidTokens.length > 0) {
    await pool.query(
      'DELETE FROM user_push_tokens WHERE expo_push_token IN (?)',
      [invalidTokens]
    );
  }

  return { sent, failed, removed: invalidTokens.length };
}

module.exports = {
  ensurePushTokenTable,
  isExpoPushToken,
  savePushToken,
  removePushToken,
  sendProductCreatedPush,
};
