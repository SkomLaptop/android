const pool = require('../config/db');

let setupPromise = null;

async function setupUserSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nama_lengkap VARCHAR(150) NOT NULL,
      email VARCHAR(150) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      google_sub VARCHAR(255) NULL UNIQUE,
      no_whatsapp VARCHAR(30) NOT NULL,
      profile_photo_url VARCHAR(255) NULL,
      role ENUM('member', 'admin') NOT NULL DEFAULT 'member',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      email_verified_at DATETIME NULL,
      whatsapp_verified_at DATETIME NULL,
      admin_disabled_at DATETIME NULL,
      deleted_at DATETIME NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [columns] = await pool.query('SHOW COLUMNS FROM users');
  const existingColumns = new Set(columns.map((column) => column.Field));
  const migrations = [
    ['google_sub', 'ALTER TABLE users ADD COLUMN google_sub VARCHAR(255) NULL UNIQUE AFTER password'],
    ['profile_photo_url', 'ALTER TABLE users ADD COLUMN profile_photo_url VARCHAR(255) NULL AFTER no_whatsapp'],
    ['is_active', 'ALTER TABLE users ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER role'],
    ['email_verified_at', 'ALTER TABLE users ADD COLUMN email_verified_at DATETIME NULL AFTER is_active'],
    ['whatsapp_verified_at', 'ALTER TABLE users ADD COLUMN whatsapp_verified_at DATETIME NULL AFTER email_verified_at'],
    ['admin_disabled_at', 'ALTER TABLE users ADD COLUMN admin_disabled_at DATETIME NULL AFTER whatsapp_verified_at'],
    ['deleted_at', 'ALTER TABLE users ADD COLUMN deleted_at DATETIME NULL AFTER admin_disabled_at'],
  ];
  for (const [name, query] of migrations) {
    if (!existingColumns.has(name)) await pool.query(query);
  }

  await pool.query(`
    UPDATE users
    SET email_verified_at = COALESCE(email_verified_at, created_at, NOW()),
        whatsapp_verified_at = COALESCE(whatsapp_verified_at, created_at, NOW())
    WHERE is_active = 1 AND deleted_at IS NULL
      AND (email_verified_at IS NULL OR whatsapp_verified_at IS NULL)
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS member_verifications (
      user_id INT PRIMARY KEY,
      email_token_hash CHAR(64) NULL,
      email_token_expires_at DATETIME NULL,
      email_code_hash CHAR(64) NULL,
      email_code_expires_at DATETIME NULL,
      email_code_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
      whatsapp_code_hash CHAR(64) NULL,
      whatsapp_code_expires_at DATETIME NULL,
      whatsapp_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
      email_sent_at DATETIME NULL,
      whatsapp_sent_at DATETIME NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_member_verifications_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [verificationColumns] = await pool.query('SHOW COLUMNS FROM member_verifications');
  const existingVerificationColumns = new Set(verificationColumns.map((column) => column.Field));
  const verificationMigrations = [
    ['email_code_hash', 'ALTER TABLE member_verifications ADD COLUMN email_code_hash CHAR(64) NULL AFTER email_token_expires_at'],
    ['email_code_expires_at', 'ALTER TABLE member_verifications ADD COLUMN email_code_expires_at DATETIME NULL AFTER email_code_hash'],
    ['email_code_attempts', 'ALTER TABLE member_verifications ADD COLUMN email_code_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER email_code_expires_at'],
  ];
  for (const [name, query] of verificationMigrations) {
    if (!existingVerificationColumns.has(name)) await pool.query(query);
  }

  await pool.query(`
    UPDATE users
    SET is_active=1
    WHERE role='member' AND is_active=0 AND email_verified_at IS NOT NULL
      AND admin_disabled_at IS NULL AND deleted_at IS NULL
  `);
}

function ensureUserSchema() {
  if (!setupPromise) {
    setupPromise = setupUserSchema().catch((err) => {
      setupPromise = null;
      throw err;
    });
  }
  return setupPromise;
}

module.exports = { ensureUserSchema };
