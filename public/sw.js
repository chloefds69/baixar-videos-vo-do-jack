const APP_CACHE = 'cantinho-shell-v1';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/offline-store.js',
  '/app.js',
  '/manifest.json',
  '/icon.svg'
];

const DB_NAME = 'CantinhoDesenhosDB';
const DB_VERSION = 1;
const MAX_RANGE_SLICE = 4 * 1024 * 1024; // 4 MB max per 206 response (keeps RAM tiny for 8h videos)

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== APP_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function openDB() {
  return new Promise((resolve, reject) => {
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
}

function idbGet(db, storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function handleOfflineMedia(request, videoId) {
  const db = await openDB();
  const meta = await idbGet(db, 'videos', videoId);
  if (!meta || !meta.complete) {
    db.close();
    return new Response('Vídeo não encontrado offline', { status: 404 });
  }

  const fileSize = meta.size;
  const chunkSize = meta.chunkSize;
  const mimeType = meta.mimeType || 'video/mp4';
  const rangeHeader = request.headers.get('range');

  if (rangeHeader) {
    const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
    if (!match) {
      db.close();
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${fileSize}` }
      });
    }

    const start = parseInt(match[1], 10);
    let end = match[2] ? parseInt(match[2], 10) : Math.min(start + MAX_RANGE_SLICE - 1, fileSize - 1);
    if (end - start + 1 > MAX_RANGE_SLICE) {
      end = start + MAX_RANGE_SLICE - 1;
    }
    end = Math.min(end, fileSize - 1);

    if (start >= fileSize || start > end) {
      db.close();
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${fileSize}` }
      });
    }

    const totalLen = end - start + 1;
    const output = new Uint8Array(totalLen);
    const firstChunk = Math.floor(start / chunkSize);
    const lastChunk = Math.floor(end / chunkSize);

    let writeOffset = 0;
    for (let idx = firstChunk; idx <= lastChunk; idx++) {
      const record = await idbGet(db, 'chunks', `${videoId}:${idx}`);
      if (!record || !record.data) {
        db.close();
        return new Response('Trecho do vídeo ausente', { status: 500 });
      }
      const chunkBytes = new Uint8Array(record.data);
      const chunkStartByte = idx * chunkSize;
      const sliceStart = Math.max(0, start - chunkStartByte);
      const sliceEnd = Math.min(chunkBytes.length, end - chunkStartByte + 1);
      output.set(chunkBytes.subarray(sliceStart, sliceEnd), writeOffset);
      writeOffset += sliceEnd - sliceStart;
    }

    db.close();
    return new Response(output, {
      status: 206,
      headers: {
        'Content-Type': mimeType,
        'Content-Length': String(totalLen),
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store'
      }
    });
  }

  // Non-range request: stream chunk by chunk without buffering the whole video in RAM
  let currentChunk = 0;
  const totalChunks = meta.totalChunks;

  const stream = new ReadableStream({
    async pull(controller) {
      if (currentChunk >= totalChunks) {
        controller.close();
        db.close();
        return;
      }
      try {
        const record = await idbGet(db, 'chunks', `${videoId}:${currentChunk}`);
        currentChunk++;
        if (record && record.data) {
          controller.enqueue(new Uint8Array(record.data));
        } else {
          controller.close();
          db.close();
        }
      } catch (err) {
        controller.error(err);
        db.close();
      }
    },
    cancel() {
      db.close();
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': mimeType,
      'Content-Length': String(fileSize),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store'
    }
  });
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Serve offline chunked videos directly from IndexedDB
  if (url.pathname.startsWith('/offline-media/')) {
    const videoId = decodeURIComponent(url.pathname.replace('/offline-media/', ''));
    event.respondWith(handleOfflineMedia(event.request, videoId));
    return;
  }

  // Never cache API calls or live video streams
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Cache-first for app shell so it opens 100% offline in Airplane Mode
  if (event.request.method === 'GET' && url.origin === self.location.origin) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
              const clone = res.clone();
              caches.open(APP_CACHE).then((cache) => cache.put(event.request, clone));
            }
            return res;
          })
          .catch(() => cached || caches.match('/index.html'));

        return cached || networkFetch;
      })
    );
  }
});
