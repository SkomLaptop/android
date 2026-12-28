const pool = require('../config/db');
const { getPublicUploadPath, removeUploadedFiles } = require('../config/upload');

let storeProfileSetupPromise = null;

async function setupStoreProfileTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS store_profile (
      id TINYINT UNSIGNED PRIMARY KEY,
      deskripsi TEXT NULL,
      alamat TEXT NULL,
      no_whatsapp VARCHAR(30) NULL,
      linkedin_url VARCHAR(500) NULL,
      facebook_url VARCHAR(500) NULL,
      google_review_url VARCHAR(500) NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  const [profileColumns] = await pool.query('SHOW COLUMNS FROM store_profile');
  if (!profileColumns.some((column) => column.Field === 'alamat')) {
    await pool.query('ALTER TABLE store_profile ADD COLUMN alamat TEXT NULL AFTER deskripsi');
  }
  const [updatedProfileColumns] = await pool.query('SHOW COLUMNS FROM store_profile');
  if (!updatedProfileColumns.some((column) => column.Field === 'no_whatsapp')) {
    await pool.query('ALTER TABLE store_profile ADD COLUMN no_whatsapp VARCHAR(30) NULL AFTER alamat');
  }
  await pool.query(`
    CREATE TABLE IF NOT EXISTS store_profile_photos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      foto_url VARCHAR(255) NOT NULL,
      urutan INT NOT NULL DEFAULT 0,
      is_primary TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_store_profile_photos_urutan (urutan)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS store_profile_certifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nama VARCHAR(150) NOT NULL,
      deskripsi TEXT NOT NULL,
      urutan INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_store_profile_certifications_urutan (urutan)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(
    'INSERT IGNORE INTO store_profile (id, deskripsi) VALUES (1, NULL)'
  );
}

function ensureStoreProfileTables() {
  if (!storeProfileSetupPromise) {
    storeProfileSetupPromise = setupStoreProfileTables().catch((err) => {
      storeProfileSetupPromise = null;
      throw err;
    });
  }
  return storeProfileSetupPromise;
}

async function readStoreProfile() {
  const [profiles] = await pool.query(
    'SELECT deskripsi, alamat, no_whatsapp, linkedin_url, facebook_url, google_review_url, updated_at FROM store_profile WHERE id=1 LIMIT 1'
  );
  const [photos] = await pool.query(
    'SELECT id, foto_url, urutan, is_primary FROM store_profile_photos ORDER BY urutan ASC, id ASC'
  );
  const [certifications] = await pool.query(
    'SELECT id, nama, deskripsi, urutan FROM store_profile_certifications ORDER BY urutan ASC, id ASC'
  );
  return {
    ...(profiles[0] || {
      deskripsi: null,
      alamat: null,
      no_whatsapp: null,
      linkedin_url: null,
      facebook_url: null,
      google_review_url: null,
    }),
    photos,
    primary_photo_url: photos.find((photo) => Number(photo.is_primary))?.foto_url || null,
    certifications,
  };
}

function parseHttpUrl(value, label) {
  const text = String(value || '').trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error();
    return text;
  } catch {
    throw new Error(`${label} harus berupa link http:// atau https:// yang valid.`);
  }
}

async function getStoreProfile(_req, res, next) {
  try {
    await ensureStoreProfileTables();
    return res.json({ success: true, data: await readStoreProfile() });
  } catch (err) {
    return next(err);
  }
}

async function updateStoreProfile(req, res, next) {
  const uploaded = Array.isArray(req.files) ? req.files : [];
  let connection;
  let committed = false;
  try {
    await ensureStoreProfileTables();
    let profile;
    try {
      profile = JSON.parse(String(req.body.profile || '{}'));
    } catch {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Data profil toko tidak valid.' });
    }

    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Data profil toko tidak valid.' });
    }

    let linkedinUrl;
    let facebookUrl;
    let googleReviewUrl;
    try {
      linkedinUrl = parseHttpUrl(profile.linkedin_url, 'Link LinkedIn');
      facebookUrl = parseHttpUrl(profile.facebook_url, 'Link Facebook');
      googleReviewUrl = parseHttpUrl(profile.google_review_url, 'Link Google Review');
    } catch (err) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: err.message });
    }

    const deskripsi = String(profile.deskripsi || '').trim();
    const alamat = String(profile.alamat || '').trim();
    const noWhatsapp = String(profile.no_whatsapp || '').trim();
    if (
      noWhatsapp.length > 30 ||
      (noWhatsapp && !/^\+?[0-9().\s-]+$/.test(noWhatsapp))
    ) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({
        success: false,
        message: 'Nomor WhatsApp tidak valid. Gunakan angka dan format telepon yang umum.',
      });
    }
    const requestedPhotos = profile.photos;
    const requestedCertifications = profile.certifications;
    if (!Array.isArray(requestedPhotos) || requestedPhotos.length > 10) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Profil toko dapat menyimpan maksimal 10 foto.' });
    }
    if (!Array.isArray(requestedCertifications) || requestedCertifications.length > 30) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Jumlah sertifikasi tidak valid.' });
    }

    const [existingPhotos] = await pool.query(
      'SELECT foto_url FROM store_profile_photos ORDER BY urutan ASC, id ASC'
    );
    const existingUrls = new Set(existingPhotos.map((photo) => photo.foto_url));
    const usedExisting = new Set();
    const usedUploads = new Set();
    const nextPhotos = [];

    for (const [order, photo] of requestedPhotos.entries()) {
      if (!photo || typeof photo !== 'object') {
        removeUploadedFiles(uploaded);
        return res.status(400).json({ success: false, message: 'Daftar foto profil toko tidak valid.' });
      }
      let photoUrl;
      if (photo.type === 'existing') {
        photoUrl = String(photo.url || '').trim();
        if (!existingUrls.has(photoUrl) || usedExisting.has(photoUrl)) {
          removeUploadedFiles(uploaded);
          return res.status(400).json({ success: false, message: 'Daftar foto profil toko tidak valid.' });
        }
        usedExisting.add(photoUrl);
      } else if (photo.type === 'new') {
        const index = Number(photo.index);
        if (!Number.isInteger(index) || index < 0 || !uploaded[index] || usedUploads.has(index)) {
          removeUploadedFiles(uploaded);
          return res.status(400).json({ success: false, message: 'Daftar unggahan foto profil toko tidak valid.' });
        }
        usedUploads.add(index);
        photoUrl = getPublicUploadPath('store-profile', uploaded[index].filename);
      } else {
        removeUploadedFiles(uploaded);
        return res.status(400).json({ success: false, message: 'Jenis foto profil toko tidak valid.' });
      }
      nextPhotos.push({
        foto_url: photoUrl,
        urutan: order,
        is_primary: photo.is_primary ? 1 : 0,
      });
    }

    if (usedUploads.size !== uploaded.length) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Ada foto unggahan yang belum dipilih.' });
    }
    if (nextPhotos.length && nextPhotos.filter((photo) => photo.is_primary).length !== 1) {
      removeUploadedFiles(uploaded);
      return res.status(400).json({ success: false, message: 'Pilih tepat satu foto utama untuk ikon header toko.' });
    }

    const certifications = [];
    for (const [order, certification] of requestedCertifications.entries()) {
      const nama = String(certification?.nama || '').trim();
      const deskripsiSertifikasi = String(certification?.deskripsi || '').trim();
      if (!nama || !deskripsiSertifikasi) {
        removeUploadedFiles(uploaded);
        return res.status(400).json({ success: false, message: 'Nama dan deskripsi setiap sertifikasi wajib diisi.' });
      }
      certifications.push({ nama, deskripsi: deskripsiSertifikasi, urutan: order });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();
    await connection.query(
      `INSERT INTO store_profile (id, deskripsi, alamat, no_whatsapp, linkedin_url, facebook_url, google_review_url)
       VALUES (1, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE deskripsi=VALUES(deskripsi), alamat=VALUES(alamat),
         no_whatsapp=VALUES(no_whatsapp), linkedin_url=VALUES(linkedin_url),
         facebook_url=VALUES(facebook_url), google_review_url=VALUES(google_review_url)`,
      [deskripsi || null, alamat || null, noWhatsapp || null, linkedinUrl, facebookUrl, googleReviewUrl]
    );
    await connection.query('DELETE FROM store_profile_photos');
    if (nextPhotos.length) {
      await connection.query(
        'INSERT INTO store_profile_photos (foto_url, urutan, is_primary) VALUES ?',
        [nextPhotos.map((photo) => [photo.foto_url, photo.urutan, photo.is_primary])]
      );
    }
    await connection.query('DELETE FROM store_profile_certifications');
    if (certifications.length) {
      await connection.query(
        'INSERT INTO store_profile_certifications (nama, deskripsi, urutan) VALUES ?',
        [certifications.map((certification) => [certification.nama, certification.deskripsi, certification.urutan])]
      );
    }
    await connection.commit();
    committed = true;
    connection.release();
    connection = null;

    return res.json({
      success: true,
      message: 'Profil toko berhasil diperbarui.',
      data: await readStoreProfile(),
    });
  } catch (err) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    if (!committed) removeUploadedFiles(uploaded);
    return next(err);
  }
}

module.exports = {
  ensureStoreProfileTables,
  getStoreProfile,
  updateStoreProfile,
};
