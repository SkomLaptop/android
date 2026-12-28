const crypto = require('crypto');
const nodemailer = require('nodemailer');

function hashCode(value) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET harus dikonfigurasi untuk verifikasi akun.');
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

function createVerificationChallenge() {
  const emailCode = String(crypto.randomInt(100000, 1000000));
  return {
    emailCode,
    emailCodeHash: hashCode(emailCode),
    emailExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
  };
}

function normalizeWhatsapp(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith('8')) digits = `62${digits}`;
  if (!/^[1-9]\d{7,14}$/.test(digits)) {
    throw new Error('Nomor WhatsApp harus berupa nomor internasional yang valid.');
  }
  return digits;
}

function requireConfig(name) {
  const value = process.env[name];
  if (!value) {
    const error = new Error(`Konfigurasi ${name} belum diisi di backend .env.`);
    error.statusCode = 503;
    error.safeMessage = `${name} belum diisi pada backend .env.`;
    throw error;
  }
  return value;
}

function getDeliveryFailureMessage(error) {
  if (error?.safeMessage) return error.safeMessage;
  if (error?.code === 'EAUTH' || error?.responseCode === 535) {
    return 'Server SMTP menolak autentikasi. Periksa EMAIL_SMTP_USER dan EMAIL_SMTP_PASS.';
  }
  if (['ECONNECTION', 'ECONNREFUSED', 'ENOTFOUND', 'ESOCKET', 'ETIMEDOUT'].includes(error?.code)) {
    return 'Koneksi ke server SMTP gagal. Periksa host, port, secure, dan koneksi jaringan.';
  }
  return 'Pengiriman kode email gagal. Periksa konfigurasi SMTP dan log backend.';
}

async function sendEmailVerification(user, code) {
  const host = requireConfig('EMAIL_SMTP_HOST');
  const from = requireConfig('EMAIL_FROM');
  if (/@example\.(com|net|org)\b/i.test(from)) {
    const error = new Error('EMAIL_FROM masih memakai alamat contoh. Gunakan alamat email yang diizinkan oleh SMTP.');
    error.safeMessage = error.message;
    throw error;
  }
  const port = Number(process.env.EMAIL_SMTP_PORT || 587);
  const authUser = process.env.EMAIL_SMTP_USER;
  const authPass = process.env.EMAIL_SMTP_PASS;
  if (Boolean(authUser) !== Boolean(authPass)) {
    const error = new Error('EMAIL_SMTP_USER dan EMAIL_SMTP_PASS harus diisi bersamaan.');
    error.safeMessage = error.message;
    throw error;
  }
  const secure = String(process.env.EMAIL_SMTP_SECURE || (port === 465)).toLowerCase() === 'true';
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    ...(authUser && authPass ? { auth: { user: authUser, pass: authPass } } : {}),
  });
  const safeName = String(user.nama_lengkap || '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
  await transporter.sendMail({
    from,
    to: user.email,
    subject: 'Kode verifikasi akun SkomLaptop',
    text: `Halo ${user.nama_lengkap}, kode verifikasi akun Anda adalah ${code}. Kode berlaku selama 15 menit.`,
    html: `<p>Halo ${safeName},</p><p>Gunakan kode berikut untuk memverifikasi email akun SkomLaptop. Kode berlaku selama 15 menit.</p><p style="font-size:28px;font-weight:bold;letter-spacing:8px">${code}</p>`,
  });
}

async function sendVerificationCode(user, code) {
  try {
    await sendEmailVerification(user, code);
    return { sent: true, error: null };
  } catch (error) {
    const message = getDeliveryFailureMessage(error);
    console.error(`[Verification delivery] email: ${message}`);
    return { sent: false, error: message };
  }
}

module.exports = {
  createVerificationChallenge,
  hashCode,
  normalizeWhatsapp,
  sendEmailVerification,
  sendVerificationCode,
  getDeliveryFailureMessage,
};
