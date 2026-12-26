// IndexedDB chunked storage for long videos (up to 8+ hours) with resume support
const OfflineStore = (() => {
  const DB_NAME = 'CantinhoDesenhosDB';
  const DB_VERSION = 1;
  const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB per chunk

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('videos')) {
          db.createObjectStore('videos', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('chunks')) {
          const store = db.createObjectStore('chunks', { keyPath: 'key' });
          store.createIndex('byVideo', 'videoId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function requestPersistence() {
    if (navigator.storage && navigator.storage.persist) {
      try {
        return await navigator.storage.persist();
      } catch {
        return false;
      }
    }
    return false;
  }

  async function getStorageEstimate() {
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        const usage = est.usage || 0;
        const quota = est.quota || 0;
        const percent = quota > 0 ? Math.min(100, Math.round((usage / quota) * 100)) : 0;
        return { usage, quota, percent };
      } catch {
        return { usage: 0, quota: 0, percent: 0 };
      }
    }
    return { usage: 0, quota: 0, percent: 0 };
  }

  async function listSavedVideos() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('videos', 'readonly');
      const req = tx.objectStore('videos').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function getSavedVideo(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('videos', 'readonly');
      const req = tx.objectStore('videos').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function putRecord(storeName, value) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getExistingChunkIndices(videoId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const indices = new Set();
      const tx = db.transaction('chunks', 'readonly');
      const index = tx.objectStore('chunks').index('byVideo');
      const req = index.openKeyCursor(IDBKeyRange.only(videoId));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const primaryKey = String(cursor.primaryKey);
          const idx = Number(primaryKey.split(':')[1]);
          if (!Number.isNaN(idx)) indices.add(idx);
          cursor.continue();
        } else {
          resolve(indices);
        }
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function fetchThumbnailAsDataUrl(url) {
    if (!url) return '';
    try {
      const res = await fetch(url);
      if (!res.ok) return '';
      const blob = await res.blob();
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      });
    } catch {
      return '';
    }
  }

  async function downloadVideoOffline(video, onProgress, abortSignal) {
    await requestPersistence();

    const totalSize = video.size;
    const totalChunks = Math.ceil(totalSize / CHUNK_SIZE);
    const existing = await getExistingChunkIndices(video.id);

    const prevMeta = await getSavedVideo(video.id);
    const thumbnailDataUrl = prevMeta?.thumbnailDataUrl || (await fetchThumbnailAsDataUrl(video.thumbnail));

    const meta = {
      id: video.id,
      title: video.title,
      category: video.category || 'outros',
      youtubeId: video.youtubeId || '',
      channel: video.channel || '',
      duration: video.duration || 0,
      durationText: video.durationText || '',
      quality: video.quality || '',
      mimeType: video.mimeType || 'video/mp4',
      size: totalSize,
      chunkSize: CHUNK_SIZE,
      totalChunks,
      downloadedChunks: existing.size,
      thumbnailDataUrl,
      savedAt: Date.now(),
      complete: false
    };

    await putRecord('videos', meta);

    let completedChunks = existing.size;
    const report = () => {
      const downloadedBytes = Math.min(totalSize, completedChunks * CHUNK_SIZE);
      const percent = Math.min(100, Math.round((completedChunks / totalChunks) * 100));
      if (onProgress) {
        onProgress({ percent, downloadedBytes, totalBytes: totalSize, completedChunks, totalChunks });
      }
    };

    report();

    for (let i = 0; i < totalChunks; i++) {
      if (abortSignal && abortSignal.aborted) {
        throw new DOMException('Download pausado', 'AbortError');
      }
      if (existing.has(i)) continue;

      const start = i * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE - 1, totalSize - 1);

      const res = await fetch(`/api/videos/${encodeURIComponent(video.id)}/stream`, {
        headers: { Range: `bytes=${start}-${end}` },
        signal: abortSignal
      });

      if (!res.ok && res.status !== 206) {
        throw new Error(`Falha ao baixar parte ${i + 1} de ${totalChunks} (HTTP ${res.status})`);
      }

      const buffer = await res.arrayBuffer();
      await putRecord('chunks', {
        key: `${video.id}:${i}`,
        videoId: video.id,
        index: i,
        data: buffer
      });

      completedChunks++;
      meta.downloadedChunks = completedChunks;
      await putRecord('videos', meta);
      report();
    }

    meta.complete = true;
    meta.savedAt = Date.now();
    await putRecord('videos', meta);
    return meta;
  }

  async function extractFileMetadata(file) {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      const url = URL.createObjectURL(file);
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.src = url;

      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(url);
        resolve(result);
      };

      const timeout = setTimeout(() => done({ duration: 0, thumbnailDataUrl: '' }), 8000);

      video.onloadedmetadata = () => {
        const duration = Number.isFinite(video.duration) ? Math.round(video.duration) : 0;
        video.currentTime = Math.min(3, duration > 1 ? duration * 0.05 : 0);
      };

      video.onseeked = () => {
        clearTimeout(timeout);
        let thumbnailDataUrl = '';
        try {
          const canvas = document.createElement('canvas');
          const ratio = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
          canvas.width = 480;
          canvas.height = Math.round(480 / ratio);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.75);
        } catch {}
        done({
          duration: Number.isFinite(video.duration) ? Math.round(video.duration) : 0,
          thumbnailDataUrl
        });
      };

      video.onerror = () => {
        clearTimeout(timeout);
        done({ duration: 0, thumbnailDataUrl: '' });
      };
    });
  }

  function formatDurationText(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    if (!s) return '';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${String(sec).padStart(2, '0')}`;
  }

  async function saveLocalFileOffline(file, customTitle, onProgress, category = 'outros') {
    await requestPersistence();

    const id = (crypto.randomUUID ? crypto.randomUUID() : `local-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    const totalSize = file.size;
    const totalChunks = Math.ceil(totalSize / CHUNK_SIZE);
    const title = (customTitle || '').trim() || file.name.replace(/\.[^.]+$/, '') || 'Desenho salvo';
    const probe = await extractFileMetadata(file);

    const meta = {
      id,
      title,
      category: category || 'outros',
      channel: 'Salvo neste aparelho',
      duration: probe.duration,
      durationText: formatDurationText(probe.duration),
      quality: 'Local',
      mimeType: file.type || 'video/mp4',
      size: totalSize,
      chunkSize: CHUNK_SIZE,
      totalChunks,
      downloadedChunks: 0,
      thumbnailDataUrl: probe.thumbnailDataUrl,
      savedAt: Date.now(),
      complete: false
    };

    await putRecord('videos', meta);

    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, totalSize);
      const buffer = await file.slice(start, end).arrayBuffer();
      await putRecord('chunks', {
        key: `${id}:${i}`,
        videoId: id,
        index: i,
        data: buffer
      });
      meta.downloadedChunks = i + 1;
      if (onProgress) {
        onProgress(Math.min(100, Math.round(((i + 1) / totalChunks) * 100)));
      }
    }

    meta.complete = true;
    meta.savedAt = Date.now();
    await putRecord('videos', meta);
    return meta;
  }

  async function removeOfflineVideo(videoId) {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['videos', 'chunks'], 'readwrite');
      tx.objectStore('videos').delete(videoId);
      const chunkStore = tx.objectStore('chunks');
      const index = chunkStore.index('byVideo');
      const req = index.openKeyCursor(IDBKeyRange.only(videoId));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          chunkStore.delete(cursor.primaryKey);
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function isServiceWorkerControlled() {
    return Boolean('serviceWorker' in navigator && navigator.serviceWorker.controller);
  }

  return {
    openDB,
    requestPersistence,
    getStorageEstimate,
    listSavedVideos,
    getSavedVideo,
    downloadVideoOffline,
    saveLocalFileOffline,
    extractFileMetadata,
    formatDurationText,
    removeOfflineVideo,
    isServiceWorkerControlled,
    CHUNK_SIZE
  };
})();
