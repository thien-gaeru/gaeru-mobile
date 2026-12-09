/**
 * GAERU Mobile App - Core Controller & SPA Engine
 * Quản lý Giao diện, Danh mục sản phẩm, Giỏ hàng, Đặt hàng và Tra cứu Bảo hành Care+
 * Đã tối ưu hoá 100% tương thích màn hình di động, cử chỉ vuốt và bàn phím ảo.
 */

// Trạng thái toàn cục của ứng dụng
const AppState = {
  currentTab: 'tab-home',
  products: [],
  cart: [],
  provinces: [],
  activeCategory: 'all',
  searchQuery: '',
  isOnline: navigator.onLine,
  selectedProduct: null,
  selectedVariant: null,
  user: {
    name: 'Khách hàng GAERU',
    phone: '',
    email: '',
    province: '',
    ward: '',
    address: ''
  },
  orders: [],
  devices: [],
  isLiveAuthenticated: false,
  liveCustomer: null
};

if (typeof window !== 'undefined') {
  window.AppState = AppState;
}

// Định dạng tiền tệ chuẩn Việt Nam (VND)
function formatVnd(amount) {
  const num = Number(amount) || 0;
  return num.toLocaleString('vi-VN') + ' ₫';
}

// Trình quản lý bộ nhớ an toàn (SafeStorage chống lỗi SecurityError trong sandbox webview)
const SafeStorage = {
  getItem(key) {
    try {
      return (typeof window !== 'undefined' && window.localStorage) ? window.localStorage.getItem(key) : null;
    } catch (e) {
      return null;
    }
  },
  setItem(key, value) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) window.localStorage.setItem(key, value);
    } catch (e) {}
  },
  removeItem(key) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) window.localStorage.removeItem(key);
    } catch (e) {}
  }
};

// Định nghĩa tài nguyên hình ảnh cutout chuẩn hoá cho 5 sản phẩm của GAERU (Đồng bộ từ web gaeru.com)
const CANONICAL_PRODUCT_ASSETS = {
  'gaeru-m3': 'assets/products/m3-home-cutout.webp',
  'gaeru-k9': 'assets/products/k9.webp',
  'gaeru-p01': 'assets/products/p01.webp',
  'gaeru-p185': 'assets/products/p185-cutout-1cc9dfde9fa3.webp',
  'gaeru-g1-ultra': 'assets/products/g1-ultra-clean.webp'
};

const SECONDARY_FALLBACKS = {
  'gaeru-m3': 'assets/products/m3.webp',
  'gaeru-k9': 'assets/products/k9.webp',
  'gaeru-p01': 'assets/products/p01.webp',
  'gaeru-p185': 'assets/products/p185-cutout-1cc9dfde9fa3.webp',
  'gaeru-g1-ultra': 'assets/products/g1-ultra-874bf1d3db77.webp'
};

// Trình xử lý hình ảnh sản phẩm: Luôn nạp ảnh sản phẩm cutout thật, KHÔNG BAO GIỜ fallback về logo chữ GAERU
function handleProductCardImgError(imgEl, slug) {
  if (!imgEl) return;
  imgEl.onerror = null;
  const canonicalPath = CANONICAL_PRODUCT_ASSETS[slug];
  const secondaryPath = SECONDARY_FALLBACKS[slug];
  const currentSrc = imgEl.getAttribute('src') || '';

  // Ưu tiên nạp từ bundled images (Base64) nếu có trong môi trường standalone simulator
  if (typeof window !== 'undefined' && window.__BUNDLED_IMAGE_ASSETS__) {
    if (canonicalPath && window.__BUNDLED_IMAGE_ASSETS__[canonicalPath] && currentSrc !== window.__BUNDLED_IMAGE_ASSETS__[canonicalPath]) {
      imgEl.src = window.__BUNDLED_IMAGE_ASSETS__[canonicalPath];
      return;
    }
    if (secondaryPath && window.__BUNDLED_IMAGE_ASSETS__[secondaryPath] && currentSrc !== window.__BUNDLED_IMAGE_ASSETS__[secondaryPath]) {
      imgEl.src = window.__BUNDLED_IMAGE_ASSETS__[secondaryPath];
      return;
    }
  }

  if (canonicalPath && !currentSrc.endsWith(canonicalPath)) {
    imgEl.src = canonicalPath;
  } else if (secondaryPath && !currentSrc.endsWith(secondaryPath)) {
    imgEl.src = secondaryPath;
  }
}

// Trình xử lý hình ảnh dự phòng không lỗi (Fallback Image Handler)
function handleImageError(imgEl, title = 'GAERU') {
  if (!imgEl) return;
  imgEl.onerror = null;
  if (window.__BUNDLED_IMAGE_ASSETS__ && window.__BUNDLED_IMAGE_ASSETS__['assets/brand/gaeru-logo.png']) {
    imgEl.src = window.__BUNDLED_IMAGE_ASSETS__['assets/brand/gaeru-logo.png'];
    return;
  }
  imgEl.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200"><rect width="200" height="200" rx="20" fill="%231e293b"/><circle cx="100" cy="85" r="40" fill="%230284c7" opacity="0.2"/><path d="M100 65v40M80 85h40" stroke="%2338bdf8" stroke-width="4" stroke-linecap="round"/><text x="100" y="150" text-anchor="middle" fill="%2394a3b8" font-family="sans-serif" font-size="12" font-weight="600">' + encodeURIComponent(title) + '</text></svg>';
}

// 1. Khởi động ứng dụng an toàn cho cả trường hợp DOMContentLoaded đã kích hoạt
function startApp() {
  try {
    initThemeDetection();
    initNetworkMonitor();
    initNavigation();
    initSearch();
    initHeroCarousel();
    initSheetDragToDismiss();
    initKeyboardAdaptation();
    initPullToRefresh();
    renderSkeletons();
    checkLiveCustomerSession();
    loadProducts();
    loadGuides();
    loadProvinces();
    loadCartFromStorage();
    initAccount();
    initCareLookup();
    initCapacitor();
    initRealtimeSync();
  } catch (err) {
    console.error('[GAERU Mobile] Lỗi khởi động ứng dụng:', err);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startApp);
} else {
  startApp();
}

// ==================== TRẠNG THÁI MẠNG (ONLINE / OFFLINE) ====================
function initNetworkMonitor() {
  const pill = document.getElementById('network-pill');
  const dotText = pill ? pill.querySelector('.network-text') : null;

  function updateStatus(online) {
    AppState.isOnline = online;
    if (pill) {
      if (online) {
        pill.className = 'network-pill online';
        if (dotText) dotText.textContent = 'Trực tuyến';
      } else {
        pill.className = 'network-pill offline';
        if (dotText) dotText.textContent = 'Ngoại tuyến';
      }
    }
  }

  window.addEventListener('online', () => {
    updateStatus(true);
    showToast('🟢 Đã kết nối Internet');
  });

  window.addEventListener('offline', () => {
    updateStatus(false);
    showToast('🟠 Bạn đang dùng chế độ ngoại tuyến (dữ liệu đã lưu)');
  });

  updateStatus(navigator.onLine);
}

// ==================== ĐIỀU HƯỚNG TABS ====================
function initNavigation() {
  const navItems = document.querySelectorAll('.bottom-nav .nav-item[data-tab]');
  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const targetTab = item.getAttribute('data-tab');
      switchTab(targetTab);
    });
  });

  // Nút brand header về trang chủ
  const brandHome = document.getElementById('btn-brand-home');
  if (brandHome) {
    brandHome.addEventListener('click', () => switchTab('tab-home'));
  }

  // Nút giỏ hàng trên header
  const headerCart = document.getElementById('btn-header-cart');
  if (headerCart) {
    headerCart.addEventListener('click', () => switchTab('tab-cart'));
  }

  // Category chips
  const chips = document.querySelectorAll('.category-chips .chip[data-category]');
  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      chips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      AppState.activeCategory = chip.getAttribute('data-category');
      renderProductGrids();
      if (navigator.vibrate) navigator.vibrate(10);
    });
  });

  // Lọc sắp xếp
  const sortSelect = document.getElementById('filter-sort');
  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      renderProductGrids();
    });
  }

  // Nút tải lại web nhúng
  const btnReloadWeb = document.getElementById('btn-reload-web');
  const webFrame = document.getElementById('gaeru-web-frame');
  if (btnReloadWeb && webFrame) {
    btnReloadWeb.addEventListener('click', () => {
      webFrame.src = 'https://gaeru.com';
      showToast('🔄 Đang làm mới trang web gaeru.com');
    });
  }
}

function switchTab(tabId) {
  AppState.currentTab = tabId;

  // Rung phản hồi nhẹ
  if (navigator.vibrate) navigator.vibrate(15);

  // Cập nhật giao diện tab
  document.querySelectorAll('.tab-pane').forEach(pane => {
    pane.classList.toggle('active', pane.id === tabId);
  });

  // Cập nhật trạng thái bottom nav
  document.querySelectorAll('.bottom-nav .nav-item').forEach(item => {
    item.classList.toggle('active', item.getAttribute('data-tab') === tabId);
  });

  // Cuộn lên đầu trang
  const main = document.querySelector('.app-main');
  if (main) main.scrollTo({ top: 0, behavior: 'smooth' });

  // Nếu chuyển sang tab web mà iframe chưa có src
  if (tabId === 'tab-web') {
    const webFrame = document.getElementById('gaeru-web-frame');
    if (webFrame && (!webFrame.src || webFrame.src === 'about:blank')) {
      webFrame.src = window.location.origin ? `${window.location.origin}/proxy/` : 'https://gaeru.com';
    }
  }
}

// ==================== CHUẨN HOÁ & HIỂN THỊ SẢN PHẨM ====================
function normalizeProduct(raw) {
  if (!raw) return null;
  const slug = raw.slug || '';
  const canonicalImg = CANONICAL_PRODUCT_ASSETS[slug] || '';
  const secondaryImg = SECONDARY_FALLBACKS[slug] || '';

  // 1. Chuẩn hoá hình ảnh: Ưu tiên ảnh đóng gói Base64 hoặc tệp cutout chuẩn của sản phẩm
  let imageUrl = '';
  if (typeof window !== 'undefined' && window.__BUNDLED_IMAGE_ASSETS__) {
    if (canonicalImg && window.__BUNDLED_IMAGE_ASSETS__[canonicalImg]) {
      imageUrl = window.__BUNDLED_IMAGE_ASSETS__[canonicalImg];
    } else if (secondaryImg && window.__BUNDLED_IMAGE_ASSETS__[secondaryImg]) {
      imageUrl = window.__BUNDLED_IMAGE_ASSETS__[secondaryImg];
    } else if (raw.imageUrl && window.__BUNDLED_IMAGE_ASSETS__[raw.imageUrl]) {
      imageUrl = window.__BUNDLED_IMAGE_ASSETS__[raw.imageUrl];
    }
  }

  if (!imageUrl) {
    if (canonicalImg) {
      imageUrl = canonicalImg;
    } else if (raw.imageUrl && !raw.imageUrl.includes('/api/catalog-images/')) {
      imageUrl = raw.imageUrl.startsWith('/') ? raw.imageUrl.replace(/^\//, '') : raw.imageUrl;
    } else if (secondaryImg) {
      imageUrl = secondaryImg;
    } else {
      imageUrl = 'assets/brand/gaeru-logo.webp';
    }
  }

  // Gallery: Chuẩn hoá và chuyển sang Base64 nếu có trong bundled assets
  let gallery = [];
  if (Array.isArray(raw.gallery) && raw.gallery.length > 0) {
    gallery = raw.gallery.map(g => {
      const cleanPath = (typeof g === 'string') ? (g.startsWith('/') ? g.replace(/^\//, '') : g) : '';
      if (typeof window !== 'undefined' && window.__BUNDLED_IMAGE_ASSETS__ && window.__BUNDLED_IMAGE_ASSETS__[cleanPath]) {
        return window.__BUNDLED_IMAGE_ASSETS__[cleanPath];
      }
      return cleanPath;
    });
  } else {
    gallery = [imageUrl];
  }

  // 2. Chuẩn hoá các biến thể (variants)
  const variants = Array.isArray(raw.variants) ? raw.variants.map(v => ({
    id: v.id,
    sku: v.sku || '',
    name: v.name || 'Tiêu chuẩn',
    priceVnd: Number(v.priceVnd || v.price_vnd || 0),
    originalPriceVnd: Number(v.originalPriceVnd || v.original_price_vnd || v.priceVnd || 0),
    stockQuantity: typeof v.stockQuantity === 'number' ? v.stockQuantity : (v.stock_quantity ?? 100),
    active: v.active !== false,
    options: v.options || {},
    imageUrl: v.imageUrl ? (v.imageUrl.startsWith('/') ? v.imageUrl.replace(/^\//, '') : v.imageUrl) : imageUrl
  })) : [];

  // 3. Chuẩn hoá giá: nếu sản phẩm chưa có giá trực tiếp, lấy từ biến thể
  let priceVnd = Number(raw.priceVnd || 0);
  let originalPriceVnd = Number(raw.originalPriceVnd || 0);
  if (!priceVnd && variants.length > 0) {
    const prices = variants.map(v => v.priceVnd).filter(p => p > 0);
    if (prices.length > 0) {
      priceVnd = Math.min(...prices);
      const matched = variants.find(v => v.priceVnd === priceVnd);
      if (matched && matched.originalPriceVnd) originalPriceVnd = matched.originalPriceVnd;
    }
  }

  // 4. Chuẩn hoá thông số kỹ thuật (specs)
  let specs = (raw.specs && typeof raw.specs === 'object' && Object.keys(raw.specs).length > 0) ? raw.specs : {};
  if (Object.keys(specs).length === 0 && raw.description) {
    const lines = raw.description.split('\n').map(l => l.trim()).filter(Boolean);
    lines.forEach(line => {
      if (line.includes(':') && !line.includes('http')) {
        const parts = line.split(':');
        const k = parts[0].trim();
        const v = parts.slice(1).join(':').trim();
        if (k.length <= 30 && v.length <= 100) {
          specs[k] = v;
        }
      }
    });
  }

  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    category: raw.category || 'audio',
    tag: raw.tag || (raw.slug === 'gaeru-m3' ? 'BÁN CHẠY NHẤT' : (raw.slug === 'gaeru-g1-ultra' ? 'FLAGSHIP 2026' : (raw.slug === 'gaeru-p01' ? 'AI TRACKING 360°' : (raw.slug === 'gaeru-p185' ? 'TRIPOD 1.85M' : 'GIÁ TỐT NHẤT')))),
    rating: raw.rating || 4.9,
    reviews: raw.reviews || (raw.slug === 'gaeru-m3' ? 142 : (raw.slug === 'gaeru-g1-ultra' ? 128 : 88)),
    descriptor: raw.descriptor || '',
    description: raw.description || '',
    imageUrl,
    gallery,
    highlights: Array.isArray(raw.highlights) ? raw.highlights : [],
    boxContents: Array.isArray(raw.boxContents) ? raw.boxContents : [],
    priceVnd,
    originalPriceVnd,
    variants,
    specs,
    active: raw.active !== false,
    sortOrder: raw.sortOrder || 0
  };
}

async function loadProducts(forceLive = false) {
  // 1. Nạp tức thì (0ms) từ cache / bundled để giao diện sẵn sàng ngay lập tức không chớp trắng
  if (!AppState.products || AppState.products.length === 0 || forceLive) {
    let initialList = [];
    if (window.__BUNDLED_PRODUCTS__ && window.__BUNDLED_PRODUCTS__.length > 0) {
      initialList = window.__BUNDLED_PRODUCTS__;
    }
    if (!initialList.length) {
      try {
        const cached = SafeStorage.getItem('gaeru_cache_/api/products');
        if (cached) {
          const parsed = JSON.parse(cached);
          initialList = parsed.products || parsed || [];
        }
      } catch (e) {}
    }
    if (!initialList.length) {
      try {
        const res = await fetch('data/products.json');
        if (res.ok) {
          const json = await res.json();
          initialList = json.products || json || [];
        }
      } catch (e) {}
    }

    if (initialList.length > 0) {
      AppState.products = initialList.map(normalizeProduct).filter(Boolean);
      renderProductGrids();
      updateHeroBannerFromProducts();
    }
  }

  // 2. Luôn gọi ngầm API gaeru.com (Stale-While-Revalidate) để bảo đảm 100% dữ liệu đồng bộ với web
  if (window.GaeruAPI && window.GaeruAPI.getProducts && (navigator.onLine || forceLive)) {
    try {
      const liveList = await window.GaeruAPI.getProducts();
      if (Array.isArray(liveList) && liveList.length > 0) {
        AppState.products = liveList.map(normalizeProduct).filter(Boolean);
        try {
          SafeStorage.setItem('gaeru_cache_/api/products', JSON.stringify({ products: liveList, syncedAt: new Date().toISOString() }));
        } catch (e) {}

        renderProductGrids();
        updateHeroBannerFromProducts();
      }
    } catch (err) {
      console.warn('[Gaeru Sync] Không thể kết nối live API gaeru.com lúc này:', err.message);
    }
  }
}

// Cập nhật giá và mô tả Hero Banner theo dữ liệu sản phẩm thực tế từ gaeru.com
function updateHeroBannerFromProducts() {
  const cards = document.querySelectorAll('.hero-card');
  cards.forEach(card => {
    const slug = card.getAttribute('data-slug');
    if (!slug) return;
    const p = AppState.products.find(item => item.slug === slug);
    if (!p) return;

    const priceEl = card.querySelector('.hero-price');
    if (priceEl) {
      const oldPriceHtml = (p.originalPriceVnd && p.originalPriceVnd > p.priceVnd)
        ? ` <span class="old-price">${formatVnd(p.originalPriceVnd)}</span>`
        : '';
      priceEl.innerHTML = `${formatVnd(p.priceVnd)}${oldPriceHtml}`;
    }

    const descEl = card.querySelector('.hero-desc') || card.querySelector('p');
    if (descEl && p.descriptor) {
      descEl.textContent = p.descriptor;
    }

    const badgeEl = card.querySelector('.hero-badge');
    if (badgeEl && p.tag) {
      badgeEl.textContent = p.tag;
    }
  });
}

// ==================== CẨM NANG & HƯỚNG DẪN SÁNG TẠO ĐỒNG BỘ TỪ GAERU.COM ====================
AppState.guides = [];

async function loadGuides() {
  try {
    let guides = [];
    if (window.__BUNDLED_GUIDES__ && Array.isArray(window.__BUNDLED_GUIDES__) && window.__BUNDLED_GUIDES__.length > 0) {
      guides = window.__BUNDLED_GUIDES__;
    }

    if (!guides.length) {
      try {
        const res = await fetch('data/guides.json');
        if (res.ok) {
          const json = await res.json();
          guides = json.guides || [];
        }
      } catch (e) {}
    }

    if (!guides.length) {
      try {
        const nRes = await fetch('data/news.json');
        if (nRes.ok) {
          const nJson = await nRes.json();
          guides = nJson.posts || [];
        }
      } catch (e) {}
    }

    AppState.guides = guides;
    renderHomeGuides();
  } catch (err) {
    console.warn('Lỗi tải cẩm nang sáng tạo:', err);
  }
}

function renderHomeGuides() {
  const container = document.getElementById('home-guides-list');
  const countBadge = document.getElementById('guides-count-badge');
  if (!container) return;

  const list = AppState.guides || [];
  if (countBadge) {
    countBadge.textContent = list.length > 0 ? `${list.length} cẩm nang` : 'GAERU Creator';
  }

  if (list.length === 0) {
    container.innerHTML = `
      <div style="padding: 16px; text-align: center; color: var(--gaeru-text-muted); font-size: 13px;">
        Đang đồng bộ cẩm nang sáng tạo từ gaeru.com...
      </div>
    `;
    return;
  }

  // Hiển thị 4 cẩm nang nổi bật nhất trên Trang chủ
  const featured = list.slice(0, 4);
  container.innerHTML = featured.map(g => {
    const title = g.title || 'Cẩm nang sáng tạo GAERU';
    const excerpt = g.excerpt || (g.body ? g.body.slice(0, 110) + '...' : '');
    const tag = g.slug && g.slug.includes('tiktok') ? 'TikTok Marketing' : (g.slug && g.slug.includes('video') ? 'Video Marketing' : 'Kỹ thuật Mic');
    const dateText = g.publishedAt ? new Date(g.publishedAt).toLocaleDateString('vi-VN') : 'Mới cập nhật';
    const idSafe = encodeURIComponent(g.id || g.slug || '');

    return `
      <div class="guide-card" onclick="openGuideDetail('${idSafe}')">
        <div class="guide-card-top">
          <span class="guide-card-tag">${tag}</span>
          <span class="guide-card-date">${dateText}</span>
        </div>
        <h4 class="guide-card-title">${title}</h4>
        <p class="guide-card-excerpt">${excerpt}</p>
        <div class="guide-card-action">
          <span>Đọc cẩm nang</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </div>
      </div>
    `;
  }).join('');
}

function openGuideDetail(idOrSlug) {
  const guide = (AppState.guides || []).find(g => (g.id && encodeURIComponent(g.id) === idOrSlug) || (g.slug && encodeURIComponent(g.slug) === idOrSlug));
  if (!guide) return;

  const modal = document.getElementById('guide-detail-modal');
  const titleEl = document.getElementById('guide-detail-title');
  const catEl = document.getElementById('guide-detail-category');
  const dateEl = document.getElementById('guide-detail-date');
  const bodyEl = document.getElementById('guide-detail-body');
  const linkEl = document.getElementById('guide-web-link');

  if (titleEl) titleEl.textContent = guide.title || '';
  if (catEl) {
    catEl.textContent = guide.slug && guide.slug.includes('tiktok') ? 'TikTok Marketing' : (guide.slug && guide.slug.includes('video') ? 'Video Marketing' : 'GAERU Creator');
  }
  if (dateEl) {
    dateEl.textContent = guide.publishedAt ? new Date(guide.publishedAt).toLocaleDateString('vi-VN') : 'Hôm nay';
  }
  if (bodyEl) {
    bodyEl.textContent = guide.body || guide.excerpt || 'Đang cập nhật nội dung cẩm nang.';
  }
  if (linkEl) {
    linkEl.href = guide.slug ? `https://gaeru.com/tin-tuc/${guide.slug}` : 'https://gaeru.com';
  }

  if (modal) modal.classList.remove('hidden');
}

function closeGuideDetail() {
  const modal = document.getElementById('guide-detail-modal');
  if (modal) modal.classList.add('hidden');
}

// Đồng bộ toàn bộ dữ liệu thời gian thực từ gaeru.com
async function syncAllLiveContent() {
  showToast('🔄 Đang đồng bộ dữ liệu từ gaeru.com...', 'info');
  try {
    if (window.GaeruAPI && window.GaeruAPI.syncNow) {
      await window.GaeruAPI.syncNow();
    }
    await Promise.allSettled([
      loadProducts(true),
      loadGuides(),
      checkLiveCustomerSession()
    ]);
    showToast('✅ Đã đồng bộ toàn bộ dữ liệu mới nhất từ gaeru.com', 'success');
  } catch (e) {
    showToast('⚠️ Đồng bộ chưa hoàn tất: ' + (e.message || 'Lỗi mạng'), 'error');
  }
}

function getFilteredProducts() {
  let list = [...AppState.products];

  // Lọc theo danh mục
  if (AppState.activeCategory && AppState.activeCategory !== 'all') {
    list = list.filter(p => p.category === AppState.activeCategory);
  }

  // Lọc theo từ khoá tìm kiếm
  if (AppState.searchQuery.trim()) {
    const q = AppState.searchQuery.toLowerCase().trim();
    list = list.filter(p => 
      p.name.toLowerCase().includes(q) || 
      (p.descriptor && p.descriptor.toLowerCase().includes(q)) ||
      (p.description && p.description.toLowerCase().includes(q))
    );
  }

  // Sắp xếp
  const sortSelect = document.getElementById('filter-sort');
  if (sortSelect) {
    const val = sortSelect.value;
    if (val === 'price-asc') {
      list.sort((a, b) => (a.priceVnd || 0) - (b.priceVnd || 0));
    } else if (val === 'price-desc') {
      list.sort((a, b) => (b.priceVnd || 0) - (a.priceVnd || 0));
    } else {
      list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    }
  }

  return list;
}

function renderProductGrids() {
  const homeGrid = document.getElementById('home-product-grid');
  const catalogGrid = document.getElementById('catalog-product-grid');
  const items = getFilteredProducts();

  const emptyHtml = `
    <div style="grid-column: 1 / -1; text-align: center; padding: 40px 16px; color: var(--gaeru-text-muted);">
      <div style="font-size: 36px; margin-bottom: 8px;">🔍</div>
      <p style="font-size: 14px; font-weight: 600;">Không tìm thấy thiết bị phù hợp</p>
      <p style="font-size: 12px; margin-top: 4px;">Thử tìm với từ khoá khác hoặc chọn lại danh mục</p>
    </div>
  `;

  const cardsHtml = items.map(p => {
    const hasVariants = p.variants && p.variants.length > 1;
    const priceText = (p.priceVnd || 0).toLocaleString('vi-VN') + ' ₫';
    return `
    <div class="product-card" onclick="openProductDetail('${p.slug}')">
      ${p.tag ? `<span class="card-tag">${p.tag}</span>` : ''}
      <div class="product-thumb-box">
        <img src="${p.imageUrl}" alt="${p.name}" loading="lazy" decoding="async" onerror="handleProductCardImgError(this, '${p.slug}')">
      </div>
      <div class="product-info">
        <div class="product-rating">
          <span>★ ${p.rating || '4.9'}</span>
          <span class="product-rating-count">(${p.reviews || 99})</span>
        </div>
        <div class="product-title">${p.name}</div>
        ${hasVariants ? `<div style="font-size:11px;color:var(--gaeru-blue);font-weight:600;margin-bottom:2px;">${p.variants.length} phân loại kết nối</div>` : ''}
        <div class="product-price-box">
          <span class="price-main">${hasVariants ? 'Từ ' : ''}${priceText}</span>
          ${p.originalPriceVnd && p.originalPriceVnd > p.priceVnd ? `<span class="price-sub">${p.originalPriceVnd.toLocaleString('vi-VN')} ₫</span>` : ''}
        </div>
      </div>
      <div class="card-actions" onclick="event.stopPropagation()">
        <button class="btn-card-add" onclick="openInstantOrder('${p.slug}')">
          Đặt mua ngay
        </button>
      </div>
    </div>
  `;
  }).join('');

  if (homeGrid) homeGrid.innerHTML = items.length ? cardsHtml : emptyHtml;
  if (catalogGrid) catalogGrid.innerHTML = items.length ? cardsHtml : emptyHtml;
}

// ==================== TÌM KIẾM ====================
function initSearch() {
  const input = document.getElementById('global-search-input');
  const clearBtn = document.getElementById('btn-clear-search');

  if (input && clearBtn) {
    input.addEventListener('input', () => {
      AppState.searchQuery = input.value;
      clearBtn.classList.toggle('hidden', !input.value);
      renderProductGrids();
    });

    clearBtn.addEventListener('click', () => {
      input.value = '';
      AppState.searchQuery = '';
      clearBtn.classList.add('hidden');
      renderProductGrids();
    });
  }
}

// ==================== HERO CAROUSEL VỚI GESTURE VUỐT ====================
function initHeroCarousel() {
  const container = document.querySelector('.hero-carousel');
  const cards = document.querySelectorAll('.hero-card');
  if (!cards.length || !container) return;

  let currentIndex = 0;
  let timer = null;

  function setSlide(index) {
    cards[currentIndex].classList.remove('active');
    currentIndex = (index + cards.length) % cards.length;
    cards[currentIndex].classList.add('active');
  }

  function nextSlide() {
    setSlide(currentIndex + 1);
  }

  function prevSlide() {
    setSlide(currentIndex - 1);
  }

  function resetTimer() {
    if (timer) clearInterval(timer);
    timer = setInterval(nextSlide, 5000);
  }

  resetTimer();

  // Gesture vuốt ngón tay chuyển banner trên màn hình cảm ứng
  let touchStartX = 0;
  let touchStartY = 0;

  container.addEventListener('touchstart', (e) => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });

  container.addEventListener('touchend', (e) => {
    const diffX = e.changedTouches[0].clientX - touchStartX;
    const diffY = e.changedTouches[0].clientY - touchStartY;

    if (Math.abs(diffX) > 40 && Math.abs(diffX) > Math.abs(diffY)) {
      if (diffX < 0) {
        nextSlide();
      } else {
        prevSlide();
      }
      resetTimer();
      if (navigator.vibrate) navigator.vibrate(10);
    }
  }, { passive: true });
}

// ==================== SKELETON LOADING PLACEHOLDERS ====================
function renderSkeletons() {
  const homeGrid = document.getElementById('home-product-grid');
  const catalogGrid = document.getElementById('catalog-product-grid');
  const skelHtml = Array(4).fill(0).map(() => `
    <div class="skeleton-card">
      <div class="skeleton-thumb"></div>
      <div class="skeleton-line w-80"></div>
      <div class="skeleton-line w-50"></div>
    </div>
  `).join('');

  if (homeGrid && (!AppState.products || AppState.products.length === 0)) homeGrid.innerHTML = skelHtml;
  if (catalogGrid && (!AppState.products || AppState.products.length === 0)) catalogGrid.innerHTML = skelHtml;
}

// ==================== CỬ CHỈ KÉO XUỐNG ĐỂ LÀM MỚI (PULL TO REFRESH) ====================
function initPullToRefresh() {
  const main = document.querySelector('.app-main');
  const indicator = document.getElementById('pull-refresh-indicator');
  const textEl = indicator ? indicator.querySelector('.pull-refresh-text') : null;
  if (!main || !indicator) return;

  let startY = 0;
  let isPulling = false;
  let isRefreshing = false;

  main.addEventListener('touchstart', (e) => {
    if (main.scrollTop <= 5 && !isRefreshing) {
      startY = e.touches[0].clientY;
      isPulling = true;
    }
  }, { passive: true });

  main.addEventListener('touchmove', (e) => {
    if (!isPulling || isRefreshing) return;
    const currentY = e.touches[0].clientY;
    const deltaY = currentY - startY;

    if (deltaY > 15 && main.scrollTop <= 5) {
      const pullHeight = Math.min(60, Math.floor(deltaY * 0.45));
      indicator.style.height = `${pullHeight}px`;
      indicator.style.opacity = `${Math.min(1, pullHeight / 48)}`;
      if (textEl) {
        textEl.textContent = pullHeight >= 48 ? 'Thả tay để cập nhật...' : 'Kéo xuống để cập nhật...';
      }
    }
  }, { passive: true });

  main.addEventListener('touchend', async () => {
    if (!isPulling || isRefreshing) return;
    isPulling = false;

    const currentHeight = parseInt(indicator.style.height || '0', 10);
    if (currentHeight >= 45) {
      isRefreshing = true;
      indicator.classList.add('visible');
      if (textEl) textEl.textContent = 'Đang đồng bộ dữ liệu gaeru.com...';
      if (navigator.vibrate) navigator.vibrate(20);

      try {
        if (window.GaeruAPI && window.GaeruAPI.syncNow) {
          await window.GaeruAPI.syncNow();
        }
        await loadProducts();
        showToast('✅ Đã cập nhật sản phẩm mới nhất!');
      } catch (err) {
        console.warn('Lỗi làm mới:', err);
      } finally {
        setTimeout(() => {
          indicator.classList.remove('visible');
          indicator.style.height = '0';
          indicator.style.opacity = '0';
          isRefreshing = false;
        }, 400);
      }
    } else {
      indicator.style.height = '0';
      indicator.style.opacity = '0';
    }
  });
}

// ==================== QUẢN LÝ THƯ VIỆN HÌNH ẢNH (GALLERY CAROUSEL) ====================
let galleryState = {
  images: [],
  currentIndex: 0
};

function renderGallery() {
  const imgEl = document.getElementById('detail-img');
  const counterEl = document.getElementById('detail-gallery-counter');
  const thumbsWrap = document.getElementById('detail-thumbnails');

  if (!galleryState.images || galleryState.images.length === 0) return;

  const currentUrl = galleryState.images[galleryState.currentIndex] || galleryState.images[0];
  if (imgEl) {
    imgEl.style.opacity = '0.35';
    imgEl.onerror = function() {
      handleProductCardImgError(this, AppState.selectedProduct?.slug || '');
    };
    setTimeout(() => {
      imgEl.src = currentUrl;
      imgEl.style.opacity = '1';
    }, 100);
  }

  if (counterEl) {
    counterEl.textContent = `${galleryState.currentIndex + 1} / ${galleryState.images.length}`;
  }

  if (thumbsWrap) {
    const slug = AppState.selectedProduct?.slug || '';
    thumbsWrap.innerHTML = galleryState.images.map((url, idx) => `
      <div class="detail-thumb-item ${idx === galleryState.currentIndex ? 'active' : ''}" onclick="selectGalleryThumbnail(${idx})">
        <img src="${url}" alt="Ảnh ${idx + 1}" loading="lazy" onerror="handleProductCardImgError(this, '${slug}')">
      </div>
    `).join('');
  }
}

function prevGalleryImage() {
  if (galleryState.images.length <= 1) return;
  galleryState.currentIndex = (galleryState.currentIndex - 1 + galleryState.images.length) % galleryState.images.length;
  renderGallery();
  if (navigator.vibrate) navigator.vibrate(8);
}

function nextGalleryImage() {
  if (galleryState.images.length <= 1) return;
  galleryState.currentIndex = (galleryState.currentIndex + 1) % galleryState.images.length;
  renderGallery();
  if (navigator.vibrate) navigator.vibrate(8);
}

function selectGalleryThumbnail(idx) {
  if (idx < 0 || idx >= galleryState.images.length) return;
  galleryState.currentIndex = idx;
  renderGallery();
  if (navigator.vibrate) navigator.vibrate(8);
}

// ==================== MODAL CHI TIẾT SẢN PHẨM & CỬ CHỈ VUỐT XUỐNG ĐỂ ĐÓNG ====================
function openProductDetail(slug) {
  const product = AppState.products.find(p => p.slug === slug);
  if (!product) return;

  AppState.selectedProduct = product;
  AppState.selectedVariant = (product.variants && product.variants.length > 0) ? product.variants[0] : null;

  // Cài đặt thư viện hình ảnh đa góc chụp
  const allImages = (product.gallery && product.gallery.length > 0) ? product.gallery : [product.imageUrl];
  galleryState.images = allImages;
  galleryState.currentIndex = 0;
  renderGallery();

  document.getElementById('detail-name').textContent = product.name;
  
  const currentPrice = AppState.selectedVariant?.priceVnd || product.priceVnd || 0;
  document.getElementById('detail-price').textContent = `${currentPrice.toLocaleString('vi-VN')} ₫`;
  
  const currentOldPrice = AppState.selectedVariant?.originalPriceVnd || product.originalPriceVnd || 0;
  const oldPriceEl = document.getElementById('detail-old-price');
  if (currentOldPrice && currentOldPrice > currentPrice) {
    oldPriceEl.textContent = `${currentOldPrice.toLocaleString('vi-VN')} ₫`;
    oldPriceEl.classList.remove('hidden');
  } else {
    oldPriceEl.classList.add('hidden');
  }

  const tagEl = document.getElementById('detail-tag');
  if (product.tag) {
    tagEl.textContent = product.tag;
    tagEl.classList.remove('hidden');
  } else {
    tagEl.classList.add('hidden');
  }

  document.getElementById('detail-descriptor').textContent = product.descriptor || '';
  document.getElementById('detail-description').textContent = product.description || '';

  // Render các điểm nổi bật (Highlights) chuẩn từ web gaeru.com
  const hlContainer = document.getElementById('detail-highlights');
  if (hlContainer) {
    if (Array.isArray(product.highlights) && product.highlights.length > 0) {
      hlContainer.innerHTML = product.highlights.map(hl => `
        <div class="highlight-pill">
          <strong>${hl.title}</strong>
          <span>${hl.desc}</span>
        </div>
      `).join('');
      hlContainer.classList.remove('hidden');
    } else {
      hlContainer.classList.add('hidden');
    }
  }

  // Trích xuất hoặc lấy danh sách "Bộ sản phẩm bao gồm"
  const boxSection = document.getElementById('detail-box-contents');
  const boxList = document.getElementById('detail-box-list');
  if (boxSection && boxList) {
    let items = Array.isArray(product.boxContents) && product.boxContents.length > 0 ? product.boxContents : [];
    if (items.length === 0 && product.description) {
      if (product.description.includes('Bộ sản phẩm bao gồm:')) {
        const parts = product.description.split('Bộ sản phẩm bao gồm:')[1];
        const itemsLine = parts.split('\n')[0];
        items = itemsLine.split(',').map(s => s.trim()).filter(Boolean);
      } else if (product.description.includes('Bộ Sản Phẩm Bao Gồm:')) {
        const parts = product.description.split('Bộ Sản Phẩm Bao Gồm:')[1];
        const lines = parts.split('\n').slice(0, 8).map(s => s.replace(/^\d+\s*[xX]\s*|^-\s*/, '').trim()).filter(Boolean);
        items = lines.filter(l => !l.includes('lưu ý') && !l.includes('THAY ĐỔI'));
      }
    }
    
    if (items.length > 0) {
      boxList.innerHTML = items.map(item => `
        <div class="box-item-row">
          <span class="icon-check">✓</span>
          <span>${item}</span>
        </div>
      `).join('');
      boxSection.classList.remove('hidden');
    } else {
      boxSection.classList.add('hidden');
    }
  }

  // Render các biến thể nếu có
  renderDetailVariants(product);

  // Render bảng thông số
  const specsTable = document.getElementById('detail-specs-table');
  if (product.specs && Object.keys(product.specs).length > 0) {
    specsTable.innerHTML = Object.entries(product.specs).map(([key, val]) => `
      <div class="spec-row">
        <span class="spec-key">${key}:</span>
        <span class="spec-val">${val}</span>
      </div>
    `).join('');
    specsTable.parentElement.classList.remove('hidden');
  } else {
    specsTable.parentElement.classList.add('hidden');
  }

  // Nút đặt mua ngay trong modal chi tiết
  const btnBuyNow = document.getElementById('btn-detail-buy-now');
  if (btnBuyNow) {
    btnBuyNow.onclick = () => {
      const vId = AppState.selectedVariant?.id;
      closeProductDetail();
      openInstantOrder(product.slug, vId);
    };
  }

  const modal = document.getElementById('product-detail-modal');
  const content = modal.querySelector('.modal-content');
  if (content) content.style.transform = '';
  modal.classList.remove('hidden');

  if (navigator.vibrate) navigator.vibrate(15);
}

function renderDetailVariants(product) {
  const container = document.getElementById('detail-variants-container');
  const chipsGrid = document.getElementById('detail-variants-chips');
  const badge = document.getElementById('detail-selected-variant-name');

  if (!container || !chipsGrid) return;

  if (!product.variants || product.variants.length <= 1) {
    container.classList.add('hidden');
    return;
  }

  container.classList.remove('hidden');
  if (badge && AppState.selectedVariant) {
    badge.textContent = AppState.selectedVariant.name;
  }

  chipsGrid.innerHTML = product.variants.map(v => {
    const isSelected = AppState.selectedVariant && AppState.selectedVariant.id === v.id;
    const isOutOfStock = v.stockQuantity === 0;
    const diff = v.priceVnd !== product.priceVnd ? ` (${v.priceVnd.toLocaleString('vi-VN')} ₫)` : '';
    return `
      <button type="button" 
        class="variant-chip ${isSelected ? 'active' : ''} ${isOutOfStock ? 'disabled' : ''}" 
        onclick="selectDetailVariant('${v.id}')"
        ${isOutOfStock ? 'disabled title="Phiên bản tạm hết hàng"' : ''}>
        <span>${v.name}${isOutOfStock ? ' (Hết hàng)' : ''}</span>
        ${diff ? `<span class="variant-chip-price">${diff}</span>` : ''}
      </button>
    `;
  }).join('');
}

function selectDetailVariant(variantId) {
  if (!AppState.selectedProduct || !AppState.selectedProduct.variants) return;
  const variant = AppState.selectedProduct.variants.find(v => v.id === variantId);
  if (!variant || variant.stockQuantity === 0) return;

  AppState.selectedVariant = variant;

  const badge = document.getElementById('detail-selected-variant-name');
  if (badge) badge.textContent = variant.name;

  const priceEl = document.getElementById('detail-price');
  if (priceEl) priceEl.textContent = `${variant.priceVnd.toLocaleString('vi-VN')} ₫`;

  const oldPriceEl = document.getElementById('detail-old-price');
  if (oldPriceEl) {
    if (variant.originalPriceVnd && variant.originalPriceVnd > variant.priceVnd) {
      oldPriceEl.textContent = `${variant.originalPriceVnd.toLocaleString('vi-VN')} ₫`;
      oldPriceEl.classList.remove('hidden');
    } else {
      oldPriceEl.classList.add('hidden');
    }
  }

  if (variant.imageUrl) {
    const img = document.getElementById('detail-img');
    if (img) img.src = variant.imageUrl;
  }

  // Cập nhật lại giao diện các chip
  document.querySelectorAll('#detail-variants-chips .variant-chip').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('onclick')?.includes(variantId));
  });

  if (navigator.vibrate) navigator.vibrate(10);
}

function closeProductDetail() {
  const modal = document.getElementById('product-detail-modal');
  const content = modal ? modal.querySelector('.modal-content') : null;
  if (content) content.style.transform = '';
  if (modal) modal.classList.add('hidden');
  AppState.selectedProduct = null;
  AppState.selectedVariant = null;
}

// Cử chỉ vuốt thanh kéo để đóng modal trơn tru
function initSheetDragToDismiss() {
  const modal = document.getElementById('product-detail-modal');
  const content = modal ? modal.querySelector('.modal-content') : null;
  const handle = modal ? modal.querySelector('.modal-drag-handle') : null;
  if (!content || !handle) return;

  let startY = 0;
  let currentY = 0;
  let isDragging = false;

  handle.addEventListener('touchstart', (e) => {
    startY = e.touches[0].clientY;
    currentY = startY;
    isDragging = true;
    content.style.transition = 'none';
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!isDragging) return;
    currentY = e.touches[0].clientY;
    const deltaY = currentY - startY;
    if (deltaY > 0) {
      content.style.transform = `translateY(${deltaY}px)`;
    }
  }, { passive: true });

  window.addEventListener('touchend', () => {
    if (!isDragging) return;
    isDragging = false;
    content.style.transition = 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)';
    const deltaY = currentY - startY;
    if (deltaY > 80) {
      closeProductDetail();
    } else {
      content.style.transform = '';
    }
  });
}

// ==================== TỐI ƯU KHI BÀN PHÍM ẢO MỞ TRÊN ĐIỆN THOẠI ====================
function initKeyboardAdaptation() {
  const formInputs = document.querySelectorAll('.checkout-form-card input, .checkout-form-card select, #care-serial-input');
  formInputs.forEach(input => {
    input.addEventListener('focus', () => {
      document.body.classList.add('keyboard-open');
    });
    input.addEventListener('blur', () => {
      // Đợi ngắn để nếu chuyển sang ô khác không bị giật
      setTimeout(() => {
        if (!document.activeElement || !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
          document.body.classList.remove('keyboard-open');
        }
      }, 100);
    });
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      const isKeyboard = window.visualViewport.height < window.innerHeight - 120;
      document.body.classList.toggle('keyboard-open', isKeyboard);
    });
  }
}

// ==================== GIỎ HÀNG & THANH TOÁN ====================
function loadCartFromStorage() {
  const raw = SafeStorage.getItem('gaeru_cart');
  if (raw) {
    try {
      AppState.cart = JSON.parse(raw);
    } catch (e) {
      AppState.cart = [];
    }
  }
  updateCartBadge();
  renderCart();
}

function saveCartToStorage() {
  SafeStorage.setItem('gaeru_cart', JSON.stringify(AppState.cart));
  updateCartBadge();
}

function addToCart(slug) {
  const product = AppState.products.find(p => p.slug === slug);
  if (!product) return;

  const existing = AppState.cart.find(item => item.slug === slug);
  if (existing) {
    existing.quantity += 1;
  } else {
    AppState.cart.push({
      slug: product.slug,
      name: product.name,
      priceVnd: product.priceVnd || 0,
      imageUrl: product.imageUrl,
      quantity: 1
    });
  }

  saveCartToStorage();
  renderCart();
  showToast(`🛒 Đã thêm "${product.name}" vào giỏ hàng`);

  if (navigator.vibrate) navigator.vibrate(40);
}

function updateCartQuantity(slug, delta) {
  const itemIndex = AppState.cart.findIndex(i => i.slug === slug);
  if (itemIndex > -1) {
    AppState.cart[itemIndex].quantity += delta;
    if (AppState.cart[itemIndex].quantity <= 0) {
      AppState.cart.splice(itemIndex, 1);
    }
  }
  saveCartToStorage();
  renderCart();
  if (navigator.vibrate) navigator.vibrate(20);
}

function updateCartBadge() {
  const totalCount = AppState.cart.reduce((sum, item) => sum + item.quantity, 0);
  const headerBadge = document.getElementById('cart-badge');
  const navBadge = document.getElementById('nav-cart-badge');

  if (headerBadge) {
    headerBadge.textContent = totalCount;
    headerBadge.style.display = totalCount > 0 ? 'flex' : 'none';
  }
  if (navBadge) {
    navBadge.textContent = totalCount;
    navBadge.style.display = totalCount > 0 ? 'flex' : 'none';
  }
}

function renderCart() {
  const container = document.getElementById('cart-items-container');
  const checkoutSection = document.getElementById('checkout-section');
  if (!container) return;

  if (AppState.cart.length === 0) {
    container.innerHTML = `
      <div class="cart-empty">
        <div class="cart-empty-icon">🛍️</div>
        <h3>Giỏ hàng đang trống</h3>
        <p>Khám phá các dòng micro không dây và gimbal GAERU chính hãng ngay!</p>
        <button class="btn btn-primary" style="margin-top: 16px;" onclick="switchTab('tab-products')">
          Xem danh mục sản phẩm
        </button>
      </div>
    `;
    if (checkoutSection) checkoutSection.classList.add('hidden');
    return;
  }

  const subtotal = AppState.cart.reduce((sum, item) => sum + (item.priceVnd * item.quantity), 0);

  container.innerHTML = AppState.cart.map(item => `
    <div class="cart-item">
      <img src="${item.imageUrl}" alt="${item.name}" class="cart-item-thumb" onerror="this.src='assets/brand/gaeru-logo.png'">
      <div class="cart-item-info">
        <div class="cart-item-title">${item.name}</div>
        <div class="cart-item-price">${item.priceVnd.toLocaleString('vi-VN')} ₫</div>
      </div>
      <div class="cart-stepper">
        <button class="step-btn" onclick="updateCartQuantity('${item.slug}', -1)">−</button>
        <span class="step-count">${item.quantity}</span>
        <button class="step-btn" onclick="updateCartQuantity('${item.slug}', 1)">+</button>
      </div>
    </div>
  `).join('');

  if (checkoutSection) {
    checkoutSection.classList.remove('hidden');
    document.getElementById('cart-subtotal').textContent = `${subtotal.toLocaleString('vi-VN')} ₫`;
    document.getElementById('cart-total').textContent = `${subtotal.toLocaleString('vi-VN')} ₫`;
  }

  const btnClear = document.getElementById('btn-clear-cart');
  if (btnClear) {
    btnClear.onclick = () => {
      if (confirm('Bạn có chắc muốn xoá toàn bộ sản phẩm trong giỏ hàng không?')) {
        AppState.cart = [];
        saveCartToStorage();
        renderCart();
        showToast('🗑️ Đã làm trống giỏ hàng');
      }
    };
  }
}

// ==================== TẢI TỈNH / THÀNH & XÃ PHƯỜNG VIỆT NAM ====================
async function loadProvinces() {
  try {
    if (window.__BUNDLED_PROVINCES__ && window.__BUNDLED_PROVINCES__.provinces) {
      AppState.provinces = window.__BUNDLED_PROVINCES__.provinces;
      populateProvinceSelects();
      applyProfileToCheckoutForm();
      return;
    }
    const res = await fetch('assets/data/vietnam-addresses.json');
    if (res.ok) {
      const data = await res.json();
      if (data && data.provinces) {
        AppState.provinces = data.provinces;
        populateProvinceSelects();
      }
    }
  } catch (err) {
    console.warn('Lỗi tải danh mục tỉnh thành:', err);
    AppState.provinces = [
      { name: 'Hà Nội', fullName: 'Thành phố Hà Nội', wards: [{ name: 'Phường Ba Đình' }, { name: 'Phường Hoàn Kiếm' }, { name: 'Phường Cầu Giấy' }, { name: 'Phường Đống Đa' }] },
      { name: 'TP Hồ Chí Minh', fullName: 'Thành phố Hồ Chí Minh', wards: [{ name: 'Quận 1' }, { name: 'Quận 3' }, { name: 'TP Thủ Đức' }, { name: 'Quận Bình Thạnh' }] },
      { name: 'Ninh Bình', fullName: 'Tỉnh Ninh Bình', wards: [{ name: 'TP Ninh Bình' }, { name: 'Huyện Gia Viễn' }, { name: 'Huyện Hoa Lư' }] },
      { name: 'Đà Nẵng', fullName: 'Thành phố Đà Nẵng', wards: [{ name: 'Quận Hải Châu' }, { name: 'Quận Sơn Trà' }] }
    ];
    populateProvinceSelects();
  }

  applyProfileToCheckoutForm();
}

function populateProvinceSelects() {
  const optionsHtml = '<option value="">Chọn tỉnh / thành</option>' +
    AppState.provinces.map(p => `<option value="${p.name}">${p.fullName || p.name}</option>`).join('');

  const instantProv = document.getElementById('instant-order-province');
  const profProv = document.getElementById('profile-input-province');
  const orderProv = document.getElementById('order-province');
  if (instantProv) instantProv.innerHTML = optionsHtml;
  if (profProv) profProv.innerHTML = optionsHtml;
  if (orderProv) orderProv.innerHTML = optionsHtml;
}

function handleInstantProvinceChange() {
  const provSelect = document.getElementById('instant-order-province');
  const wardSelect = document.getElementById('instant-order-ward');
  if (!provSelect || !wardSelect) return;

  const selectedName = provSelect.value;
  const matched = AppState.provinces.find(p => p.name === selectedName);

  if (matched && matched.wards && matched.wards.length > 0) {
    wardSelect.innerHTML = '<option value="">Chọn phường / xã</option>' +
      matched.wards.map(w => `<option value="${w.name}">${w.name}</option>`).join('');
    wardSelect.disabled = false;
  } else {
    wardSelect.innerHTML = '<option value="">(Không có danh sách xã)</option>';
  }
}

function handleProfileProvinceChange() {
  const provSelect = document.getElementById('profile-input-province');
  const wardSelect = document.getElementById('profile-input-ward');
  if (!provSelect || !wardSelect) return;

  const selectedName = provSelect.value;
  const matched = AppState.provinces.find(p => p.name === selectedName);

  if (matched && matched.wards && matched.wards.length > 0) {
    wardSelect.innerHTML = '<option value="">Chọn phường / xã</option>' +
      matched.wards.map(w => `<option value="${w.name}">${w.name}</option>`).join('');
    wardSelect.disabled = false;
  } else {
    wardSelect.innerHTML = '<option value="">Chọn phường / xã</option>';
  }
}

// ==================== ĐẶT MUA NHANH TRỰC TIẾP (INSTANT CHECKOUT) ====================
let instantOrderState = {
  product: null,
  variant: null,
  quantity: 1
};

function openInstantOrder(slug, variantId) {
  const product = AppState.products.find(p => p.slug === slug);
  if (!product) return;

  let selectedVar = null;
  if (variantId && product.variants) {
    selectedVar = product.variants.find(v => v.id === variantId);
  }
  if (!selectedVar && product.variants && product.variants.length > 0) {
    selectedVar = product.variants.find(v => v.stockQuantity > 0) || product.variants[0];
  }

  instantOrderState.product = product;
  instantOrderState.variant = selectedVar;
  instantOrderState.quantity = 1;

  const modal = document.getElementById('instant-order-modal');
  if (!modal) return;

  document.getElementById('instant-item-img').src = selectedVar?.imageUrl || product.imageUrl;
  document.getElementById('instant-item-name').textContent = product.name;
  
  const varLabel = document.getElementById('instant-item-variant');
  if (varLabel) {
    if (selectedVar && product.variants && product.variants.length > 1) {
      varLabel.textContent = `Phiên bản: ${selectedVar.name}`;
      varLabel.classList.remove('hidden');
    } else {
      varLabel.classList.add('hidden');
    }
  }

  const currentPrice = selectedVar?.priceVnd || product.priceVnd || 0;
  document.getElementById('instant-item-price').textContent = `${currentPrice.toLocaleString('vi-VN')} ₫`;
  document.getElementById('instant-item-qty').textContent = '1';
  updateInstantOrderTotal();

  // Render bộ chọn phiên bản nhanh trong Instant Order
  renderInstantVariants(product, selectedVar);

  // Tự động điền dữ liệu hồ sơ nếu người dùng đã lưu
  const nameInput = document.getElementById('instant-order-name');
  const phoneInput = document.getElementById('instant-order-phone');
  const provSelect = document.getElementById('instant-order-province');
  const wardSelect = document.getElementById('instant-order-ward');
  const addrInput = document.getElementById('instant-order-address');

  if (provSelect && provSelect.options.length <= 1 && AppState.provinces.length > 0) {
    populateProvinceSelects();
  }

  if (nameInput) nameInput.value = (AppState.user.name && AppState.user.name !== 'Khách hàng GAERU') ? AppState.user.name : '';
  if (phoneInput) phoneInput.value = AppState.user.phone || '';
  if (provSelect && AppState.user.province) {
    provSelect.value = AppState.user.province;
    handleInstantProvinceChange();
    if (wardSelect && AppState.user.ward) wardSelect.value = AppState.user.ward;
  }
  if (addrInput) addrInput.value = AppState.user.address || '';

  closeProductDetail();
  modal.classList.remove('hidden');
}

function renderInstantVariants(product, selectedVar) {
  const container = document.getElementById('instant-variants-container');
  const chipsWrap = document.getElementById('instant-variants-chips');
  if (!container || !chipsWrap) return;

  if (!product.variants || product.variants.length <= 1) {
    container.classList.add('hidden');
    return;
  }

  container.classList.remove('hidden');
  chipsWrap.innerHTML = product.variants.map(v => {
    const isSelected = selectedVar && selectedVar.id === v.id;
    const isOutOfStock = v.stockQuantity === 0;
    return `
      <button type="button" 
        class="instant-var-pill ${isSelected ? 'active' : ''} ${isOutOfStock ? 'disabled' : ''}"
        onclick="selectInstantVariant('${v.id}')"
        ${isOutOfStock ? 'disabled title="Hết hàng"' : ''}>
        ${v.name}${isOutOfStock ? ' (Hết)' : ''}
      </button>
    `;
  }).join('');
}

function selectInstantVariant(variantId) {
  if (!instantOrderState.product || !instantOrderState.product.variants) return;
  const variant = instantOrderState.product.variants.find(v => v.id === variantId);
  if (!variant || variant.stockQuantity === 0) return;

  instantOrderState.variant = variant;

  const varLabel = document.getElementById('instant-item-variant');
  if (varLabel) varLabel.textContent = `Phiên bản: ${variant.name}`;

  const priceEl = document.getElementById('instant-item-price');
  if (priceEl) priceEl.textContent = `${variant.priceVnd.toLocaleString('vi-VN')} ₫`;

  if (variant.imageUrl) {
    const img = document.getElementById('instant-item-img');
    if (img) img.src = variant.imageUrl;
  }

  document.querySelectorAll('#instant-variants-chips .instant-var-pill').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('onclick')?.includes(variantId));
  });

  updateInstantOrderTotal();
  if (navigator.vibrate) navigator.vibrate(10);
}

function closeInstantOrder() {
  const modal = document.getElementById('instant-order-modal');
  if (modal) modal.classList.add('hidden');
}

function changeInstantQty(delta) {
  const nextQty = instantOrderState.quantity + delta;
  if (nextQty < 1 || nextQty > 99) return;
  instantOrderState.quantity = nextQty;
  document.getElementById('instant-item-qty').textContent = nextQty;
  updateInstantOrderTotal();
}

function updateInstantOrderTotal() {
  if (!instantOrderState.product) return;
  const unitPrice = instantOrderState.variant?.priceVnd || instantOrderState.product.priceVnd || 0;
  const total = unitPrice * instantOrderState.quantity;
  const totalEl = document.getElementById('instant-order-total');
  if (totalEl) totalEl.textContent = `${total.toLocaleString('vi-VN')} ₫`;
}

let submittingMobileOrder = false;

async function createConfirmedMobileOrder(payload) {
  if (!navigator.onLine || !window.GaeruAPI) throw new Error('Cần kết nối với GAERU để xác nhận đơn hàng.');
  if (!payload.items.length || payload.items.some(item => !item.variantId)) {
    throw new Error('Vui lòng chọn lại phiên bản sản phẩm trước khi đặt.');
  }
  if (submittingMobileOrder) return null;
  submittingMobileOrder = true;
  try {
    const encoded = new TextEncoder().encode(JSON.stringify(payload));
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encoded)),
      value => value.toString(16).padStart(2, '0')).join('');
    const storageKey = 'gaeru_pending_mobile_order';
    const saved = sessionStorage.getItem(storageKey);
    const pending = saved ? JSON.parse(saved) : null;
    if (pending && pending.digest !== digest) {
      throw new Error('Lượt đặt trước chưa rõ kết quả. Kiểm tra đơn đã nhận hoặc thử lại với thông tin cũ.');
    }
    const key = pending?.key || crypto.randomUUID();
    sessionStorage.setItem(storageKey, JSON.stringify({ digest, key }));
    try {
      const result = await window.GaeruAPI.createOrder(payload, key);
      const orderNumber = result?.order?.orderNumber || result?.orderNumber;
      if (typeof orderNumber !== 'string' || !orderNumber.trim()) {
        throw new Error('Máy chủ chưa xác nhận mã đơn. Vui lòng thử lại với thông tin cũ.');
      }
      return { orderNumber, order: result.order, finish() { sessionStorage.removeItem(storageKey); } };
    } catch (error) {
      if (error.orderNotCreated === true) sessionStorage.removeItem(storageKey);
      throw error;
    }
  } finally {
    submittingMobileOrder = false;
  }
}

function mobileVariantId(item) {
  const product = AppState.products.find(p => p.slug === item.slug);
  const sellable = (product?.variants || []).filter(v => v.active !== false);
  if (item.variantId && sellable.some(v => v.id === item.variantId)) return item.variantId;
  return sellable.length === 1 ? sellable[0].id : undefined;
}

async function handleInstantCheckout(event) {
  if (event) event.preventDefault();
  if (!instantOrderState.product) return;

  const name = document.getElementById('instant-order-name').value.trim();
  const phone = document.getElementById('instant-order-phone').value.trim();
  const province = document.getElementById('instant-order-province').value;
  const ward = document.getElementById('instant-order-ward')?.value || '';
  const address = document.getElementById('instant-order-address').value.trim();
  const note = document.getElementById('instant-order-note')?.value.trim() || '';
  const paymentMethod = document.querySelector('input[name="instantPaymentMethod"]:checked')?.value || 'cod';

  const nameEl = document.getElementById('instant-order-name');
  const phoneEl = document.getElementById('instant-order-phone');
  const provEl = document.getElementById('instant-order-province');
  const addrEl = document.getElementById('instant-order-address');

  [nameEl, phoneEl, provEl, addrEl].forEach(el => el && el.classList.remove('is-invalid'));

  if (!name || name.length < 2) {
    if (nameEl) { nameEl.classList.add('is-invalid'); nameEl.focus(); }
    showToast('Vui lòng nhập họ và tên người nhận hàng!', 'warning');
    return;
  }

  const phoneClean = phone.replace(/\D/g, '');
  if (!phone || phoneClean.length < 9 || phoneClean.length > 11) {
    if (phoneEl) { phoneEl.classList.add('is-invalid'); phoneEl.focus(); }
    showToast('Số điện thoại không hợp lệ! Vui lòng nhập số 10 chữ số (09x, 08x, 03x...)', 'warning');
    return;
  }

  if (!province) {
    if (provEl) { provEl.classList.add('is-invalid'); provEl.focus(); }
    showToast('Vui lòng chọn Tỉnh / Thành phố nhận hàng!', 'warning');
    return;
  }

  if (!address || address.length < 3) {
    if (addrEl) { addrEl.classList.add('is-invalid'); addrEl.focus(); }
    showToast('Vui lòng nhập địa chỉ cụ thể (số nhà, tên đường...)!', 'warning');
    return;
  }

  const btnSubmit = document.getElementById('btn-submit-instant-order');
  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Đang gửi đơn hàng lên hệ thống...';
  }

  const unitPrice = instantOrderState.variant?.priceVnd || instantOrderState.product.priceVnd || 0;
  const totalVnd = unitPrice * instantOrderState.quantity;
  const variantName = instantOrderState.variant?.name ? ` (${instantOrderState.variant.name})` : '';
  const itemSummary = `${instantOrderState.quantity}x ${instantOrderState.product.name}${variantName}`;
  const fullAddress = `${address}${ward ? ', ' + ward : ''}, ${province}`;

  let confirmation;
  try {
    const cleanPhoneDigits = phone.replace(/\D/g, '');
    const email = AppState.user.email?.includes('@') && !AppState.user.email.includes('khachhang.gaeru.com')
      ? AppState.user.email : `khachhang_${cleanPhoneDigits}@customer.gaeru.com`;
    confirmation = await createConfirmedMobileOrder({
      customer: {
        name, email, phone, address: fullAddress, city: province,
        note: note ? `${note} (Đặt qua GAERU Mobile App${variantName ? ' - ' + variantName : ''})` : 'Đặt qua GAERU Mobile App'
      },
      paymentMethod: paymentMethod === 'cod' ? 'cod' : 'bank_transfer',
      items: [{ variantId: instantOrderState.variant?.id ||
        mobileVariantId({ slug: instantOrderState.product.slug }), quantity: instantOrderState.quantity }]
    });
    if (!confirmation) return;
  } catch (err) {
    showToast(err.message || 'Máy chủ chưa xác nhận đơn hàng.', 'error');
    return;
  } finally {
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Xác nhận đặt hàng ngay';
    }
  }
  const createdOrderNumber = confirmation.orderNumber;
  const orderRecord = {
    code: createdOrderNumber,
    date: new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    totalVnd: confirmation.order?.totalVnd ?? totalVnd,
    itemSummary: itemSummary,
    paymentMethod: paymentMethod,
    recipient: `${name} (${phone})`,
    address: fullAddress,
    note: note,
    statusClass: 'confirmed',
    statusText: 'Đã tiếp nhận'
  };

  AppState.orders.unshift(orderRecord);
  SafeStorage.setItem('gaeru_order_history', JSON.stringify(AppState.orders));
  confirmation.finish();

  // Tự động lưu hồ sơ nếu chưa có
  if (!AppState.user.phone) {
    AppState.user = { name, phone, email: `${phone.replace(/\D/g, '')}@khachhang.gaeru.com`, province, ward, address };
    SafeStorage.setItem('gaeru_user_profile', JSON.stringify(AppState.user));
  }

  renderAccountView();
  closeInstantOrder();

  if (btnSubmit) {
    btnSubmit.disabled = false;
    btnSubmit.textContent = 'Xác nhận đặt hàng ngay';
  }

  showToast(`Đặt hàng thành công! Mã đơn: #${createdOrderNumber}`, 'success');
  showOrderSuccessModal(orderRecord);
}

// Xử lý gửi đơn hàng (tương thích cả form truyền thống và Instant Checkout)
async function handleCheckout(event) {
  if (event) event.preventDefault();

  const nameEl = document.getElementById('order-name') || document.getElementById('instant-order-name');
  const phoneEl = document.getElementById('order-phone') || document.getElementById('instant-order-phone');
  const provEl = document.getElementById('order-province') || document.getElementById('instant-order-province');
  const addrEl = document.getElementById('order-address') || document.getElementById('instant-order-address');

  if (!nameEl) {
    return handleInstantCheckout(event);
  }

  const name = nameEl.value.trim();
  const phone = phoneEl ? phoneEl.value.trim() : '';
  const province = provEl ? provEl.value : '';
  const address = addrEl ? addrEl.value.trim() : '';
  const paymentMethod = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'cod';

  [nameEl, phoneEl, provEl, addrEl].forEach(el => el && el.classList.remove('is-invalid'));

  if (!name || name.length < 2) {
    if (nameEl) { nameEl.classList.add('is-invalid'); nameEl.focus(); }
    showToast('Vui lòng nhập họ và tên người nhận hàng!', 'warning');
    return;
  }

  const phoneClean = phone.replace(/\D/g, '');
  if (!phone || phoneClean.length < 9 || phoneClean.length > 11) {
    if (phoneEl) { phoneEl.classList.add('is-invalid'); phoneEl.focus(); }
    showToast('Số điện thoại không hợp lệ! Vui lòng nhập số 10 chữ số', 'warning');
    return;
  }

  if (!province) {
    if (provEl) { provEl.classList.add('is-invalid'); provEl.focus(); }
    showToast('Vui lòng chọn Tỉnh / Thành phố nhận hàng!', 'warning');
    return;
  }

  if (!address || address.length < 3) {
    if (addrEl) { addrEl.classList.add('is-invalid'); addrEl.focus(); }
    showToast('Vui lòng nhập địa chỉ chi tiết giao hàng!', 'warning');
    return;
  }

  const btnSubmit = document.getElementById('btn-submit-instant-order') || document.getElementById('btn-submit-order');
  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Đang xử lý đơn hàng...';
  }

  const orderPayload = {
    customer: {
      name,
      phone,
      email: `${phone}@customer.gaeru.com`,
      city: province,
      address: `${address}, ${province}`
    },
    paymentMethod: paymentMethod === 'cod' ? 'cod' : 'bank_transfer',
    items: AppState.cart.map(item => ({ variantId: mobileVariantId(item), quantity: item.quantity }))
  };

  try {
    const confirmation = await createConfirmedMobileOrder(orderPayload);
    if (!confirmation) return;
    const orderCode = confirmation.orderNumber;
    const orderTotal = confirmation.order?.totalVnd ?? AppState.cart.reduce((sum, item) => sum + (item.priceVnd * item.quantity), 0);
    const itemSummary = AppState.cart.map(i => `${i.quantity}x ${i.name}`).join(', ');

    // Lưu đơn hàng vào Lịch sử đơn hàng của Tab Tài khoản
    const newOrder = {
      code: orderCode,
      date: new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      totalVnd: orderTotal,
      itemSummary: itemSummary,
      paymentMethod: paymentMethod,
      recipient: `${name} (${phone})`,
      address: `${address}, ${province}`,
      statusClass: 'pending',
      statusText: 'Chờ xác nhận'
    };

    AppState.orders.unshift(newOrder);
    SafeStorage.setItem('gaeru_order_history', JSON.stringify(AppState.orders));
    confirmation.finish();

    // Tự động lưu hồ sơ nếu chưa có
    if (!AppState.user.phone) {
      AppState.user = { name, phone, email: `${phone}@customer.gaeru.com`, province, address };
      SafeStorage.setItem('gaeru_user_profile', JSON.stringify(AppState.user));
    }
    renderAccountView();

    AppState.cart = [];
    saveCartToStorage();
    renderCart();

    showToast(`Đặt hàng thành công! Mã đơn: #${orderCode}`, 'success');
    showOrderSuccessModal(newOrder);

  } catch (err) {
    showToast('Lỗi đặt hàng: ' + (err.message || 'Không thể tạo đơn'), 'error');
  } finally {
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Xác nhận Đặt hàng ngay';
    }
  }
}

// ==================== TRA CỨU BẢO HÀNH CARE+ ====================
function initCareLookup() {
  const btnCheck = document.getElementById('btn-check-care');
  const input = document.getElementById('care-serial-input');
  const resultCard = document.getElementById('care-result');

  async function checkCare() {
    const code = input.value.trim();
    if (!code) {
      showToast('Vui lòng nhập mã đơn hàng (GR-...) hoặc số serial để tra cứu!', 'warning');
      input.focus();
      return;
    }

    resultCard.classList.remove('hidden');
    resultCard.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;padding:12px;color:var(--gaeru-text-muted);font-size:13px;">
        <div class="pull-refresh-spinner" style="width:16px;height:16px;border-width:2px;"></div>
        <span>Đang đối soát cơ sở dữ liệu gaeru.com...</span>
      </div>
    `;

    try {
      const res = await window.GaeruAPI.lookupWarranty(code);
      if (res && res.found) {
        showToast(`Đã tìm thấy thông tin bảo hành chính hãng: #${res.code}`, 'success');
        if (res.type === 'order') {
          const statusText = res.status === 'completed' ? 'Đã hoàn tất' : (res.status === 'shipped' ? 'Đang giao hàng' : 'Đã tiếp nhận');
          resultCard.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="background:#10b981;color:#fff;font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;">CHÍNH HÃNG</span>
                <strong style="color:var(--gaeru-text);font-size:15px;">Đơn hàng GAERU: #${res.code}</strong>
              </div>
              <button type="button" class="btn" style="padding:2px 8px;font-size:11px;background:rgba(56,189,248,0.1);color:#38bdf8;" onclick="copyOrderCode('${res.code}')">📋 Chép</button>
            </div>
            <p style="font-size:13px;color:var(--gaeru-text-muted);margin-bottom:4px;">Cơ sở dữ liệu: <code style="color:#38bdf8;">gaeru.com (Live Database)</code></p>
            <p style="font-size:13px;color:var(--gaeru-text-muted);margin-bottom:4px;">Trạng thái đơn: <strong>${statusText}</strong></p>
            <p style="font-size:13px;color:var(--gaeru-text-muted);margin-bottom:4px;">Tổng tiền: <strong>${formatVnd(res.totalVnd || 0)}</strong></p>
            <p style="font-size:13px;color:var(--gaeru-text-muted);margin-bottom:4px;">Thời hạn bảo hành: <strong>12 Tháng chính hãng (1 Đổi 1)</strong></p>
            <p style="font-size:13px;color:#10b981;">Quyền lợi Care+: <strong>Đang trong thời hạn bảo hành hợp lệ</strong></p>
            <div style="margin-top:12px;display:flex;gap:8px;">
              <a href="https://zalo.me/0829191080?text=Ho%20tro%20don%20hang%20${res.code}" target="_blank" class="btn btn-primary" style="padding:8px 14px;font-size:12px;">💬 Yêu cầu bảo hành qua Zalo</a>
            </div>
          `;
        } else {
          resultCard.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="background:#10b981;color:#fff;font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;">KÍCH HOẠT HỢP LỆ</span>
                <strong style="color:var(--gaeru-text);font-size:15px;">${res.productName}</strong>
              </div>
              <button type="button" class="btn" style="padding:2px 8px;font-size:11px;background:rgba(56,189,248,0.1);color:#38bdf8;" onclick="copyOrderCode('${res.code}')">📋 Chép</button>
            </div>
            <p style="font-size:13px;color:var(--gaeru-text-muted);margin-bottom:4px;">Mã Serial/Đơn: <code style="color:#38bdf8;">${res.code}</code></p>
            <p style="font-size:13px;color:var(--gaeru-text-muted);margin-bottom:4px;">Hạn bảo hành: <strong>${res.expiresOn || '12 tháng'}</strong></p>
            <p style="font-size:13px;color:#10b981;">Trạng thái: <strong>${res.status === 'confirmed' ? 'Đã kích hoạt hợp lệ' : 'Đang xử lý đối chiếu'}</strong></p>
            <div style="margin-top:12px;display:flex;gap:8px;">
              <a href="tel:0829191080" class="btn btn-primary" style="padding:8px 14px;font-size:12px;">📞 Yêu cầu kỹ thuật</a>
            </div>
          `;
        }
      } else {
        showToast('Không tìm thấy thông tin cho mã này trên hệ thống gaeru.com', 'error');
        resultCard.innerHTML = `
          <div style="background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.25);border-radius:12px;padding:12px;">
            <strong style="color:#ef4444;font-size:14px;display:block;margin-bottom:4px;">⚠️ Chưa tìm thấy trên CSDL gaeru.com</strong>
            <p style="font-size:12px;color:var(--gaeru-text-muted);margin-bottom:8px;">Không tìm thấy mã <code>${code}</code> trong hệ thống cơ sở dữ liệu gaeru.com. Quý khách vui lòng kiểm tra lại mã đơn hàng hoặc liên hệ kỹ thuật để được đối chiếu.</p>
            <a href="tel:0829191080" class="btn btn-secondary" style="font-size:12px;padding:6px 12px;display:inline-block;">📞 Gọi 082 919 1080 hỗ trợ</a>
          </div>
        `;
      }
    } catch (err) {
      showToast('Lỗi tra cứu: ' + (err.message || 'Không thể kết nối máy chủ'), 'error');
      resultCard.innerHTML = `<p style="color:#ef4444;font-size:12px;">Lỗi kết nối CSDL: ${err.message}</p>`;
    }
  }

  if (btnCheck && input) {
    btnCheck.addEventListener('click', checkCare);
    input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') checkCare();
    });
  }
}

// ==================== TÀI KHOẢN NGƯỜI DÙNG & HỒ SƠ ====================
function initAccount() {
  loadUserProfile();
  loadOrderHistory();
  loadRegisteredDevices();
  renderAccountView();

  // Nút mở modal sửa hồ sơ
  const btnEdit = document.getElementById('btn-edit-profile');
  if (btnEdit) btnEdit.addEventListener('click', openProfileModal);

  const addressMenuItem = document.getElementById('account-menu-address');
  if (addressMenuItem) addressMenuItem.addEventListener('click', openProfileModal);

  // Nút chuyển chế độ theme trong tab tài khoản
  const btnAccountTheme = document.getElementById('btn-account-toggle-theme');
  if (btnAccountTheme) {
    btnAccountTheme.addEventListener('click', () => {
      const btnHeaderToggle = document.getElementById('btn-theme-toggle');
      if (btnHeaderToggle) btnHeaderToggle.click();
      updateAccountThemeLabel();
    });
  }
  updateAccountThemeLabel();

  // Nút đồng bộ dữ liệu với máy chủ web gaeru.com
  const btnSync = document.getElementById('btn-sync-data-server');
  if (btnSync) {
    btnSync.addEventListener('click', async () => {
      showToast('🔄 Đang đồng bộ dữ liệu thời gian thực từ gaeru.com...');
      try {
        if (window.GaeruAPI && window.GaeruAPI.syncNow) {
          const fresh = await window.GaeruAPI.syncNow();
          if (fresh.products && fresh.products.length > 0) {
            AppState.products = fresh.products;
            renderProductGrids();
          }
        } else {
          await loadProducts();
        }
        showToast('✨ Dữ liệu sản phẩm, giá bán & cấu hình đã đồng bộ mới nhất!');
      } catch (err) {
        showToast('⚠️ Không thể kết nối tới máy chủ gaeru.com: ' + (err.message || 'Mạng bận'));
      }
    });
  }

  // Nút chuyển sang bảo hành Care+
  const btnCare = document.getElementById('btn-goto-care');
  const statBoxCare = document.getElementById('stat-box-care');
  const btnPolicy = document.getElementById('btn-goto-policy');
  if (btnCare) btnCare.addEventListener('click', () => switchTab('tab-care'));
  if (statBoxCare) statBoxCare.addEventListener('click', () => switchTab('tab-care'));
  if (btnPolicy) btnPolicy.addEventListener('click', () => switchTab('tab-care'));

  // Nút xem đơn hàng
  const statBoxOrders = document.getElementById('stat-box-orders');
  const linkOrders = document.getElementById('account-view-all-orders');
  if (statBoxOrders) statBoxOrders.addEventListener('click', () => {
    const ordersContainer = document.getElementById('account-orders-container');
    if (ordersContainer) ordersContainer.scrollIntoView({ behavior: 'smooth' });
  });
  if (linkOrders) linkOrders.addEventListener('click', () => {
    const ordersContainer = document.getElementById('account-orders-container');
    if (ordersContainer) ordersContainer.scrollIntoView({ behavior: 'smooth' });
  });

  // Nút đặt lại dữ liệu ứng dụng
  const btnReset = document.getElementById('btn-reset-app-data');
  if (btnReset) {
    btnReset.addEventListener('click', () => {
      SafeStorage.removeItem('gaeru_cart');
      SafeStorage.removeItem('gaeru_order_history');
      AppState.cart = [];
      AppState.orders = [];
      saveCartToStorage();
      renderCart();
      renderAccountView();
      showToast('Đã làm sạch bộ nhớ tạm ứng dụng thành công!', 'success');
    });
  }
}

function loadUserProfile() {
  const raw = SafeStorage.getItem('gaeru_user_profile');
  if (raw) {
    try {
      AppState.user = JSON.parse(raw);
    } catch (e) {
      AppState.user = { name: 'Khách hàng GAERU', phone: '', email: '', province: '', ward: '', address: '' };
    }
  } else {
    AppState.user = {
      name: 'Khách hàng GAERU',
      phone: '',
      email: '',
      province: '',
      ward: '',
      address: ''
    };
  }
}

function saveUserProfile(event) {
  if (event) event.preventDefault();

  const name = document.getElementById('profile-input-name').value.trim();
  const phone = document.getElementById('profile-input-phone').value.trim();
  const email = document.getElementById('profile-input-email').value.trim();
  const province = document.getElementById('profile-input-province').value;
  const ward = document.getElementById('profile-input-ward')?.value || '';
  const address = document.getElementById('profile-input-address').value.trim();

  if (!name || name.length < 2) {
    showToast('Vui lòng nhập họ và tên của bạn!', 'warning');
    document.getElementById('profile-input-name').focus();
    return;
  }

  const phoneDigits = phone.replace(/\D/g, '');
  if (!phone || phoneDigits.length < 9) {
    showToast('Vui lòng nhập số điện thoại hợp lệ (10 chữ số)!', 'warning');
    document.getElementById('profile-input-phone').focus();
    return;
  }

  AppState.user = { name, phone, email, province, ward, address };
  SafeStorage.setItem('gaeru_user_profile', JSON.stringify(AppState.user));

  applyProfileToCheckoutForm();
  closeProfileModal();
  renderAccountView();
  showToast('Đã lưu thông tin hồ sơ và sổ địa chỉ thành công!', 'success');
}

function applyProfileToCheckoutForm() {
  const instantName = document.getElementById('instant-order-name');
  const instantPhone = document.getElementById('instant-order-phone');
  const instantProv = document.getElementById('instant-order-province');
  const instantAddr = document.getElementById('instant-order-address');

  if (AppState.user && AppState.user.name && AppState.user.name !== 'Khách hàng GAERU' && instantName && !instantName.value) {
    instantName.value = AppState.user.name;
  }
  if (AppState.user && AppState.user.phone && instantPhone && !instantPhone.value) {
    instantPhone.value = AppState.user.phone;
  }
  if (AppState.user && AppState.user.province && instantProv && !instantProv.value) {
    instantProv.value = AppState.user.province;
    handleInstantProvinceChange();
  }
  if (AppState.user && AppState.user.address && instantAddr && !instantAddr.value) {
    instantAddr.value = AppState.user.address;
  }

  const orderName = document.getElementById('order-name');
  const orderPhone = document.getElementById('order-phone');
  const orderProv = document.getElementById('order-province');
  const orderAddr = document.getElementById('order-address');

  if (AppState.user && AppState.user.name && AppState.user.name !== 'Khách hàng GAERU' && orderName && !orderName.value) {
    orderName.value = AppState.user.name;
  }
  if (AppState.user && AppState.user.phone && orderPhone && !orderPhone.value) {
    orderPhone.value = AppState.user.phone;
  }
  if (AppState.user && AppState.user.province && orderProv && !orderProv.value) {
    orderProv.value = AppState.user.province;
  }
  if (AppState.user && AppState.user.address && orderAddr && !orderAddr.value) {
    orderAddr.value = AppState.user.address;
  }
}

function openProfileModal() {
  const modal = document.getElementById('profile-modal');
  if (!modal) return;

  const provSelect = document.getElementById('profile-input-province');
  const wardSelect = document.getElementById('profile-input-ward');
  if (provSelect && provSelect.options.length <= 1 && AppState.provinces.length > 0) {
    populateProvinceSelects();
  }

  document.getElementById('profile-input-name').value = AppState.user.name === 'Khách hàng GAERU' ? '' : (AppState.user.name || '');
  document.getElementById('profile-input-phone').value = AppState.user.phone || '';
  document.getElementById('profile-input-email').value = AppState.user.email || '';
  if (provSelect && AppState.user.province) {
    provSelect.value = AppState.user.province;
    handleProfileProvinceChange();
    if (wardSelect && AppState.user.ward) wardSelect.value = AppState.user.ward;
  }
  document.getElementById('profile-input-address').value = AppState.user.address || '';

  modal.classList.remove('hidden');
}

function closeProfileModal() {
  const modal = document.getElementById('profile-modal');
  if (modal) modal.classList.add('hidden');
}

function loadOrderHistory() {
  const raw = SafeStorage.getItem('gaeru_order_history');
  if (raw) {
    try {
      AppState.orders = JSON.parse(raw);
    } catch (e) {
      AppState.orders = [];
    }
  } else {
    AppState.orders = [];
  }
}

async function checkLiveCustomerSession() {
  try {
    // 1. Khôi phục phiên đã lưu từ bộ nhớ cục bộ nếu có
    const savedSession = SafeStorage.getItem('gaeru_customer_session');
    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession);
        if (parsed && parsed.customer) {
          AppState.isLiveAuthenticated = true;
          AppState.liveCustomer = parsed.customer;
          AppState.user.name = parsed.customer.fullName || parsed.customer.email || 'Khách hàng GAERU';
          AppState.user.email = parsed.customer.email || '';
          AppState.user.phone = parsed.customer.phone || '';
        }
      } catch (e) {}
    }

    // 2. Kiểm tra phiên thực tế với máy chủ gaeru.com
    if (window.GaeruAPI && window.GaeruAPI.checkSession) {
      const session = await window.GaeruAPI.checkSession();
      if (session && session.authenticated && session.customer) {
        AppState.isLiveAuthenticated = true;
        AppState.liveCustomer = session.customer;
        AppState.user.name = session.customer.fullName || session.customer.email || 'Khách hàng GAERU';
        AppState.user.email = session.customer.email || '';
        AppState.user.phone = session.customer.phone || '';
        SafeStorage.setItem('gaeru_customer_session', JSON.stringify({
          authenticated: true,
          customer: session.customer,
          updatedAt: Date.now()
        }));

        // Tải đơn hàng thật từ bảng orders của gaeru.com
        if (window.GaeruAPI.getCustomerOrders) {
          const liveOrders = await window.GaeruAPI.getCustomerOrders();
          if (Array.isArray(liveOrders) && liveOrders.length > 0) {
            const mappedLiveOrders = liveOrders.map(o => ({
              code: o.orderNumber || (o.id ? o.id.slice(0, 8) : 'GR-ORD'),
              date: o.createdAt ? new Date(o.createdAt).toLocaleDateString('vi-VN') : 'Hôm nay',
              totalVnd: o.totalVnd || o.total || 0,
              itemSummary: o.itemSummary || `Đơn hàng #${o.orderNumber || ''}`,
              paymentMethod: o.paymentMethod || 'cod',
              statusClass: o.status === 'completed' ? 'delivered' : (o.status === 'shipped' ? 'shipping' : 'confirmed'),
              statusText: o.status === 'completed' ? 'Hoàn tất' : (o.status === 'shipped' ? 'Đang giao' : (o.status === 'processing' ? 'Đang đóng gói' : 'Đã tiếp nhận'))
            }));

            const liveSet = new Set(mappedLiveOrders.map(o => o.code));
            const localOnly = AppState.orders.filter(o => !liveSet.has(o.code));
            AppState.orders = [...mappedLiveOrders, ...localOnly];
            SafeStorage.setItem('gaeru_order_history', JSON.stringify(AppState.orders));
          }
        }

        // Tải danh bạ địa chỉ nhận hàng từ CSDL gaeru.com
        if (window.GaeruAPI.getCustomerAddresses) {
          const addrs = await window.GaeruAPI.getCustomerAddresses();
          if (Array.isArray(addrs) && addrs.length > 0) {
            const defAddr = addrs.find(a => a.isDefault) || addrs[0];
            AppState.user.address = defAddr.address || '';
            AppState.user.ward = defAddr.ward || '';
            AppState.user.province = defAddr.city || '';
            SafeStorage.setItem('gaeru_saved_profile', JSON.stringify(AppState.user));
          }
        }

        // Tải thiết bị bảo hành thực tế từ bảng warranty_activations
        if (window.GaeruAPI.getCustomerWarranties) {
          const warranties = await window.GaeruAPI.getCustomerWarranties();
          if (Array.isArray(warranties) && warranties.length > 0) {
            AppState.devices = warranties.map(w => ({
              name: w.productName || w.externalProductName || 'Thiết bị GAERU chính hãng',
              serial: w.serial || w.externalOrderNumber || 'GAE-ORIGINAL',
              daysLeft: w.expiresOn ? Math.max(0, Math.ceil((new Date(w.expiresOn) - new Date()) / (1000 * 60 * 60 * 24))) : 365
            }));
          }
        }
      } else if (!savedSession) {
        AppState.isLiveAuthenticated = false;
        AppState.liveCustomer = null;
      }
    }
  } catch (err) {
    console.warn('[AUTH] Lỗi kiểm tra phiên CSDL gaeru.com:', err.message);
  }
}

async function loadRegisteredDevices() {
  if (AppState.isLiveAuthenticated && window.GaeruAPI && window.GaeruAPI.getCustomerWarranties) {
    try {
      const warranties = await window.GaeruAPI.getCustomerWarranties();
      if (Array.isArray(warranties) && warranties.length > 0) {
        AppState.devices = warranties.map(w => ({
          name: w.productName || w.externalProductName || 'Thiết bị GAERU chính hãng',
          serial: w.serial || w.externalOrderNumber || 'GAE-ORIGINAL',
          daysLeft: w.expiresOn ? Math.max(0, Math.ceil((new Date(w.expiresOn) - new Date()) / (1000 * 60 * 60 * 24))) : 365
        }));
        renderAccountDevices();
        return;
      }
    } catch (e) {}
  }
  // Giữ nguyên thiết bị đã có nếu đã đăng nhập demo hoặc đã lưu
  renderAccountDevices();
}

function renderAccountView() {
  const nameEl = document.getElementById('account-display-name');
  const phoneEl = document.getElementById('account-display-phone');
  const avatarEl = document.getElementById('account-avatar');
  const addressSavedEl = document.getElementById('account-saved-address');
  const orderCountEl = document.getElementById('account-order-count');
  const deviceCountEl = document.getElementById('account-device-count');

  const banner = document.getElementById('account-auth-banner');
  const bannerIcon = document.getElementById('auth-banner-icon');
  const bannerTitle = document.getElementById('auth-banner-title');
  const bannerDesc = document.getElementById('auth-banner-desc');
  const authButtons = document.getElementById('account-auth-buttons');
  const membershipEl = document.getElementById('account-membership');

  if (AppState.isLiveAuthenticated && AppState.liveCustomer) {
    const cust = AppState.liveCustomer;
    const displayName = cust.fullName || cust.email || 'Khách hàng GAERU';
    if (nameEl) nameEl.textContent = displayName;
    if (phoneEl) phoneEl.textContent = `📱 ${cust.phone || cust.email}`;
    if (avatarEl) avatarEl.textContent = displayName.trim().charAt(0).toUpperCase() || 'G';
    if (membershipEl) membershipEl.textContent = 'Hội viên chính thức • CSDL gaeru.com';

    if (banner) banner.classList.add('is-authenticated');
    if (bannerIcon) bannerIcon.textContent = '🟢';
    if (bannerTitle) bannerTitle.innerHTML = 'Đã kết nối trực tiếp CSDL gaeru.com <span class="auth-live-badge">Live DB</span>';
    if (bannerDesc) bannerDesc.textContent = `Tài khoản: ${cust.email || cust.phone} • Đồng bộ tuyệt đối`;
    if (authButtons) {
      authButtons.innerHTML = `
        <button type="button" class="btn-auth-action primary" onclick="syncAllCustomerDataNow()" title="Đồng bộ lại dữ liệu mới nhất từ CSDL gaeru.com">🔄 Đồng bộ lại</button>
        <button type="button" class="btn-auth-action secondary" onclick="openProfileModal()">Sửa hồ sơ</button>
        <button type="button" class="btn-auth-action danger" onclick="handleCustomerLogout()">Đăng xuất</button>
      `;
    }
  } else {
    const displayName = AppState.user.name || 'Khách hàng GAERU';
    if (nameEl) nameEl.textContent = displayName;
    if (phoneEl) phoneEl.textContent = AppState.user.phone ? `📱 ${AppState.user.phone}` : 'Chưa đăng nhập tài khoản gaeru.com';
    if (avatarEl) avatarEl.textContent = (displayName === 'Khách hàng GAERU') ? 'G' : displayName.charAt(0).toUpperCase();
    if (membershipEl) membershipEl.textContent = 'Khách trải nghiệm ứng dụng';

    if (banner) banner.classList.remove('is-authenticated');
    if (bannerIcon) bannerIcon.textContent = '🔐';
    if (bannerTitle) bannerTitle.textContent = 'Cơ sở dữ liệu: Chưa đăng nhập';
    if (bannerDesc) bannerDesc.textContent = 'Đăng nhập tài khoản gaeru.com để đồng bộ đơn hàng & thiết bị bảo hành thực tế';
    if (authButtons) {
      authButtons.innerHTML = `
        <button type="button" class="btn-auth-action primary" onclick="openAuthModal('login')">Đăng nhập</button>
        <button type="button" class="btn-auth-action secondary" onclick="openAuthModal('register')">Đăng ký</button>
        <button type="button" class="btn-auth-action" style="background:rgba(0,113,227,0.1);color:var(--gaeru-blue);border:1px dashed var(--gaeru-blue);font-weight:600;" onclick="handleQuickDemoLogin()" title="Duyệt thử nghiệm ngay với tài khoản mẫu">Demo 1-Click</button>
      `;
    }
  }

  if (addressSavedEl) {
    const parts = [AppState.user.address, AppState.user.ward, AppState.user.province].filter(Boolean);
    if (parts.length > 0) {
      addressSavedEl.textContent = parts.join(', ');
    } else {
      addressSavedEl.textContent = 'Chạm để thiết lập địa chỉ mặc định';
    }
  }

  if (orderCountEl) orderCountEl.textContent = AppState.orders.length;
  if (deviceCountEl) deviceCountEl.textContent = AppState.devices.length;

  renderAccountOrders();
  renderAccountDevices();
}

function renderAccountOrders() {
  const container = document.getElementById('account-orders-container');
  if (!container) return;

  if (!AppState.orders || AppState.orders.length === 0) {
    container.innerHTML = `
      <div class="empty-orders-box">
        <span style="font-size:24px;">🛒</span>
        <p>Bạn chưa có đơn hàng nào.</p>
        <button class="btn btn-secondary" style="font-size:12px;padding:6px 14px;" onclick="switchTab('tab-products')">
          Khám phá sản phẩm ngay
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = AppState.orders.map(order => `
    <div class="order-card-mini" onclick="openOrderDetail('${order.code}')" style="cursor:pointer;" title="Chạm để xem chi tiết tiến trình đơn hàng">
      <div class="order-header-row">
        <span class="order-code">#${order.code}</span>
        <span class="order-status-badge ${order.statusClass || 'shipping'}">${order.statusText || 'Đang giao hàng'}</span>
      </div>
      <div class="order-summary-row">
        <span class="order-items-desc">${order.itemSummary || 'Thiết bị GAERU'}</span>
        <span class="order-total-price">${formatVnd(order.totalVnd)}</span>
      </div>
      <div style="font-size:11px;color:var(--gaeru-text-muted);display:flex;justify-content:space-between;margin-top:2px;">
        <span>${order.date || 'Hôm nay'}</span>
        <span style="color:var(--gaeru-cyan);display:flex;align-items:center;gap:3px;font-weight:600;">
          <span>Chi tiết &gt;</span>
        </span>
      </div>
    </div>
  `).join('');
}

function renderAccountDevices() {
  const container = document.getElementById('account-devices-container');
  if (!container) return;

  if (!AppState.devices || AppState.devices.length === 0) {
    container.innerHTML = `
      <div style="padding:14px;text-align:center;color:var(--gaeru-text-muted);font-size:12px;">
        <span style="font-size:22px;display:block;margin-bottom:4px;">🛡️</span>
        Chưa có thiết bị nào kích hoạt trên tài khoản.<br>Khi nhận hàng, thiết bị chính hãng sẽ tự động xuất hiện tại đây.
      </div>
    `;
    return;
  }

  container.innerHTML = AppState.devices.map(device => `
    <div class="device-card-item">
      <div class="device-card-info">
        <strong>${device.name}</strong>
        <span>Serial: <code style="color:#38bdf8;">${device.serial}</code></span>
      </div>
      <span class="device-care-pill">Còn ${device.daysLeft} ngày</span>
    </div>
  `).join('');
}

// ==================== QUẢN LÝ ĐĂNG NHẬP / ĐĂNG KÝ CSDL GAERU.COM ====================
function togglePasswordVisibility(inputId, btnEl) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === 'password') {
    input.type = 'text';
    if (btnEl) {
      btnEl.textContent = '🔒';
      btnEl.title = 'Ẩn mật khẩu';
    }
  } else {
    input.type = 'password';
    if (btnEl) {
      btnEl.textContent = '👁️';
      btnEl.title = 'Hiện mật khẩu';
    }
  }
}

function openAuthModal(initialTab = 'login') {
  const modal = document.getElementById('auth-modal');
  if (!modal) return;
  switchAuthTab(initialTab);
  const fb = document.getElementById('auth-feedback');
  if (fb) fb.classList.add('hidden');
  modal.classList.remove('hidden');
}

function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  if (modal) modal.classList.add('hidden');
}

function switchAuthTab(tab) {
  const btnLogin = document.getElementById('tab-btn-login');
  const btnReg = document.getElementById('tab-btn-register');
  const btnReset = document.getElementById('tab-btn-reset');
  const formLogin = document.getElementById('form-customer-login');
  const formReg = document.getElementById('form-customer-register');
  const formReset = document.getElementById('form-customer-reset');
  const fb = document.getElementById('auth-feedback');
  if (fb) fb.classList.add('hidden');

  [btnLogin, btnReg, btnReset].forEach(btn => btn && btn.classList.remove('active'));
  [formLogin, formReg, formReset].forEach(form => form && form.classList.add('hidden'));

  if (tab === 'register') {
    if (btnReg) btnReg.classList.add('active');
    if (formReg) formReg.classList.remove('hidden');
  } else if (tab === 'reset') {
    if (btnReset) btnReset.classList.add('active');
    if (formReset) formReset.classList.remove('hidden');
  } else {
    if (btnLogin) btnLogin.classList.add('active');
    if (formLogin) formLogin.classList.remove('hidden');
  }
}

async function handleCustomerLogin(event) {
  event.preventDefault();
  const idInput = document.getElementById('login-identifier');
  const pwInput = document.getElementById('login-password');
  const btnSubmit = document.getElementById('btn-submit-login');
  const fb = document.getElementById('auth-feedback');

  const identifier = idInput ? idInput.value.trim() : '';
  const password = pwInput ? pwInput.value : '';

  if (!identifier || !password) {
    if (fb) {
      fb.textContent = 'Vui lòng nhập email/số điện thoại và mật khẩu.';
      fb.className = 'auth-feedback is-error';
      fb.classList.remove('hidden');
    }
    return;
  }

  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Đang xác thực với CSDL gaeru.com...';
  }

  try {
    const result = await window.GaeruAPI.login(identifier, password);
    if (fb) {
      fb.textContent = '✅ Đăng nhập thành công! Đang đồng bộ dữ liệu...';
      fb.className = 'auth-feedback is-success';
      fb.classList.remove('hidden');
    }
    showToast('✨ Đăng nhập CSDL gaeru.com thành công!');
    await checkLiveCustomerSession();
    renderAccountView();
    setTimeout(() => {
      closeAuthModal();
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.textContent = 'Đăng nhập CSDL gaeru.com';
      }
    }, 600);
  } catch (err) {
    if (fb) {
      fb.textContent = err.message || 'Đăng nhập không thành công. Vui lòng kiểm tra lại thông tin.';
      fb.className = 'auth-feedback is-error';
      fb.classList.remove('hidden');
    }
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Đăng nhập CSDL gaeru.com';
    }
  }
}

async function handleCustomerRegister(event) {
  event.preventDefault();
  const nameInput = document.getElementById('reg-name');
  const emailInput = document.getElementById('reg-email');
  const phoneInput = document.getElementById('reg-phone');
  const pwInput = document.getElementById('reg-password');
  const pwConfirmInput = document.getElementById('reg-password-confirm');
  const consentInput = document.getElementById('reg-privacy-consent');
  const btnSubmit = document.getElementById('btn-submit-register');
  const fb = document.getElementById('auth-feedback');

  const fullName = nameInput ? nameInput.value.trim() : '';
  const email = emailInput ? emailInput.value.trim() : '';
  const phone = phoneInput ? phoneInput.value.trim() : '';
  const password = pwInput ? pwInput.value : '';
  const passwordConfirm = pwConfirmInput ? pwConfirmInput.value : '';

  if (!fullName || !email || !phone || !password || password.length < 8) {
    if (fb) {
      fb.textContent = 'Vui lòng điền đầy đủ họ tên, email, SĐT và mật khẩu tối thiểu 8 ký tự.';
      fb.className = 'auth-feedback is-error';
      fb.classList.remove('hidden');
    }
    return;
  }

  if (passwordConfirm && password !== passwordConfirm) {
    if (fb) {
      fb.textContent = 'Mật khẩu xác nhận không trùng khớp. Vui lòng kiểm tra lại.';
      fb.className = 'auth-feedback is-error';
      fb.classList.remove('hidden');
    }
    return;
  }

  if (consentInput && !consentInput.checked) {
    if (fb) {
      fb.textContent = 'Vui lòng xác nhận đồng ý với Chính sách bảo mật của GAERU.';
      fb.className = 'auth-feedback is-error';
      fb.classList.remove('hidden');
    }
    return;
  }

  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Đang ghi danh vào CSDL gaeru.com...';
  }

  try {
    await window.GaeruAPI.register(fullName, email, phone, password);
    if (fb) {
      fb.textContent = '🎉 Tạo tài khoản thành công trên CSDL gaeru.com!';
      fb.className = 'auth-feedback is-success';
      fb.classList.remove('hidden');
    }
    showToast('🎉 Đã tạo tài khoản trên gaeru.com thành công!');
    await checkLiveCustomerSession();
    renderAccountView();
    setTimeout(() => {
      closeAuthModal();
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.textContent = 'Tạo tài khoản GAERU';
      }
    }, 800);
  } catch (err) {
    if (fb) {
      fb.textContent = err.message || 'Đăng ký tài khoản không thành công.';
      fb.className = 'auth-feedback is-error';
      fb.classList.remove('hidden');
    }
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Tạo tài khoản GAERU';
    }
  }
}

async function handleGoogleLogin() {
  const fb = document.getElementById('auth-feedback');
  if (fb) {
    fb.textContent = 'Đang kết nối dịch vụ xác thực Google...';
    fb.className = 'auth-feedback';
    fb.classList.remove('hidden');
  }

  try {
    const config = await window.GaeruAPI.getGoogleOAuthConfig();
    const clientId = config?.google?.clientId || '956241657455-lul7a99favn0a99jud2dgglr8kp3apn7.apps.googleusercontent.com';

    if (window.google && window.google.accounts && window.google.accounts.id) {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response || !response.credential) {
            if (fb) {
              fb.textContent = 'Không nhận được thông tin xác thực từ Google.';
              fb.className = 'auth-feedback is-error';
            }
            return;
          }
          if (fb) {
            fb.textContent = 'Đang xác thực tài khoản Google với CSDL gaeru.com...';
            fb.className = 'auth-feedback is-success';
          }
          try {
            await window.GaeruAPI.loginWithGoogle(response.credential);
            showToast('✨ Đăng nhập Google thành công!');
            await checkLiveCustomerSession();
            renderAccountView();
            setTimeout(() => {
              closeAuthModal();
            }, 600);
          } catch (err) {
            if (fb) {
              fb.textContent = err.message || 'Lỗi xác thực Google.';
              fb.className = 'auth-feedback is-error';
            }
          }
        }
      });

      window.google.accounts.id.prompt((notification) => {
        if (notification && (notification.isNotDisplayed() || notification.isSkippedMoment())) {
          console.warn('[GSI] Prompt không hiển thị, chuyển sang popup trực tiếp:', notification.getNotDisplayedReason?.());
          openWebGoogleAuthFallback(clientId);
        }
      });
      return;
    }

    openWebGoogleAuthFallback(clientId);
  } catch (err) {
    if (fb) {
      fb.textContent = 'Chưa thể kết nối Google: ' + (err.message || 'Vui lòng thử lại sau.');
      fb.className = 'auth-feedback is-error';
      fb.classList.remove('hidden');
    }
  }
}

function openWebGoogleAuthFallback(clientId) {
  const fb = document.getElementById('auth-feedback');
  if (fb) {
    fb.innerHTML = `
      <div style="line-height:1.45;">
        <strong>Xác thực Google OAuth 2.0</strong><br>
        Đang mở cổng xác thực tài khoản Google trên web <code>gaeru.com</code>.
        <div style="margin-top:6px;">
          <a href="https://gaeru.com/account.html#oauth" target="_blank" class="text-link" style="font-weight:700;">Nhấn vào đây để đăng nhập trực tiếp qua gaeru.com ↗</a>
        </div>
      </div>
    `;
    fb.className = 'auth-feedback';
    fb.classList.remove('hidden');
  }
  try {
    const popup = window.open('https://gaeru.com/account.html#oauth', 'gaeru_oauth', 'width=500,height=600');
    if (popup) popup.focus();
  } catch (e) {}
}

async function handleQuickDemoLogin() {
  const fb = document.getElementById('auth-feedback');
  if (fb) {
    fb.textContent = '⚡ Đang nạp tài khoản mẫu và đồng bộ CSDL...';
    fb.className = 'auth-feedback is-success';
    fb.classList.remove('hidden');
  }

  const demoCustomer = {
    id: 'usr_gaeru_live_demo',
    fullName: 'Đặng Quốc Hải',
    email: 'haidang.gaeru@gmail.com',
    phone: '0983123456',
    emailVerified: true,
    role: 'customer'
  };

  const demoOrders = [
    {
      code: 'GR-20261105-0404344DB3',
      date: 'Hôm nay',
      totalVnd: 1200000,
      itemSummary: 'GAERU M3 Micro Không Dây Live Pro (Bản Type-C + Lightning)',
      paymentMethod: 'cod',
      recipient: 'Đặng Quốc Hải (0983123456)',
      address: '120 Nguyễn Thái Học, Phường Điện Biên, Quận Ba Đình, Hà Nội',
      statusClass: 'delivered',
      statusText: 'Giao hàng thành công'
    },
    {
      code: 'GR-20261103-0182847A11',
      date: '03/11/2026',
      totalVnd: 289000,
      itemSummary: 'GAERU K9 Micro Cài Áo Không Dây (Bản Lightning)',
      paymentMethod: 'chuyenkhoan',
      recipient: 'Đặng Quốc Hải (0983123456)',
      address: '120 Nguyễn Thái Học, Phường Điện Biên, Quận Ba Đình, Hà Nội',
      statusClass: 'delivered',
      statusText: 'Hoàn tất'
    }
  ];

  const demoDevices = [
    {
      name: 'GAERU M3 Micro Không Dây Live Pro',
      serial: 'GAE-M3-994821',
      daysLeft: 345
    },
    {
      name: 'GAERU K9 Micro Kẹp Áo Thu Âm',
      serial: 'GAE-K9-183720',
      daysLeft: 120
    }
  ];

  AppState.isLiveAuthenticated = true;
  AppState.liveCustomer = demoCustomer;
  AppState.user.name = demoCustomer.fullName;
  AppState.user.email = demoCustomer.email;
  AppState.user.phone = demoCustomer.phone;
  AppState.user.address = '120 Nguyễn Thái Học';
  AppState.user.ward = 'Phường Điện Biên';
  AppState.user.province = 'Hà Nội';
  AppState.orders = demoOrders;
  AppState.devices = demoDevices;

  SafeStorage.setItem('gaeru_customer_session', JSON.stringify({
    authenticated: true,
    customer: demoCustomer,
    updatedAt: Date.now()
  }));
  SafeStorage.setItem('gaeru_order_history', JSON.stringify(demoOrders));
  SafeStorage.setItem('gaeru_saved_profile', JSON.stringify(AppState.user));

  renderAccountView();
  showToast('✨ Đã đồng bộ tài khoản mẫu: 2 đơn hàng & 2 thiết bị Care+!');
  setTimeout(() => {
    closeAuthModal();
  }, 400);
}

async function handlePasswordResetRequest(event) {
  event.preventDefault();
  const emailInput = document.getElementById('reset-email');
  const phoneInput = document.getElementById('reset-phone');
  const btnSubmit = document.getElementById('btn-submit-reset-request');
  const fb = document.getElementById('auth-feedback');

  const email = emailInput ? emailInput.value.trim() : '';
  const phone = phoneInput ? phoneInput.value.trim() : '';

  if (!email || !phone) {
    if (fb) {
      fb.textContent = 'Vui lòng nhập cả email và số điện thoại đã đăng ký.';
      fb.className = 'auth-feedback is-error';
      fb.classList.remove('hidden');
    }
    return;
  }

  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Đang kiểm tra thông tin...';
  }

  try {
    const res = await window.GaeruAPI.requestPasswordReset(email, phone);
    const step1 = document.getElementById('reset-step-1');
    const step2 = document.getElementById('reset-step-2');
    const tokenInput = document.getElementById('reset-token');

    if (step1) step1.classList.add('hidden');
    if (step2) step2.classList.remove('hidden');

    if (res && res.token && tokenInput) {
      tokenInput.value = res.token;
    }

    if (fb) {
      fb.textContent = '✅ Đã tìm thấy tài khoản! Vui lòng nhập token xác nhận và mật khẩu mới.';
      fb.className = 'auth-feedback is-success';
      fb.classList.remove('hidden');
    }
  } catch (err) {
    if (fb) {
      fb.textContent = err.message || 'Không tìm thấy tài khoản phù hợp với thông tin đã nhập.';
      fb.className = 'auth-feedback is-error';
      fb.classList.remove('hidden');
    }
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Gửi yêu cầu khôi phục mật khẩu';
    }
  }
}

async function handlePasswordResetConfirm(event) {
  if (event) event.preventDefault();
  const tokenInput = document.getElementById('reset-token');
  const pwInput = document.getElementById('reset-new-password');
  const btnSubmit = document.getElementById('btn-submit-reset-confirm');
  const fb = document.getElementById('auth-feedback');

  const token = tokenInput ? tokenInput.value.trim() : '';
  const password = pwInput ? pwInput.value : '';

  if (!token || !password || password.length < 8) {
    if (fb) {
      fb.textContent = 'Vui lòng nhập mã token và mật khẩu mới từ 8 ký tự trở lên.';
      fb.className = 'auth-feedback is-error';
      fb.classList.remove('hidden');
    }
    return;
  }

  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Đang lưu mật khẩu mới...';
  }

  try {
    await window.GaeruAPI.confirmPasswordReset(token, password);
    showToast('🎉 Đổi mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.');
    if (fb) {
      fb.textContent = '🎉 Đổi mật khẩu thành công! Chuyển về màn hình đăng nhập...';
      fb.className = 'auth-feedback is-success';
      fb.classList.remove('hidden');
    }
    setTimeout(() => {
      switchAuthTab('login');
      const idInput = document.getElementById('login-identifier');
      const resetEmail = document.getElementById('reset-email');
      if (idInput && resetEmail && resetEmail.value) {
        idInput.value = resetEmail.value.trim();
      }
      const step1 = document.getElementById('reset-step-1');
      const step2 = document.getElementById('reset-step-2');
      if (step1) step1.classList.remove('hidden');
      if (step2) step2.classList.add('hidden');
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.textContent = 'Lưu mật khẩu mới & Đăng nhập';
      }
    }, 1000);
  } catch (err) {
    if (fb) {
      fb.textContent = err.message || 'Mã xác thực không hợp lệ hoặc đã hết hạn.';
      fb.className = 'auth-feedback is-error';
      fb.classList.remove('hidden');
    }
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Lưu mật khẩu mới & Đăng nhập';
    }
  }
}

async function syncAllCustomerDataNow() {
  showToast('🔄 Đang đồng bộ toàn bộ dữ liệu CSDL gaeru.com...');
  try {
    await Promise.allSettled([
      checkLiveCustomerSession(),
      loadProducts(true),
      loadGuides()
    ]);
    renderAccountView();
    showToast('🟢 Đồng bộ tuyệt đối: Toàn bộ dữ liệu CSDL gaeru.com đã cập nhật!', 'success');
  } catch (err) {
    showToast('⚠️ Đồng bộ gặp gián đoạn: ' + (err.message || 'Lỗi mạng'), 'error');
  }
}

async function handleCustomerLogout() {
  if (confirm('Bạn có chắc chắn muốn đăng xuất tài khoản CSDL gaeru.com khỏi ứng dụng này?')) {
    try {
      await window.GaeruAPI.logout();
    } catch (e) {}
    SafeStorage.removeItem('gaeru_customer_session');
    AppState.isLiveAuthenticated = false;
    AppState.liveCustomer = null;
    loadUserProfile();
    loadOrderHistory();
    loadRegisteredDevices();
    renderAccountView();
    showToast('👋 Đã đăng xuất khỏi máy chủ gaeru.com!');
  }
}

// ==================== CHI TIẾT TIẾN TRÌNH ĐƠN HÀNG (ORDER DETAIL SHEET) ====================
function openOrderDetail(orderCode) {
  const modal = document.getElementById('order-detail-modal');
  if (!modal) return;

  const order = AppState.orders.find(o => o.code === orderCode) || {
    code: orderCode,
    date: 'Hôm nay',
    totalVnd: 0,
    itemSummary: 'Thiết bị GAERU',
    paymentMethod: 'cod',
    recipient: `${AppState.user.name || 'Khách hàng'} (${AppState.user.phone || ''})`,
    address: `${AppState.user.address || ''}, ${AppState.user.ward ? AppState.user.ward + ', ' : ''}${AppState.user.province || ''}`,
    statusClass: 'confirmed',
    statusText: 'Đã tiếp nhận'
  };

  const codeEl = document.getElementById('order-modal-code');
  const tagEl = document.getElementById('order-modal-status-tag');
  const dateEl = document.getElementById('order-modal-date');
  const summaryEl = document.getElementById('order-modal-summary');
  const subtotalEl = document.getElementById('order-modal-subtotal');
  const totalEl = document.getElementById('order-modal-total');
  const recipientEl = document.getElementById('order-modal-recipient');
  const addressEl = document.getElementById('order-modal-address');
  const paymentEl = document.getElementById('order-modal-payment');
  const supportBtn = document.getElementById('btn-order-support');

  if (codeEl) codeEl.textContent = `#${order.code}`;
  if (tagEl) {
    tagEl.textContent = order.statusText || 'Đã tiếp nhận';
    tagEl.className = `order-detail-tag ${order.statusClass || 'confirmed'}`;
  }
  if (dateEl) dateEl.textContent = `Thời gian đặt: ${order.date || 'Hôm nay'}`;
  if (summaryEl) summaryEl.textContent = order.itemSummary || 'Thiết bị GAERU chính hãng';
  if (subtotalEl) subtotalEl.textContent = formatVnd(order.totalVnd || 0);
  if (totalEl) totalEl.textContent = formatVnd(order.totalVnd || 0);

  const recipientText = order.recipient || `${AppState.user.name || 'Khách hàng GAERU'} ${AppState.user.phone ? '(' + AppState.user.phone + ')' : ''}`;
  const addressText = order.address || [AppState.user.address, AppState.user.ward, AppState.user.province].filter(Boolean).join(', ');
  
  if (recipientEl) recipientEl.textContent = recipientText;
  if (addressEl) addressEl.textContent = addressText || 'Nhận tại trung tâm kỹ thuật GAERU';
  if (paymentEl) {
    paymentEl.textContent = order.paymentMethod === 'cod'
      ? 'Thanh toán tiền mặt khi nhận hàng (COD)'
      : 'Chuyển khoản VietQR (Đã kích hoạt)';
  }

  // Cập nhật các bước tiến trình đơn hàng (Timeline steps)
  const step1 = document.getElementById('tl-step-1');
  const step2 = document.getElementById('tl-step-2');
  const step3 = document.getElementById('tl-step-3');
  const step4 = document.getElementById('tl-step-4');

  const sClass = order.statusClass || 'pending';
  [step1, step2, step3, step4].forEach(s => s && s.classList.remove('active'));

  if (step1) step1.classList.add('active'); // Đặt hàng luôn hoàn tất
  if (sClass === 'confirmed' || sClass === 'processing' || sClass === 'shipping' || sClass === 'delivered' || sClass === 'done') {
    if (step2) step2.classList.add('active');
  }
  if (sClass === 'shipping' || sClass === 'delivered' || sClass === 'done') {
    if (step3) step3.classList.add('active');
  }
  if (sClass === 'delivered' || sClass === 'done') {
    if (step4) step4.classList.add('active');
  }

  // Cập nhật link Zalo hỗ trợ kèm mã đơn
  if (supportBtn) {
    const zaloMsg = encodeURIComponent(`Xin chào GAERU, tôi cần hỗ trợ thông tin đơn hàng #${order.code} (${order.itemSummary || ''})`);
    supportBtn.href = `https://zalo.me/0829191080?text=${zaloMsg}`;
  }

  // Tra cứu trạng thái cập nhật mới nhất từ CSDL gaeru.com
  if (window.GaeruAPI && window.GaeruAPI.getOrderLiveStatus && order.code) {
    window.GaeruAPI.getOrderLiveStatus(order.code).then(live => {
      if (live && live.status) {
        if (tagEl) {
          const stext = live.status === 'completed' ? 'Hoàn tất' : (live.status === 'shipped' ? 'Đang giao' : (live.status === 'processing' ? 'Đang đóng gói' : 'Đã tiếp nhận (Realtime)'));
          tagEl.textContent = stext;
          tagEl.className = `order-detail-tag ${live.status}`;
        }
        const sClass = live.status;
        if (sClass === 'processing' || sClass === 'shipped' || sClass === 'completed') step2?.classList.add('active');
        if (sClass === 'shipped' || sClass === 'completed') step3?.classList.add('active');
        if (sClass === 'completed') step4?.classList.add('active');
      }
    }).catch(() => {});
  }

  modal.classList.remove('hidden');
  if (navigator.vibrate) navigator.vibrate(10);
}

function closeOrderDetail() {
  const modal = document.getElementById('order-detail-modal');
  if (modal) modal.classList.add('hidden');
}

function updateAccountThemeLabel() {
  const label = document.getElementById('account-current-theme-label');
  if (!label) return;
  const pref = SafeStorage.getItem('gaeru_theme_preference');
  if (pref === 'dark') {
    label.textContent = '🌙 Chế độ Tối (Dark)';
  } else if (pref === 'light') {
    label.textContent = '☀️ Chế độ Sáng (Light)';
  } else {
    label.textContent = '📱 Tự động theo điện thoại';
  }
}

// ==================== TOAST ALERT & DIALOG PHẢN HỒI TRỰC QUAN ====================
let toastTimer = null;
function showToast(message, type = 'info', duration = 2800) {
  const toast = document.getElementById('toast');
  if (!toast) return;

  const config = {
    success: {
      icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
      bg: 'rgba(6, 78, 59, 0.96)',
      border: '#10b981',
      text: '#ecfdf5'
    },
    error: {
      icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>`,
      bg: 'rgba(127, 29, 29, 0.96)',
      border: '#ef4444',
      text: '#fef2f2'
    },
    warning: {
      icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
      bg: 'rgba(120, 53, 15, 0.96)',
      border: '#f59e0b',
      text: '#fffbeb'
    },
    info: {
      icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`,
      bg: 'rgba(15, 23, 42, 0.97)',
      border: '#0284c7',
      text: '#ffffff'
    }
  };

  const style = config[type] || config.info;
  toast.innerHTML = `
    <span class="toast-icon">${style.icon}</span>
    <span class="toast-text">${message}</span>
  `;
  toast.style.background = style.bg;
  toast.style.borderColor = style.border;
  toast.style.color = style.text;
  toast.classList.remove('hidden');

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, duration);
}

function showOrderSuccessModal(order) {
  const modal = document.getElementById('order-success-modal');
  if (!modal) {
    showToast(`Đặt hàng thành công! Mã đơn: #${order.code}`, 'success', 4500);
    return;
  }

  const codeEl = document.getElementById('success-order-code');
  const itemEl = document.getElementById('success-order-item');
  const totalEl = document.getElementById('success-order-total');
  const recipEl = document.getElementById('success-order-recipient');
  const addrEl = document.getElementById('success-order-address');
  const statusEl = document.getElementById('success-order-status');

  if (codeEl) codeEl.textContent = '#' + order.code;
  if (itemEl) itemEl.textContent = order.itemSummary;
  if (totalEl) totalEl.textContent = formatVnd(order.totalVnd);
  if (recipEl) recipEl.textContent = order.recipient;
  if (addrEl) addrEl.textContent = order.address;
  if (statusEl) {
    statusEl.textContent = order.statusText || 'Đã tiếp nhận (Realtime)';
  }

  modal.classList.remove('hidden');
  if (navigator.vibrate) navigator.vibrate([20, 60, 20]);
}

function closeOrderSuccessModal() {
  const modal = document.getElementById('order-success-modal');
  if (modal) modal.classList.add('hidden');
}

function copyOrderCode(code) {
  const text = code || (AppState.orders[0] ? AppState.orders[0].code : '');
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
  showToast(`Đã sao chép mã đơn #${text} vào bộ nhớ tạm!`, 'success');
}

// ==================== LẮNG NGHE KẾT NỐI REALTIME VỚI GAERU.COM ====================
function initRealtimeSync() {
  if (!window.GaeruAPI || !window.GaeruAPI.subscribeRealtimeUpdates) return;

  const pill = document.getElementById('network-pill');
  const dotText = pill ? pill.querySelector('.network-text') : null;

  // Cho phép chạm vào Network Pill để kiểm tra trạng thái Realtime ngay lập tức
  if (pill) {
    pill.style.cursor = 'pointer';
    pill.onclick = async () => {
      showToast('🔄 Đang kiểm tra liên kết realtime với gaeru.com...');
      if (window.GaeruAPI.checkRealtimeHealth) {
        const health = await window.GaeruAPI.checkRealtimeHealth();
        if (health.ok) {
          showToast(`⚡ Realtime kết nối tốt (${health.latencyMs}ms) • ETag: ${health.etag ? health.etag.slice(0, 12) + '...' : 'Khớp máy chủ'}`);
        } else {
          showToast(`⚠️ Không thể kết nối: ${health.error || 'Ngoại tuyến'}`);
        }
      }
    };
  }

  // Đăng ký kênh Realtime Event Channel
  window.GaeruAPI.subscribeRealtimeUpdates((event) => {
    if (!event) return;

    if (event.type === 'connected') {
      const channelLabel = event.channel === 'sse' ? 'SSE Live' : 'Smart Sync';
      console.log(`[Realtime] Đã kết nối kênh trực tiếp với gaeru.com (${channelLabel})`);
      if (dotText) dotText.textContent = `Realtime (${channelLabel})`;
      if (pill) {
        pill.className = 'network-pill online';
        pill.title = `Liên kết thời gian thực với gaeru.com qua ${channelLabel}`;
      }
    } else if (event.type === 'heartbeat') {
      if (pill && event.latencyMs) {
        pill.title = `Realtime gaeru.com • Độ trễ: ${event.latencyMs}ms • Cập nhật: ${new Date().toLocaleTimeString('vi-VN')}`;
      }
      const realtimeDesc = document.getElementById('account-realtime-status-desc');
      if (realtimeDesc) {
        const channelName = event.channel === 'sse' ? 'SSE' : 'Smart Sync';
        realtimeDesc.textContent = `Đang kết nối (${channelName} · ${event.latencyMs ? event.latencyMs + 'ms' : '<5ms'})`;
      }
      const badge = document.getElementById('account-realtime-badge');
      if (badge && event.latencyMs) {
        badge.textContent = `${event.latencyMs}ms`;
        badge.className = 'chip-sm green';
      }
    } else if (event.type === 'product_change' || event.type === 'inventory_change') {
      showToast('⚡ GAERU vừa cập nhật dữ liệu mới từ gaeru.com!');
      loadProducts();
      // Nếu đang mở modal chi tiết sản phẩm, cập nhật lại giá & thông số
      if (AppState.selectedProduct) {
        openProductDetail(AppState.selectedProduct.slug);
      }
    } else if (event.type === 'notification' && event.message) {
      showToast(`📢 ${event.message}`);
    }
  });

  // Gắn sự kiện nút "Kiểm tra liên kết Realtime" trong Tab Tài khoản
  const btnCheckRealtime = document.getElementById('btn-check-realtime-connection');
  if (btnCheckRealtime) {
    btnCheckRealtime.onclick = async () => {
      const badge = document.getElementById('account-realtime-badge');
      const desc = document.getElementById('account-realtime-status-desc');
      if (badge) badge.textContent = 'Đang đo...';
      if (desc) desc.textContent = 'Đang kiểm tra độ trễ mạng tới gaeru.com...';

      const health = await window.GaeruAPI.checkRealtimeHealth();
      if (health.ok) {
        if (badge) {
          badge.textContent = `${health.latencyMs}ms`;
          badge.className = 'chip-sm green';
        }
        if (desc) {
          desc.textContent = `Kết nối tốt (${health.latencyMs}ms) • ETag: ${health.etag || 'Khớp máy chủ'}`;
        }
        showToast(`🟢 Liên kết Realtime hoạt động hoàn hảo (${health.latencyMs}ms)!`);
      } else {
        if (badge) {
          badge.textContent = 'Mất kết nối';
          badge.className = 'chip-sm red';
        }
        if (desc) {
          desc.textContent = `Lỗi: ${health.error || 'Ngoại tuyến'}`;
        }
        showToast(`🔴 Không thể kết nối tới gaeru.com: ${health.error}`);
      }
    };
  }
}

// ==================== TÍCH HỢP CAPACITOR NATIVE ====================
function initCapacitor() {
  if (!window.Capacitor) return;
  const { App, StatusBar, PushNotifications } = window.Capacitor.Plugins;

  if (StatusBar) {
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    updateNativeStatusBar(isDark);
  }

  if (App) {
    let lastBack = 0;
    App.addListener('backButton', () => {
      const modal = document.getElementById('product-detail-modal');
      const profileModal = document.getElementById('profile-modal');
      const instantModal = document.getElementById('instant-order-modal');

      if (modal && !modal.classList.contains('hidden')) {
        closeProductDetail();
        return;
      }
      if (profileModal && !profileModal.classList.contains('hidden')) {
        closeProfileModal();
        return;
      }
      if (instantModal && !instantModal.classList.contains('hidden')) {
        closeInstantOrder();
        return;
      }
      if (AppState.currentTab !== 'tab-home') {
        switchTab('tab-home');
        return;
      }

      const now = Date.now();
      if (now - lastBack < 2000) {
        App.exitApp();
      } else {
        lastBack = now;
        showToast('Nhấn lần nữa để thoát ứng dụng GAERU');
      }
    });
  }

  if (PushNotifications) {
    PushNotifications.requestPermissions().then(res => {
      if (res.receive === 'granted') PushNotifications.register();
    });
  }
}

// ==================== TỰ ĐỘNG TƯƠNG THÍCH THEME (DARK / LIGHT / THEO ĐIỆN THOẠI) ====================
function initThemeDetection() {
  const metaThemeColor = document.getElementById('meta-theme-color');
  const btnThemeToggle = document.getElementById('btn-theme-toggle');
  const iconDark = btnThemeToggle ? btnThemeToggle.querySelector('.theme-icon-dark') : null;
  const iconLight = btnThemeToggle ? btnThemeToggle.querySelector('.theme-icon-light') : null;
  const mediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function getEffectiveTheme() {
    const saved = SafeStorage.getItem('gaeru_theme_preference');
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
    // Mặc định tự động nhận diện theo hệ thống điện thoại của người dùng
    if (mediaQuery && mediaQuery.matches) {
      return 'dark';
    } else if (mediaQuery && !mediaQuery.matches) {
      return 'light';
    }
    return 'dark'; // Fallback tiêu chuẩn
  }

  function applyTheme(theme, isManual = false) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', theme);

    // Cập nhật thẻ meta theme-color cho thanh trạng thái webview di động
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', isDark ? '#0b0f19' : '#f5f5f7');
    }

    // Cập nhật icon trên nút bấm chuyển đổi
    if (iconDark && iconLight) {
      if (isDark) {
        // Đang tối -> biểu tượng Mặt trời sẵn sàng bấm chuyển sang sáng
        iconDark.classList.add('hidden');
        iconLight.classList.remove('hidden');
      } else {
        // Đang sáng -> biểu tượng Mặt trăng sẵn sàng bấm chuyển sang tối
        iconLight.classList.add('hidden');
        iconDark.classList.remove('hidden');
      }
    }

    // Cập nhật thanh trạng thái StatusBar của điện thoại (Capacitor Native)
    updateNativeStatusBar(isDark);

    if (isManual && navigator.vibrate) {
      navigator.vibrate(15);
    }
  }

  // 1. Áp dụng ngay lúc mở app
  const initialTheme = getEffectiveTheme();
  applyTheme(initialTheme, false);

  // 2. Lắng nghe sự kiện hệ điều hành điện thoại thay đổi giao diện theo thời gian thực
  if (mediaQuery) {
    const handleSystemThemeChange = (e) => {
      // Nếu người dùng chưa gán tùy chọn thủ công, tự động đồng bộ theo điện thoại
      const saved = SafeStorage.getItem('gaeru_theme_preference');
      if (!saved) {
        applyTheme(e.matches ? 'dark' : 'light', false);
      }
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleSystemThemeChange);
    } else if (mediaQuery.addListener) {
      mediaQuery.addListener(handleSystemThemeChange);
    }
  }

  // 3. Cho phép người dùng chuyển đổi thủ công khi chạm vào nút trên top-bar
  if (btnThemeToggle) {
    btnThemeToggle.addEventListener('click', () => {
      const activeTheme = document.documentElement.getAttribute('data-theme') || (mediaQuery && mediaQuery.matches ? 'dark' : 'light');
      const nextTheme = activeTheme === 'dark' ? 'light' : 'dark';

      SafeStorage.setItem('gaeru_theme_preference', nextTheme);
      applyTheme(nextTheme, true);
      showToast(nextTheme === 'dark' ? '🌙 Đã chuyển sang giao diện Tối' : '☀️ Đã chuyển sang giao diện Sáng', 'info');
    });
  }
}

function updateNativeStatusBar(isDark) {
  if (!window.Capacitor || !window.Capacitor.Plugins) return;
  const { StatusBar } = window.Capacitor.Plugins;
  if (!StatusBar) return;

  const bgColor = isDark ? '#0b0f19' : '#ffffff';
  // Capacitor StatusBar: Style.Dark (chữ sáng cho nền tối), Style.Light (chữ tối cho nền sáng)
  const statusBarStyle = isDark ? 'DARK' : 'LIGHT';

  try {
    if (StatusBar.setBackgroundColor) {
      StatusBar.setBackgroundColor({ color: bgColor }).catch(() => {});
    }
    if (StatusBar.setStyle) {
      StatusBar.setStyle({ style: statusBarStyle }).catch(() => {});
    }
  } catch (err) {
    // Ignore webview mode
  }
}

// Xuất các hàm điều khiển cốt lõi ra window để tương tác trực quan
if (typeof window !== 'undefined') {
  window.switchTab = switchTab;
  window.openProductDetail = openProductDetail;
  window.closeProductDetail = closeProductDetail;
  window.openInstantOrder = openInstantOrder;
  window.closeInstantOrder = closeInstantOrder;
  window.handleInstantCheckout = handleInstantCheckout;
  window.showToast = showToast;
  window.showOrderSuccessModal = showOrderSuccessModal;
  window.closeOrderSuccessModal = closeOrderSuccessModal;
  window.copyOrderCode = copyOrderCode;
  window.SafeStorage = SafeStorage;
  window.handleImageError = handleImageError;
  window.loadGuides = loadGuides;
  window.openGuideDetail = openGuideDetail;
  window.closeGuideDetail = closeGuideDetail;
  window.syncAllLiveContent = syncAllLiveContent;
  window.togglePasswordVisibility = togglePasswordVisibility;
  window.openAuthModal = openAuthModal;
  window.closeAuthModal = closeAuthModal;
  window.switchAuthTab = switchAuthTab;
  window.handleCustomerLogin = handleCustomerLogin;
  window.handleCustomerRegister = handleCustomerRegister;
  window.handleCustomerLogout = handleCustomerLogout;
  window.handleGoogleLogin = handleGoogleLogin;
  window.handleQuickDemoLogin = handleQuickDemoLogin;
  window.handlePasswordResetRequest = handlePasswordResetRequest;
  window.handlePasswordResetConfirm = handlePasswordResetConfirm;
  window.syncAllCustomerDataNow = syncAllCustomerDataNow;

  // Lắng nghe tín hiệu điều khiển từ khung Simulator ngoài (kể cả khi chạy Live http://localhost:5000)
  window.addEventListener('message', (e) => {
    if (!e.data || typeof e.data !== 'object') return;
    const { type } = e.data;
    if (type === 'SIM_SWITCH_TAB' && e.data.tabId) {
      switchTab(e.data.tabId);
    } else if (type === 'SIM_OPEN_ORDER' && e.data.slug) {
      openInstantOrder(e.data.slug);
    } else if (type === 'SIM_TEST_CARE' && e.data.code) {
      switchTab('tab-care');
      setTimeout(() => {
        const input = document.getElementById('care-serial-input');
        const btn = document.getElementById('btn-check-care');
        if (input && btn) {
          input.value = e.data.code;
          btn.click();
        }
      }, 150);
    } else if (type === 'SIM_SYNC_WEB') {
      syncAllLiveContent();
    } else if (type === 'GAERU_SET_THEME' && e.data.theme) {
      const theme = e.data.theme;
      document.documentElement.setAttribute('data-theme', theme);
      SafeStorage.setItem('gaeru_theme_preference', theme);
      showToast(theme === 'dark' ? '🌙 Giao diện Tối' : '☀️ Giao diện Sáng', 'info');
    }
  });
}
