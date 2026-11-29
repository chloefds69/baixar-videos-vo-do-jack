(() => {
  const state = {
    serverOnline: true,
    serverMode: 'local', // 'local' | 'cloud'
    serverVideos: [],
    offlineVideos: new Map(), // id -> meta
    activeDownloads: new Map(), // id -> { percent, downloadedBytes, totalBytes, controller }
    filter: 'all', // 'all' | 'offline'
    currentVideo: null,
    jobsTimer: null
  };

  // DOM refs
  const videoGrid = document.getElementById('videoGrid');
  const emptyState = document.getElementById('emptyState');
  const emptyTitle = document.getElementById('emptyTitle');
  const emptyDesc = document.getElementById('emptyDesc');
  const emptyActionBtn = document.getElementById('emptyActionBtn');

  const networkStatus = document.getElementById('networkStatus');
  const networkStatusText = document.getElementById('networkStatusText');
  const offlineSetupBanner = document.getElementById('offlineSetupBanner');
  const openConnectTabBtn = document.getElementById('openConnectTabBtn');

  const filterAllBtn = document.getElementById('filterAllBtn');
  const filterOfflineBtn = document.getElementById('filterOfflineBtn');
  const storageMini = document.getElementById('storageMini');

  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const themeToggleText = document.getElementById('themeToggleText');
  const refreshBtn = document.getElementById('refreshBtn');

  const familyHoldBtn = document.getElementById('familyHoldBtn');
  const familyHoldFill = document.getElementById('familyHoldFill');
  const familyModal = document.getElementById('familyModal');
  const closeFamilyModalBtn = document.getElementById('closeFamilyModalBtn');

  const youtubeForm = document.getElementById('youtubeForm');
  const ytUrl = document.getElementById('ytUrl');
  const ytTitle = document.getElementById('ytTitle');
  const ytQuality = document.getElementById('ytQuality');
  const ytSubmitBtn = document.getElementById('ytSubmitBtn');
  const jobsList = document.getElementById('jobsList');

  const uploadForm = document.getElementById('uploadForm');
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
  const storageDetailText = document.getElementById('storageDetailText');
  const storageBarFill = document.getElementById('storageBarFill');
  const swStatusText = document.getElementById('swStatusText');
  const manageList = document.getElementById('manageList');

  const playerOverlay = document.getElementById('playerOverlay');
  const playerTitle = document.getElementById('playerTitle');
  const videoPlayer = document.getElementById('videoPlayer');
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
  function showToast(msg, ms = 3200) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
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
    await Promise.all([loadOfflineVideos(), loadServerVideos()]);
    renderVideos();
    refreshStorageUI();
    refreshBtn.disabled = false;
    showToast(state.serverOnline ? 'Lista atualizada!' : 'Sem internet no momento.');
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
        showToast(hintText, 2200);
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
    1200,
    () => openFamilyModal(state.serverMode === 'cloud' ? 'upload' : 'youtube'),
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
    const used = formatBytes(est.usage);
    const total = est.quota ? formatBytes(est.quota) : 'disponível';
    storageMini.textContent = `💾 Usado no aparelho: ${used}`;
    storageDetailText.textContent = est.quota ? `${used} de ${total} (${est.percent}%)` : used;
    storageBarFill.style.width = `${est.percent}%`;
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
  }

  function updateNetworkPill() {
    if (state.serverOnline) {
      networkStatus.classList.remove('offline');
      networkStatusText.textContent = state.serverMode === 'cloud' ? 'Online (Nuvem)' : 'Conectado ao Wi-Fi';
    } else {
      networkStatus.classList.add('offline');
      networkStatusText.textContent = 'Sem internet (Modo Offline)';
      if (state.filter === 'all' && state.offlineVideos.size > 0) {
        state.filter = 'offline';
        syncFilterButtons();
      }
    }
  }

  function getMergedVideos() {
    const map = new Map();

    // First add all offline saved videos so they work even without server
    for (const [id, off] of state.offlineVideos.entries()) {
      map.set(id, {
        id: off.id,
        title: off.title,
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
        onServer: false
      });
    }

    // Merge server videos
    for (const sv of state.serverVideos) {
      const existing = map.get(sv.id);
      if (existing) {
        existing.title = sv.title;
        existing.onServer = true;
        if (!existing.thumbnail && sv.thumbnail) existing.thumbnail = sv.thumbnail;
      } else {
        map.set(sv.id, {
          ...sv,
          offlineComplete: false,
          offlinePartial: false,
          offlineProgress: 0,
          onServer: true
        });
      }
    }

    let list = Array.from(map.values());
    if (state.filter === 'offline') {
      list = list.filter((v) => v.offlineComplete);
    }
    // Put offline-ready videos first when offline
    list.sort((a, b) => Number(b.offlineComplete) - Number(a.offlineComplete));
    return list;
  }

  function renderVideos() {
    const videos = getMergedVideos();
    videoGrid.innerHTML = '';

    if (videos.length === 0) {
      emptyState.style.display = 'block';
      if (state.filter === 'offline') {
        emptyTitle.textContent = 'Nenhum desenho salvo neste aparelho ainda';
        emptyDesc.textContent = state.serverOnline
          ? 'Toque em "Todos os Desenhos" e clique em "Salvar no celular" nos desenhos que ela mais gosta.'
          : 'Conecte no Wi-Fi de casa para salvar desenhos neste aparelho.';
        emptyActionBtn.style.display = state.serverOnline ? 'inline-flex' : 'none';
        emptyActionBtn.textContent = 'Ver Todos os Desenhos';
        emptyActionBtn.onclick = () => {
          state.filter = 'all';
          syncFilterButtons();
          renderVideos();
        };
      } else {
        emptyTitle.textContent = 'Nenhum desenho adicionado ainda';
        emptyDesc.textContent = 'Abra a Área da Família para colar um link do YouTube ou enviar um desenho do computador.';
        emptyActionBtn.style.display = 'inline-flex';
        emptyActionBtn.textContent = 'Abrir Área da Família';
        emptyActionBtn.onclick = () => openFamilyModal('youtube');
      }
      return;
    }

    emptyState.style.display = 'none';

    for (const v of videos) {
      const activeDl = state.activeDownloads.get(v.id);
      const savedPos = getSavedPosition(v.id);
      const resumePct = v.duration > 0 && savedPos > 10 ? Math.min(98, Math.round((savedPos / v.duration) * 100)) : 0;

      const card = document.createElement('article');
      card.className = 'video-card';

      const thumbContent = v.thumbnail
        ? `<img src="${escapeHtml(v.thumbnail)}" alt="${escapeHtml(v.title)}" loading="lazy" />`
        : `<div class="thumb-placeholder">🎬</div>`;

      let actionHtml = '';
      if (activeDl) {
        actionHtml = `
          <div class="dl-progress-box">
            <div class="dl-progress-top">
              <span>Salvando no aparelho...</span>
              <span>${activeDl.percent}% (${formatBytes(activeDl.downloadedBytes)})</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${activeDl.percent}%"></div>
            </div>
            <div style="margin-top: 8px; display: flex; justify-content: flex-end; gap: 8px;">
              <button class="btn btn-soft btn-sm" data-action="pause-dl" data-id="${escapeHtml(v.id)}" type="button">⏸️ Pausar</button>
              <button class="btn btn-danger-soft btn-sm" data-action="cancel-dl" data-id="${escapeHtml(v.id)}" type="button">✕ Cancelar</button>
            </div>
          </div>
        `;
      } else if (v.offlineComplete) {
        actionHtml = `
          <button class="btn btn-primary" data-action="play" data-id="${escapeHtml(v.id)}" type="button">▶ Assistir agora</button>
        `;
      } else if (v.offlinePartial && state.serverOnline) {
        actionHtml = `
          <button class="btn btn-primary" data-action="download" data-id="${escapeHtml(v.id)}" type="button">⬇️ Continuar (${v.offlineProgress}%)</button>
          <button class="btn btn-danger-soft" data-action="cancel-dl" data-id="${escapeHtml(v.id)}" type="button">✕ Cancelar</button>
        `;
      } else if (state.serverOnline) {
        actionHtml = state.serverMode === 'cloud'
          ? `
            <button class="btn btn-primary" data-action="play" data-id="${escapeHtml(v.id)}" type="button">▶ Assistir agora</button>
            <button class="btn btn-soft" data-action="download" data-id="${escapeHtml(v.id)}" type="button" title="Opcional: salvar no celular para ver sem internet">📱 Offline</button>
          `
          : `
            <button class="btn btn-sage" data-action="download" data-id="${escapeHtml(v.id)}" type="button">📱 Salvar p/ fora de casa</button>
            <button class="btn btn-soft" data-action="play" data-id="${escapeHtml(v.id)}" type="button">▶ Ver</button>
          `;
      } else {
        actionHtml = `
          <button class="btn btn-soft" disabled type="button">Precisa do Wi-Fi para baixar</button>
        `;
      }

      card.innerHTML = `
        <div class="thumb-wrap" data-action="play" data-id="${escapeHtml(v.id)}">
          ${thumbContent}
          <div class="play-bubble">
            <div class="play-circle">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            </div>
          </div>
          ${v.offlineComplete ? `<span class="offline-badge">✓ Salvo Offline</span>` : ''}
          ${v.durationText ? `<span class="duration-badge">${escapeHtml(v.durationText)}</span>` : ''}
          ${resumePct > 0 ? `<div class="resume-bar-track"><div class="resume-bar-fill" style="width:${resumePct}%"></div></div>` : ''}
        </div>
        <div class="card-body">
          <h3 class="card-title" data-action="play" data-id="${escapeHtml(v.id)}">${escapeHtml(v.title)}</h3>
          <div class="card-meta">
            <span>${formatBytes(v.size)}</span>
            ${v.quality ? `<span>• ${escapeHtml(v.quality)}</span>` : ''}
            ${resumePct > 0 ? `<span>• Continua de onde parou</span>` : ''}
          </div>
          <div class="card-actions">${actionHtml}</div>
        </div>
      `;

      videoGrid.appendChild(card);
    }
  }

  // Event delegation for video cards
  videoGrid.addEventListener('click', async (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    const id = target.dataset.id;
    const video = getMergedVideos().find((v) => v.id === id);
    if (!video) return;

    if (action === 'play') {
      openPlayer(video);
    } else if (action === 'download') {
      startOfflineDownload(video);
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
        renderVideos();
        renderManageList();
        showToast('Download cancelado e espaço liberado!');
      }
    }
  });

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
      showToast(`"${video.title}" salvo! Já pode assistir sem internet.`);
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
        showToast('Não foi possível salvar no aparelho. Verifique o espaço livre.', 4000);
      }
    } finally {
      state.activeDownloads.delete(video.id);
      await loadOfflineVideos();
      await refreshStorageUI();
      renderVideos();
      renderManageList();
    }
  }

  // --- Calm Video Player ---
  let posSaveTimer = null;

  function openPlayer(video) {
    if (!video.offlineComplete && !state.serverOnline && !video.onServer) {
      showToast('Sem conexão no momento para carregar esse desenho.');
      return;
    }

    state.currentVideo = video;
    playerTitle.textContent = video.title;
    playerOverlay.classList.add('open');
    playerOverlay.classList.remove('locked');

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
    if (state.currentVideo) {
      savePosition(state.currentVideo.id, videoPlayer.currentTime);
    }
    clearInterval(posSaveTimer);
    videoPlayer.pause();
    videoPlayer.removeAttribute('src');
    videoPlayer.load();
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
  fullscreenBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      playerOverlay.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  // --- Filter Pills ---
  function syncFilterButtons() {
    filterAllBtn.classList.toggle('active', state.filter === 'all');
    filterOfflineBtn.classList.toggle('active', state.filter === 'offline');
  }

  filterAllBtn.addEventListener('click', () => {
    state.filter = 'all';
    syncFilterButtons();
    renderVideos();
  });

  filterOfflineBtn.addEventListener('click', () => {
    state.filter = 'offline';
    syncFilterButtons();
    renderVideos();
  });

  // --- Family Modal & Tabs ---
  function openFamilyModal(defaultTab = 'youtube') {
    familyModal.classList.add('open');
    switchTab(defaultTab);
    refreshStorageUI();
    updateSwStatusUI();
    loadNetworkInfo();
    renderManageList();
    pollJobs();
    clearInterval(state.jobsTimer);
    state.jobsTimer = setInterval(pollJobs, 1500);
  }

  function closeFamilyModal() {
    familyModal.classList.remove('open');
    clearInterval(state.jobsTimer);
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

  // --- YouTube Import ---
  youtubeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.serverOnline) {
      showToast('Conecte no Wi-Fi de casa para baixar do YouTube.');
      return;
    }

    ytSubmitBtn.disabled = true;
    try {
      const res = await fetch('/api/import-youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: ytUrl.value.trim(),
          quality: ytQuality.value,
          customTitle: ytTitle.value.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao iniciar download');

      ytUrl.value = '';
      ytTitle.value = '';
      showToast('Download iniciado! Pode acompanhar o progresso aqui embaixo.');
      pollJobs();
    } catch (err) {
      showToast(err.message || 'Erro ao iniciar download.', 4000);
    } finally {
      ytSubmitBtn.disabled = false;
    }
  });

  let lastDoneCount = 0;
  async function pollJobs() {
    if (!state.serverOnline) return;
    try {
      const res = await fetch('/api/jobs', { cache: 'no-store' });
      if (!res.ok) return;
      const jobs = await res.json();

      const doneCount = jobs.filter((j) => j.status === 'done').length;
      if (doneCount > lastDoneCount) {
        await loadServerVideos();
        renderVideos();
        renderManageList();
      }
      lastDoneCount = doneCount;

      if (jobs.length === 0) {
        jobsList.innerHTML = '';
        return;
      }

      jobsList.innerHTML = jobs.map((j) => {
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
              <div class="progress-fill ${j.status === 'done' ? 'sage' : ''}" style="width: ${j.percent || 0}%"></div>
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
  async function uploadToCloudflareR2(file, customTitle) {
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
      showToast('Vídeo publicado no site! Já pode assistir de qualquer celular ☀️');
      await loadServerVideos();
      renderVideos();
      renderManageList();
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

    if (!state.serverOnline) {
      uploadSubmitBtn.disabled = true;
      uploadProgressBox.style.display = 'block';
      uploadPercent.textContent = '0%';
      uploadFill.style.width = '0%';
      try {
        await OfflineStore.saveLocalFileOffline(file, uploadTitle.value.trim(), (pct) => {
          uploadPercent.textContent = `${pct}%`;
          uploadFill.style.width = `${pct}%`;
        });
        uploadFile.value = '';
        uploadTitle.value = '';
        await loadOfflineVideos();
        await refreshStorageUI();
        renderVideos();
        renderManageList();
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
      await uploadToCloudflareR2(file, uploadTitle.value.trim());
      return;
    }

    const formData = new FormData();
    formData.append('video', file);
    if (uploadTitle.value.trim()) formData.append('title', uploadTitle.value.trim());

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
        showToast('Desenho enviado com sucesso!');
        await loadServerVideos();
        renderVideos();
        renderManageList();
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
      lanUrlInline.textContent = window.location.origin;
      return;
    }
    try {
      const res = await fetch('/api/network-info');
      if (!res.ok) return;
      const info = await res.json();
      lanUrlText.textContent = info.url;
      lanUrlInline.textContent = info.url;
      if (info.qrDataUrl) qrImage.src = info.qrDataUrl;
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
    const videos = getMergedVideos();
    if (videos.length === 0) {
      manageList.innerHTML = '<p style="color: var(--text-soft);">Nenhum desenho cadastrado ainda.</p>';
      return;
    }

    manageList.innerHTML = videos.map((v) => `
      <div class="manage-item">
        <div class="manage-info">
          <div class="manage-title">${escapeHtml(v.title)}</div>
          <div class="manage-meta">
            ${formatBytes(v.size)} ${v.durationText ? '• ' + escapeHtml(v.durationText) : ''}
            ${v.offlineComplete ? '• ✓ Salvo neste aparelho' : ''}
          </div>
        </div>
        <div class="manage-btns">
          ${v.onServer && state.serverOnline ? `<a class="btn btn-soft btn-sm" href="/api/videos/${encodeURIComponent(v.id)}/download" download>⬇️ MP4</a>` : ''}
          ${v.onServer && state.serverOnline ? `<button class="btn btn-soft btn-sm" data-manage="rename" data-id="${escapeHtml(v.id)}" type="button">✏️ Renomear</button>` : ''}
          ${v.offlineComplete || v.offlinePartial ? `<button class="btn btn-danger-soft btn-sm" data-manage="remove-offline" data-id="${escapeHtml(v.id)}" type="button">📱 Tirar do celular</button>` : ''}
          ${v.onServer && state.serverOnline ? `<button class="btn btn-danger-soft btn-sm" data-manage="delete-server" data-id="${escapeHtml(v.id)}" type="button">🗑️ Apagar do PC</button>` : ''}
        </div>
      </div>
    `).join('');
  }

  manageList.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-manage]');
    if (!btn) return;
    const action = btn.dataset.manage;
    const id = btn.dataset.id;
    const video = getMergedVideos().find((v) => v.id === id);
    if (!video) return;

    if (action === 'remove-offline') {
      await OfflineStore.removeOfflineVideo(id);
      await loadOfflineVideos();
      await refreshStorageUI();
      renderVideos();
      renderManageList();
      showToast('Removido deste aparelho. Espaço liberado!');
    } else if (action === 'rename') {
      const next = prompt('Novo nome para o desenho:', video.title);
      if (!next || !next.trim()) return;
      await fetch(`/api/videos/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: next.trim() })
      });
      await loadServerVideos();
      renderVideos();
      renderManageList();
      showToast('Nome atualizado!');
    } else if (action === 'delete-server') {
      if (!confirm(`Apagar "${video.title}" do computador?`)) return;
      await fetch(`/api/videos/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadServerVideos();
      renderVideos();
      renderManageList();
      showToast('Desenho apagado do computador.');
    }
  });

  // --- Online / Offline Events ---
  window.addEventListener('online', async () => {
    await loadServerVideos();
    renderVideos();
  });
  window.addEventListener('offline', () => {
    state.serverOnline = false;
    updateNetworkPill();
    renderVideos();
  });

  // --- Boot ---
  async function init() {
    registerServiceWorker(); // Run in background so it never delays video loading
    await Promise.all([loadOfflineVideos(), loadServerVideos()]);
    renderVideos();
    refreshStorageUI();
  }

  init();
})();
