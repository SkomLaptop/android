const {
  isExpoPushToken,
  savePushToken,
  removePushToken,
} = require('../services/pushNotificationService');

async function registerPushToken(req, res, next) {
  const token = req.body?.token;
  if (req.user.role !== 'member') {
    return res.status(403).json({
      success: false,
      message: 'Pendaftaran notifikasi hanya tersedia untuk member.',
    });
  }
  if (!isExpoPushToken(token)) {
    return res.status(400).json({
      success: false,
      message: 'Token push Expo tidak valid.',
    });
  }

  try {
    await savePushToken(req.user.id, token);
    return res.json({
      success: true,
      message: 'Pendaftaran notifikasi berhasil.',
    });
  } catch (err) {
    return next(err);
  }
}

async function unregisterPushToken(req, res, next) {
  const token = req.body?.token;
  if (req.user.role !== 'member') {
    return res.status(403).json({
      success: false,
      message: 'Pengaturan notifikasi hanya tersedia untuk member.',
    });
  }
  if (!isExpoPushToken(token)) {
    return res.status(400).json({
      success: false,
      message: 'Token push Expo tidak valid.',
    });
  }

  try {
    await removePushToken(req.user.id, token);
    return res.json({
      success: true,
      message: 'Pendaftaran notifikasi berhasil dihapus.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { registerPushToken, unregisterPushToken };
