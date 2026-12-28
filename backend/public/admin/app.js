(() => {
  'use strict';

  const TOKEN_KEY = 'skomlaptop_admin_token';
  const MAX_PHOTOS = 10;
  const MAX_FILE_SIZE = 5 * 1024 * 1024;
  const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
  const DEFAULT_CATEGORIES = ['Gaming', 'Ultrabook', 'Office', 'Workstation', 'Aksesoris', 'Sparepart'];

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
    konsultasi: {
      title: 'Forum Konsultasi',
      subtitle: 'Balas pertanyaan pelanggan dan kelola status diskusi',
    },
    artikel: {
      title: 'Manajemen Artikel',
      subtitle: 'Tambah, edit, publikasikan, dan hapus artikel member',
    },
    promo: {
      title: 'Manajemen Promo',
      subtitle: 'Kelola promo aktif, diskon, periode, dan gambar',
    },
  };

  const state = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    user: null,
    activeTab: 'dashboard',

    products: [],
    allProductsForStats: [],
    categories: [...DEFAULT_CATEGORIES],
    productFilters: { search: '', kategori: 'Semua', sort: 'terbaru' },

    orders: [],
    orderStatusFilter: 'semua',

    konsultasiPosts: [],
    konsultasiFilters: { search: '', status: 'semua' },
    activeKonsultasiId: null,
    activeKonsultasiDetail: null,
    articles: [],
    articleFilters: { search: '' },
    editingArticleId: null,
    articlePhotos: [],
    promos: [],
    editingPromoId: null,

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
    state.categories = Array.from(new Set([...DEFAULT_CATEGORIES, ...serverCats]));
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

  async function loadPromos() {
    const res = await apiRequest('/promos/admin/all');
    state.promos = res.data || [];
    renderPromosTable();
  }

  async function refreshAllData() {
    try {
      await Promise.all([
        loadAllProductsStats(),
        loadProducts(),
        loadOrders(),
        loadKonsultasiPosts(),
        loadArticles(),
        loadPromos(),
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
    filterEl.innerHTML = ['Semua', ...state.categories]
      .map(
        (cat) =>
          `<option value="${escapeHtml(cat)}" ${cat === currentFilter ? 'selected' : ''}>${
            cat === 'Semua' ? 'Semua Kategori' : escapeHtml(cat)
          }</option>`
      )
      .join('');

    $('kategori-presets').innerHTML = state.categories
      .map((cat) => `<option value="${escapeHtml(cat)}"></option>`)
      .join('');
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
      $('prod-kategori').value = product.kategori || DEFAULT_CATEGORIES[0];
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
      $('prod-kategori').value = DEFAULT_CATEGORIES[0];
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
      for (const item of state.articlePhotos) {
        if (item.kind === 'new' && item.preview) URL.revokeObjectURL(item.preview);
      }
      state.articlePhotos = [];
      state.editingArticleId = null;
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
    const attachUrl = safeUrl(post.foto_url);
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
            ? `<img src="${escapeHtml(attachUrl)}" alt="Lampiran konsultasi" class="forum-attachment" id="konsultasi-attach-img" />`
            : ''
        }

        <div class="comments-section">
          <h4>Balasan Diskusi (${komentar.length})</h4>
          ${
            komentar.length === 0
              ? '<p class="muted-text">Belum ada balasan. Kirim jawaban pertama sebagai Admin.</p>'
              : komentar
                  .map(
                    (k) => `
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
                        <p class="comment-text">${escapeHtml(k.isi_komentar)}</p>
                      </div>
                    `
                  )
                  .join('')
          }
        </div>
      </div>

      <form id="reply-form" class="reply-form">
        <textarea id="reply-input" placeholder="Tulis balasan sebagai Admin SkomLaptop..." required></textarea>
        <button type="submit" id="reply-submit-btn" class="btn btn-primary">Kirim</button>
      </form>
    `;

    const attachImg = $('konsultasi-attach-img');
    if (attachImg && attachUrl) {
      attachImg.addEventListener('click', () => openLightbox([attachUrl], 0, post.judul));
    }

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
      if (!text) return;
      const btn = $('reply-submit-btn');
      btn.disabled = true;
      btn.textContent = 'Mengirim...';
      try {
        await apiRequest(`/konsultasi/${post.id}/komentar`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isi_komentar: text }),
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
    $('article-modal-title').textContent = article ? 'Edit Artikel' : 'Tambah Artikel';
    $('article-save-btn').textContent = article ? 'Simpan Perubahan' : 'Simpan Artikel';
    $('article-title').value = article?.judul || '';
    $('article-summary').value = article?.ringkasan || '';
    $('article-content').value = article?.isi || '';
    $('article-status').value = article?.status || 'published';
    $('article-image').value = '';
    state.articlePhotos = (article?.fotos || (article?.gambar_url ? [article.gambar_url] : [])).map((url) => ({
      kind: 'existing',
      url,
      preview: url,
    }));
    renderArticlePhotos();
    showAlert('article-form-error', '');
    $('article-modal').classList.remove('hidden');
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
    const judul = $('article-title').value.trim();
    const isi = $('article-content').value.trim();
    if (!judul || !isi) {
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
              <td><div class="product-cell-name">${escapeHtml(item.nama)}</div><div class="product-cell-desc">${escapeHtml(item.deskripsi || '')}</div></td>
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

    $('article-add-btn').addEventListener('click', () => openArticleModal(null));
    $('article-form').addEventListener('submit', handleArticleSubmit);
    $('article-image').addEventListener('change', (e) => {
      addArticleFiles(e.target.files);
      e.target.value = '';
    });
    $('article-search').addEventListener('input', (e) => {
      state.articleFilters.search = e.target.value;
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => loadArticles().catch(() => {}), 260);
    });
    $('promo-add-btn').addEventListener('click', () => openPromoModal(null));
    $('promo-form').addEventListener('submit', handlePromoSubmit);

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
      }
    });

    // Global delegated clicks
    document.addEventListener('click', (e) => {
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
