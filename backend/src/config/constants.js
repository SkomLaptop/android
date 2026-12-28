const REKENING_TUJUAN = [
  {
    bank: 'BCA',
    nomor_rekening: '1234567890',
    atas_nama: 'PT SkomLaptop Nusantara',
    kode_bank: '014',
  },
  {
    bank: 'Mandiri',
    nomor_rekening: '1400098765432',
    atas_nama: 'PT SkomLaptop Nusantara',
    kode_bank: '008',
  },
  {
    bank: 'BRI',
    nomor_rekening: '009901234567501',
    atas_nama: 'PT SkomLaptop Nusantara',
    kode_bank: '002',
  },
];

const ORDER_STATUSES = [
  'menunggu_pembayaran',
  'menunggu_verifikasi',
  'diproses',
  'selesai',
  'dibatalkan',
];

const KONSULTASI_STATUSES = ['terbuka', 'selesai'];

module.exports = {
  REKENING_TUJUAN,
  ORDER_STATUSES,
  KONSULTASI_STATUSES,
};
