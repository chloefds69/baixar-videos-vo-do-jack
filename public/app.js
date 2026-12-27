(() => {
  const CATEGORIES = {
    all: { id: 'all', name: 'Todos os Desenhos', icon: '🌟', theme: 'theme-all', badgeClass: '' },
    long5h: { id: 'long5h', name: 'Vídeos de 5h+', icon: '⏰', theme: 'theme-long5h', badgeClass: '' },
    peppa: { id: 'peppa', name: 'Peppa Pig', icon: '🐷', theme: 'theme-peppa', badgeClass: 'cat-peppa' },
    bluey: { id: 'bluey', name: 'Bluey', icon: '💙', theme: 'theme-bluey', badgeClass: 'cat-bita' },
    masha: { id: 'masha', name: 'Masha e o Urso', icon: '🐻', theme: 'theme-masha', badgeClass: 'cat-luna' },
    luna: { id: 'luna', name: 'O Show da Luna!', icon: '🚀', theme: 'theme-luna', badgeClass: 'cat-luna' },
    bita: { id: 'bita', name: 'Mundo Bita', icon: '🎩', theme: 'theme-bita', badgeClass: 'cat-bita' },
    offline: { id: 'offline', name: 'Baixados (Offline)', icon: '📱', theme: 'theme-offline', badgeClass: '' },
    outros: { id: 'outros', name: 'Outros Desenhos', icon: '🎈', theme: 'theme-outros', badgeClass: '' }
  };

  const state = {
    serverOnline: true,
    serverMode: 'local', // 'local' | 'cloud'
    catalogVideos: [],
    serverVideos: [],
    serverJobs: [],
    offlineVideos: new Map(), // id -> meta
    activeDownloads: new Map(), // id -> { percent, downloadedBytes, totalBytes, controller }
    selectedCategory: 'all', // 'all' | 'luna' | 'bita' | 'peppa' | 'offline' | 'outros'
    currentVideo: null,
    pendingUninstallVideo: null,
    pendingYtDownloadVideo: null,
    pendingUploadYoutubeId: '',
    jobsTimer: null
  };

  // DOM refs
  const categoryGrid = document.getElementById('categoryGrid');
  const activeCategoryLabel = document.getElementById('activeCategoryLabel');
  const videosCountBadge = document.getElementById('videosCountBadge');
  const videoGrid = document.getElementById('videoGrid');
  const emptyState = document.getElementById('emptyState');
  const emptyTitle = document.getElementById('emptyTitle');
  const emptyDesc = document.getElementById('emptyDesc');
  const emptyActionBtn = document.getElementById('emptyActionBtn');

  const networkStatus = document.getElementById('networkStatus');
  const networkStatusText = document.getElementById('networkStatusText');
  const offlineSetupBanner = document.getElementById('offlineSetupBanner');
  const openConnectTabBtn = document.getElementById('openConnectTabBtn');
  const storageMini = document.getElementById('storageMini');

  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const themeToggleText = document.getElementById('themeToggleText');
  const refreshBtn = document.getElementById('refreshBtn');

  const familyHoldBtn = document.getElementById('familyHoldBtn');
  const familyHoldFill = document.getElementById('familyHoldFill');
  const familyModal = document.getElementById('familyModal');
  const closeFamilyModalBtn = document.getElementById('closeFamilyModalBtn');

  // Uninstall confirm modal
  const uninstallModal = document.getElementById('uninstallModal');
  const uninstallModalDesc = document.getElementById('uninstallModalDesc');
  const confirmUninstallBtn = document.getElementById('confirmUninstallBtn');
  const cancelUninstallBtn = document.getElementById('cancelUninstallBtn');

  // YouTube download help modal (cloud mode)
  const ytDownloadModal = document.getElementById('ytDownloadModal');
  const closeYtDownloadModalBtn = document.getElementById('closeYtDownloadModalBtn');
  const ytDownloadVideoTitle = document.getElementById('ytDownloadVideoTitle');
  const ytDlPlayNowBtn = document.getElementById('ytDlPlayNowBtn');
  const ytDlOpenYoutubeBtn = document.getElementById('ytDlOpenYoutubeBtn');
  const ytDlCopyLinkBtn = document.getElementById('ytDlCopyLinkBtn');
  const ytDlUploadMp4Btn = document.getElementById('ytDlUploadMp4Btn');

  // Family forms
  const youtubeForm = document.getElementById('youtubeForm');
  const ytCategory = document.getElementById('ytCategory');
  const ytUrl = document.getElementById('ytUrl');
  const ytTitle = document.getElementById('ytTitle');
  const ytQuality = document.getElementById('ytQuality');
  const ytQualityField = document.getElementById('ytQualityField');
  const ytModeHint = document.getElementById('ytModeHint');
  const ytSubmitBtn = document.getElementById('ytSubmitBtn');
  const jobsList = document.getElementById('jobsList');

  const uploadForm = document.getElementById('uploadForm');
  const uploadCategory = document.getElementById('uploadCategory');
  const uploadFile = document.getElementById('uploadFile');
  const uploadTitle = document.getElementById('uploadTitle');
  const uploadSubmitBtn = document.getElementById('uploadSubmitBtn');
  const uploadProgressBox = document.getElementById('uploadProgressBox');
  const uploadPercent = document.getElementById('uploadPercent');
  const uploadFill = document.getElementById('uploadFill');

  const qrImage = document.getElementById('qrImage');
  const lanUrlText = document.getElementById('lanUrlText');
  const lanUrlInline = document.getElementById('lanUrlInline');
  const copyLanUrlBtn = document.getElementById('copyLanUrlBtn');
  const localChromeFlagCard = document.getElementById('localChromeFlagCard');
  const storageDetailText = document.getElementById('storageDetailText');
  const storageBarFill = document.getElementById('storageBarFill');
  const swStatusText = document.getElementById('swStatusText');
  const manageList = document.getElementById('manageList');

  // Calm Player
  const playerOverlay = document.getElementById('playerOverlay');
  const playerTitle = document.getElementById('playerTitle');
  const videoPlayer = document.getElementById('videoPlayer');
  const ytPlayerWrap = document.getElementById('ytPlayerWrap');
  const videoControlsBar = document.getElementById('videoControlsBar');
  const ytControlsBar = document.getElementById('ytControlsBar');
  const openInYtPlayerBtn = document.getElementById('openInYtPlayerBtn');
  const ytFullscreenBtn = document.getElementById('ytFullscreenBtn');
  const closePlayerBtn = document.getElementById('closePlayerBtn');
  const lockScreenBtn = document.getElementById('lockScreenBtn');
  const unlockHoldBtn = document.getElementById('unlockHoldBtn');
  const unlockHoldFill = document.getElementById('unlockHoldFill');
  const restartBtn = document.getElementById('restartBtn');
  const back15Btn = document.getElementById('back15Btn');
  const playPauseBtn = document.getElementById('playPauseBtn');
  const fwd15Btn = document.getElementById('fwd15Btn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const toastEl = document.getElementById('toast');

  // --- Utilities ---
  let toastTimeout = null;
  function showToast(msg, ms = 3400) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b <= 0) return '';
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function inferCategory(title, explicit) {
    if (explicit && ['luna', 'bita', 'peppa', 'bluey', 'masha', 'outros'].includes(String(explicit).toLowerCase())) {
      return String(explicit).toLowerCase();
    }
    const t = String(title || '').toLowerCase();
    if (t.includes('luna')) return 'luna';
    if (t.includes('bita')) return 'bita';
    if (t.includes('peppa')) return 'peppa';
    if (t.includes('bluey')) return 'bluey';
    if (t.includes('masha')) return 'masha';
    return 'outros';
  }

  function getCategoryInfo(catId) {
    return CATEGORIES[catId] || CATEGORIES.outros;
  }

  function getSavedPosition(videoId) {
    try {
      const val = Number(localStorage.getItem(`pos:${videoId}`) || '0');
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch {
      return 0;
    }
  }

  function savePosition(videoId, seconds) {
    try {
      if (seconds > 5) {
        localStorage.setItem(`pos:${videoId}`, String(Math.floor(seconds)));
      }
    } catch {}
  }

  // --- Theme (Dia Suave / Noite Suave) ---
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    themeToggleText.textContent = theme === 'night' ? '☀️ Dia Suave' : '🌙 Noite';
    try { localStorage.setItem('cantinho-theme', theme); } catch {}
  }

  const savedTheme = (() => {
    try { return localStorage.getItem('cantinho-theme') || 'day'; } catch { return 'day'; }
  })();
  applyTheme(savedTheme);

  themeToggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'night' ? 'day' : 'night');
  });

  refreshBtn?.addEventListener('click', async () => {
    refreshBtn.disabled = true;
    await Promise.all([loadCatalogVideos(), loadOfflineVideos(), loadServerVideos()]);
    renderAll();
    refreshStorageUI();
    refreshBtn.disabled = false;
    showToast(state.serverOnline ? 'Lista de desenhos atualizada!' : 'Sem internet — mostrando desenhos baixados.');
  });

  // --- Press-and-hold helper (child-safe protection) ---
  function attachHoldButton(btn, fillEl, durationMs, onComplete, hintText) {
    let rafId = null;
    let startTime = 0;
    let triggered = false;

    const reset = () => {
      cancelAnimationFrame(rafId);
      rafId = null;
      fillEl.style.width = '0%';
    };

    const start = (e) => {
      if (e.type === 'mousedown' && e.button !== 0) return;
      e.preventDefault();
      triggered = false;
      startTime = performance.now();

      const step = (now) => {
        const elapsed = now - startTime;
        const pct = Math.min(100, (elapsed / durationMs) * 100);
        fillEl.style.width = `${pct}%`;
        if (elapsed >= durationMs) {
          triggered = true;
          reset();
          onComplete();
        } else {
          rafId = requestAnimationFrame(step);
        }
      };
      rafId = requestAnimationFrame(step);
    };

    const cancel = () => {
      if (!triggered && startTime > 0 && performance.now() - startTime < durationMs && hintText) {
        showToast(hintText, 2400);
      }
      startTime = 0;
      reset();
    };

    btn.addEventListener('mousedown', start);
    btn.addEventListener('touchstart', start, { passive: false });
    btn.addEventListener('mouseup', cancel);
    btn.addEventListener('mouseleave', reset);
    btn.addEventListener('touchend', cancel);
    btn.addEventListener('touchcancel', reset);
  }

  attachHoldButton(
    familyHoldBtn,
    familyHoldFill,
    1000,
    () => openFamilyModal('youtube'),
    'Segure o botão "Área da Família" por 1 segundo para abrir'
  );

  attachHoldButton(
    unlockHoldBtn,
    unlockHoldFill,
    2000,
    () => {
      playerOverlay.classList.remove('locked');
      showToast('Tela destravada!');
    },
    'Continue segurando por 2 segundos para destravar'
  );

  // --- Service Worker Registration ---
  async function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
        reg.update().catch(() => {});
        await navigator.serviceWorker.ready;
      } catch (err) {
        console.warn('Service Worker não pôde ser ativado:', err);
      }
    }
    updateSwStatusUI();
  }

  function updateSwStatusUI() {
    const controlled = OfflineStore.isServiceWorkerControlled();
    const isSecure = window.isSecureContext;

    if (controlled) {
      swStatusText.textContent = 'Ativo e pronto para usar sem internet!';
      offlineSetupBanner.style.display = 'none';
    } else if (!isSecure) {
      swStatusText.textContent = 'Aguardando ativação do passo 1 (Chrome Flags no Android)';
      offlineSetupBanner.style.display = 'flex';
    } else {
      swStatusText.textContent = 'Instalando modo offline... recarregue a página em 1 segundo.';
      offlineSetupBanner.style.display = 'none';
    }
  }

  // --- Data Loading ---
  async function refreshStorageUI() {
    const est = await OfflineStore.getStorageEstimate();
    const used = formatBytes(est.usage) || '0 MB';
    const total = est.quota ? formatBytes(est.quota) : 'disponível';
    storageMini.textContent = `💾 Usado no aparelho: ${used}`;
    storageDetailText.textContent = est.quota ? `${used} de ${total} (${est.percent}%)` : used;
    storageBarFill.style.width = `${est.percent}%`;
  }

  async function loadCatalogVideos() {
    try {
      const res = await fetch('/catalog.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const list = await res.json();
      if (Array.isArray(list)) {
        state.catalogVideos = list;
      }
    } catch {}
  }

  async function loadOfflineVideos() {
    const list = await OfflineStore.listSavedVideos();
    state.offlineVideos.clear();
    for (const item of list) {
      state.offlineVideos.set(item.id, item);
    }
  }

  async function loadServerVideos() {
    try {
      const videosRes = await fetch('/api/videos', { cache: 'no-store' });
      if (!videosRes.ok) throw new Error('offline');
      state.serverVideos = await videosRes.json();
      state.serverOnline = true;
      try { localStorage.setItem('cantinho-cached-list', JSON.stringify(state.serverVideos)); } catch {}

      try {
        const healthRes = await fetch('/api/health', { cache: 'no-store' });
        if (healthRes.ok) {
          const health = await healthRes.json();
          state.serverMode = health.mode === 'cloud' ? 'cloud' : 'local';
        }
      } catch {}
    } catch {
      state.serverOnline = false;
      if (state.serverVideos.length === 0) {
        try {
          const cached = JSON.parse(localStorage.getItem('cantinho-cached-list') || '[]');
          if (Array.isArray(cached)) state.serverVideos = cached;
        } catch {}
      }
    }
    updateNetworkPill();
    syncModeUI();
  }

  function syncModeUI() {
    if (state.serverMode === 'cloud') {
      ytQualityField.style.display = 'none';
      ytModeHint.textContent = 'Cole o link de um vídeo longo do YouTube para adicionar na categoria escolhida.';
      ytSubmitBtn.textContent = '➕ Adicionar Link do YouTube na Categoria';
      if (localChromeFlagCard) localChromeFlagCard.style.display = 'none';
    } else {
      ytQualityField.style.display = 'block';
      ytModeHint.textContent = 'Suporta vídeos longos de até 8 horas ou mais. O computador baixa e prepara tudo automaticamente para ficar offline.';
      ytSubmitBtn.textContent = '⬇️ Baixar desenho do YouTube para o servidor';
      if (localChromeFlagCard) localChromeFlagCard.style.display = 'block';
    }
  }

  function updateNetworkPill() {
    if (state.serverOnline) {
      networkStatus.classList.remove('offline');
      networkStatusText.textContent = state.serverMode === 'cloud' ? 'Online (Nuvem)' : 'Conectado ao Wi-Fi';
    } else {
      networkStatus.classList.add('offline');
      networkStatusText.textContent = 'Sem internet (Modo Offline)';
      if (state.selectedCategory !== 'offline' && getAllMergedVideos().some((v) => v.offlineComplete)) {
        state.selectedCategory = 'offline';
      }
    }
  }

  // Merge offline IndexedDB + server/R2 library + curated YouTube catalog without duplicates
  function getAllMergedVideos() {
    const map = new Map();
    const streamYoutubeIds = new Set();

    // 1. Offline saved videos (always work even in airplane mode)
    for (const [id, off] of state.offlineVideos.entries()) {
      if (off.youtubeId) streamYoutubeIds.add(off.youtubeId);
      map.set(id, {
        id: off.id,
        title: off.title,
        category: inferCategory(off.title, off.category),
        youtubeId: off.youtubeId || '',
        sourceUrl: off.sourceUrl || '',
        sourceType: 'offline',
        hasStream: false,
        channel: off.channel || '',
        duration: off.duration || 0,
        durationText: off.durationText || '',
        quality: off.quality || '',
        size: off.size || 0,
        mimeType: off.mimeType || 'video/mp4',
        thumbnail: off.thumbnailDataUrl || '',
        offlineComplete: Boolean(off.complete),
        offlinePartial: !off.complete && (off.downloadedChunks || 0) > 0,
        offlineProgress: off.totalChunks ? Math.round(((off.downloadedChunks || 0) / off.totalChunks) * 100) : 0,
        onServer: false,
        isCatalog: false
      });
    }

    // 2. Server / R2 videos (both MP4 streams and custom saved YouTube links)
    for (const sv of state.serverVideos) {
      const isStream = Boolean(sv.filename) && sv.sourceType !== 'youtube';
      if (isStream && sv.youtubeId) streamYoutubeIds.add(sv.youtubeId);
      const cat = inferCategory(sv.title, sv.category);
      const existing = map.get(sv.id);
      if (existing) {
        existing.title = sv.title;
        existing.category = cat;
        existing.onServer = true;
        existing.hasStream = isStream;
        existing.sourceType = isStream ? (sv.sourceType || 'r2') : 'youtube';
        existing.youtubeId = sv.youtubeId || existing.youtubeId;
        existing.sourceUrl = sv.sourceUrl || existing.sourceUrl;
        if (!existing.thumbnail && sv.thumbnail) existing.thumbnail = sv.thumbnail;
        if (!existing.duration && sv.duration) existing.duration = sv.duration;
        if (!existing.durationText && sv.durationText) existing.durationText = sv.durationText;
      } else {
        map.set(sv.id, {
          ...sv,
          category: cat,
          sourceType: isStream ? (sv.sourceType || 'r2') : 'youtube',
          hasStream: isStream,
          offlineComplete: false,
          offlinePartial: false,
          offlineProgress: 0,
          onServer: true,
          isCatalog: false
        });
      }
    }

    // 3. Curated YouTube catalog (24 long videos of O Show da Luna & Mundo Bita)
    for (const cv of state.catalogVideos) {
      // Skip if already downloaded/uploaded as MP4 with same youtubeId or already present in server library
      if (cv.youtubeId && streamYoutubeIds.has(cv.youtubeId)) continue;
      if (map.has(cv.id)) continue;
      const dupInServer = Array.from(map.values()).some((v) => v.youtubeId && v.youtubeId === cv.youtubeId);
      if (dupInServer) continue;

      map.set(cv.id, {
        ...cv,
        category: inferCategory(cv.title, cv.category),
        sourceType: 'youtube',
        hasStream: false,
        offlineComplete: false,
        offlinePartial: false,
        offlineProgress: 0,
        onServer: false,
        isCatalog: true
      });
    }

    const list = Array.from(map.values());
    list.sort((a, b) => {
      // 1st: Already downloaded offline on this device
      const offDiff = Number(b.offlineComplete) - Number(a.offlineComplete);
      if (offDiff !== 0) return offDiff;
      // 2nd: Ready to download offline directly (MP4 on R2/PC)
      const streamDiff = Number(b.hasStream) - Number(a.hasStream);
      if (streamDiff !== 0) return streamDiff;
      // 3rd: Longest duration first (8h, 5h, 4h, 3h...)
      return (Number(b.duration) || 0) - (Number(a.duration) || 0);
    });
    return list;
  }

  function getFilteredVideos() {
    const all = getAllMergedVideos();
    if (state.selectedCategory === 'all') return all;
    if (state.selectedCategory === 'long5h') return all.filter((v) => (Number(v.duration) || 0) >= 18000);
    if (state.selectedCategory === 'offline') return all.filter((v) => v.offlineComplete);
    return all.filter((v) => v.category === state.selectedCategory);
  }

  // --- Render Large Category Cards ---
  function renderCategories() {
    const all = getAllMergedVideos();
    const counts = {
      all: all.length,
      long5h: all.filter((v) => (Number(v.duration) || 0) >= 18000).length,
      peppa: all.filter((v) => v.category === 'peppa').length,
      bluey: all.filter((v) => v.category === 'bluey').length,
      masha: all.filter((v) => v.category === 'masha').length,
      luna: all.filter((v) => v.category === 'luna').length,
      bita: all.filter((v) => v.category === 'bita').length,
      offline: all.filter((v) => v.offlineComplete).length,
      outros: all.filter((v) => v.category === 'outros').length
    };

    const order = ['all', 'long5h', 'peppa', 'bluey', 'masha', 'luna'];
    if (counts.bita > 0) order.push('bita');
    if (counts.outros > 0) order.push('outros');
    order.push('offline');

    categoryGrid.innerHTML = order.map((catId) => {
      const cat = CATEGORIES[catId];
      const count = counts[catId] || 0;
      const isActive = state.selectedCategory === catId;

      let subText = `${count} ${count === 1 ? 'vídeo' : 'vídeos'} • 4h+`;
      if (catId === 'all') {
        subText = `${count} vídeos • todos de 4h a 12h`;
      } else if (catId === 'long5h') {
        subText = `${count} maratonas • 5h até 11h 55m`;
      } else if (catId === 'offline') {
        subText = count > 0
          ? `${count} ${count === 1 ? 'salvo' : 'salvos'} sem internet`
          : 'Nenhum baixado ainda';
      } else if (catId === 'peppa') {
        subText = `${count} vídeos • 4h até 11h 55m`;
      } else if (catId === 'bluey') {
        subText = `${count} vídeos • 6h até 11h 54m`;
      } else if (catId === 'masha') {
        subText = `${count} vídeos • 5h até 11h 55m`;
      } else if (catId === 'luna') {
        subText = `${count} vídeos • 5h até 10h 55m`;
      } else if (catId === 'outros') {
        subText = `${count} vídeos • Caillou, Pocoyo, Bebefinn...`;
      }

      return `
        <button
          type="button"
          role="tab"
          aria-selected="${isActive ? 'true' : 'false'}"
          class="cat-card ${cat.theme} ${isActive ? 'active' : ''}"
          data-category="${catId}"
        >
          <div class="cat-icon-bubble">${cat.icon}</div>
          <div class="cat-info">
            <span class="cat-name">${escapeHtml(cat.name)}</span>
            <span class="cat-meta">${escapeHtml(subText)}</span>
          </div>
        </button>
      `;
    }).join('');
  }

  categoryGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-category]');
    if (!btn) return;
    state.selectedCategory = btn.dataset.category;
    renderAll();
  });

  function findActiveServerJob(video) {
    if (!video.youtubeId && !video.sourceUrl) return null;
    return state.serverJobs.find((j) =>
      (j.status === 'starting' || j.status === 'downloading' || j.status === 'processing') &&
      ((video.youtubeId && j.youtubeId === video.youtubeId) || (video.sourceUrl && j.url === video.sourceUrl))
    ) || null;
  }

  // --- Render Video Cards with BIG Download & Uninstall Buttons ---
  function renderVideos() {
    const videos = getFilteredVideos();
    const activeCat = getCategoryInfo(state.selectedCategory);
    activeCategoryLabel.textContent = `${activeCat.icon} ${activeCat.name}`;
    videosCountBadge.textContent = `${videos.length} ${videos.length === 1 ? 'vídeo' : 'vídeos'}`;

    videoGrid.innerHTML = '';

    if (videos.length === 0) {
      emptyState.style.display = 'block';
      if (state.selectedCategory === 'offline') {
        emptyTitle.textContent = 'Nenhum desenho baixado neste celular ainda';
        emptyDesc.textContent = state.serverOnline
          ? 'Escolha uma categoria acima e toque no botão verde grande "BAIXAR PARA VER OFFLINE" no desenho que ela mais gosta.'
          : 'Conecte no Wi-Fi para baixar desenhos e assistir sem internet.';
        emptyActionBtn.style.display = state.serverOnline ? 'inline-flex' : 'none';
        emptyActionBtn.textContent = '🌟 Ver Todos os Desenhos';
        emptyActionBtn.onclick = () => {
          state.selectedCategory = 'all';
          renderAll();
        };
      } else {
        emptyTitle.textContent = 'Nenhum desenho nesta categoria ainda';
        emptyDesc.textContent = 'Abra a Área da Família para adicionar desenhos do YouTube ou enviar um arquivo MP4.';
        emptyActionBtn.style.display = 'inline-flex';
        emptyActionBtn.textContent = '⚙️ Abrir Área da Família';
        emptyActionBtn.onclick = () => openFamilyModal('youtube');
      }
      return;
    }

    emptyState.style.display = 'none';

    for (const v of videos) {
      const activeDl = state.activeDownloads.get(v.id);
      const serverJob = findActiveServerJob(v);
      const savedPos = getSavedPosition(v.id);
      const resumePct = v.duration > 0 && savedPos > 10 ? Math.min(98, Math.round((savedPos / v.duration) * 100)) : 0;
      const catInfo = getCategoryInfo(v.category);

      const card = document.createElement('article');
      card.className = `video-card ${v.offlineComplete ? 'is-offline' : ''}`;

      const thumbContent = v.thumbnail
        ? `<img src="${escapeHtml(v.thumbnail)}" alt="${escapeHtml(v.title)}" loading="lazy" />`
        : `<div class="thumb-placeholder">${catInfo.icon}</div>`;

      // Status ribbon right below the thumbnail
      let ribbonHtml = '';
      if (v.offlineComplete) {
        ribbonHtml = `
          <div class="status-ribbon ribbon-offline">
            <span>✅ BAIXADO • Funciona sem internet</span>
            ${v.size ? `<span>${formatBytes(v.size)}</span>` : ''}
          </div>
        `;
      } else if (v.hasStream) {
        ribbonHtml = `
          <div class="status-ribbon ribbon-ready">
            <span>☁️ Pronto para baixar offline</span>
            ${v.size ? `<span>${formatBytes(v.size)}</span>` : ''}
          </div>
        `;
      } else {
        ribbonHtml = `
          <div class="status-ribbon ribbon-youtube">
            <span>▶️ Link do YouTube</span>
            <span>${escapeHtml(v.durationText || 'Vídeo longo')}</span>
          </div>
        `;
      }

      // BIG intuitive buttons for Assistir / Baixar / Desinstalar
      let actionHtml = '';
      if (activeDl) {
        actionHtml = `
          <div class="dl-progress-box">
            <div class="dl-progress-top">
              <span>⬇️ Baixando no celular...</span>
              <span>${activeDl.percent}% (${formatBytes(activeDl.downloadedBytes) || '0 MB'})</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${activeDl.percent}%"></div>
            </div>
            <div class="btn-row-2" style="margin-top: 12px;">
              <button class="btn btn-soft" data-action="pause-dl" data-id="${escapeHtml(v.id)}" type="button">⏸️ PAUSAR</button>
              <button class="btn btn-uninstall-big" data-action="cancel-dl" data-id="${escapeHtml(v.id)}" type="button">✕ CANCELAR</button>
            </div>
          </div>
        `;
      } else if (serverJob) {
        const pct = Math.round(serverJob.percent || 0);
        actionHtml = `
          <div class="dl-progress-box">
            <div class="dl-progress-top">
              <span>⬇️ Baixando do YouTube...</span>
              <span>${pct}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill peach" style="width: ${pct}%"></div>
            </div>
            <div style="margin-top: 8px; font-size: 0.86rem; color: var(--text-soft); font-weight: 700;">
              ${escapeHtml(serverJob.stageText || 'Preparando vídeo...')}
            </div>
          </div>
        `;
      } else if (v.offlineComplete) {
        actionHtml = `
          <button class="btn btn-primary btn-lg" data-action="play" data-id="${escapeHtml(v.id)}" type="button">▶️ ASSISTIR OFFLINE</button>
          <button class="btn btn-uninstall-big btn-lg" data-action="uninstall-offline" data-id="${escapeHtml(v.id)}" type="button">🗑️ DESINSTALAR DO APARELHO</button>
        `;
      } else if (v.offlinePartial && state.serverOnline && v.hasStream) {
        actionHtml = `
          <button class="btn btn-download-big btn-lg" data-action="download" data-id="${escapeHtml(v.id)}" type="button">⬇️ CONTINUAR DOWNLOAD (${v.offlineProgress}%)</button>
          <button class="btn btn-uninstall-big btn-lg" data-action="cancel-dl" data-id="${escapeHtml(v.id)}" type="button">🗑️ DESINSTALAR PARCIAL</button>
        `;
      } else if (v.hasStream && state.serverOnline) {
        actionHtml = `
          <button class="btn btn-download-big btn-lg" data-action="download" data-id="${escapeHtml(v.id)}" type="button">⬇️ BAIXAR PARA VER OFFLINE</button>
          <button class="btn btn-primary btn-lg" data-action="play" data-id="${escapeHtml(v.id)}" type="button">▶️ ASSISTIR AGORA</button>
        `;
      } else if (v.sourceType === 'youtube' && state.serverOnline) {
        const dlLabel = state.serverMode === 'local'
          ? '⬇️ BAIXAR DO YOUTUBE (OFFLINE)'
          : '⬇️ BAIXAR PARA VER OFFLINE';
        actionHtml = `
          <button class="btn btn-download-big btn-lg" data-action="download-yt" data-id="${escapeHtml(v.id)}" type="button">${dlLabel}</button>
          <button class="btn btn-primary btn-lg" data-action="play" data-id="${escapeHtml(v.id)}" type="button">▶️ ASSISTIR NO SITE</button>
        `;
      } else {
        actionHtml = `
          <button class="btn btn-soft btn-lg" disabled type="button">📶 Conecte no Wi-Fi para baixar</button>
        `;
      }

      const metaParts = [];
      if (v.channel) metaParts.push(escapeHtml(v.channel));
      if (v.quality) metaParts.push(escapeHtml(v.quality));
      if (resumePct > 0) metaParts.push('Continua de onde parou');

      card.innerHTML = `
        <div class="thumb-wrap" data-action="play" data-id="${escapeHtml(v.id)}">
          ${thumbContent}
          <div class="play-bubble">
            <div class="play-circle">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            </div>
          </div>
          <span class="cat-badge ${catInfo.badgeClass}">${catInfo.icon} ${escapeHtml(catInfo.name)}</span>
          ${v.durationText ? `<span class="duration-badge">⏱️ ${escapeHtml(v.durationText)}</span>` : ''}
          ${resumePct > 0 ? `<div class="resume-bar-track"><div class="resume-bar-fill" style="width:${resumePct}%"></div></div>` : ''}
        </div>
        ${ribbonHtml}
        <div class="card-body">
          <h3 class="card-title" data-action="play" data-id="${escapeHtml(v.id)}">${escapeHtml(v.title)}</h3>
          <div class="card-meta">${metaParts.join(' • ')}</div>
          <div class="card-actions">${actionHtml}</div>
        </div>
      `;

      videoGrid.appendChild(card);
    }
  }

  function renderAll() {
    renderCategories();
    renderVideos();
    renderManageList();
  }

  // --- Event delegation for video cards ---
  videoGrid.addEventListener('click', async (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    const id = target.dataset.id;
    const video = getAllMergedVideos().find((v) => v.id === id);
    if (!video) return;

    if (action === 'play') {
      openPlayer(video);
    } else if (action === 'download') {
      startOfflineDownload(video);
    } else if (action === 'download-yt') {
      handleYouTubeCardDownload(video);
    } else if (action === 'uninstall-offline') {
      openUninstallModal(video);
    } else if (action === 'pause-dl') {
      const dl = state.activeDownloads.get(id);
      if (dl && dl.controller) {
        dl.cancelAndDelete = false;
        dl.controller.abort();
      }
    } else if (action === 'cancel-dl') {
      const dl = state.activeDownloads.get(id);
      if (dl && dl.controller) {
        dl.cancelAndDelete = true;
        dl.controller.abort();
      } else {
        await OfflineStore.removeOfflineVideo(id);
        await loadOfflineVideos();
        await refreshStorageUI();
        renderAll();
        showToast('Download removido e espaço liberado!');
      }
    }
  });

  // --- Uninstall Modal (Large, child-safe confirmation) ---
  function openUninstallModal(video) {
    state.pendingUninstallVideo = video;
    const sizeText = video.size ? ` (${formatBytes(video.size)})` : '';
    uninstallModalDesc.innerHTML = `
      <strong>${escapeHtml(video.title)}</strong>${escapeHtml(sizeText)}<br><br>
      Isso libera espaço neste aparelho na hora. Você pode baixar este desenho novamente quando quiser!
    `;
    uninstallModal.classList.add('open');
  }

  function closeUninstallModal() {
    uninstallModal.classList.remove('open');
    state.pendingUninstallVideo = null;
  }

  cancelUninstallBtn.addEventListener('click', closeUninstallModal);
  uninstallModal.addEventListener('click', (e) => {
    if (e.target === uninstallModal) closeUninstallModal();
  });

  confirmUninstallBtn.addEventListener('click', async () => {
    const video = state.pendingUninstallVideo;
    if (!video) return;
    confirmUninstallBtn.disabled = true;
    try {
      await OfflineStore.removeOfflineVideo(video.id);
      await loadOfflineVideos();
      await refreshStorageUI();
      closeUninstallModal();
      renderAll();
      showToast(`"${video.title}" desinstalado! Espaço liberado no aparelho.`);
    } catch {
      showToast('Não foi possível desinstalar agora. Tente novamente.');
    } finally {
      confirmUninstallBtn.disabled = false;
    }
  });

  // --- YouTube Card Download Action ---
  async function handleYouTubeCardDownload(video) {
    if (state.serverMode === 'local') {
      // Local PC server: trigger yt-dlp download directly with 1 tap!
      try {
        const res = await fetch('/api/import-youtube', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: video.sourceUrl || `https://www.youtube.com/watch?v=${video.youtubeId}`,
            quality: '360',
            customTitle: video.title,
            category: video.category || 'outros'
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erro ao iniciar download');
        showToast('Download do YouTube iniciado! Acompanhe a barra aqui no vídeo.', 4000);
        startBackgroundJobPolling();
      } catch (err) {
        showToast(err.message || 'Erro ao baixar do YouTube.', 4000);
      }
      return;
    }

    // Cloud mode: open friendly download helper modal
    state.pendingYtDownloadVideo = video;
    ytDownloadVideoTitle.textContent = `${getCategoryInfo(video.category).icon} ${video.title}`;
    ytDlOpenYoutubeBtn.href = video.sourceUrl || `https://www.youtube.com/watch?v=${video.youtubeId}`;
    ytDownloadModal.classList.add('open');
  }

  function closeYtDownloadModal() {
    ytDownloadModal.classList.remove('open');
    state.pendingYtDownloadVideo = null;
  }

  closeYtDownloadModalBtn.addEventListener('click', closeYtDownloadModal);
  ytDownloadModal.addEventListener('click', (e) => {
    if (e.target === ytDownloadModal) closeYtDownloadModal();
  });

  ytDlPlayNowBtn.addEventListener('click', () => {
    const v = state.pendingYtDownloadVideo;
    closeYtDownloadModal();
    if (v) openPlayer(v);
  });

  ytDlCopyLinkBtn.addEventListener('click', async () => {
    const v = state.pendingYtDownloadVideo;
    if (!v) return;
    const link = v.sourceUrl || `https://www.youtube.com/watch?v=${v.youtubeId}`;
    try {
      await navigator.clipboard.writeText(link);
      showToast('Link copiado! Cole no PC (INICIAR_APP.bat) para baixar o MP4 offline.', 4200);
    } catch {
      showToast(link, 5000);
    }
  });

  ytDlUploadMp4Btn.addEventListener('click', () => {
    const v = state.pendingYtDownloadVideo;
    closeYtDownloadModal();
    if (!v) return;
    state.pendingUploadYoutubeId = v.youtubeId || '';
    uploadCategory.value = v.category || 'outros';
    uploadTitle.value = v.title || '';
    openFamilyModal('upload');
    showToast('Selecione o arquivo MP4 para deixar este desenho 100% offline!');
  });

  // --- Offline IndexedDB Download ---
  async function startOfflineDownload(video) {
    if (state.activeDownloads.has(video.id)) return;

    if (!window.isSecureContext) {
      showToast('Dica: para assistir 100% sem internet depois, ative o passo 1 em Área da Família → Celular da Vó.', 5000);
    }

    const controller = new AbortController();
    state.activeDownloads.set(video.id, {
      percent: video.offlineProgress || 0,
      downloadedBytes: 0,
      totalBytes: video.size,
      controller
    });
    renderVideos();

    try {
      await OfflineStore.downloadVideoOffline(
        video,
        (prog) => {
          const entry = state.activeDownloads.get(video.id);
          if (entry) {
            entry.percent = prog.percent;
            entry.downloadedBytes = prog.downloadedBytes;
            entry.totalBytes = prog.totalBytes;
          }
          renderVideos();
        },
        controller.signal
      );
      showToast(`"${video.title}" baixado! Já pode assistir sem internet.`);
    } catch (err) {
      const dlEntry = state.activeDownloads.get(video.id);
      if (err && err.name === 'AbortError') {
        if (dlEntry && dlEntry.cancelAndDelete) {
          await OfflineStore.removeOfflineVideo(video.id);
          showToast('Download cancelado e espaço do aparelho liberado!');
        } else {
          showToast('Download pausado. Você pode continuar depois de onde parou.');
        }
      } else {
        showToast('Não foi possível baixar no aparelho. Verifique o espaço livre.', 4000);
      }
    } finally {
      state.activeDownloads.delete(video.id);
      await loadOfflineVideos();
      await refreshStorageUI();
      renderAll();
    }
  }

  // --- Calm Video Player (MP4 Offline/Cloud + YouTube Embed with Screen Lock!) ---
  let posSaveTimer = null;

  function openPlayer(video) {
    const isYtOnly = !video.offlineComplete && !video.hasStream && Boolean(video.youtubeId);

    if (!video.offlineComplete && !state.serverOnline) {
      showToast('Sem internet no momento. Abra a categoria "Baixados (Offline)" para assistir sem internet.', 4000);
      return;
    }

    state.currentVideo = video;
    playerTitle.textContent = video.title;
    playerOverlay.classList.add('open');
    playerOverlay.classList.remove('locked');

    if (isYtOnly) {
      // YouTube embed inside the calm locked player
      videoPlayer.pause();
      videoPlayer.removeAttribute('src');
      videoPlayer.style.display = 'none';
      videoControlsBar.style.display = 'none';

      ytPlayerWrap.style.display = 'flex';
      ytControlsBar.style.display = 'flex';
      const ytUrlClean = video.sourceUrl || `https://www.youtube.com/watch?v=${video.youtubeId}`;
      openInYtPlayerBtn.href = ytUrlClean;
      ytPlayerWrap.innerHTML = `
        <iframe
          src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.youtubeId)}?autoplay=1&rel=0&modestbranding=1&playsinline=1"
          title="${escapeHtml(video.title)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowfullscreen
        ></iframe>
      `;
      return;
    }

    // Native HTML5 video (Offline IndexedDB or Cloud R2 / Local PC stream)
    ytPlayerWrap.innerHTML = '';
    ytPlayerWrap.style.display = 'none';
    ytControlsBar.style.display = 'none';
    videoPlayer.style.display = 'block';
    videoControlsBar.style.display = 'flex';

    const useOffline = video.offlineComplete && OfflineStore.isServiceWorkerControlled();
    const src = useOffline
      ? `/offline-media/${encodeURIComponent(video.id)}`
      : `/api/videos/${encodeURIComponent(video.id)}/stream`;

    videoPlayer.src = src;

    const savedPos = getSavedPosition(video.id);
    const onLoadedMeta = () => {
      videoPlayer.removeEventListener('loadedmetadata', onLoadedMeta);
      if (savedPos > 10 && (!videoPlayer.duration || savedPos < videoPlayer.duration - 15)) {
        videoPlayer.currentTime = savedPos;
        showToast('Continuando de onde parou ☀️');
      }
      videoPlayer.play().catch(() => {});
    };
    videoPlayer.addEventListener('loadedmetadata', onLoadedMeta);

    clearInterval(posSaveTimer);
    posSaveTimer = setInterval(() => {
      if (state.currentVideo && !videoPlayer.paused) {
        savePosition(state.currentVideo.id, videoPlayer.currentTime);
      }
    }, 5000);
  }

  function closePlayer() {
    if (state.currentVideo && videoPlayer.style.display !== 'none') {
      savePosition(state.currentVideo.id, videoPlayer.currentTime);
    }
    clearInterval(posSaveTimer);
    videoPlayer.pause();
    videoPlayer.removeAttribute('src');
    videoPlayer.load();
    ytPlayerWrap.innerHTML = '';
    ytPlayerWrap.style.display = 'none';
    playerOverlay.classList.remove('open', 'locked');
    state.currentVideo = null;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    renderVideos();
  }

  closePlayerBtn.addEventListener('click', closePlayer);
  lockScreenBtn.addEventListener('click', () => {
    playerOverlay.classList.add('locked');
    showToast('Tela travada! Segure o cadeado 2s para destravar.', 2600);
  });

  restartBtn.addEventListener('click', () => {
    videoPlayer.currentTime = 0;
    videoPlayer.play().catch(() => {});
  });
  back15Btn.addEventListener('click', () => {
    videoPlayer.currentTime = Math.max(0, videoPlayer.currentTime - 15);
  });
  fwd15Btn.addEventListener('click', () => {
    videoPlayer.currentTime = Math.min(videoPlayer.duration || Infinity, videoPlayer.currentTime + 15);
  });
  playPauseBtn.addEventListener('click', () => {
    if (videoPlayer.paused) {
      videoPlayer.play().catch(() => {});
    } else {
      videoPlayer.pause();
    }
  });
  videoPlayer.addEventListener('play', () => {
    playPauseBtn.textContent = '⏸️ Pausar';
  });
  videoPlayer.addEventListener('pause', () => {
    playPauseBtn.textContent = '▶️ Continuar';
    if (state.currentVideo) savePosition(state.currentVideo.id, videoPlayer.currentTime);
  });

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      playerOverlay.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };
  fullscreenBtn.addEventListener('click', toggleFullscreen);
  ytFullscreenBtn.addEventListener('click', toggleFullscreen);

  // --- Family Modal & Tabs ---
  function openFamilyModal(defaultTab = 'youtube') {
    familyModal.classList.add('open');
    switchTab(defaultTab);
    syncModeUI();
    refreshStorageUI();
    updateSwStatusUI();
    loadNetworkInfo();
    renderManageList();
    pollJobs();
    startBackgroundJobPolling();
  }

  function closeFamilyModal() {
    familyModal.classList.remove('open');
    const hasActiveJobs = state.serverJobs.some((j) =>
      j.status === 'starting' || j.status === 'downloading' || j.status === 'processing'
    );
    if (!hasActiveJobs) {
      clearInterval(state.jobsTimer);
      state.jobsTimer = null;
    }
  }

  function startBackgroundJobPolling() {
    pollJobs();
    if (!state.jobsTimer) {
      state.jobsTimer = setInterval(pollJobs, 1800);
    }
  }

  function switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-content').forEach((c) => {
      c.classList.toggle('active', c.id === `tab-${tabName}`);
    });
  }

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  closeFamilyModalBtn.addEventListener('click', closeFamilyModal);
  familyModal.addEventListener('click', (e) => {
    if (e.target === familyModal) closeFamilyModal();
  });
  openConnectTabBtn.addEventListener('click', () => openFamilyModal('connect'));

  // --- YouTube Import (Local PC downloads MP4; Cloud saves link to category) ---
  youtubeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.serverOnline) {
      showToast('Conecte na internet para adicionar desenhos do YouTube.');
      return;
    }

    ytSubmitBtn.disabled = true;
    try {
      if (state.serverMode === 'cloud') {
        const res = await fetch('/api/links', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: ytUrl.value.trim(),
            title: ytTitle.value.trim(),
            category: ytCategory.value
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erro ao adicionar link do YouTube');

        ytUrl.value = '';
        ytTitle.value = '';
        await loadServerVideos();
        state.selectedCategory = data.category || ytCategory.value;
        renderAll();
        showToast('Desenho adicionado na categoria com sucesso! ☀️');
      } else {
        const res = await fetch('/api/import-youtube', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: ytUrl.value.trim(),
            quality: ytQuality.value,
            customTitle: ytTitle.value.trim(),
            category: ytCategory.value
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erro ao iniciar download');

        ytUrl.value = '';
        ytTitle.value = '';
        showToast('Download iniciado! Pode acompanhar o progresso aqui embaixo.');
        startBackgroundJobPolling();
      }
    } catch (err) {
      showToast(err.message || 'Erro ao adicionar vídeo do YouTube.', 4000);
    } finally {
      ytSubmitBtn.disabled = false;
    }
  });

  let lastDoneCount = 0;
  async function pollJobs() {
    if (!state.serverOnline || state.serverMode === 'cloud') return;
    try {
      const res = await fetch('/api/jobs', { cache: 'no-store' });
      if (!res.ok) return;
      const jobs = await res.json();
      state.serverJobs = Array.isArray(jobs) ? jobs : [];

      const doneCount = state.serverJobs.filter((j) => j.status === 'done').length;
      if (doneCount > lastDoneCount) {
        await loadServerVideos();
        renderAll();
      }
      lastDoneCount = doneCount;

      const hasRunning = state.serverJobs.some((j) =>
        j.status === 'starting' || j.status === 'downloading' || j.status === 'processing'
      );
      if (hasRunning) {
        renderVideos();
      } else if (!familyModal.classList.contains('open') && state.jobsTimer) {
        clearInterval(state.jobsTimer);
        state.jobsTimer = null;
      }

      if (state.serverJobs.length === 0) {
        jobsList.innerHTML = '';
        return;
      }

      jobsList.innerHTML = state.serverJobs.map((j) => {
        const isRunning = j.status === 'downloading' || j.status === 'starting' || j.status === 'processing';
        const extra = [];
        if (j.totalBytes > 0) extra.push(`${formatBytes(j.downloadedBytes)} / ${formatBytes(j.totalBytes)}`);
        if (j.speed && j.speed !== 'N/A' && j.speed !== 'Unknown') extra.push(j.speed);
        if (j.eta && j.eta !== 'N/A' && j.eta !== 'Unknown') extra.push(`faltam ${j.eta}`);

        return `
          <div class="job-card">
            <div class="job-head">
              <span class="job-title">${escapeHtml(j.title)} (${escapeHtml(j.quality)})</span>
              ${isRunning ? `<button class="btn btn-danger-soft btn-sm" data-cancel-job="${escapeHtml(j.id)}" type="button">Cancelar</button>` : ''}
            </div>
            <div class="job-sub">${escapeHtml(j.stageText)} ${extra.length ? '• ' + escapeHtml(extra.join(' • ')) : ''}</div>
            <div class="progress-track">
              <div class="progress-fill ${j.status === 'done' ? '' : 'peach'}" style="width: ${j.percent || 0}%"></div>
            </div>
          </div>
        `;
      }).join('');
    } catch {}
  }

  jobsList.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-cancel-job]');
    if (!btn) return;
    const id = btn.dataset.cancelJob;
    await fetch(`/api/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    pollJobs();
    showToast('Download cancelado.');
  });

  // --- Direct File Upload (Multipart R2 on Cloudflare, FormData on local PC, IndexedDB when offline) ---
  async function uploadToCloudflareR2(file, customTitle, category, youtubeId) {
    const PART_SIZE = 10 * 1024 * 1024; // 10 MB per part (supports 8h+ videos!)
    uploadSubmitBtn.disabled = true;
    uploadProgressBox.style.display = 'block';
    uploadPercent.textContent = 'Preparando capa...';
    uploadFill.style.width = '2%';

    let initData = null;
    try {
      const probe = await OfflineStore.extractFileMetadata(file);
      const cleanTitle = (customTitle || '').trim() || file.name.replace(/\.[^.]+$/, '') || 'Desenho sem título';

      const initRes = await fetch('/api/upload/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanTitle,
          filename: file.name,
          mimeType: file.type || 'video/mp4',
          size: file.size
        })
      });
      if (!initRes.ok) throw new Error('Falha ao iniciar envio para a nuvem.');
      initData = await initRes.json();

      const parts = [];
      if (initData.singlePart) {
        uploadPercent.textContent = 'Enviando...';
        uploadFill.style.width = '50%';
        const putRes = await fetch(
          `/api/upload/single?key=${encodeURIComponent(initData.key)}&mimeType=${encodeURIComponent(file.type || 'video/mp4')}`,
          { method: 'PUT', body: file }
        );
        if (!putRes.ok) throw new Error('Falha ao enviar o vídeo.');
        uploadPercent.textContent = '95%';
        uploadFill.style.width = '95%';
      } else {
        const totalParts = Math.ceil(file.size / PART_SIZE);
        for (let partNumber = 1; partNumber <= totalParts; partNumber++) {
          const start = (partNumber - 1) * PART_SIZE;
          const end = Math.min(start + PART_SIZE, file.size);
          const chunk = file.slice(start, end);

          const partRes = await fetch(
            `/api/upload/part?key=${encodeURIComponent(initData.key)}&uploadId=${encodeURIComponent(initData.uploadId)}&partNumber=${partNumber}`,
            { method: 'PUT', body: chunk }
          );
          if (!partRes.ok) throw new Error(`Erro ao enviar parte ${partNumber} de ${totalParts}`);
          const partInfo = await partRes.json();
          parts.push(partInfo);

          const pct = Math.min(98, Math.round((partNumber / totalParts) * 98));
          uploadPercent.textContent = `${pct}% (${partNumber}/${totalParts})`;
          uploadFill.style.width = `${pct}%`;
        }
      }

      uploadPercent.textContent = 'Finalizando...';
      const completeRes = await fetch('/api/upload/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: initData.id,
          key: initData.key,
          uploadId: initData.uploadId,
          singlePart: initData.singlePart,
          parts,
          title: cleanTitle,
          category,
          youtubeId,
          mimeType: file.type || 'video/mp4',
          size: file.size,
          duration: probe.duration,
          durationText: OfflineStore.formatDurationText(probe.duration),
          quality: 'Nuvem',
          thumbnailDataUrl: probe.thumbnailDataUrl
        })
      });
      if (!completeRes.ok) throw new Error('Erro ao finalizar vídeo na nuvem.');

      uploadFile.value = '';
      uploadTitle.value = '';
      state.pendingUploadYoutubeId = '';
      showToast('Vídeo publicado no site! Já pode baixar para ver sem internet ☀️');
      await loadServerVideos();
      state.selectedCategory = category || 'all';
      renderAll();
    } catch (err) {
      if (initData && !initData.singlePart && initData.uploadId) {
        fetch('/api/upload/abort', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: initData.key, uploadId: initData.uploadId })
        }).catch(() => {});
      }
      showToast(err?.message || 'Erro ao enviar para a nuvem.', 4000);
    } finally {
      uploadSubmitBtn.disabled = false;
      uploadProgressBox.style.display = 'none';
    }
  }

  uploadForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = uploadFile.files[0];
    if (!file) return;
    const chosenCategory = uploadCategory.value || 'outros';
    const chosenTitle = uploadTitle.value.trim();

    if (!state.serverOnline) {
      uploadSubmitBtn.disabled = true;
      uploadProgressBox.style.display = 'block';
      uploadPercent.textContent = '0%';
      uploadFill.style.width = '0%';
      try {
        await OfflineStore.saveLocalFileOffline(file, chosenTitle, (pct) => {
          uploadPercent.textContent = `${pct}%`;
          uploadFill.style.width = `${pct}%`;
        }, chosenCategory);
        uploadFile.value = '';
        uploadTitle.value = '';
        state.pendingUploadYoutubeId = '';
        await loadOfflineVideos();
        await refreshStorageUI();
        state.selectedCategory = chosenCategory;
        renderAll();
        showToast('Desenho salvo direto neste aparelho! Já funciona sem internet.');
      } catch {
        showToast('Não foi possível salvar esse arquivo no aparelho.', 3500);
      } finally {
        uploadSubmitBtn.disabled = false;
        uploadProgressBox.style.display = 'none';
      }
      return;
    }

    if (state.serverMode === 'cloud') {
      await uploadToCloudflareR2(file, chosenTitle, chosenCategory, state.pendingUploadYoutubeId);
      return;
    }

    const formData = new FormData();
    formData.append('video', file);
    formData.append('category', chosenCategory);
    if (chosenTitle) formData.append('title', chosenTitle);
    if (state.pendingUploadYoutubeId) formData.append('youtubeId', state.pendingUploadYoutubeId);

    uploadSubmitBtn.disabled = true;
    uploadProgressBox.style.display = 'block';
    uploadPercent.textContent = '0%';
    uploadFill.style.width = '0%';

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        const pct = Math.round((ev.loaded / ev.total) * 100);
        uploadPercent.textContent = `${pct}%`;
        uploadFill.style.width = `${pct}%`;
      }
    };

    xhr.onload = async () => {
      uploadSubmitBtn.disabled = false;
      uploadProgressBox.style.display = 'none';
      if (xhr.status >= 200 && xhr.status < 300) {
        uploadFile.value = '';
        uploadTitle.value = '';
        state.pendingUploadYoutubeId = '';
        showToast('Desenho enviado com sucesso!');
        await loadServerVideos();
        state.selectedCategory = chosenCategory;
        renderAll();
      } else {
        showToast('Erro ao enviar o arquivo.', 3500);
      }
    };

    xhr.onerror = () => {
      uploadSubmitBtn.disabled = false;
      uploadProgressBox.style.display = 'none';
      showToast('Falha na conexão durante o envio.', 3500);
    };

    xhr.send(formData);
  });

  // --- Network Info / QR ---
  async function loadNetworkInfo() {
    if (!state.serverOnline) {
      lanUrlText.textContent = window.location.origin;
      if (lanUrlInline) lanUrlInline.textContent = window.location.origin;
      return;
    }
    try {
      const res = await fetch('/api/network-info');
      if (!res.ok) return;
      const info = await res.json();
      lanUrlText.textContent = info.url;
      if (lanUrlInline) lanUrlInline.textContent = info.url;
      if (info.qrDataUrl) {
        qrImage.src = info.qrDataUrl;
        qrImage.parentElement.style.display = 'inline-flex';
      } else {
        qrImage.parentElement.style.display = 'none';
      }
    } catch {}
  }

  copyLanUrlBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(lanUrlText.textContent);
      showToast('Endereço copiado!');
    } catch {
      showToast('Selecione e copie o endereço manualmente.');
    }
  });

  // --- Manage List ---
  function renderManageList() {
    const videos = getAllMergedVideos().filter((v) => v.onServer || v.offlineComplete || v.offlinePartial);
    if (videos.length === 0) {
      manageList.innerHTML = '<p style="color: var(--text-soft);">Nenhum desenho salvo no aparelho ou no servidor ainda (os 24 links do catálogo já aparecem automaticamente nas categorias).</p>';
      return;
    }

    manageList.innerHTML = videos.map((v) => {
      const cat = getCategoryInfo(v.category);
      const sizeStr = v.size ? formatBytes(v.size) : 'Link YouTube';
      return `
        <div class="manage-item">
          <div class="manage-info">
            <div class="manage-title">${cat.icon} ${escapeHtml(v.title)}</div>
            <div class="manage-meta">
              ${escapeHtml(cat.name)} • ${sizeStr} ${v.durationText ? '• ' + escapeHtml(v.durationText) : ''}
              ${v.offlineComplete ? '• ✅ Baixado neste aparelho' : ''}
            </div>
          </div>
          <div class="manage-btns">
            ${v.hasStream && state.serverOnline ? `<a class="btn btn-soft btn-sm" href="/api/videos/${encodeURIComponent(v.id)}/download" download>⬇️ MP4</a>` : ''}
            ${v.onServer && state.serverOnline ? `<button class="btn btn-soft btn-sm" data-manage="category" data-id="${escapeHtml(v.id)}" type="button">🏷️ Categoria</button>` : ''}
            ${v.onServer && state.serverOnline ? `<button class="btn btn-soft btn-sm" data-manage="rename" data-id="${escapeHtml(v.id)}" type="button">✏️ Renomear</button>` : ''}
            ${v.offlineComplete || v.offlinePartial ? `<button class="btn btn-danger-soft btn-sm" data-manage="remove-offline" data-id="${escapeHtml(v.id)}" type="button">🗑️ Desinstalar do celular</button>` : ''}
            ${v.onServer && state.serverOnline ? `<button class="btn btn-danger-soft btn-sm" data-manage="delete-server" data-id="${escapeHtml(v.id)}" type="button">🗑️ Apagar da nuvem/PC</button>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  manageList.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-manage]');
    if (!btn) return;
    const action = btn.dataset.manage;
    const id = btn.dataset.id;
    const video = getAllMergedVideos().find((v) => v.id === id);
    if (!video) return;

    if (action === 'remove-offline') {
      await OfflineStore.removeOfflineVideo(id);
      await loadOfflineVideos();
      await refreshStorageUI();
      renderAll();
      showToast('Desinstalado deste aparelho. Espaço liberado!');
    } else if (action === 'category') {
      const choice = prompt('Escolha a categoria (digite: peppa, bluey, masha, luna, bita ou outros):', video.category || 'outros');
      if (!choice) return;
      const clean = choice.trim().toLowerCase();
      if (!['luna', 'bita', 'peppa', 'bluey', 'masha', 'outros'].includes(clean)) {
        showToast('Digite: peppa, bluey, masha, luna, bita ou outros.');
        return;
      }
      await fetch(`/api/videos/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: clean })
      });
      await loadServerVideos();
      renderAll();
      showToast('Categoria atualizada!');
    } else if (action === 'rename') {
      const next = prompt('Novo nome para o desenho:', video.title);
      if (!next || !next.trim()) return;
      await fetch(`/api/videos/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: next.trim() })
      });
      await loadServerVideos();
      renderAll();
      showToast('Nome atualizado!');
    } else if (action === 'delete-server') {
      if (!confirm(`Apagar "${video.title}" do servidor?`)) return;
      await fetch(`/api/videos/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadServerVideos();
      renderAll();
      showToast('Desenho apagado.');
    }
  });

  // --- Online / Offline Events ---
  window.addEventListener('online', async () => {
    await loadServerVideos();
    renderAll();
  });
  window.addEventListener('offline', () => {
    state.serverOnline = false;
    updateNetworkPill();
    renderAll();
  });

  // --- Boot ---
  async function init() {
    registerServiceWorker();
    await Promise.all([loadCatalogVideos(), loadOfflineVideos(), loadServerVideos()]);
    renderAll();
    refreshStorageUI();
  }

  init();
})();
