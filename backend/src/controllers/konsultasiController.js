const pool = require('../config/db');
const { KONSULTASI_STATUSES } = require('../config/constants');
const { getPublicUploadPath } = require('../config/upload');

async function getKonsultasiPosts(req, res, next) {
  try {
    const statusFilter = String(req.query.status || '').trim();
    const search = String(req.query.search || '').trim();

    const conditions = [];
    const params = [];

    if (statusFilter && statusFilter !== 'semua') {
      if (!KONSULTASI_STATUSES.includes(statusFilter)) {
        return res.status(400).json({
          success: false,
          message: 'Filter status konsultasi tidak valid.',
        });
      }
      conditions.push('kp.status = ?');
      params.push(statusFilter);
    }

    if (search) {
      conditions.push('(kp.judul LIKE ? OR kp.isi_pertanyaan LIKE ? OR u.nama_lengkap LIKE ?)');
      const keyword = `%${search}%`;
      params.push(keyword, keyword, keyword);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [posts] = await pool.query(
      `SELECT kp.id, kp.user_id, kp.judul, kp.isi_pertanyaan, kp.foto_url, kp.status, kp.created_at,
              u.nama_lengkap, u.role,
              COUNT(kk.id) AS jumlah_komentar
       FROM konsultasi_posts kp
       JOIN users u ON u.id = kp.user_id
       LEFT JOIN konsultasi_komentar kk ON kk.post_id = kp.id
       ${whereClause}
       GROUP BY kp.id, u.nama_lengkap, u.role
       ORDER BY kp.created_at DESC, kp.id DESC`,
      params
    );

    const formatted = posts.map((post) => ({
      ...post,
      jumlah_komentar: Number(post.jumlah_komentar || 0),
    }));

    return res.json({
      success: true,
      data: formatted,
      total: formatted.length,
    });
  } catch (err) {
    return next(err);
  }
}

async function createKonsultasiPost(req, res, next) {
  try {
    const judul = String(req.body.judul || '').trim();
    const isi_pertanyaan = String(req.body.isi_pertanyaan || '').trim();

    if (!judul || !isi_pertanyaan) {
      return res.status(400).json({
        success: false,
        message: 'Judul dan isi pertanyaan wajib diisi.',
      });
    }

    let foto_url = req.body.foto_url ? String(req.body.foto_url).trim() : null;
    if (req.file) {
      foto_url = getPublicUploadPath('konsultasi', req.file.filename);
    }

    const [result] = await pool.query(
      `INSERT INTO konsultasi_posts (user_id, judul, isi_pertanyaan, foto_url, status)
       VALUES (?, ?, ?, ?, 'terbuka')`,
      [req.user.id, judul, isi_pertanyaan, foto_url]
    );

    const [rows] = await pool.query(
      `SELECT kp.id, kp.user_id, kp.judul, kp.isi_pertanyaan, kp.foto_url, kp.status, kp.created_at,
              u.nama_lengkap, u.role,
              0 AS jumlah_komentar
       FROM konsultasi_posts kp
       JOIN users u ON u.id = kp.user_id
       WHERE kp.id = ?
       LIMIT 1`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Pertanyaan konsultasi berhasil diposting.',
      data: {
        ...rows[0],
        jumlah_komentar: 0,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getKonsultasiDetail(req, res, next) {
  try {
    const postId = Number(req.params.id);
    if (!Number.isInteger(postId) || postId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID postingan tidak valid.',
      });
    }

    const [posts] = await pool.query(
      `SELECT kp.id, kp.user_id, kp.judul, kp.isi_pertanyaan, kp.foto_url, kp.status, kp.created_at,
              u.nama_lengkap, u.role
       FROM konsultasi_posts kp
       JOIN users u ON u.id = kp.user_id
       WHERE kp.id = ?
       LIMIT 1`,
      [postId]
    );

    if (posts.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Postingan konsultasi tidak ditemukan.',
      });
    }

    const [komentar] = await pool.query(
      `SELECT kk.id, kk.post_id, kk.user_id, kk.isi_komentar, kk.created_at,
              u.nama_lengkap, u.role
       FROM konsultasi_komentar kk
       JOIN users u ON u.id = kk.user_id
       WHERE kk.post_id = ?
       ORDER BY kk.created_at ASC, kk.id ASC`,
      [postId]
    );

    return res.json({
      success: true,
      data: {
        ...posts[0],
        jumlah_komentar: komentar.length,
        komentar,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function createKomentar(req, res, next) {
  try {
    const postId = Number(req.params.id);
    const isi_komentar = String(req.body.isi_komentar || '').trim();

    if (!Number.isInteger(postId) || postId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID postingan tidak valid.',
      });
    }

    if (!isi_komentar) {
      return res.status(400).json({
        success: false,
        message: 'Isi komentar tidak boleh kosong.',
      });
    }

    const [posts] = await pool.query(
      'SELECT id FROM konsultasi_posts WHERE id = ? LIMIT 1',
      [postId]
    );

    if (posts.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Postingan konsultasi tidak ditemukan.',
      });
    }

    const [result] = await pool.query(
      `INSERT INTO konsultasi_komentar (post_id, user_id, isi_komentar)
       VALUES (?, ?, ?)`,
      [postId, req.user.id, isi_komentar]
    );

    const [rows] = await pool.query(
      `SELECT kk.id, kk.post_id, kk.user_id, kk.isi_komentar, kk.created_at,
              u.nama_lengkap, u.role
       FROM konsultasi_komentar kk
       JOIN users u ON u.id = kk.user_id
       WHERE kk.id = ?
       LIMIT 1`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Komentar berhasil dikirim.',
      data: rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function updateKonsultasiStatus(req, res, next) {
  try {
    const postId = Number(req.params.id);
    const status = String(req.body.status || '').trim();

    if (!Number.isInteger(postId) || postId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID postingan tidak valid.',
      });
    }

    if (!KONSULTASI_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status konsultasi harus "terbuka" atau "selesai".',
      });
    }

    const [posts] = await pool.query(
      'SELECT id, user_id FROM konsultasi_posts WHERE id = ? LIMIT 1',
      [postId]
    );

    if (posts.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Postingan konsultasi tidak ditemukan.',
      });
    }

    if (req.user.role !== 'admin' && posts[0].user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Hanya pemilik pertanyaan atau admin yang dapat mengubah status diskusi.',
      });
    }

    await pool.query('UPDATE konsultasi_posts SET status = ? WHERE id = ?', [
      status,
      postId,
    ]);

    return res.json({
      success: true,
      message: `Status konsultasi diubah menjadi "${status}".`,
      data: { id: postId, status },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getKonsultasiPosts,
  createKonsultasiPost,
  getKonsultasiDetail,
  createKomentar,
  updateKonsultasiStatus,
};
