(() => {
  'use strict';

  const TOKEN_KEY = 'skomlaptop_admin_token';
  const MAX_PHOTOS = 10;
  const MAX_FILE_SIZE = 5 * 1024 * 1024;
  const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
  const konsultasiImageObjectUrls = new Set();

  const ORDER_STATUS_META = {
    menunggu_pembayaran: { label: 'Menunggu Bayar', badge: 'badge-amber' },
    menunggu_verifikasi: { label: 'Menunggu Verifikasi', badge: 'badge-blue' },
    diproses: { label: 'Diproses', badge: 'badge-indigo' },
    selesai: { label: 'Selesai', badge: 'badge-emerald' },
    dibatalkan: { label: 'Dibatalkan', badge: 'badge-rose' },
  };

  const KONSULTASI_STATUS_META = {
    terbuka: { label: 'Terbuka', badge: 'badge-sky' },
    selesai: { label: 'Selesai', badge: 'badge-emerald' },
  };

  const REGULATION_TYPE_META = [
    { value: 'ketentuan_layanan', label: 'Ketentuan Layanan' },
    { value: 'hapus_akun', label: 'Hapus Akun' },
    { value: 'kebijakan_privasi', label: 'Kebijakan Privasi' },
  ];

  const PAGE_META = {
    dashboard: {
      title: 'Ringkasan',
      subtitle: 'Pantau katalog, pesanan masuk, dan diskusi pelanggan',
    },
    products: {
      title: 'Manajemen Produk',
      subtitle: 'Tambah, edit, hapus produk dan kelola galeri multi-foto',
    },
    orders: {
      title: 'Manajemen Pesanan',
      subtitle: 'Verifikasi bukti transfer manual dan perbarui status pesanan',
    },
    'service-history': {
      title: 'Riwayat Service',
      subtitle: 'Kelola catatan servis dan lampiran PDF member',
    },
    konsultasi: {
      title: 'Forum Konsultasi',
      subtitle: 'Balas pertanyaan pelanggan dan kelola status diskusi',
    },
    artikel: {
      title: 'Manajemen Artikel',
      subtitle: 'Tambah, edit, publikasikan, dan hapus artikel member',
    },
    rekening: {
      title: 'Master Rekening Bank',
      subtitle: 'Kelola rekening tujuan transfer yang ditampilkan saat checkout',
    },
    regulasi: {
      title: 'Manajemen Regulasi',
      subtitle: 'Kelola dokumen Ketentuan Layanan, Hapus Akun, dan Kebijakan Privasi',
    },
    promo: {
      title: 'Manajemen Promo',
      subtitle: 'Kelola promo aktif, diskon, periode, dan gambar',
    },
    kategori: {
      title: 'Manajemen Kategori',
      subtitle: 'Tambah, ubah, aktifkan, atau nonaktifkan kategori produk',
    },
    'store-profile': {
      title: 'Profil Toko',
      subtitle: 'Kelola deskripsi, alamat, WhatsApp, foto, tautan, dan sertifikasi toko',
    },
    users: {
      title: 'Manajemen Member',
      subtitle: 'Kelola data dan status verifikasi akun member',
    },
    admins: {
      title: 'Manajemen Admin',
      subtitle: 'Kelola akun administrator yang dapat masuk ke portal',
    },
  };

  const state = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    user: null,
    activeTab: 'dashboard',

    products: [],
    allProductsForStats: [],
    categories: [],
    productCategories: [],
    productFilters: { search: '', kategori: 'Semua', sort: 'terbaru' },

    orders: [],
    orderStatusFilter: 'semua',
    serviceHistories: [],
    editingServiceHistoryId: null,

    konsultasiPosts: [],
    konsultasiFilters: { search: '', status: 'semua' },
    activeKonsultasiId: null,
    activeKonsultasiDetail: null,
    articles: [],
    articleFilters: { search: '' },
    editingArticleId: null,
    articlePhotos: [],
    articleEditorSelection: null,
    articleEditorSession: 0,
    articleInlineImageUploading: false,
    bankAccounts: [],
    editingBankAccountId: null,
    regulations: [],
    editingRegulationType: null,
    regulationEditorSelection: null,
    promos: [],
    editingPromoId: null,
    categories: [],
    editingCategoryId: null,
    members: [],
    editingMemberId: null,
    admins: [],
    editingAdminId: null,
    storeProfilePhotos: [],
    storeProfileCertifications: [],

    editingProductId: null,
    // Each item: { kind: 'existing', url, preview } | { kind: 'new', file, preview }
    modalPhotos: [],
    removedObjectUrls: [],

    lightbox: {
      images: [],
      index: 0,
      title: 'Pratinjau Foto',
    },
    confirmCallback: null,
  };

  // ---------- DOM HELPERS ----------
  const $ = (id) => document.getElementById(id);

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    const str = String(url || '').trim();
    if (!str) return '';
    if (
      str.startsWith('/') ||
      str.startsWith('http://') ||
      str.startsWith('https://') ||
      str.startsWith('blob:')
    ) {
      return str;
    }
    return '';
  }

  function safeKonsultasiImageUrl(url) {
    const safe = safeUrl(url);
    if (!safe) return '';
    try {
      const parsed = new URL(safe, window.location.origin);
      if (parsed.pathname.startsWith('/uploads/konsultasi/')) {
        return `${parsed.pathname}${parsed.search}`;
      }
    } catch {
      return safe;
    }
    return safe;
  }

  function formatRupiah(value) {
    const num = Number(value || 0);
    if (!Number.isFinite(num)) return 'Rp 0';
    return 'Rp ' + Math.round(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function formatOrderCode(id) {
    return `#SKM-${String(id || 0).padStart(4, '0')}`;
  }

  function formatDate(dateString) {
    if (!dateString) return '-';
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return '-';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm}`;
  }

  function getInitials(name) {
    const parts = String(name || 'AD').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function getProductPhotos(product) {
    if (!product) return [];
    const list =
      Array.isArray(product.fotos) && product.fotos.length > 0
        ? product.fotos
        : product.foto_url
          ? [product.foto_url]
          : [];
    return list.map(safeUrl).filter(Boolean);
  }

  function normalizeWhatsapp(number) {
    const digits = String(number || '').replace(/[^0-9]/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return '62' + digits.slice(1);
    return digits;
  }

  function showToast(message, type = 'info') {
    const container = $('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3600);
  }

  function showAlert(id, message) {
    const el = $(id);
    if (!el) return;
    if (!message) {
      el.textContent = '';
      el.classList.add('hidden');
      return;
    }
    el.textContent = message;
    el.classList.remove('hidden');
  }

  // ---------- API CLIENT ----------
  async function apiRequest(path, options = {}) {
    const headers = { Accept: 'application/json', ...(options.headers || {}) };
    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }

    const res = await fetch(`/api${path}`, {
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));

    if (res.status === 401 && !path.startsWith('/auth/login')) {
      clearSession();
      showLogin('Sesi admin telah berakhir. Silakan login kembali.');
      throw new Error(data.message || 'Sesi tidak valid.');
    }

    if (!res.ok || data.success === false) {
      throw new Error(data.message || `Permintaan gagal (${res.status}).`);
    }

    return data;
  }

  async function loadPrivateKonsultasiImage(image) {
    const response = await fetch(image.dataset.privateSrc, {
      headers: { Authorization: `Bearer ${state.token}` },
    });
    if (!response.ok) throw new Error('Foto konsultasi tidak dapat dimuat.');
    const objectUrl = URL.createObjectURL(await response.blob());
    konsultasiImageObjectUrls.add(objectUrl);
    image.src = objectUrl;
    image.dataset.objectUrl = objectUrl;
  }

  function clearPrivateKonsultasiImages() {
    konsultasiImageObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    konsultasiImageObjectUrls.clear();
  }

  // ---------- AUTH ----------
  function saveSession(token, user) {
    state.token = token;
    state.user = user;
    localStorage.setItem(TOKEN_KEY, token);
  }

  function clearSession() {
    state.token = '';
    state.user = null;
    localStorage.removeItem(TOKEN_KEY);
  }

  function showLogin(errorMessage = '') {
    $('app-view').classList.add('hidden');
    $('login-view').classList.remove('hidden');
    showAlert('login-error', errorMessage);
  }

  function showApp() {
    $('login-view').classList.add('hidden');
    $('app-view').classList.remove('hidden');
    $('admin-name').textContent = state.user?.nama_lengkap || 'Admin';
    $('admin-email').textContent = state.user?.email || '';
    $('admin-avatar').textContent = getInitials(state.user?.nama_lengkap);
  }

  async function bootstrap() {
    if (!state.token) {
      showLogin();
      return;
    }

    try {
      const res = await apiRequest('/auth/me');
      if (!res.user || res.user.role !== 'admin') {
        clearSession();
        showLogin('Akun ini bukan Admin. Gunakan akun ber-role Admin untuk masuk.');
        return;
      }
      state.user = res.user;
      showApp();
      await refreshAllData();
    } catch {
      clearSession();
      showLogin();
    }
  }

  // ---------- DATA LOADING ----------
  async function loadAllProductsStats() {
    const res = await apiRequest('/products');
    state.allProductsForStats = res.data || [];
    const serverCats = res.categories || [];
    state.productCategories = Array.from(new Set(serverCats));
    renderCategoryOptions();
  }

  async function loadProducts() {
    const params = new URLSearchParams();
    if (state.productFilters.search.trim()) {
      params.set('search', state.productFilters.search.trim());
    }
    if (state.productFilters.kategori && state.productFilters.kategori !== 'Semua') {
      params.set('kategori', state.productFilters.kategori);
    }
    if (state.productFilters.sort) {
      params.set('sort', state.productFilters.sort);
    }
    const qs = params.toString();
    const res = await apiRequest(`/products${qs ? `?${qs}` : ''}`);
    state.products = res.data || [];
    renderProductsTable();
  }

  async function loadOrders() {
    const res = await apiRequest('/admin/orders');
    state.orders = res.data || [];
    renderOrderStatusTabs();
    renderOrdersTable();
  }

  async function loadServiceHistory() {
    const res = await apiRequest('/service-history/admin/all');
    state.serviceHistories = res.data || [];
    renderServiceHistoryTable();
  }

  async function loadKonsultasiPosts() {
    const params = new URLSearchParams();
    if (state.konsultasiFilters.search.trim()) {
      params.set('search', state.konsultasiFilters.search.trim());
    }
    if (state.konsultasiFilters.status && state.konsultasiFilters.status !== 'semua') {
      params.set('status', state.konsultasiFilters.status);
    }
    const qs = params.toString();
    const res = await apiRequest(`/konsultasi${qs ? `?${qs}` : ''}`);
    state.konsultasiPosts = res.data || [];
    renderKonsultasiList();
  }

  async function loadKonsultasiDetail(postId) {
    clearPrivateKonsultasiImages();
    state.activeKonsultasiId = postId;
    renderKonsultasiList();
    $('konsultasi-detail').innerHTML = '<div class="empty-state">Memuat detail diskusi...</div>';
    try {
      const res = await apiRequest(`/konsultasi/${postId}`);
      state.activeKonsultasiDetail = res.data;
      renderKonsultasiDetail();
    } catch (err) {
      $('konsultasi-detail').innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }
  }

  async function loadArticles() {
    const params = new URLSearchParams();
    if (state.articleFilters.search.trim()) params.set('search', state.articleFilters.search.trim());
    const qs = params.toString();
    const res = await apiRequest(`/articles/admin/all${qs ? `?${qs}` : ''}`);
    state.articles = res.data || [];
    renderArticlesTable();
  }

  async function loadBankAccounts() {
    const res = await apiRequest('/bank-accounts/admin/all');
    state.bankAccounts = res.data || [];
    renderBankAccountsTable();
  }

  async function loadRegulations() {
    const res = await apiRequest('/regulations/admin/all');
    state.regulations = res.data || [];
    renderRegulationsTable();
  }

  async function loadPromos() {
    const res = await apiRequest('/promos/admin/all');
    state.promos = res.data || [];
    renderPromosTable();
  }

  async function loadCategories() {
    const res = await apiRequest('/categories/admin/all');
    state.categories = res.data || [];
    renderCategoriesTable();
  }

  async function loadMembers() {
    const res = await apiRequest('/users/admin/all');
    state.members = res.data || [];
    renderMembersTable();
  }

  async function loadAdmins() {
    const res = await apiRequest('/users/admins');
    state.admins = res.data || [];
    renderAdminAccounts();
  }

  function clearStoreProfileObjectUrls() {
    state.storeProfilePhotos.forEach((photo) => {
      if (photo.kind === 'new' && photo.preview) URL.revokeObjectURL(photo.preview);
    });
  }

  function renderStoreProfilePhotos() {
    const container = $('store-profile-photos');
    if (!state.storeProfilePhotos.length) {
      container.innerHTML = '<div class="empty-state">Belum ada foto toko. Pilih foto untuk ditambahkan.</div>';
      return;
    }

    container.innerHTML = state.storeProfilePhotos.map((photo, index) => `
      <div class="photo-tile ${photo.isPrimary ? 'primary' : ''}">
        <div class="photo-tile-img-wrap">
          <img src="${escapeHtml(safeUrl(photo.preview))}" alt="Foto toko ${index + 1}" />
        </div>
        <div class="store-photo-actions">
          <label class="store-photo-primary">
            <input type="radio" name="store-profile-primary" data-store-primary="${index}" ${photo.isPrimary ? 'checked' : ''} />
            Foto utama
          </label>
          <button type="button" class="btn btn-danger-soft btn-xs" data-remove-store-photo="${index}">Hapus</button>
        </div>
      </div>
    `).join('');
  }

  function renderStoreProfileCertifications() {
    const container = $('store-profile-certifications');
    if (!state.storeProfileCertifications.length) {
      container.innerHTML = '<div class="empty-state">Belum ada sertifikasi.</div>';
      return;
    }

    container.innerHTML = state.storeProfileCertifications.map((certification, index) => `
      <div class="store-certification-row" data-store-certification="${index}">
        <div class="form-group">
          <label for="store-certification-name-${index}">Nama Sertifikasi</label>
          <input id="store-certification-name-${index}" class="form-control" data-certification-field="nama" type="text" maxlength="150" value="${escapeHtml(certification.nama)}" required />
        </div>
        <div class="form-group">
          <label for="store-certification-description-${index}">Deskripsi</label>
          <textarea id="store-certification-description-${index}" class="form-control" data-certification-field="deskripsi" rows="2" required>${escapeHtml(certification.deskripsi)}</textarea>
        </div>
        <button type="button" class="btn btn-danger-soft btn-xs" data-remove-store-certification="${index}">Hapus Sertifikasi</button>
      </div>
    `).join('');
  }

  async function loadStoreProfile() {
    const res = await apiRequest('/store-profile');
    const profile = res.data || {};
    clearStoreProfileObjectUrls();
    state.storeProfilePhotos = (profile.photos || []).map((photo) => ({
      kind: 'existing',
      url: photo.foto_url,
      preview: photo.foto_url,
      isPrimary: Boolean(Number(photo.is_primary)),
    }));
    state.storeProfileCertifications = profile.certifications || [];
    $('store-profile-description').value = profile.deskripsi || '';
    $('store-profile-address').value = profile.alamat || '';
    $('store-profile-whatsapp').value = profile.no_whatsapp || '';
    $('store-profile-linkedin').value = profile.linkedin_url || '';
    $('store-profile-facebook').value = profile.facebook_url || '';
    $('store-profile-google-review').value = profile.google_review_url || '';
    showAlert('store-profile-error', '');
    renderStoreProfilePhotos();
    renderStoreProfileCertifications();
  }

  function addStoreProfilePhotos(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    if (files.length + state.storeProfilePhotos.length > MAX_PHOTOS) {
      showToast(`Maksimal ${MAX_PHOTOS} foto Profil Toko.`, 'error');
      return;
    }
    const invalidFile = files.find((file) => !ALLOWED_TYPES.has(file.type) || file.size > MAX_FILE_SIZE);
    if (invalidFile) {
      showToast('Foto harus berformat JPG, PNG, atau WebP dan maksimal 5 MB per file.', 'error');
      return;
    }
    files.forEach((file) => {
      state.storeProfilePhotos.push({
        kind: 'new',
        file,
        preview: URL.createObjectURL(file),
        isPrimary: state.storeProfilePhotos.length === 0,
      });
    });
    renderStoreProfilePhotos();
  }

  async function handleStoreProfileSubmit(event) {
    event.preventDefault();
    showAlert('store-profile-error', '');
    if (state.storeProfilePhotos.length && !state.storeProfilePhotos.some((photo) => photo.isPrimary)) {
      showAlert('store-profile-error', 'Pilih satu foto utama untuk ikon header katalog.');
      return;
    }
    if (state.storeProfileCertifications.length > 30) {
      showAlert('store-profile-error', 'Maksimal 30 sertifikasi.');
      return;
    }
    const invalidCertification = state.storeProfileCertifications.some(
      (certification) => !certification.nama.trim() || !certification.deskripsi.trim()
    );
    if (invalidCertification) {
      showAlert('store-profile-error', 'Nama dan deskripsi setiap sertifikasi wajib diisi.');
      return;
    }

    const button = $('store-profile-save-btn');
    button.disabled = true;
    button.textContent = 'Menyimpan...';
    const formData = new FormData();
    let uploadIndex = 0;
    const photos = state.storeProfilePhotos.map((photo) => {
      if (photo.kind === 'existing') {
        return { type: 'existing', url: photo.url, is_primary: photo.isPrimary };
      }
      const currentIndex = uploadIndex++;
      formData.append('photos', photo.file);
      return { type: 'new', index: currentIndex, is_primary: photo.isPrimary };
    });
    formData.append('profile', JSON.stringify({
      deskripsi: $('store-profile-description').value,
      alamat: $('store-profile-address').value,
      no_whatsapp: $('store-profile-whatsapp').value,
      linkedin_url: $('store-profile-linkedin').value,
      facebook_url: $('store-profile-facebook').value,
      google_review_url: $('store-profile-google-review').value,
      photos,
      certifications: state.storeProfileCertifications,
    }));

    try {
      const res = await apiRequest('/store-profile', { method: 'PUT', body: formData });
      showToast(res.message || 'Profil Toko berhasil diperbarui.', 'success');
      await loadStoreProfile();
    } catch (err) {
      showAlert('store-profile-error', err.message || 'Gagal menyimpan Profil Toko.');
    } finally {
      button.disabled = false;
      button.textContent = 'Simpan Profil Toko';
    }
  }

  async function refreshAllData() {
    try {
      await Promise.all([
        loadAllProductsStats(),
        loadProducts(),
        loadOrders(),
        loadServiceHistory(),
        loadKonsultasiPosts(),
        loadArticles(),
        loadBankAccounts(),
        loadRegulations(),
        loadPromos(),
        loadCategories(),
        loadMembers(),
        loadAdmins(),
        loadStoreProfile(),
      ]);
      renderDashboard();
      updateSidebarBadges();
      if (state.activeKonsultasiId) {
        const stillExists = state.konsultasiPosts.some((p) => p.id === state.activeKonsultasiId);
        if (stillExists) {
          await loadKonsultasiDetail(state.activeKonsultasiId);
        }
      }
    } catch (err) {
      showToast(err.message || 'Gagal memuat data dari server.', 'error');
    }
  }

  // ---------- BADGES & NAVIGATION ----------
  function updateSidebarBadges() {
    $('nav-badge-products').textContent = String(state.allProductsForStats.length);

    const pendingCount = state.orders.filter((o) => o.status === 'menunggu_verifikasi').length;
    const orderBadge = $('nav-badge-orders');
    orderBadge.textContent = String(pendingCount);
    orderBadge.classList.toggle('hidden', pendingCount === 0);

    const openKonsultasi = state.konsultasiPosts.filter((p) => p.status === 'terbuka').length;
    const konsBadge = $('nav-badge-konsultasi');
    konsBadge.textContent = String(openKonsultasi);
    konsBadge.classList.toggle('hidden', openKonsultasi === 0);
  }

  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      const isTarget = panel.id === `tab-${tab}`;
      panel.classList.toggle('active', isTarget);
      panel.classList.toggle('hidden', !isTarget);
    });

    const meta = PAGE_META[tab] || PAGE_META.dashboard;
    $('page-title').textContent = meta.title;
    $('page-subtitle').textContent = meta.subtitle;

    // Close mobile sidebar
    $('sidebar').classList.remove('open');
    $('sidebar-backdrop').classList.add('hidden');
  }

  // ---------- DASHBOARD ----------
  function renderDashboard() {
    const products = state.allProductsForStats;
    const lowStock = products.filter((p) => Number(p.stok || 0) <= 3);
    const pendingOrders = state.orders.filter((o) => o.status === 'menunggu_verifikasi');
    const openKonsultasi = state.konsultasiPosts.filter((p) => p.status === 'terbuka');

    $('kpi-products').textContent = String(products.length);
    $('kpi-products-sub').textContent = `${state.categories.length} kategori tersedia`;
    $('kpi-low-stock').textContent = String(lowStock.length);
    $('kpi-pending-orders').textContent = String(pendingOrders.length);
    $('kpi-open-konsultasi').textContent = String(openKonsultasi.length);

    // Recent orders
    const recent = state.orders.slice(0, 5);
    const recentWrap = $('dashboard-recent-orders');
    if (recent.length === 0) {
      recentWrap.innerHTML = '<div class="empty-state"><div class="empty-icon">🧾</div>Belum ada pesanan masuk.</div>';
    } else {
      recentWrap.innerHTML = `
        <table>
          <thead>
            <tr>
              <th>Kode</th>
              <th>Pembeli</th>
              <th>Total</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${recent
              .map((order) => {
                const st = ORDER_STATUS_META[order.status] || { label: order.status, badge: 'badge-slate' };
                return `
                  <tr>
                    <td><strong>${escapeHtml(formatOrderCode(order.id))}</strong></td>
                    <td>${escapeHtml(order.nama_lengkap)}</td>
                    <td class="price-text">${escapeHtml(formatRupiah(order.total_harga))}</td>
                    <td><span class="badge ${st.badge}">${escapeHtml(st.label)}</span></td>
                    <td>
                      <button type="button" class="btn btn-secondary btn-xs" data-view-order="${order.id}">Detail</button>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      `;
    }

    // Low stock list
    const lowWrap = $('dashboard-low-stock');
    if (lowStock.length === 0) {
      lowWrap.innerHTML = '<div class="empty-state"><div class="empty-icon">✅</div>Semua stok produk aman (&gt; 3 unit).</div>';
    } else {
      lowWrap.innerHTML = lowStock
        .slice(0, 6)
        .map((p) => {
          const stok = Number(p.stok || 0);
          const badgeClass = stok === 0 ? 'badge-rose' : 'badge-amber';
          const label = stok === 0 ? 'Habis' : `Sisa ${stok}`;
          return `
            <div class="low-stock-item">
              <div class="low-stock-info">
                <div class="low-stock-name">${escapeHtml(p.nama_produk)}</div>
                <div class="low-stock-cat">${escapeHtml(p.kategori)} • ${escapeHtml(formatRupiah(p.harga))}</div>
              </div>
              <span class="badge ${badgeClass}">${escapeHtml(label)}</span>
              <button type="button" class="btn btn-secondary btn-xs" data-edit-product="${p.id}">Edit</button>
            </div>
          `;
        })
        .join('');
    }
  }

  // ---------- PRODUCTS ----------
  function renderCategoryOptions() {
    const filterEl = $('product-category-filter');
    const currentFilter = state.productFilters.kategori || 'Semua';
    const filterCategories = ['Semua', ...state.productCategories];
    if (!filterCategories.includes(currentFilter)) {
      state.productFilters.kategori = 'Semua';
    }
    filterEl.innerHTML = filterCategories
      .map(
        (cat) =>
          `<option value="${escapeHtml(cat)}" ${cat === state.productFilters.kategori ? 'selected' : ''}>${
            cat === 'Semua' ? 'Semua Kategori' : escapeHtml(cat)
          }</option>`
      )
      .join('');

    const productCategoryEl = $('prod-kategori');
    const currentProductCategory = productCategoryEl.value;
    productCategoryEl.innerHTML = [
      '<option value="">Pilih kategori</option>',
      ...state.productCategories.map(
        (cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`
      ),
    ].join('');
    productCategoryEl.value = state.productCategories.includes(currentProductCategory)
      ? currentProductCategory
      : '';
    productCategoryEl.disabled = state.productCategories.length === 0;

  }

  function renderProductsTable() {
    $('products-count-label').textContent = `${state.products.length} produk`;
    const wrap = $('products-table-wrap');

    if (state.products.length === 0) {
      wrap.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📦</div>
          <p>Belum ada produk yang cocok dengan filter ini.</p>
          <button type="button" class="btn btn-primary btn-sm" id="empty-add-product-btn">+ Tambah Produk Pertama</button>
        </div>
      `;
      const btn = $('empty-add-product-btn');
      if (btn) btn.addEventListener('click', () => openProductModal(null));
      return;
    }

    wrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Produk &amp; Galeri</th>
            <th>Kategori</th>
            <th>Harga</th>
            <th>Stok</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${state.products
            .map((product) => {
              const photos = getProductPhotos(product);
              const cover = photos[0] || '';
              const stok = Number(product.stok || 0);
              const stockBadge =
                stok === 0
                  ? { cls: 'badge-rose', text: 'Habis (0)' }
                  : stok <= 3
                    ? { cls: 'badge-amber', text: `${stok} unit` }
                    : { cls: 'badge-emerald', text: `${stok} unit` };

              return `
                <tr>
                  <td>
                    <div class="product-cell">
                      <button
                        type="button"
                        class="thumb-btn"
                        data-preview-product="${product.id}"
                        title="${photos.length > 0 ? `Lihat ${photos.length} foto produk` : 'Tidak ada foto'}"
                      >
                        ${
                          cover
                            ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(product.nama_produk)}" loading="lazy" />`
                            : '💻'
                        }
                        ${photos.length > 1 ? `<span class="thumb-count">${photos.length} foto</span>` : ''}
                      </button>
                      <div>
                        <div class="product-cell-name">${escapeHtml(product.nama_produk)}</div>
                        <div class="product-cell-desc">${escapeHtml(product.deskripsi || 'Belum ada deskripsi.')}</div>
                      </div>
                    </div>
                  </td>
                  <td><span class="badge badge-slate">${escapeHtml(product.kategori)}</span></td>
                  <td class="price-text">${escapeHtml(formatRupiah(product.harga))}</td>
                  <td><span class="badge ${stockBadge.cls}">${escapeHtml(stockBadge.text)}</span></td>
                  <td>
                    <div class="actions-cell">
                      <button type="button" class="btn btn-secondary btn-xs" data-edit-product="${product.id}">Edit</button>
                      <button type="button" class="btn btn-danger-soft btn-xs" data-delete-product="${product.id}">Hapus</button>
                    </div>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  // ---------- PRODUCT MODAL + MULTI-PHOTO ----------
  function cleanupModalObjectUrls() {
    for (const item of state.modalPhotos) {
      if (item.kind === 'new' && item.preview) {
        URL.revokeObjectURL(item.preview);
      }
    }
    for (const url of state.removedObjectUrls) {
      URL.revokeObjectURL(url);
    }
    state.removedObjectUrls = [];
  }

  function openProductModal(product = null) {
    cleanupModalObjectUrls();
    showAlert('product-form-error', '');
    $('product-photo-input').value = '';

    if (product) {
      state.editingProductId = product.id;
      $('product-modal-title').textContent = `Edit Produk: ${product.nama_produk}`;
      $('product-save-btn').textContent = 'Simpan Perubahan';
      $('prod-nama').value = product.nama_produk || '';
      $('prod-kategori').value = state.productCategories.includes(product.kategori)
        ? product.kategori
        : '';
      $('prod-stok').value = String(product.stok ?? 0);
      $('prod-harga').value = String(Math.round(Number(product.harga || 0)));
      $('prod-deskripsi').value = product.deskripsi || '';

      state.modalPhotos = getProductPhotos(product).map((url) => ({
        kind: 'existing',
        url,
        preview: url,
      }));
    } else {
      state.editingProductId = null;
      $('product-modal-title').textContent = 'Tambah Produk Baru';
      $('product-save-btn').textContent = 'Simpan Produk';
      $('prod-nama').value = '';
      $('prod-kategori').value = state.productCategories[0] || '';
      $('prod-stok').value = '5';
      $('prod-harga').value = '';
      $('prod-deskripsi').value = '';
      state.modalPhotos = [];
    }

    updatePricePreview();
    renderModalPhotos();
    $('product-modal').classList.remove('hidden');
  }

  function closeModal(modalId) {
    $(modalId).classList.add('hidden');
    if (modalId === 'product-modal') {
      cleanupModalObjectUrls();
      state.modalPhotos = [];
      state.editingProductId = null;
    }
    if (modalId === 'article-modal') {
      state.articleEditorSession += 1;
      state.articleInlineImageUploading = false;
      for (const item of state.articlePhotos) {
        if (item.kind === 'new' && item.preview) URL.revokeObjectURL(item.preview);
      }
      state.articlePhotos = [];
      state.editingArticleId = null;
      state.articleEditorSelection = null;
      $('article-content').innerHTML = '';
    }
    if (modalId === 'service-history-modal') {
      state.editingServiceHistoryId = null;
    }
  }

  function updatePricePreview() {
    const val = Number($('prod-harga').value || 0);
    $('prod-harga-preview').textContent = `Format: ${formatRupiah(val)}`;
  }

  function addSelectedFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const remaining = MAX_PHOTOS - state.modalPhotos.length;
    if (remaining <= 0) {
      showToast(`Maksimal ${MAX_PHOTOS} foto per produk.`, 'error');
      return;
    }

    let addedCount = 0;
    const errors = [];

    for (const file of files) {
      if (state.modalPhotos.length >= MAX_PHOTOS) {
        errors.push(`Batas ${MAX_PHOTOS} foto tercapai, sebagian file dilewati.`);
        break;
      }
      const extOk = /\.(jpe?g|png|webp)$/i.test(file.name || '');
      if (!ALLOWED_TYPES.has((file.type || '').toLowerCase()) && !extOk) {
        errors.push(`"${file.name}" bukan JPG/PNG/WEBP.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        errors.push(`"${file.name}" melebihi 5 MB.`);
        continue;
      }
      state.modalPhotos.push({
        kind: 'new',
        file,
        preview: URL.createObjectURL(file),
      });
      addedCount += 1;
    }

    if (errors.length > 0) {
      showToast(errors[0], 'error');
    } else if (addedCount > 0) {
      showToast(`${addedCount} foto ditambahkan ke pratinjau.`, 'success');
    }

    renderModalPhotos();
  }

  function renderModalPhotos() {
    const grid = $('photo-preview-grid');
    const count = state.modalPhotos.length;
    $('photo-count-label').textContent = String(count);
    $('clear-photos-btn').classList.toggle('hidden', count === 0);
    $('photo-order-hint').classList.toggle('hidden', count < 2);

    if (count === 0) {
      grid.innerHTML = '';
      return;
    }

    grid.innerHTML = state.modalPhotos
      .map((item, idx) => {
        const isPrimary = idx === 0;
        const total = state.modalPhotos.length;
        return `
          <div class="photo-tile ${isPrimary ? 'primary' : ''}">
            <div class="photo-tile-img-wrap" data-modal-preview="${idx}" title="Klik untuk memperbesar">
              <img src="${escapeHtml(item.preview)}" alt="Foto ${idx + 1}" />
              <span class="photo-badge">${isPrimary ? 'UTAMA' : `#${idx + 1}`}</span>
              ${item.kind === 'new' ? '<span class="photo-new-tag">Baru</span>' : ''}
            </div>
            <button type="button" class="photo-remove-btn" data-remove-photo="${idx}" title="Hapus foto">×</button>
            <div class="photo-tile-controls">
              <button type="button" class="photo-ctrl-btn" data-move-photo="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Geser kiri">←</button>
              <button type="button" class="photo-ctrl-btn photo-ctrl-primary" data-primary-photo="${idx}" ${isPrimary ? 'disabled' : ''} title="Jadikan foto utama">${isPrimary ? '★' : 'Utama'}</button>
              <button type="button" class="photo-ctrl-btn" data-move-photo="${idx}" data-dir="1" ${idx === total - 1 ? 'disabled' : ''} title="Geser kanan">→</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  async function handleProductSubmit(e) {
    e.preventDefault();
    showAlert('product-form-error', '');

    const nama = $('prod-nama').value.trim();
    const kategori = $('prod-kategori').value.trim();
    const harga = Number($('prod-harga').value);
    const stok = Number($('prod-stok').value);
    const deskripsi = $('prod-deskripsi').value.trim();

    if (!nama || !kategori || !Number.isFinite(harga) || harga < 0) {
      showAlert('product-form-error', 'Nama produk, kategori, dan harga valid wajib diisi.');
      return;
    }
    if (!state.productCategories.includes(kategori)) {
      showAlert('product-form-error', 'Pilih kategori aktif yang tersedia di tabel kategori.');
      return;
    }
    if (!Number.isInteger(stok) || stok < 0) {
      showAlert('product-form-error', 'Stok harus berupa angka bulat minimal 0.');
      return;
    }

    const formData = new FormData();
    formData.append('nama_produk', nama);
    formData.append('kategori', kategori);
    formData.append('harga', String(harga));
    formData.append('stok', String(stok));
    formData.append('deskripsi', deskripsi);

    let newFileIndex = 0;
    const photoOrder = [];
    for (const item of state.modalPhotos) {
      if (item.kind === 'existing') {
        photoOrder.push({ type: 'existing', url: item.url });
      } else if (item.kind === 'new') {
        formData.append('fotos', item.file);
        photoOrder.push({ type: 'new', index: newFileIndex });
        newFileIndex += 1;
      }
    }

    if (state.editingProductId !== null) {
      formData.append('photo_order', JSON.stringify(photoOrder));
    }

    const saveBtn = $('product-save-btn');
    const prevText = saveBtn.textContent;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Menyimpan...';

    try {
      const isEdit = state.editingProductId !== null;
      await apiRequest(isEdit ? `/products/${state.editingProductId}` : '/products', {
        method: isEdit ? 'PUT' : 'POST',
        body: formData,
      });

      closeModal('product-modal');
      showToast(
        isEdit ? 'Produk berhasil diperbarui.' : 'Produk baru berhasil ditambahkan!',
        'success'
      );
      await Promise.all([loadAllProductsStats(), loadProducts()]);
      renderDashboard();
      updateSidebarBadges();
    } catch (err) {
      showAlert('product-form-error', err.message);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = prevText;
    }
  }

  function confirmDeleteProduct(productId) {
    const product =
      state.products.find((p) => p.id === productId) ||
      state.allProductsForStats.find((p) => p.id === productId);
    if (!product) return;

    openConfirm({
      title: 'Hapus Produk?',
      message: `Produk "${product.nama_produk}" beserta seluruh fotonya akan dihapus dari katalog.`,
      okText: 'Ya, Hapus',
      onConfirm: async () => {
        try {
          await apiRequest(`/products/${productId}`, { method: 'DELETE' });
          showToast('Produk berhasil dihapus.', 'success');
          await Promise.all([loadAllProductsStats(), loadProducts()]);
          renderDashboard();
          updateSidebarBadges();
        } catch (err) {
          showToast(err.message, 'error');
        }
      },
    });
  }

  // ---------- SERVICE HISTORY ----------
  function renderServiceHistoryTable() {
    const wrap = $('service-history-table-wrap');
    if (state.serviceHistories.length === 0) {
      wrap.innerHTML = '<div class="empty-state">Belum ada riwayat service.</div>';
      return;
    }

    wrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Member</th>
            <th>Merk Laptop</th>
            <th>Spesifikasi</th>
            <th>Keluhan</th>
            <th>Solusi</th>
            <th>Lampiran</th>
            <th>Tanggal</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${state.serviceHistories.map((record) => `
            <tr>
              <td><strong>${escapeHtml(record.nama_member || '-')}</strong><br /><span class="muted-text">${escapeHtml(record.email_member || '')}</span></td>
              <td>${escapeHtml(record.merk_laptop)}</td>
              <td>${escapeHtml(record.spesifikasi)}</td>
              <td>${escapeHtml(record.keluhan_pelanggan)}</td>
              <td>${escapeHtml(record.solusi)}</td>
              <td>
                ${record.lampiran_tanda_terima ? `<button type="button" class="btn btn-secondary btn-sm" data-download-service-pdf="${escapeHtml(record.lampiran_tanda_terima)}" data-download-filename="Tanda-Terima-${record.id}.pdf">Tanda Terima</button>` : ''}
                ${record.lampiran_invoice ? `<button type="button" class="btn btn-secondary btn-sm" data-download-service-pdf="${escapeHtml(record.lampiran_invoice)}" data-download-filename="Invoice-${record.id}.pdf">Invoice</button>` : ''}
                ${!record.lampiran_tanda_terima && !record.lampiran_invoice ? '<span class="muted-text">-</span>' : ''}
              </td>
              <td>${escapeHtml(formatDate(record.created_at))}</td>
              <td class="action-cell">
                <button type="button" class="btn btn-secondary btn-sm" data-edit-service-history="${record.id}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" data-delete-service-history="${record.id}">Hapus</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function openServiceHistoryModal(record = null) {
    const memberSelect = $('service-history-member');
    const members = state.members.filter((member) => member.role === 'member');
    memberSelect.innerHTML = [
      '<option value="">Pilih member</option>',
      ...members.map((member) =>
        `<option value="${member.id}">${escapeHtml(member.nama_lengkap)} — ${escapeHtml(member.email)}</option>`
      ),
    ].join('');

    state.editingServiceHistoryId = record ? record.id : null;
    $('service-history-modal-title').textContent = record ? 'Edit Riwayat Service' : 'Tambah Riwayat Service';
    $('service-history-save-btn').textContent = record ? 'Simpan Perubahan' : 'Simpan Riwayat';
    $('service-history-form').reset();
    showAlert('service-history-form-error', '');
    $('service-history-receipt-current').innerHTML = record?.lampiran_tanda_terima
      ? `<button type="button" class="btn btn-secondary btn-sm" data-download-service-pdf="${escapeHtml(record.lampiran_tanda_terima)}" data-download-filename="Tanda-Terima-${record.id}.pdf">Unduh lampiran saat ini</button>`
      : '';
    $('service-history-invoice-current').innerHTML = record?.lampiran_invoice
      ? `<button type="button" class="btn btn-secondary btn-sm" data-download-service-pdf="${escapeHtml(record.lampiran_invoice)}" data-download-filename="Invoice-${record.id}.pdf">Unduh lampiran saat ini</button>`
      : '';
    $('service-history-receipt-remove-wrap').classList.toggle('hidden', !record?.lampiran_tanda_terima);
    $('service-history-invoice-remove-wrap').classList.toggle('hidden', !record?.lampiran_invoice);
    $('service-history-receipt').value = '';
    $('service-history-invoice').value = '';
    if (record) {
      memberSelect.value = String(record.member_id);
      $('service-history-brand').value = record.merk_laptop || '';
      $('service-history-specs').value = record.spesifikasi || '';
      $('service-history-complaint').value = record.keluhan_pelanggan || '';
      $('service-history-solution').value = record.solusi || '';
    }
    $('service-history-modal').classList.remove('hidden');
  }

  async function handleServiceHistorySubmit(event) {
    event.preventDefault();
    showAlert('service-history-form-error', '');

    const receipt = $('service-history-receipt').files[0];
    const invoice = $('service-history-invoice').files[0];
    for (const file of [receipt, invoice].filter(Boolean)) {
      if (file.size > 10 * 1024 * 1024) {
        showAlert('service-history-form-error', `${file.name} melebihi batas ukuran 10 MB.`);
        return;
      }
    }

    const formData = new FormData();
    formData.append('member_id', $('service-history-member').value);
    formData.append('merk_laptop', $('service-history-brand').value.trim());
    formData.append('spesifikasi', $('service-history-specs').value.trim());
    formData.append('keluhan_pelanggan', $('service-history-complaint').value.trim());
    formData.append('solusi', $('service-history-solution').value.trim());
    if (receipt) formData.append('tanda_terima', receipt);
    if (invoice) formData.append('invoice', invoice);
    if ($('service-history-receipt-remove').checked) formData.append('remove_tanda_terima', 'true');
    if ($('service-history-invoice-remove').checked) formData.append('remove_invoice', 'true');

    const id = state.editingServiceHistoryId;
    const button = $('service-history-save-btn');
    const previousText = button.textContent;
    button.disabled = true;
    button.textContent = 'Menyimpan...';
    try {
      const result = await apiRequest(id ? `/service-history/${id}` : '/service-history', {
        method: id ? 'PUT' : 'POST',
        body: formData,
      });
      closeModal('service-history-modal');
      showToast(result.message || 'Riwayat service berhasil disimpan.', 'success');
      if (result.warning) showToast(result.warning, 'error');
      await loadServiceHistory();
    } catch (err) {
      showAlert('service-history-form-error', err.message || 'Gagal menyimpan riwayat service.');
    } finally {
      button.disabled = false;
      button.textContent = previousText;
    }
  }

  async function downloadServicePdf(url, filename) {
    const safePath = safeUrl(url);
    if (!safePath || !safePath.startsWith('/uploads/service-history/')) {
      showToast('Alamat lampiran tidak valid.', 'error');
      return;
    }
    try {
      const response = await fetch(safePath, {
        headers: { Authorization: `Bearer ${state.token}` },
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || 'Gagal mengunduh lampiran.');
      }
      const blobUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename || 'lampiran-service.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch (err) {
      showToast(err.message || 'Gagal mengunduh lampiran.', 'error');
    }
  }

  function confirmDeleteServiceHistory(id) {
    const record = state.serviceHistories.find((item) => item.id === id);
    if (!record) return;
    openConfirm({
      title: 'Hapus Riwayat Service?',
      message: `Riwayat servis ${record.merk_laptop} milik ${record.nama_member} beserta lampirannya akan dihapus.`,
      okText: 'Ya, Hapus',
      onConfirm: async () => {
        try {
          const result = await apiRequest(`/service-history/${id}`, { method: 'DELETE' });
          showToast(result.message || 'Riwayat service berhasil dihapus.', 'success');
          if (result.warning) showToast(result.warning, 'error');
          await loadServiceHistory();
        } catch (err) {
          showToast(err.message || 'Gagal menghapus riwayat service.', 'error');
        }
      },
    });
  }

  // ---------- ORDERS ----------
  function renderOrderStatusTabs() {
    const tabs = [
      { key: 'semua', label: 'Semua' },
      { key: 'menunggu_verifikasi', label: 'Menunggu Verifikasi' },
      { key: 'menunggu_pembayaran', label: 'Menunggu Bayar' },
      { key: 'diproses', label: 'Diproses' },
      { key: 'selesai', label: 'Selesai' },
      { key: 'dibatalkan', label: 'Dibatalkan' },
    ];

    $('order-status-tabs').innerHTML = tabs
      .map((tab) => {
        const count =
          tab.key === 'semua'
            ? state.orders.length
            : state.orders.filter((o) => o.status === tab.key).length;
        const active = state.orderStatusFilter === tab.key;
        return `
          <button type="button" class="chip ${active ? 'active' : ''}" data-order-status="${tab.key}">
            <span>${escapeHtml(tab.label)}</span>
            <span class="chip-count">${count}</span>
          </button>
        `;
      })
      .join('');
  }

  function renderOrdersTable() {
    const filtered =
      state.orderStatusFilter === 'semua'
        ? state.orders
        : state.orders.filter((o) => o.status === state.orderStatusFilter);

    const wrap = $('orders-table-wrap');
    if (filtered.length === 0) {
      wrap.innerHTML = '<div class="empty-state"><div class="empty-icon">🧾</div>Tidak ada pesanan pada status ini.</div>';
      return;
    }

    wrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Pesanan</th>
            <th>Pembeli</th>
            <th>Item</th>
            <th>Total</th>
            <th>Bukti Transfer</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((order) => {
              const st = ORDER_STATUS_META[order.status] || { label: order.status, badge: 'badge-slate' };
              const items = order.items || [];
              const firstItem = items[0]?.nama_produk || '-';
              const moreCount = items.length > 1 ? ` (+${items.length - 1} lainnya)` : '';
              const buktiUrl = safeUrl(order.bukti_transfer_url);
              const wa = normalizeWhatsapp(order.no_whatsapp);

              return `
                <tr>
                  <td>
                    <div><strong>${escapeHtml(formatOrderCode(order.id))}</strong></div>
                    <div class="muted-text">${escapeHtml(formatDate(order.created_at))}</div>
                  </td>
                  <td>
                    <div><strong>${escapeHtml(order.nama_lengkap)}</strong></div>
                    <div class="muted-text">
                      ${
                        wa
                          ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer">${escapeHtml(order.no_whatsapp)}</a>`
                          : escapeHtml(order.no_whatsapp || '-')
                      }
                    </div>
                  </td>
                  <td>${escapeHtml(firstItem + moreCount)}</td>
                  <td class="price-text">${escapeHtml(formatRupiah(order.total_harga))}</td>
                  <td>
                    ${
                      buktiUrl
                        ? `<button type="button" class="btn btn-secondary btn-xs" data-preview-bukti="${order.id}">Lihat Bukti</button>`
                        : '<span class="muted-text">Belum ada</span>'
                    }
                  </td>
                  <td><span class="badge ${st.badge}">${escapeHtml(st.label)}</span></td>
                  <td>
                    <button type="button" class="btn btn-primary btn-xs" data-view-order="${order.id}">Kelola</button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function openOrderModal(orderId) {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return;

    const st = ORDER_STATUS_META[order.status] || { label: order.status, badge: 'badge-slate' };
    const buktiUrl = safeUrl(order.bukti_transfer_url);
    const wa = normalizeWhatsapp(order.no_whatsapp);

    $('order-modal-title').textContent = `Pesanan ${formatOrderCode(order.id)}`;
    $('order-modal-sub').textContent = `Dibuat ${formatDate(order.created_at)}`;

    const itemsHtml = (order.items || [])
      .map(
        (item) => `
          <div class="info-row">
            <span>${escapeHtml(item.jumlah)}× ${escapeHtml(item.nama_produk)}</span>
            <strong>${escapeHtml(formatRupiah(Number(item.harga_satuan) * Number(item.jumlah)))}</strong>
          </div>
        `
      )
      .join('');

    const statusOptions = [
      { key: 'menunggu_verifikasi', label: 'Menunggu Verifikasi', cls: 'btn-secondary' },
      { key: 'diproses', label: 'Verifikasi & Proses', cls: 'btn-primary' },
      { key: 'selesai', label: 'Tandai Selesai', cls: 'btn-success' },
      { key: 'dibatalkan', label: 'Batalkan Pesanan', cls: 'btn-danger-soft' },
    ];

    $('order-modal-body').innerHTML = `
      <div class="order-detail-grid">
        <div>
          <div class="detail-section">
            <h4>Informasi Pembeli</h4>
            <div class="info-row"><span>Nama</span><strong>${escapeHtml(order.nama_lengkap)}</strong></div>
            <div class="info-row"><span>Email</span><strong>${escapeHtml(order.email)}</strong></div>
            <div class="info-row">
              <span>WhatsApp</span>
              <strong>
                ${
                  wa
                    ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer">${escapeHtml(order.no_whatsapp)}</a>`
                    : escapeHtml(order.no_whatsapp || '-')
                }
              </strong>
            </div>
            <div class="info-row"><span>Alamat</span><strong>${escapeHtml(order.alamat_pengiriman)}</strong></div>
            ${
              order.catatan
                ? `<div class="info-row"><span>Catatan</span><strong>${escapeHtml(order.catatan)}</strong></div>`
                : ''
            }
          </div>

          <div class="detail-section">
            <h4>Rincian Item</h4>
            ${itemsHtml}
            <div class="info-row" style="border-top:1px solid var(--border); margin-top:8px; padding-top:8px;">
              <span><strong>Total Pembayaran</strong></span>
              <strong class="price-text">${escapeHtml(formatRupiah(order.total_harga))}</strong>
            </div>
          </div>
        </div>

        <div>
          <div class="detail-section">
            <h4>Status &amp; Bukti Transfer</h4>
            <div style="margin-bottom:10px;">
              <span class="badge ${st.badge}">${escapeHtml(st.label)}</span>
            </div>
            ${
              buktiUrl
                ? `<img src="${escapeHtml(buktiUrl)}" alt="Bukti transfer" class="bukti-preview" id="order-bukti-img" title="Klik untuk memperbesar" />`
                : '<div class="empty-state" style="padding:20px;">Pembeli belum mengunggah bukti transfer.</div>'
            }
          </div>

          <div class="detail-section">
            <h4>Ubah Status Pesanan</h4>
            <p class="muted-text" style="margin:0;">Membatalkan pesanan akan otomatis mengembalikan stok produk.</p>
            <div class="order-status-actions">
              ${statusOptions
                .map(
                  (opt) => `
                    <button
                      type="button"
                      class="btn ${opt.cls} btn-sm"
                      data-set-order-status="${opt.key}"
                      data-order-id="${order.id}"
                      ${order.status === opt.key ? 'disabled' : ''}
                    >
                      ${escapeHtml(opt.label)}
                    </button>
                  `
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    const buktiImg = $('order-bukti-img');
    if (buktiImg && buktiUrl) {
      buktiImg.addEventListener('click', () => {
        openLightbox([buktiUrl], 0, `Bukti Transfer ${formatOrderCode(order.id)}`);
      });
    }

    $('order-modal').classList.remove('hidden');
  }

  async function updateOrderStatus(orderId, nextStatus) {
    const apply = async () => {
      try {
        await apiRequest(`/admin/orders/${orderId}/status`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        });
        showToast('Status pesanan berhasil diperbarui.', 'success');
        await Promise.all([loadOrders(), loadAllProductsStats(), loadProducts()]);
        renderDashboard();
        updateSidebarBadges();
        openOrderModal(orderId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    if (nextStatus === 'dibatalkan') {
      openConfirm({
        title: 'Batalkan Pesanan?',
        message: `Pesanan ${formatOrderCode(orderId)} akan dibatalkan dan stok produk akan dikembalikan otomatis.`,
        okText: 'Ya, Batalkan',
        onConfirm: apply,
      });
      return;
    }

    await apply();
  }

  // ---------- KONSULTASI ----------
  function renderKonsultasiList() {
    const listEl = $('konsultasi-list');
    if (state.konsultasiPosts.length === 0) {
      listEl.innerHTML = '<div class="empty-state"><div class="empty-icon">💬</div>Belum ada postingan konsultasi.</div>';
      return;
    }

    listEl.innerHTML = state.konsultasiPosts
      .map((post) => {
        const st = KONSULTASI_STATUS_META[post.status] || { label: post.status, badge: 'badge-slate' };
        const active = post.id === state.activeKonsultasiId;
        return `
          <button type="button" class="forum-item ${active ? 'active' : ''}" data-open-konsultasi="${post.id}">
            <div class="forum-item-top">
              <span class="badge ${st.badge}">${escapeHtml(st.label)}</span>
              <span class="muted-text">${escapeHtml(formatDate(post.created_at))}</span>
            </div>
            <div class="forum-item-title">${escapeHtml(post.judul)}</div>
            <div class="forum-item-meta">
              <span>${escapeHtml(post.nama_lengkap)}</span>
              <span>${Number(post.jumlah_komentar || 0)} balasan</span>
            </div>
          </button>
        `;
      })
      .join('');
  }

  function renderKonsultasiDetail() {
    const post = state.activeKonsultasiDetail;
    const container = $('konsultasi-detail');
    if (!post) return;

    const st = KONSULTASI_STATUS_META[post.status] || { label: post.status, badge: 'badge-slate' };
    const nextStatus = post.status === 'terbuka' ? 'selesai' : 'terbuka';
    const toggleLabel = post.status === 'terbuka' ? 'Tandai Selesai' : 'Buka Kembali';
    const attachUrl = safeKonsultasiImageUrl(post.foto_url);
    const attachIsPrivate = attachUrl.startsWith('/uploads/konsultasi/');
    const komentar = post.komentar || [];

    container.className = '';
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.flex = '1';

    container.innerHTML = `
      <div class="forum-detail-header">
        <div>
          <span class="badge ${st.badge}" style="margin-bottom:8px;">${escapeHtml(st.label)}</span>
          <h3 style="margin:0; font-size:17px;">${escapeHtml(post.judul)}</h3>
          <div class="muted-text" style="margin-top:4px;">
            Oleh <strong>${escapeHtml(post.nama_lengkap)}</strong> • ${escapeHtml(formatDate(post.created_at))}
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="toggle-konsultasi-status-btn" data-next-status="${nextStatus}">
          ${escapeHtml(toggleLabel)}
        </button>
      </div>

      <div class="forum-detail-body">
        <p class="forum-question-text">${escapeHtml(post.isi_pertanyaan)}</p>
        ${
          attachUrl
            ? `<img ${attachIsPrivate ? `data-private-src="${escapeHtml(attachUrl)}"` : `src="${escapeHtml(attachUrl)}"`} alt="Lampiran konsultasi" class="forum-attachment" id="konsultasi-attach-img" />`
            : ''
        }

        <div class="comments-section">
          <h4>Balasan Diskusi (${komentar.length})</h4>
          ${
            komentar.length === 0
              ? '<p class="muted-text">Belum ada balasan. Kirim jawaban pertama sebagai Admin.</p>'
              : komentar
                  .map((k) => {
                    const commentImageUrl = safeKonsultasiImageUrl(k.foto_url);
                    const commentImageIsPrivate = commentImageUrl.startsWith('/uploads/konsultasi/');
                    return `
                      <div class="comment-bubble ${k.role === 'admin' ? 'is-admin' : ''}">
                        <div class="comment-meta">
                          <strong>${escapeHtml(k.nama_lengkap)}</strong>
                          ${
                            k.role === 'admin'
                              ? '<span class="badge badge-blue">Admin</span>'
                              : '<span class="badge badge-slate">Member</span>'
                          }
                          <span class="muted-text" style="margin-left:auto;">${escapeHtml(formatDate(k.created_at))}</span>
                        </div>
                        ${k.isi_komentar ? `<p class="comment-text">${escapeHtml(k.isi_komentar)}</p>` : ''}
                        ${
                          commentImageUrl
                            ? `<img ${commentImageIsPrivate ? `data-private-src="${escapeHtml(commentImageUrl)}"` : `src="${escapeHtml(commentImageUrl)}"`} alt="Foto lampiran balasan" class="comment-attachment" data-comment-image="${escapeHtml(commentImageUrl)}" />`
                            : ''
                        }
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      </div>

      <form id="reply-form" class="reply-form">
        <div class="reply-input-group">
          <textarea id="reply-input" placeholder="Tulis balasan sebagai Admin SkomLaptop..."></textarea>
          <div class="reply-photo-row">
            <label for="reply-photo-input" class="btn btn-secondary btn-sm">Lampirkan Foto</label>
            <input id="reply-photo-input" type="file" accept="image/jpeg,image/png,image/webp" hidden />
            <span id="reply-photo-name" class="muted-text">Opsional • maks. 5 MB</span>
            <button type="button" id="reply-photo-remove-btn" class="btn-link btn-link-danger hidden">Hapus</button>
          </div>
        </div>
        <button type="submit" id="reply-submit-btn" class="btn btn-primary">Kirim</button>
      </form>
    `;

    container.querySelectorAll('[data-private-src]').forEach((image) => {
      loadPrivateKonsultasiImage(image).catch(() => {
        image.remove();
        showToast('Foto konsultasi tidak dapat dimuat.', 'error');
      });
    });

    const attachImg = $('konsultasi-attach-img');
    if (attachImg && attachUrl) {
      attachImg.addEventListener('click', () => {
        const imageUrl = attachImg.dataset.objectUrl || attachImg.src;
        if (imageUrl) openLightbox([imageUrl], 0, post.judul);
      });
    }
    container.querySelectorAll('[data-comment-image]').forEach((image) => {
      image.addEventListener('click', () => {
        const imageUrl = image.dataset.objectUrl || image.src;
        if (imageUrl) openLightbox([imageUrl], 0, 'Foto Lampiran Balasan');
      });
    });

    const replyPhotoInput = $('reply-photo-input');
    replyPhotoInput.addEventListener('change', () => {
      const file = replyPhotoInput.files[0];
      if (file && file.size > MAX_FILE_SIZE) {
        replyPhotoInput.value = '';
        showToast('Ukuran foto maksimal 5 MB.', 'error');
      }
      const selectedFile = replyPhotoInput.files[0];
      $('reply-photo-name').textContent = selectedFile
        ? selectedFile.name
        : 'Opsional • maks. 5 MB';
      $('reply-photo-remove-btn').classList.toggle('hidden', !selectedFile);
    });
    $('reply-photo-remove-btn').addEventListener('click', () => {
      replyPhotoInput.value = '';
      $('reply-photo-name').textContent = 'Opsional • maks. 5 MB';
      $('reply-photo-remove-btn').classList.add('hidden');
    });

    $('toggle-konsultasi-status-btn').addEventListener('click', async () => {
      try {
        await apiRequest(`/konsultasi/${post.id}/status`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        });
        showToast(`Status diskusi diubah menjadi "${nextStatus}".`, 'success');
        await Promise.all([loadKonsultasiPosts(), loadKonsultasiDetail(post.id)]);
        renderDashboard();
        updateSidebarBadges();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('reply-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const text = $('reply-input').value.trim();
      const photo = replyPhotoInput.files[0];
      if (!text && !photo) return;
      const btn = $('reply-submit-btn');
      btn.disabled = true;
      btn.textContent = 'Mengirim...';
      try {
        const formData = new FormData();
        formData.append('isi_komentar', text);
        if (photo) formData.append('foto', photo);
        await apiRequest(`/konsultasi/${post.id}/komentar`, {
          method: 'POST',
          body: formData,
        });
        showToast('Balasan admin berhasil dikirim.', 'success');
        await Promise.all([loadKonsultasiPosts(), loadKonsultasiDetail(post.id)]);
        updateSidebarBadges();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Kirim';
      }
    });
  }

  // ---------- ARTICLES ----------
  function renderArticlesTable() {
    const wrap = $('articles-table-wrap');
    if (!state.articles.length) {
      wrap.innerHTML = '<div class="empty-state"><div class="empty-icon">📰</div>Belum ada artikel.</div>';
      return;
    }
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Artikel</th><th>Status</th><th>Tanggal</th><th>Aksi</th></tr></thead>
        <tbody>
          ${state.articles.map((item) => `
            <tr>
              <td>
                <div class="product-cell-name">${escapeHtml(item.judul)}</div>
                <div class="product-cell-desc">${escapeHtml(item.ringkasan || '')}</div>
              </td>
              <td><span class="badge ${item.status === 'published' ? 'badge-emerald' : 'badge-slate'}">${item.status === 'published' ? 'Dipublikasikan' : 'Draft'}</span></td>
              <td class="muted-text">${escapeHtml(formatDate(item.created_at))}</td>
              <td>
                <div class="actions-cell">
                  <button type="button" class="btn btn-secondary btn-xs" data-edit-article="${item.id}">Edit</button>
                  <button type="button" class="btn btn-danger-soft btn-xs" data-delete-article="${item.id}">Hapus</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function openArticleModal(article = null) {
    state.editingArticleId = article?.id || null;
    state.articleEditorSelection = null;
    state.articleEditorSession += 1;
    state.articleInlineImageUploading = false;
    $('article-modal-title').textContent = article ? 'Edit Artikel' : 'Tambah Artikel';
    $('article-save-btn').textContent = article ? 'Simpan Perubahan' : 'Simpan Artikel';
    $('article-title').value = article?.judul || '';
    $('article-summary').value = article?.ringkasan || '';
    $('article-content').innerHTML = article?.isi || '';
    $('article-status').value = article?.status || 'published';
    $('article-image').value = '';
    $('article-inline-image').value = '';
    $('article-inline-image').disabled = false;
    $('article-save-btn').disabled = false;
    const inlineImageButton = document.querySelector('[data-article-image-picker]');
    inlineImageButton.disabled = false;
    inlineImageButton.textContent = 'IMG Gambar';
    state.articlePhotos = (article?.fotos || (article?.gambar_url ? [article.gambar_url] : [])).map((url) => ({
      kind: 'existing',
      url,
      preview: url,
    }));
    renderArticlePhotos();
    showAlert('article-form-error', '');
    $('article-modal').classList.remove('hidden');
  }

  function saveArticleEditorSelection() {
    const editor = $('article-content');
    const selection = window.getSelection();
    if (selection?.rangeCount && editor.contains(selection.anchorNode)) {
      state.articleEditorSelection = selection.getRangeAt(0).cloneRange();
    }
  }

  function restoreArticleEditorSelection() {
    const editor = $('article-content');
    const selection = window.getSelection();
    const range = state.articleEditorSelection;
    if (selection && range && editor.contains(range.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(range);
      return true;
    }
    editor.focus();
    return false;
  }

  async function insertArticleInlineImage(file) {
    if (!file) return;
    if (!ALLOWED_TYPES.has(file.type) || file.size > MAX_FILE_SIZE) {
      showAlert(
        'article-form-error',
        file.size > MAX_FILE_SIZE
          ? 'Ukuran gambar isi artikel maksimal 5 MB.'
          : 'Format gambar tidak didukung. Gunakan JPG, PNG, atau WEBP.'
      );
      return;
    }

    const formData = new FormData();
    formData.append('image', file);
    const editorSession = state.articleEditorSession;
    const imageButton = document.querySelector('[data-article-image-picker]');
    state.articleInlineImageUploading = true;
    $('article-save-btn').disabled = true;
    imageButton.disabled = true;
    imageButton.textContent = 'Mengunggah...';
    try {
      const response = await apiRequest('/articles/inline-image', {
        method: 'POST',
        body: formData,
      });
      if (editorSession !== state.articleEditorSession) return;
      const imageUrl = safeUrl(response.data?.url);
      if (!imageUrl.startsWith('/uploads/articles/')) {
        throw new Error('Alamat gambar yang diterima tidak valid.');
      }

      const editor = $('article-content');
      restoreArticleEditorSelection();
      const selection = window.getSelection();
      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = file.name.replace(/\.[^.]+$/, '').slice(0, 200);

      if (selection?.rangeCount && editor.contains(selection.anchorNode)) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        range.insertNode(image);
        range.setStartAfter(image);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      } else {
        editor.appendChild(image);
      }
      editor.focus();
      saveArticleEditorSelection();
      showAlert('article-form-error', '');
    } catch (err) {
      if (editorSession === state.articleEditorSession) {
        showAlert('article-form-error', err.message);
      }
    } finally {
      if (editorSession === state.articleEditorSession) {
        state.articleInlineImageUploading = false;
        $('article-save-btn').disabled = false;
        imageButton.disabled = false;
        imageButton.textContent = 'IMG Gambar';
      }
    }
  }

  function renderArticlePhotos() {
    const grid = $('article-photo-preview');
    if (!grid) return;
    if (!state.articlePhotos.length) {
      grid.innerHTML = '';
      return;
    }
    grid.innerHTML = state.articlePhotos.map((item, index) => `
      <div class="photo-tile ${index === 0 ? 'primary' : ''}">
        <div class="photo-tile-img-wrap">
          <img src="${escapeHtml(item.preview)}" alt="Foto artikel ${index + 1}" />
          <span class="photo-badge">${index === 0 ? 'UTAMA' : `#${index + 1}`}</span>
          ${item.kind === 'new' ? '<span class="photo-new-tag">Baru</span>' : ''}
        </div>
        <button type="button" class="photo-remove-btn" data-remove-article-photo="${index}" title="Hapus foto">×</button>
      </div>
    `).join('');
  }

  function addArticleFiles(fileList) {
    const files = Array.from(fileList || []);
    let accepted = 0;
    for (const file of files) {
      if (state.articlePhotos.length >= 10) break;
      if (file.size > 5 * 1024 * 1024) continue;
      state.articlePhotos.push({
        kind: 'new',
        file,
        preview: URL.createObjectURL(file),
      });
      accepted += 1;
    }
    if (accepted > 0) showToast(`${accepted} foto artikel ditambahkan.`, 'success');
    renderArticlePhotos();
  }

  async function handleArticleSubmit(e) {
    e.preventDefault();
    if (state.articleInlineImageUploading) return;
    const judul = $('article-title').value.trim();
    const editor = $('article-content');
    const isi = editor.innerHTML.trim();
    if (!judul || (!editor.textContent.trim() && !editor.querySelector('img[src]'))) {
      showAlert('article-form-error', 'Judul dan isi artikel wajib diisi.');
      return;
    }
    const formData = new FormData();
    formData.append('judul', judul);
    formData.append('ringkasan', $('article-summary').value.trim());
    formData.append('isi', isi);
    formData.append('status', $('article-status').value);
    const photoOrder = [];
    let newIndex = 0;
    state.articlePhotos.forEach((item) => {
      if (item.kind === 'existing') {
        photoOrder.push({ type: 'existing', url: item.url });
      } else if (item.kind === 'new') {
        formData.append('fotos', item.file);
        photoOrder.push({ type: 'new', index: newIndex });
        newIndex += 1;
      }
    });
    if (state.editingArticleId !== null) {
      formData.append('photo_order', JSON.stringify(photoOrder));
    }
    const isEdit = state.editingArticleId !== null;
    const btn = $('article-save-btn');
    btn.disabled = true;
    try {
      await apiRequest(isEdit ? `/articles/${state.editingArticleId}` : '/articles', {
        method: isEdit ? 'PUT' : 'POST',
        body: formData,
      });
      closeModal('article-modal');
      showToast(isEdit ? 'Artikel berhasil diperbarui.' : 'Artikel berhasil ditambahkan.', 'success');
      await loadArticles();
    } catch (err) {
      showAlert('article-form-error', err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = isEdit ? 'Simpan Perubahan' : 'Simpan Artikel';
    }
  }

  function confirmDeleteArticle(id) {
    const article = state.articles.find((item) => item.id === id);
    openConfirm({
      title: 'Hapus Artikel?',
      message: `Artikel "${article?.judul || ''}" akan dihapus permanen.`,
      okText: 'Ya, Hapus',
      onConfirm: async () => {
        await apiRequest(`/articles/${id}`, { method: 'DELETE' });
        showToast('Artikel berhasil dihapus.', 'success');
        await loadArticles();
      },
    });
  }

  // ---------- BANK ACCOUNT MASTER ----------
  function renderBankAccountsTable() {
    const wrap = $('bank-accounts-table-wrap');
    if (!state.bankAccounts.length) {
      wrap.innerHTML = '<div class="empty-state">Belum ada rekening tujuan.</div>';
      return;
    }
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Bank</th><th>Nomor Rekening</th><th>Atas Nama</th><th>Kode Bank</th><th>Aksi</th></tr></thead>
        <tbody>
          ${state.bankAccounts.map((account) => `
            <tr>
              <td>${escapeHtml(account.bank)}</td>
              <td>${escapeHtml(account.nomor_rekening)}</td>
              <td>${escapeHtml(account.atas_nama)}</td>
              <td>${escapeHtml(account.kode_bank || '-')}</td>
              <td><div class="actions-cell">
                <button type="button" class="btn btn-secondary btn-xs" data-edit-bank-account="${account.id}">Edit</button>
                <button type="button" class="btn btn-danger-soft btn-xs" data-delete-bank-account="${account.id}">Hapus</button>
              </div></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function openBankAccountModal(account = null) {
    state.editingBankAccountId = account?.id || null;
    $('bank-account-modal-title').textContent = account ? 'Edit Rekening' : 'Tambah Rekening';
    $('bank-account-save-btn').textContent = account ? 'Simpan Perubahan' : 'Simpan Rekening';
    $('bank-account-bank').value = account?.bank || '';
    $('bank-account-number').value = account?.nomor_rekening || '';
    $('bank-account-holder').value = account?.atas_nama || '';
    $('bank-account-code').value = account?.kode_bank || '';
    showAlert('bank-account-form-error', '');
    $('bank-account-modal').classList.remove('hidden');
  }

  async function handleBankAccountSubmit(event) {
    event.preventDefault();
    const account = {
      bank: $('bank-account-bank').value.trim(),
      nomor_rekening: $('bank-account-number').value.trim(),
      atas_nama: $('bank-account-holder').value.trim(),
      kode_bank: $('bank-account-code').value.trim(),
    };
    if (!account.bank || !account.nomor_rekening || !account.atas_nama) {
      showAlert('bank-account-form-error', 'Nama bank, nomor rekening, dan nama pemilik wajib diisi.');
      return;
    }
    const isEdit = state.editingBankAccountId !== null;
    const button = $('bank-account-save-btn');
    button.disabled = true;
    try {
      const response = await apiRequest(
        isEdit ? `/bank-accounts/${state.editingBankAccountId}` : '/bank-accounts',
        {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(account),
        }
      );
      closeModal('bank-account-modal');
      showToast(response.message || 'Rekening berhasil disimpan.', 'success');
      await loadBankAccounts();
    } catch (err) {
      showAlert('bank-account-form-error', err.message);
    } finally {
      button.disabled = false;
    }
  }

  function confirmDeleteBankAccount(id) {
    const account = state.bankAccounts.find((item) => Number(item.id) === id);
    openConfirm({
      title: 'Hapus Rekening?',
      message: `Rekening ${account?.bank || ''} ${account?.nomor_rekening || ''} tidak lagi ditampilkan sebagai tujuan transfer.`,
      okText: 'Ya, Hapus',
      onConfirm: async () => {
        const response = await apiRequest(`/bank-accounts/${id}`, { method: 'DELETE' });
        showToast(response.message || 'Rekening berhasil dihapus.', 'success');
        await loadBankAccounts();
      },
    });
  }

  // ---------- REGULATION MASTER ----------
  function renderRegulationsTable() {
    const wrap = $('regulations-table-wrap');
    const regulationsByType = new Map(state.regulations.map((item) => [item.jenis, item]));
    $('regulation-add-btn').disabled = state.regulations.length >= REGULATION_TYPE_META.length;
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Jenis</th><th>Nama Regulasi</th><th>Tanggal Diperbarui</th><th>Aksi</th></tr></thead>
        <tbody>
          ${REGULATION_TYPE_META.map((type) => {
            const item = regulationsByType.get(type.value);
            return `
              <tr>
                <td>${type.label}</td>
                <td>${item ? escapeHtml(item.nama) : '<span class="muted-text">Belum diisi</span>'}</td>
                <td class="muted-text">${item ? escapeHtml(String(item.tanggal_diperbarui).slice(0, 10)) : '-'}</td>
                <td><div class="actions-cell">
                  ${item
                    ? `<button type="button" class="btn btn-secondary btn-xs" data-edit-regulation="${item.jenis}">Edit</button><button type="button" class="btn btn-danger-soft btn-xs" data-delete-regulation="${item.jenis}">Hapus</button>`
                    : `<button type="button" class="btn btn-primary btn-xs" data-add-regulation="${type.value}">Tambah</button>`}
                </div></td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }

  function openRegulationModal(regulation = null, initialType = '') {
    state.editingRegulationType = regulation?.jenis || null;
    state.regulationEditorSelection = null;
    $('regulation-modal-title').textContent = regulation ? 'Edit Regulasi' : 'Tambah Regulasi';
    $('regulation-save-btn').textContent = regulation ? 'Simpan Perubahan' : 'Simpan Regulasi';
    $('regulation-type').value = regulation?.jenis || initialType || REGULATION_TYPE_META
      .find((type) => !state.regulations.some((item) => item.jenis === type.value))?.value || '';
    $('regulation-type').disabled = Boolean(regulation);
    $('regulation-name').value = regulation?.nama || '';
    $('regulation-updated').value = regulation?.tanggal_diperbarui
      ? String(regulation.tanggal_diperbarui).slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    $('regulation-content').innerHTML = regulation?.isi || '';
    showAlert('regulation-form-error', '');
    $('regulation-modal').classList.remove('hidden');
  }

  function saveRegulationEditorSelection() {
    const editor = $('regulation-content');
    const selection = window.getSelection();
    if (selection?.rangeCount && editor.contains(selection.anchorNode)) {
      state.regulationEditorSelection = selection.getRangeAt(0).cloneRange();
    }
  }

  function restoreRegulationEditorSelection() {
    const selection = window.getSelection();
    const range = state.regulationEditorSelection;
    if (selection && range && $('regulation-content').contains(range.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
    $('regulation-content').focus();
  }

  async function handleRegulationSubmit(event) {
    event.preventDefault();
    const isi = $('regulation-content').innerHTML.trim();
    const payload = {
      jenis: $('regulation-type').value,
      nama: $('regulation-name').value.trim(),
      tanggal_diperbarui: $('regulation-updated').value,
      isi,
    };
    const editorText = $('regulation-content').textContent.trim();
    if (!payload.nama || !payload.tanggal_diperbarui || !editorText) {
      showAlert('regulation-form-error', 'Nama, tanggal diperbarui, dan isi regulasi wajib diisi.');
      return;
    }
    const isEdit = state.editingRegulationType !== null;
    const button = $('regulation-save-btn');
    button.disabled = true;
    try {
      const response = await apiRequest(
        isEdit ? `/regulations/${state.editingRegulationType}` : '/regulations',
        {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      closeModal('regulation-modal');
      showToast(response.message || 'Regulasi berhasil disimpan.', 'success');
      await loadRegulations();
    } catch (err) {
      showAlert('regulation-form-error', err.message);
    } finally {
      button.disabled = false;
    }
  }

  function confirmDeleteRegulation(type) {
    const regulation = state.regulations.find((item) => item.jenis === type);
    openConfirm({
      title: 'Hapus Regulasi?',
      message: `Regulasi "${regulation?.nama || type}" tidak lagi dapat dibaca member sampai dibuat kembali.`,
      okText: 'Ya, Hapus',
      onConfirm: async () => {
        const response = await apiRequest(`/regulations/${type}`, { method: 'DELETE' });
        showToast(response.message || 'Regulasi berhasil dihapus.', 'success');
        await loadRegulations();
      },
    });
  }

  // ---------- PROMOS ----------
  function renderPromosTable() {
    const wrap = $('promos-table-wrap');
    if (!state.promos.length) {
      wrap.innerHTML = '<div class="empty-state"><div class="empty-icon">🏷️</div>Belum ada promo.</div>';
      return;
    }
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Promo</th><th>Diskon</th><th>Periode</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>
          ${state.promos.map((item) => `
            <tr>
              <td>
                <div class="product-cell-name">${escapeHtml(item.nama)}</div>
                <div class="product-cell-desc">${escapeHtml(item.deskripsi || '')}</div>
                ${item.ketentuan ? `<div class="product-cell-desc"><strong>Ketentuan:</strong> ${escapeHtml(item.ketentuan)}</div>` : ''}
              </td>
              <td>${escapeHtml(item.diskon_persen > 0 ? `${item.diskon_persen}%` : formatRupiah(item.diskon_nominal))}</td>
              <td class="muted-text">${item.mulai_pada ? escapeHtml(formatDate(item.mulai_pada)) : 'Tanpa mulai'}<br>${item.berakhir_pada ? escapeHtml(formatDate(item.berakhir_pada)) : 'Tanpa berakhir'}</td>
              <td><span class="badge ${item.aktif ? 'badge-emerald' : 'badge-slate'}">${item.aktif ? 'Aktif' : 'Tidak Aktif'}</span></td>
              <td><div class="actions-cell"><button type="button" class="btn btn-secondary btn-xs" data-edit-promo="${item.id}">Edit</button><button type="button" class="btn btn-danger-soft btn-xs" data-delete-promo="${item.id}">Hapus</button></div></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function toDatetimeLocal(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function openPromoModal(promo = null) {
    state.editingPromoId = promo?.id || null;
    $('promo-modal-title').textContent = promo ? 'Edit Promo' : 'Tambah Promo';
    $('promo-save-btn').textContent = promo ? 'Simpan Perubahan' : 'Simpan Promo';
    $('promo-name').value = promo?.nama || '';
    $('promo-description').value = promo?.deskripsi || '';
    $('promo-terms').value = promo?.ketentuan || '';
    $('promo-percent').value = String(promo?.diskon_persen || 0);
    $('promo-amount').value = String(promo?.diskon_nominal || 0);
    $('promo-start').value = toDatetimeLocal(promo?.mulai_pada);
    $('promo-end').value = toDatetimeLocal(promo?.berakhir_pada);
    $('promo-active').value = String(promo?.aktif ?? 1);
    $('promo-image').value = '';
    showAlert('promo-form-error', '');
    $('promo-modal').classList.remove('hidden');
  }

  async function handlePromoSubmit(e) {
    e.preventDefault();
    const nama = $('promo-name').value.trim();
    if (!nama) {
      showAlert('promo-form-error', 'Nama promo wajib diisi.');
      return;
    }
    const formData = new FormData();
    formData.append('nama', nama);
    formData.append('deskripsi', $('promo-description').value.trim());
    formData.append('ketentuan', $('promo-terms').value.trim());
    formData.append('diskon_persen', $('promo-percent').value || '0');
    formData.append('diskon_nominal', $('promo-amount').value || '0');
    if ($('promo-start').value) formData.append('mulai_pada', $('promo-start').value.replace('T', ' ') + ':00');
    if ($('promo-end').value) formData.append('berakhir_pada', $('promo-end').value.replace('T', ' ') + ':00');
    formData.append('aktif', $('promo-active').value);
    if ($('promo-image').files[0]) formData.append('gambar', $('promo-image').files[0]);
    const isEdit = state.editingPromoId !== null;
    const btn = $('promo-save-btn');
    btn.disabled = true;
    try {
      await apiRequest(isEdit ? `/promos/${state.editingPromoId}` : '/promos', {
        method: isEdit ? 'PUT' : 'POST',
        body: formData,
      });
      closeModal('promo-modal');
      showToast(isEdit ? 'Promo berhasil diperbarui.' : 'Promo berhasil ditambahkan.', 'success');
      await loadPromos();
    } catch (err) {
      showAlert('promo-form-error', err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = isEdit ? 'Simpan Perubahan' : 'Simpan Promo';
    }
  }

  function confirmDeletePromo(id) {
    const promo = state.promos.find((item) => item.id === id);
    openConfirm({
      title: 'Hapus Promo?',
      message: `Promo "${promo?.nama || ''}" akan dihapus permanen.`,
      okText: 'Ya, Hapus',
      onConfirm: async () => {
        await apiRequest(`/promos/${id}`, { method: 'DELETE' });
        showToast('Promo berhasil dihapus.', 'success');
        await loadPromos();
      },
    });
  }

  // ---------- CATEGORIES ----------
  function renderCategoriesTable() {
    const wrap = $('categories-table-wrap');
    if (!wrap) return;
    if (!state.categories.length) {
      wrap.innerHTML = '<div class="empty-state"><div class="empty-icon">▦</div>Belum ada kategori.</div>';
      return;
    }
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Kategori</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>
          ${state.categories.map((item) => `
            <tr>
              <td><strong>${escapeHtml(item.nama)}</strong></td>
              <td><span class="badge ${item.aktif ? 'badge-emerald' : 'badge-slate'}">${item.aktif ? 'Aktif' : 'Tidak Aktif'}</span></td>
              <td>
                <div class="actions-cell">
                  <button type="button" class="btn btn-secondary btn-xs" data-edit-category="${item.id}">Edit</button>
                  <button type="button" class="btn btn-danger-soft btn-xs" data-delete-category="${item.id}">Hapus</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function openCategoryModal(category = null) {
    state.editingCategoryId = category?.id || null;
    $('category-modal-title').textContent = category ? 'Edit Kategori' : 'Tambah Kategori';
    $('category-save-btn').textContent = category ? 'Simpan Perubahan' : 'Simpan Kategori';
    $('category-name').value = category?.nama || '';
    $('category-active').value = String(category?.aktif ?? 1);
    showAlert('category-form-error', '');
    $('category-modal').classList.remove('hidden');
  }

  async function handleCategorySubmit(e) {
    e.preventDefault();
    const nama = $('category-name').value.trim();
    if (!nama) {
      showAlert('category-form-error', 'Nama kategori wajib diisi.');
      return;
    }
    const isEdit = state.editingCategoryId !== null;
    const btn = $('category-save-btn');
    btn.disabled = true;
    try {
      await apiRequest(isEdit ? `/categories/${state.editingCategoryId}` : '/categories', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama,
          aktif: Number($('category-active').value),
        }),
      });
      closeModal('category-modal');
      showToast(isEdit ? 'Kategori berhasil diperbarui.' : 'Kategori berhasil ditambahkan.', 'success');
      await Promise.all([loadCategories(), loadAllProductsStats(), loadProducts()]);
      renderCategoryOptions();
      renderDashboard();
    } catch (err) {
      showAlert('category-form-error', err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = isEdit ? 'Simpan Perubahan' : 'Simpan Kategori';
    }
  }

  function confirmDeleteCategory(id) {
    const category = state.categories.find((item) => item.id === id);
    openConfirm({
      title: 'Hapus Kategori?',
      message: `Kategori "${category?.nama || ''}" tidak dapat dihapus selama masih digunakan produk.`,
      okText: 'Ya, Hapus',
      onConfirm: async () => {
        try {
          await apiRequest(`/categories/${id}`, { method: 'DELETE' });
          showToast('Kategori berhasil dihapus.', 'success');
          await Promise.all([loadCategories(), loadAllProductsStats(), loadProducts()]);
          renderCategoryOptions();
          renderDashboard();
        } catch (err) {
          showToast(err.message, 'error');
        }
      },
    });
  }

  // ---------- MEMBERS ----------
  function renderMembersTable() {
    const wrap = $('members-table-wrap');
    if (!state.members.length) {
      wrap.innerHTML = '<div class="empty-state"><div class="empty-icon">👥</div>Belum ada akun member.</div>';
      return;
    }
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Member</th><th>Status Akun</th><th>Verifikasi</th><th>Terdaftar</th><th>Aksi</th></tr></thead>
        <tbody>
          ${state.members.map((item) => `
            <tr>
              <td>
                <div><strong>${escapeHtml(item.nama_lengkap)}</strong></div>
                <div class="muted-text">${escapeHtml(item.email)}</div>
                <div class="muted-text">${escapeHtml(item.no_whatsapp)}</div>
              </td>
              <td><span class="badge ${item.is_active ? 'badge-emerald' : (item.admin_disabled_at ? 'badge-rose' : 'badge-amber')}">${item.is_active ? 'Aktif' : (item.admin_disabled_at ? 'Dinonaktifkan Admin' : 'Menunggu Verifikasi')}</span></td>
              <td><span class="badge ${item.email_verified_at ? 'badge-emerald' : 'badge-amber'}">Email ${item.email_verified_at ? 'Terkonfirmasi' : 'Belum'}</span></td>
              <td class="muted-text">${escapeHtml(formatDate(item.created_at))}</td>
              <td>
                <div class="actions-cell">
                  <button type="button" class="btn btn-secondary btn-xs" data-edit-member="${item.id}">Edit</button>
                  <button type="button" class="btn btn-danger-soft btn-xs" data-delete-member="${item.id}">Hapus</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function renderAdminAccounts() {
    const wrap = $('admins-table-wrap');
    if (!state.admins.length) {
      wrap.innerHTML = '<div class="empty-state"><div class="empty-icon">🛡️</div>Belum ada akun admin.</div>';
      return;
    }
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Admin</th><th>Nomor WhatsApp</th><th>Terdaftar</th><th>Aksi</th></tr></thead>
        <tbody>
          ${state.admins.map((item) => `
            <tr>
              <td>
                <div><strong>${escapeHtml(item.nama_lengkap)}</strong></div>
                <div class="muted-text">${escapeHtml(item.email)}</div>
              </td>
              <td>${escapeHtml(item.no_whatsapp)}</td>
              <td class="muted-text">${escapeHtml(formatDate(item.created_at))}</td>
              <td>
                <button type="button" class="btn btn-secondary btn-xs" data-edit-admin="${item.id}">Edit</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function openAdminModal(admin = null) {
    const isEdit = Boolean(admin);
    state.editingAdminId = admin?.id ?? null;
    $('admin-form').reset();
    $('admin-modal-title').textContent = isEdit ? 'Edit Akun Admin' : 'Buat Akun Admin';
    $('admin-save-btn').textContent = isEdit ? 'Simpan Perubahan' : 'Buat Admin';
    $('admin-new-name-field').classList.toggle('hidden', isEdit);
    $('admin-new-email-field').classList.toggle('hidden', isEdit);
    $('admin-new-name').value = admin?.nama_lengkap || '';
    $('admin-new-email').value = admin?.email || '';
    $('admin-new-name').required = !isEdit;
    $('admin-new-email').required = !isEdit;
    $('admin-new-whatsapp').value = admin?.no_whatsapp || '';
    $('admin-new-password').required = !isEdit;
    $('admin-new-password-label').textContent = isEdit ? 'Password baru (opsional)' : 'Password awal *';
    $('admin-password-edit-hint').classList.toggle('hidden', !isEdit);
    showAlert('admin-form-error', '');
    $('admin-modal').classList.remove('hidden');
  }

  async function handleAdminSubmit(e) {
    e.preventDefault();
    const isEdit = state.editingAdminId !== null;
    const no_whatsapp = $('admin-new-whatsapp').value.trim();
    const password = $('admin-new-password').value;
    const payload = isEdit
      ? { no_whatsapp, ...(password ? { password } : {}) }
      : {
        nama_lengkap: $('admin-new-name').value.trim(),
        email: $('admin-new-email').value.trim().toLowerCase(),
        no_whatsapp,
        password,
      };
    if (!payload.no_whatsapp || (!isEdit && (!payload.nama_lengkap || !payload.email || !payload.password))) {
      showAlert('admin-form-error', 'Lengkapi semua kolom yang wajib diisi.');
      return;
    }
    if (password && password.length < 6) {
      showAlert('admin-form-error', 'Password minimal 6 karakter.');
      return;
    }

    const btn = $('admin-save-btn');
    btn.disabled = true;
    try {
      const res = await apiRequest(
        isEdit ? `/users/admins/${state.editingAdminId}` : '/users/admins',
        {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      closeModal('admin-modal');
      await loadAdmins();
      showToast(res.message, 'success');
    } catch (err) {
      showAlert('admin-form-error', err.message);
    } finally {
      btn.disabled = false;
    }
  }

  async function handleAdminPasswordSubmit(e) {
    e.preventDefault();
    showAlert('admin-password-error', '');
    const current_password = $('admin-current-password').value;
    const new_password = $('admin-new-password-change').value;
    const confirm_password = $('admin-confirm-password').value;
    if (new_password !== confirm_password) {
      showAlert('admin-password-error', 'Konfirmasi password baru tidak cocok.');
      return;
    }
    if (current_password === new_password) {
      showAlert('admin-password-error', 'Password baru harus berbeda dari password saat ini.');
      return;
    }

    const btn = $('admin-password-save-btn');
    btn.disabled = true;
    try {
      const res = await apiRequest('/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password, new_password, confirm_password }),
      });
      closeModal('admin-password-modal');
      $('admin-password-form').reset();
      showToast(res.message, 'success');
    } catch (err) {
      showAlert('admin-password-error', err.message);
    } finally {
      btn.disabled = false;
    }
  }

  function openMemberModal(member = null) {
    state.editingMemberId = member?.id || null;
    $('member-modal-title').textContent = member ? 'Edit Member' : 'Tambah Member';
    $('member-save-btn').textContent = member ? 'Simpan Perubahan' : 'Simpan Member';
    $('member-name').value = member?.nama_lengkap || '';
    $('member-email').value = member?.email || '';
    $('member-whatsapp').value = member?.no_whatsapp || '';
    $('member-password').value = '';
    $('member-password').required = !member;
    $('member-password-field').classList.toggle('hidden', Boolean(member));
    $('member-active').value = String(member?.is_active ?? 0);
    showAlert('member-form-error', '');
    $('member-modal').classList.remove('hidden');
  }

  async function handleMemberSubmit(e) {
    e.preventDefault();
    const nama_lengkap = $('member-name').value.trim();
    const email = $('member-email').value.trim().toLowerCase();
    const no_whatsapp = $('member-whatsapp').value.trim();
    const isEdit = state.editingMemberId !== null;
    const member = isEdit ? state.members.find((item) => item.id === state.editingMemberId) : null;
    if (!nama_lengkap || !email || !no_whatsapp || (!isEdit && !$('member-password').value)) {
      showAlert('member-form-error', 'Lengkapi semua kolom yang wajib diisi.');
      return;
    }
    const emailChanged = Boolean(member && email !== member.email);
    const payload = { nama_lengkap, email, no_whatsapp };
    if (isEdit) {
      payload.is_active = emailChanged ? 0 : Number($('member-active').value);
    } else {
      payload.password = $('member-password').value;
    }

    const btn = $('member-save-btn');
    btn.disabled = true;
    try {
      const res = await apiRequest(
        isEdit ? `/users/${state.editingMemberId}` : '/users',
        {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      closeModal('member-modal');
      await loadMembers();
      const deliveryErrors = Object.values(res.delivery?.errors || {}).filter(Boolean);
      showToast(
        [res.message, ...deliveryErrors].join(' '),
        res.delivery && !res.delivery.email ? 'error' : 'success'
      );
    } catch (err) {
      showAlert('member-form-error', err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = isEdit ? 'Simpan Perubahan' : 'Simpan Member';
    }
  }

  function confirmDeleteMember(id) {
    const member = state.members.find((item) => item.id === id);
    openConfirm({
      title: 'Nonaktifkan Member?',
      message: `Akun "${member?.nama_lengkap || ''}" akan dihapus dari daftar aktif. Riwayat transaksi akan tetap tersimpan.`,
      okText: 'Nonaktifkan',
      onConfirm: async () => {
        await apiRequest(`/users/${id}`, { method: 'DELETE' });
        showToast('Member dinonaktifkan. Riwayat transaksi tetap tersimpan.', 'success');
        await loadMembers();
      },
    });
  }

  // ---------- CONFIRM DIALOG ----------
  function openConfirm({ title, message, okText = 'Ya, Lanjutkan', onConfirm }) {
    $('confirm-modal-title').textContent = title;
    $('confirm-modal-message').textContent = message;
    $('confirm-ok-btn').textContent = okText;
    state.confirmCallback = onConfirm;
    $('confirm-modal').classList.remove('hidden');
  }

  function closeConfirm() {
    $('confirm-modal').classList.add('hidden');
    state.confirmCallback = null;
  }

  // ---------- LIGHTBOX ----------
  function openLightbox(images, index = 0, title = 'Pratinjau Foto') {
    const clean = (images || []).map(safeUrl).filter(Boolean);
    if (clean.length === 0) return;
    state.lightbox = {
      images: clean,
      index: Math.max(0, Math.min(index, clean.length - 1)),
      title,
    };
    renderLightbox();
    $('lightbox').classList.remove('hidden');
  }

  function closeLightbox() {
    $('lightbox').classList.add('hidden');
  }

  function renderLightbox() {
    const { images, index, title } = state.lightbox;
    $('lightbox-title').textContent = title;
    $('lightbox-counter').textContent = images.length > 1 ? `Foto ${index + 1} dari ${images.length}` : '';
    $('lightbox-img').src = images[index] || '';
    $('lightbox-prev-btn').classList.toggle('hidden', images.length <= 1);
    $('lightbox-next-btn').classList.toggle('hidden', images.length <= 1);

    const thumbs = $('lightbox-thumbs');
    if (images.length <= 1) {
      thumbs.innerHTML = '';
      return;
    }
    thumbs.innerHTML = images
      .map(
        (uri, idx) => `
          <button type="button" class="lightbox-thumb ${idx === index ? 'active' : ''}" data-lightbox-idx="${idx}">
            <img src="${escapeHtml(uri)}" alt="Thumb ${idx + 1}" />
          </button>
        `
      )
      .join('');
  }

  // ---------- EVENT BINDINGS ----------
  let searchDebounce = null;
  let konsultasiDebounce = null;

  function bindEvents() {
    // Login form
    $('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      showAlert('login-error', '');
      const email = $('login-email').value.trim();
      const password = $('login-password').value;

      if (!email || !password) {
        showAlert('login-error', 'Email dan password wajib diisi.');
        return;
      }

      const btn = $('login-submit-btn');
      btn.disabled = true;
      btn.textContent = 'Memverifikasi...';

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.token) {
          throw new Error(data.message || 'Email atau password salah.');
        }
        if (data.user?.role !== 'admin') {
          throw new Error('Akses ditolak. Portal ini khusus untuk akun ber-role Admin.');
        }
        saveSession(data.token, data.user);
        showApp();
        showToast(`Selamat datang, ${data.user.nama_lengkap}!`, 'success');
        await refreshAllData();
      } catch (err) {
        showAlert('login-error', err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Masuk Dashboard';
      }
    });

    $('toggle-password-btn').addEventListener('click', () => {
      const input = $('login-password');
      const isPass = input.type === 'password';
      input.type = isPass ? 'text' : 'password';
      $('toggle-password-btn').textContent = isPass ? 'Sembunyi' : 'Lihat';
    });

    $('logout-btn').addEventListener('click', () => {
      clearSession();
      $('login-password').value = '';
      showLogin();
      showToast('Anda telah keluar dari portal admin.', 'info');
    });
    $('change-admin-password-btn').addEventListener('click', () => {
      $('admin-password-form').reset();
      showAlert('admin-password-error', '');
      $('admin-password-modal').classList.remove('hidden');
    });
    $('admin-password-form').addEventListener('submit', handleAdminPasswordSubmit);

    // Sidebar & navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.jumpTab));
    });
    $('sidebar-open-btn').addEventListener('click', () => {
      $('sidebar').classList.add('open');
      $('sidebar-backdrop').classList.remove('hidden');
    });
    const closeSidebar = () => {
      $('sidebar').classList.remove('open');
      $('sidebar-backdrop').classList.add('hidden');
    };
    $('sidebar-close-btn').addEventListener('click', closeSidebar);
    $('sidebar-backdrop').addEventListener('click', closeSidebar);

    // Topbar actions
    $('global-refresh-btn').addEventListener('click', async () => {
      await refreshAllData();
      showToast('Data berhasil diperbarui.', 'info');
    });
    $('topbar-add-product-btn').addEventListener('click', () => {
      switchTab('products');
      openProductModal(null);
    });
    $('products-add-btn').addEventListener('click', () => openProductModal(null));
    $('service-history-add-btn').addEventListener('click', () => openServiceHistoryModal());
    $('service-history-form').addEventListener('submit', handleServiceHistorySubmit);

    $('article-add-btn').addEventListener('click', () => openArticleModal(null));
    $('article-form').addEventListener('submit', handleArticleSubmit);
    $('article-content').addEventListener('input', saveArticleEditorSelection);
    $('article-content').addEventListener('keyup', saveArticleEditorSelection);
    $('article-content').addEventListener('mouseup', saveArticleEditorSelection);
    $('article-content').addEventListener('paste', (event) => {
      event.preventDefault();
      const text = event.clipboardData?.getData('text/plain') || '';
      document.execCommand('insertText', false, text);
      saveArticleEditorSelection();
    });
    document.querySelectorAll('[data-article-command]').forEach((button) => {
      button.addEventListener('mousedown', (event) => {
        event.preventDefault();
        saveArticleEditorSelection();
      });
      button.addEventListener('click', () => {
        restoreArticleEditorSelection();
        document.execCommand(
          button.dataset.articleCommand,
          false,
          button.dataset.articleValue || null
        );
        $('article-content').focus();
        saveArticleEditorSelection();
      });
    });
    const articleImagePicker = document.querySelector('[data-article-image-picker]');
    articleImagePicker.addEventListener('mousedown', (event) => {
      event.preventDefault();
      saveArticleEditorSelection();
    });
    articleImagePicker.addEventListener('click', () => $('article-inline-image').click());
    $('article-inline-image').addEventListener('change', (event) => {
      const [file] = event.target.files || [];
      insertArticleInlineImage(file);
      event.target.value = '';
    });
    $('article-image').addEventListener('change', (e) => {
      addArticleFiles(e.target.files);
      e.target.value = '';
    });
    $('article-search').addEventListener('input', (e) => {
      state.articleFilters.search = e.target.value;
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => loadArticles().catch(() => {}), 260);
    });
    $('bank-account-add-btn').addEventListener('click', () => openBankAccountModal());
    $('bank-account-form').addEventListener('submit', handleBankAccountSubmit);
    $('bank-accounts-table-wrap').addEventListener('click', (event) => {
      const editButton = event.target.closest('[data-edit-bank-account]');
      if (editButton) {
        const account = state.bankAccounts.find((item) => Number(item.id) === Number(editButton.dataset.editBankAccount));
        if (account) openBankAccountModal(account);
        return;
      }
      const deleteButton = event.target.closest('[data-delete-bank-account]');
      if (deleteButton) confirmDeleteBankAccount(Number(deleteButton.dataset.deleteBankAccount));
    });

    $('regulation-add-btn').addEventListener('click', () => openRegulationModal());
    $('regulation-form').addEventListener('submit', handleRegulationSubmit);
    $('regulations-table-wrap').addEventListener('click', (event) => {
      const editButton = event.target.closest('[data-edit-regulation]');
      if (editButton) {
        const regulation = state.regulations.find((item) => item.jenis === editButton.dataset.editRegulation);
        if (regulation) openRegulationModal(regulation);
        return;
      }
      const addButton = event.target.closest('[data-add-regulation]');
      if (addButton) {
        openRegulationModal(null, addButton.dataset.addRegulation);
        return;
      }
      const deleteButton = event.target.closest('[data-delete-regulation]');
      if (deleteButton) confirmDeleteRegulation(deleteButton.dataset.deleteRegulation);
    });
    $('regulation-content').addEventListener('input', saveRegulationEditorSelection);
    $('regulation-content').addEventListener('keyup', saveRegulationEditorSelection);
    $('regulation-content').addEventListener('mouseup', saveRegulationEditorSelection);
    $('regulation-content').addEventListener('paste', (event) => {
      event.preventDefault();
      const text = event.clipboardData?.getData('text/plain') || '';
      document.execCommand('insertText', false, text);
      saveRegulationEditorSelection();
    });
    document.querySelectorAll('[data-regulation-command]').forEach((button) => {
      button.addEventListener('mousedown', (event) => {
        event.preventDefault();
        saveRegulationEditorSelection();
      });
      button.addEventListener('click', () => {
        restoreRegulationEditorSelection();
        document.execCommand(
          button.dataset.regulationCommand,
          false,
          button.dataset.regulationValue || null
        );
        $('regulation-content').focus();
        saveRegulationEditorSelection();
      });
    });

    $('promo-add-btn').addEventListener('click', () => openPromoModal(null));
    $('promo-form').addEventListener('submit', handlePromoSubmit);
    $('category-add-btn').addEventListener('click', () => openCategoryModal(null));
    $('category-form').addEventListener('submit', handleCategorySubmit);
    $('member-add-btn').addEventListener('click', () => openMemberModal(null));
    $('member-form').addEventListener('submit', handleMemberSubmit);
    $('admin-add-btn').addEventListener('click', () => openAdminModal());
    $('admin-form').addEventListener('submit', handleAdminSubmit);
    $('store-profile-form').addEventListener('submit', handleStoreProfileSubmit);
    $('store-profile-photo-input').addEventListener('change', (event) => {
      addStoreProfilePhotos(event.target.files);
      event.target.value = '';
    });
    $('store-profile-photos').addEventListener('change', (event) => {
      const radio = event.target.closest('[data-store-primary]');
      if (!radio) return;
      const selectedIndex = Number(radio.dataset.storePrimary);
      state.storeProfilePhotos.forEach((photo, index) => {
        photo.isPrimary = index === selectedIndex;
      });
      renderStoreProfilePhotos();
    });
    $('store-profile-photos').addEventListener('click', (event) => {
      const removeButton = event.target.closest('[data-remove-store-photo]');
      if (!removeButton) return;
      const index = Number(removeButton.dataset.removeStorePhoto);
      const [removed] = state.storeProfilePhotos.splice(index, 1);
      if (removed?.kind === 'new' && removed.preview) URL.revokeObjectURL(removed.preview);
      if (state.storeProfilePhotos.length && !state.storeProfilePhotos.some((photo) => photo.isPrimary)) {
        state.storeProfilePhotos[0].isPrimary = true;
      }
      renderStoreProfilePhotos();
    });
    $('store-profile-add-certification').addEventListener('click', () => {
      if (state.storeProfileCertifications.length >= 30) {
        showToast('Maksimal 30 sertifikasi.', 'error');
        return;
      }
      state.storeProfileCertifications.push({ nama: '', deskripsi: '' });
      renderStoreProfileCertifications();
    });
    $('store-profile-certifications').addEventListener('input', (event) => {
      const field = event.target.dataset.certificationField;
      const row = event.target.closest('[data-store-certification]');
      if (!field || !row) return;
      const certification = state.storeProfileCertifications[Number(row.dataset.storeCertification)];
      if (certification) certification[field] = event.target.value;
    });
    $('store-profile-certifications').addEventListener('click', (event) => {
      const removeButton = event.target.closest('[data-remove-store-certification]');
      if (!removeButton) return;
      state.storeProfileCertifications.splice(Number(removeButton.dataset.removeStoreCertification), 1);
      renderStoreProfileCertifications();
    });

    // Product filters
    $('product-search').addEventListener('input', (e) => {
      state.productFilters.search = e.target.value;
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => loadProducts().catch(() => {}), 260);
    });
    $('product-category-filter').addEventListener('change', (e) => {
      state.productFilters.kategori = e.target.value;
      loadProducts().catch((err) => showToast(err.message, 'error'));
    });
    $('product-sort').addEventListener('change', (e) => {
      state.productFilters.sort = e.target.value;
      loadProducts().catch((err) => showToast(err.message, 'error'));
    });

    // Product form & dropzone
    $('product-form').addEventListener('submit', handleProductSubmit);
    $('prod-harga').addEventListener('input', updatePricePreview);

    const dropzone = $('dropzone');
    const photoInput = $('product-photo-input');
    dropzone.addEventListener('click', () => photoInput.click());
    dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        photoInput.click();
      }
    });
    photoInput.addEventListener('change', (e) => {
      addSelectedFiles(e.target.files);
      photoInput.value = '';
    });
    ['dragenter', 'dragover'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
      });
    });
    dropzone.addEventListener('drop', (e) => {
      addSelectedFiles(e.dataTransfer?.files);
    });

    $('clear-photos-btn').addEventListener('click', () => {
      for (const item of state.modalPhotos) {
        if (item.kind === 'new' && item.preview) state.removedObjectUrls.push(item.preview);
      }
      state.modalPhotos = [];
      renderModalPhotos();
    });

    // Konsultasi filters
    $('konsultasi-search').addEventListener('input', (e) => {
      state.konsultasiFilters.search = e.target.value;
      clearTimeout(konsultasiDebounce);
      konsultasiDebounce = setTimeout(() => loadKonsultasiPosts().catch(() => {}), 260);
    });
    $('konsultasi-status-chips').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-kstatus]');
      if (!chip) return;
      state.konsultasiFilters.status = chip.dataset.kstatus;
      document.querySelectorAll('#konsultasi-status-chips .chip').forEach((c) => {
        c.classList.toggle('active', c.dataset.kstatus === state.konsultasiFilters.status);
      });
      loadKonsultasiPosts().catch((err) => showToast(err.message, 'error'));
    });

    // Close modals
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          if (overlay.id === 'confirm-modal') closeConfirm();
          else closeModal(overlay.id);
        }
      });
    });

    // Confirm dialog
    $('confirm-cancel-btn').addEventListener('click', closeConfirm);
    $('confirm-cancel-x').addEventListener('click', closeConfirm);
    $('confirm-ok-btn').addEventListener('click', async () => {
      const fn = state.confirmCallback;
      closeConfirm();
      if (typeof fn === 'function') await fn();
    });

    // Lightbox controls
    $('lightbox-close-btn').addEventListener('click', closeLightbox);
    $('lightbox').addEventListener('click', (e) => {
      if (e.target === $('lightbox')) closeLightbox();
    });
    $('lightbox-prev-btn').addEventListener('click', () => {
      const len = state.lightbox.images.length;
      if (len <= 1) return;
      state.lightbox.index = (state.lightbox.index - 1 + len) % len;
      renderLightbox();
    });
    $('lightbox-next-btn').addEventListener('click', () => {
      const len = state.lightbox.images.length;
      if (len <= 1) return;
      state.lightbox.index = (state.lightbox.index + 1) % len;
      renderLightbox();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (!$('lightbox').classList.contains('hidden')) {
        if (e.key === 'Escape') closeLightbox();
        else if (e.key === 'ArrowLeft') $('lightbox-prev-btn').click();
        else if (e.key === 'ArrowRight') $('lightbox-next-btn').click();
        return;
      }
      if (e.key === 'Escape') {
        if (!$('confirm-modal').classList.contains('hidden')) closeConfirm();
        else if (!$('product-modal').classList.contains('hidden')) closeModal('product-modal');
        else if (!$('order-modal').classList.contains('hidden')) closeModal('order-modal');
        else if (!$('service-history-modal').classList.contains('hidden')) closeModal('service-history-modal');
        else if (!$('member-modal').classList.contains('hidden')) closeModal('member-modal');
        else if (!$('admin-modal').classList.contains('hidden')) closeModal('admin-modal');
        else if (!$('admin-password-modal').classList.contains('hidden')) closeModal('admin-password-modal');
      }
    });

    // Global delegated clicks
    document.addEventListener('click', (e) => {
      const editAdminBtn = e.target.closest('[data-edit-admin]');
      if (editAdminBtn) {
        const admin = state.admins.find((item) => item.id === Number(editAdminBtn.dataset.editAdmin));
        if (admin) openAdminModal(admin);
        return;
      }

      const servicePdfBtn = e.target.closest('[data-download-service-pdf]');
      if (servicePdfBtn) {
        downloadServicePdf(servicePdfBtn.dataset.downloadServicePdf, servicePdfBtn.dataset.downloadFilename);
        return;
      }

      const editServiceHistoryBtn = e.target.closest('[data-edit-service-history]');
      if (editServiceHistoryBtn) {
        const record = state.serviceHistories.find((item) => item.id === Number(editServiceHistoryBtn.dataset.editServiceHistory));
        if (record) openServiceHistoryModal(record);
        return;
      }

      const deleteServiceHistoryBtn = e.target.closest('[data-delete-service-history]');
      if (deleteServiceHistoryBtn) {
        confirmDeleteServiceHistory(Number(deleteServiceHistoryBtn.dataset.deleteServiceHistory));
        return;
      }

      const previewProdBtn = e.target.closest('[data-preview-product]');
      if (previewProdBtn) {
        const id = Number(previewProdBtn.dataset.previewProduct);
        const prod = state.products.find((p) => p.id === id);
        const photos = getProductPhotos(prod);
        if (photos.length > 0) openLightbox(photos, 0, prod.nama_produk);
        return;
      }

      const editProdBtn = e.target.closest('[data-edit-product]');
      if (editProdBtn) {
        const id = Number(editProdBtn.dataset.editProduct);
        const prod =
          state.products.find((p) => p.id === id) ||
          state.allProductsForStats.find((p) => p.id === id);
        if (prod) openProductModal(prod);
        return;
      }

      const delProdBtn = e.target.closest('[data-delete-product]');
      if (delProdBtn) {
        confirmDeleteProduct(Number(delProdBtn.dataset.deleteProduct));
        return;
      }

      const modalPreview = e.target.closest('[data-modal-preview]');
      if (modalPreview) {
        const idx = Number(modalPreview.dataset.modalPreview);
        const urls = state.modalPhotos.map((p) => p.preview);
        openLightbox(urls, idx, $('prod-nama').value.trim() || 'Pratinjau Foto Produk');
        return;
      }

      const removePhotoBtn = e.target.closest('[data-remove-photo]');
      if (removePhotoBtn) {
        const idx = Number(removePhotoBtn.dataset.removePhoto);
        const [removed] = state.modalPhotos.splice(idx, 1);
        if (removed?.kind === 'new' && removed.preview) {
          state.removedObjectUrls.push(removed.preview);
        }
        renderModalPhotos();
        return;
      }

      const movePhotoBtn = e.target.closest('[data-move-photo]');
      if (movePhotoBtn) {
        const idx = Number(movePhotoBtn.dataset.movePhoto);
        const dir = Number(movePhotoBtn.dataset.dir);
        const target = idx + dir;
        if (target >= 0 && target < state.modalPhotos.length) {
          const temp = state.modalPhotos[idx];
          state.modalPhotos[idx] = state.modalPhotos[target];
          state.modalPhotos[target] = temp;
          renderModalPhotos();
        }
        return;
      }

      const primaryPhotoBtn = e.target.closest('[data-primary-photo]');
      if (primaryPhotoBtn) {
        const idx = Number(primaryPhotoBtn.dataset.primaryPhoto);
        if (idx > 0 && idx < state.modalPhotos.length) {
          const [selected] = state.modalPhotos.splice(idx, 1);
          state.modalPhotos.unshift(selected);
          renderModalPhotos();
        }
        return;
      }

      const orderStatusChip = e.target.closest('[data-order-status]');
      if (orderStatusChip) {
        state.orderStatusFilter = orderStatusChip.dataset.orderStatus;
        renderOrderStatusTabs();
        renderOrdersTable();
        return;
      }

      const viewOrderBtn = e.target.closest('[data-view-order]');
      if (viewOrderBtn) {
        openOrderModal(Number(viewOrderBtn.dataset.viewOrder));
        return;
      }

      const previewBuktiBtn = e.target.closest('[data-preview-bukti]');
      if (previewBuktiBtn) {
        const id = Number(previewBuktiBtn.dataset.previewBukti);
        const order = state.orders.find((o) => o.id === id);
        const url = safeUrl(order?.bukti_transfer_url);
        if (url) openLightbox([url], 0, `Bukti Transfer ${formatOrderCode(id)}`);
        return;
      }

      const setStatusBtn = e.target.closest('[data-set-order-status]');
      if (setStatusBtn) {
        const orderId = Number(setStatusBtn.dataset.orderId);
        const status = setStatusBtn.dataset.setOrderStatus;
        updateOrderStatus(orderId, status);
        return;
      }

      const openKonsBtn = e.target.closest('[data-open-konsultasi]');
      if (openKonsBtn) {
        loadKonsultasiDetail(Number(openKonsBtn.dataset.openKonsultasi));
        return;
      }

      const editArticleBtn = e.target.closest('[data-edit-article]');
      if (editArticleBtn) {
        const article = state.articles.find((item) => item.id === Number(editArticleBtn.dataset.editArticle));
        if (article) openArticleModal(article);
        return;
      }

      const deleteArticleBtn = e.target.closest('[data-delete-article]');
      if (deleteArticleBtn) {
        confirmDeleteArticle(Number(deleteArticleBtn.dataset.deleteArticle));
        return;
      }

      const removeArticlePhotoBtn = e.target.closest('[data-remove-article-photo]');
      if (removeArticlePhotoBtn) {
        const index = Number(removeArticlePhotoBtn.dataset.removeArticlePhoto);
        const [removed] = state.articlePhotos.splice(index, 1);
        if (removed?.kind === 'new' && removed.preview) URL.revokeObjectURL(removed.preview);
        renderArticlePhotos();
        return;
      }

      const editPromoBtn = e.target.closest('[data-edit-promo]');
      if (editPromoBtn) {
        const promo = state.promos.find((item) => item.id === Number(editPromoBtn.dataset.editPromo));
        if (promo) openPromoModal(promo);
        return;
      }

      const deletePromoBtn = e.target.closest('[data-delete-promo]');
      if (deletePromoBtn) {
        confirmDeletePromo(Number(deletePromoBtn.dataset.deletePromo));
        return;
      }

      const editCategoryBtn = e.target.closest('[data-edit-category]');
      if (editCategoryBtn) {
        const category = state.categories.find((item) => item.id === Number(editCategoryBtn.dataset.editCategory));
        if (category) openCategoryModal(category);
        return;
      }

      const deleteCategoryBtn = e.target.closest('[data-delete-category]');
      if (deleteCategoryBtn) {
        confirmDeleteCategory(Number(deleteCategoryBtn.dataset.deleteCategory));
        return;
      }

      const editMemberBtn = e.target.closest('[data-edit-member]');
      if (editMemberBtn) {
        const member = state.members.find((item) => item.id === Number(editMemberBtn.dataset.editMember));
        if (member) openMemberModal(member);
        return;
      }

      const deleteMemberBtn = e.target.closest('[data-delete-member]');
      if (deleteMemberBtn) {
        confirmDeleteMember(Number(deleteMemberBtn.dataset.deleteMember));
        return;
      }

      const lbThumb = e.target.closest('[data-lightbox-idx]');
      if (lbThumb) {
        state.lightbox.index = Number(lbThumb.dataset.lightboxIdx);
        renderLightbox();
      }
    });
  }

  bindEvents();
  bootstrap();
})();
