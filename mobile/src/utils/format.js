export function formatRupiah(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 'Rp 0';
  const rounded = Math.round(num);
  return 'Rp ' + rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatOrderCode(id) {
  return `#SKM-${String(id || 0).padStart(4, '0')}`;
}

export function formatDate(dateString) {
  if (!dateString) return '-';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '-';
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  const day = date.getDate();
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hh}:${mm}`;
}

export function timeAgo(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return formatDate(dateString);
}

export function getInitials(name) {
  if (!name) return 'U';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export const ORDER_STATUS_META = {
  menunggu_pembayaran: {
    label: 'Menunggu Bayar',
    bgClass: 'bg-amber-100',
    textClass: 'text-amber-800',
    borderClass: 'border-amber-300',
    icon: 'time-outline',
  },
  menunggu_verifikasi: {
    label: 'Menunggu Verifikasi',
    bgClass: 'bg-blue-100',
    textClass: 'text-blue-800',
    borderClass: 'border-blue-300',
    icon: 'shield-checkmark-outline',
  },
  diproses: {
    label: 'Diproses',
    bgClass: 'bg-indigo-100',
    textClass: 'text-indigo-800',
    borderClass: 'border-indigo-300',
    icon: 'cube-outline',
  },
  selesai: {
    label: 'Selesai',
    bgClass: 'bg-emerald-100',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-300',
    icon: 'checkmark-circle-outline',
  },
  dibatalkan: {
    label: 'Dibatalkan',
    bgClass: 'bg-rose-100',
    textClass: 'text-rose-800',
    borderClass: 'border-rose-300',
    icon: 'close-circle-outline',
  },
};

export const KONSULTASI_STATUS_META = {
  terbuka: {
    label: 'Terbuka',
    bgClass: 'bg-sky-100',
    textClass: 'text-sky-800',
    borderClass: 'border-sky-300',
    icon: 'chatbubble-ellipses-outline',
  },
  selesai: {
    label: 'Selesai',
    bgClass: 'bg-emerald-100',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-300',
    icon: 'checkmark-done-circle-outline',
  },
};

export const DEFAULT_CATEGORIES = [
  'Semua',
  'Gaming',
  'Ultrabook',
  'Office',
  'Workstation',
  'Aksesoris',
  'Sparepart',
];

export const REKENING_FALLBACK = [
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
