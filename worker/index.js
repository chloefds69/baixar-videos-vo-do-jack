const LIBRARY_KEY = 'library.json';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function sanitizeFileName(name) {
  return (name || 'desenho')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .trim()
    .slice(0, 80) || 'desenho';
}

const VALID_CATEGORIES = new Set(['luna', 'bita', 'peppa', 'bluey', 'masha', 'outros']);

function inferCategory(title, explicit) {
  if (explicit && VALID_CATEGORIES.has(String(explicit).toLowerCase())) {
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

function extractYouTubeId(rawUrl) {
  const str = String(rawUrl || '').trim();
  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/
  ];
  for (const re of patterns) {
    const m = str.match(re);
    if (m) return m[1];
  }
  return '';
}

function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  if (!s) return '';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${String(sec).padStart(2, '0')}`;
}

async function readLibrary(bucket) {
  const obj = await bucket.get(LIBRARY_KEY);
  if (!obj) return [];
  try {
    const data = await obj.json();
    if (!Array.isArray(data)) return [];
    return data.map((item) => ({
      ...item,
      category: inferCategory(item.title, item.category)
    }));
  } catch {
    return [];
  }
}

async function writeLibrary(bucket, items) {
  await bucket.put(LIBRARY_KEY, JSON.stringify(items, null, 2), {
    httpMetadata: { contentType: 'application/json; charset=utf-8' }
  });
}

async function saveThumbnailFromDataUrl(bucket, id, dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return '';
  }
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return '';
  const meta = dataUrl.slice(5, commaIdx);
  const mime = meta.split(';')[0] || 'image/jpeg';
  const base64 = dataUrl.slice(commaIdx + 1);
  const binaryStr = atob(base64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  const thumbKey = `thumbs/${id}.jpg`;
  await bucket.put(thumbKey, bytes, {
    httpMetadata: { contentType: mime }
  });
  return `/api/thumbnails/${id}`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;
    const bucket = env.VIDEOS_BUCKET;

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      // Health check
      if (pathname === '/api/health' && method === 'GET') {
        return json({ ok: true, mode: 'cloud', storage: 'cloudflare-r2', time: Date.now() });
      }

      // Network info (for QR code & sharing link)
      if (pathname === '/api/network-info' && method === 'GET') {
        return json({
          mode: 'cloud',
          url: url.origin,
          qrDataUrl: '',
          chromeFlag: ''
        });
      }

      // List videos
      if (pathname === '/api/videos' && method === 'GET') {
        const library = await readLibrary(bucket);
        return json(library);
      }

      // Add a YouTube link directly to the cloud library
      if (pathname === '/api/links' && method === 'POST') {
        const body = await request.json();
        const rawUrl = String(body?.url || '').trim();
        const youtubeId = extractYouTubeId(rawUrl);
        if (!youtubeId) {
          return json({ error: 'Cole um link válido do YouTube (ex: youtube.com/watch?v=...).' }, 400);
        }

        let title = String(body?.title || '').trim();
        let channel = 'YouTube';
        if (!title) {
          try {
            const oembedRes = await fetch(
              `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${youtubeId}`)}&format=json`
            );
            if (oembedRes.ok) {
              const info = await oembedRes.json();
              if (info?.title) title = String(info.title).trim();
              if (info?.author_name) channel = String(info.author_name).trim();
            }
          } catch {}
        }

        const cleanTitle = title || 'Desenho do YouTube';
        const category = inferCategory(cleanTitle, body?.category);
        const duration = Number(body?.duration) || 0;
        const durationText = String(body?.durationText || '').trim() || formatDuration(duration);

        const library = await readLibrary(bucket);
        const existingIdx = library.findIndex((v) => v.youtubeId === youtubeId && v.sourceType === 'youtube');
        const entry = {
          id: existingIdx >= 0 ? library[existingIdx].id : `yt-${category}-${youtubeId}`,
          youtubeId,
          sourceType: 'youtube',
          category,
          title: cleanTitle,
          channel,
          sourceUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
          filename: '',
          mimeType: 'video/mp4',
          size: 0,
          duration,
          durationText,
          quality: 'YouTube',
          thumbnail: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
          addedAt: Date.now()
        };

        if (existingIdx >= 0) {
          library[existingIdx] = entry;
        } else {
          library.unshift(entry);
        }
        await writeLibrary(bucket, library);
        return json(entry, 201);
      }

      // Jobs endpoint (empty in cloud mode)
      if (pathname === '/api/jobs' && method === 'GET') {
        return json([]);
      }

      // Multipart Upload Step 1: Init (supports huge 8h videos!)
      if (pathname === '/api/upload/init' && method === 'POST') {
        const body = await request.json();
        const id = crypto.randomUUID();
        const ext = (body.filename && body.filename.includes('.'))
          ? '.' + body.filename.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '')
          : '.mp4';
        const key = `videos/${id}${ext || '.mp4'}`;
        const mimeType = body.mimeType || 'video/mp4';
        const size = Number(body.size) || 0;

        // Files <= 10 MB can use single PUT, larger files use R2 multipart upload
        if (size <= 10 * 1024 * 1024) {
          return json({ id, key, singlePart: true, uploadId: null });
        }

        const mpu = await bucket.createMultipartUpload(key, {
          httpMetadata: { contentType: mimeType }
        });
        return json({ id, key, singlePart: false, uploadId: mpu.uploadId });
      }

      // Single-part upload (<= 10 MB)
      if (pathname === '/api/upload/single' && method === 'PUT') {
        const key = url.searchParams.get('key');
        const mimeType = url.searchParams.get('mimeType') || 'video/mp4';
        if (!key || !key.startsWith('videos/')) return json({ error: 'Chave inválida' }, 400);

        await bucket.put(key, request.body, {
          httpMetadata: { contentType: mimeType }
        });
        return json({ ok: true });
      }

      // Multipart Upload Step 2: Upload 10 MB part
      if (pathname === '/api/upload/part' && method === 'PUT') {
        const key = url.searchParams.get('key');
        const uploadId = url.searchParams.get('uploadId');
        const partNumber = Number(url.searchParams.get('partNumber'));
        if (!key || !key.startsWith('videos/') || !uploadId || !partNumber) {
          return json({ error: 'Parâmetros de parte inválidos' }, 400);
        }

        const mpu = bucket.resumeMultipartUpload(key, uploadId);
        const uploadedPart = await mpu.uploadPart(partNumber, request.body);
        return json({ partNumber: uploadedPart.partNumber, etag: uploadedPart.etag });
      }

      // Multipart Upload Step 3: Complete & register in library.json
      if (pathname === '/api/upload/complete' && method === 'POST') {
        const body = await request.json();
        const {
          id,
          key,
          uploadId,
          parts = [],
          singlePart = false,
          title = 'Desenho sem título',
          category = '',
          youtubeId = '',
          mimeType = 'video/mp4',
          size = 0,
          duration = 0,
          durationText = '',
          quality = 'Nuvem',
          thumbnailDataUrl = ''
        } = body || {};

        if (!id || !key || !key.startsWith('videos/')) {
          return json({ error: 'Dados de finalização inválidos' }, 400);
        }

        if (!singlePart && uploadId) {
          const mpu = bucket.resumeMultipartUpload(key, uploadId);
          await mpu.complete(parts);
        }

        const thumbUrl = await saveThumbnailFromDataUrl(bucket, id, thumbnailDataUrl);
        const cleanTitle = String(title || 'Desenho sem título').trim();

        const newVideo = {
          id,
          title: cleanTitle,
          category: inferCategory(cleanTitle, category),
          youtubeId: String(youtubeId || '').trim(),
          sourceType: 'r2',
          channel: 'Na nuvem do site',
          filename: key,
          mimeType,
          size: Number(size) || 0,
          duration: Number(duration) || 0,
          durationText: durationText || formatDuration(duration),
          quality,
          thumbnail: thumbUrl,
          addedAt: Date.now()
        };

        const library = await readLibrary(bucket);
        library.unshift(newVideo);
        await writeLibrary(bucket, library);

        return json(newVideo, 201);
      }

      // Abort multipart upload on error/cancel
      if (pathname === '/api/upload/abort' && method === 'POST') {
        const { key, uploadId } = await request.json();
        if (key && uploadId) {
          const mpu = bucket.resumeMultipartUpload(key, uploadId);
          await mpu.abort().catch(() => {});
        }
        return json({ ok: true });
      }

      // Thumbnail serving
      const thumbMatch = pathname.match(/^\/api\/thumbnails\/([^/]+)$/);
      if (thumbMatch && method === 'GET') {
        const id = decodeURIComponent(thumbMatch[1]);
        const obj = await bucket.get(`thumbs/${id}.jpg`);
        if (!obj) return new Response('Not found', { status: 404 });
        return new Response(obj.body, {
          headers: {
            'Content-Type': obj.httpMetadata?.contentType || 'image/jpeg',
            'Cache-Control': 'public, max-age=31536000'
          }
        });
      }

      // Stream video with full HTTP Range support (206 Partial Content)
      const streamMatch = pathname.match(/^\/api\/videos\/([^/]+)\/stream$/);
      if (streamMatch && (method === 'GET' || method === 'HEAD')) {
        const id = decodeURIComponent(streamMatch[1]);
        const library = await readLibrary(bucket);
        const item = library.find((v) => v.id === id);
        if (!item || !item.filename) return new Response('Vídeo não encontrado', { status: 404 });

        const head = await bucket.head(item.filename);
        if (!head) return new Response('Arquivo não encontrado na nuvem', { status: 404 });

        const fileSize = head.size;
        const contentType = item.mimeType || head.httpMetadata?.contentType || 'video/mp4';
        const rangeHeader = request.headers.get('range');

        if (method === 'HEAD') {
          return new Response(null, {
            status: 200,
            headers: {
              'Content-Type': contentType,
              'Content-Length': String(fileSize),
              'Accept-Ranges': 'bytes'
            }
          });
        }

        if (rangeHeader) {
          const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
          if (!match) {
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': `bytes */${fileSize}` }
            });
          }
          const start = parseInt(match[1], 10);
          // Cap open-ended range to 8 MB so mobile players buffer smoothly and fast
          const defaultEnd = Math.min(start + 8 * 1024 * 1024 - 1, fileSize - 1);
          const end = match[2] ? Math.min(parseInt(match[2], 10), fileSize - 1) : defaultEnd;

          if (start >= fileSize || start > end) {
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': `bytes */${fileSize}` }
            });
          }

          const length = end - start + 1;
          const obj = await bucket.get(item.filename, {
            range: { offset: start, length }
          });
          if (!obj) return new Response('Erro ao ler trecho', { status: 500 });

          return new Response(obj.body, {
            status: 206,
            headers: {
              'Content-Type': contentType,
              'Content-Length': String(length),
              'Content-Range': `bytes ${start}-${end}/${fileSize}`,
              'Accept-Ranges': 'bytes',
              'Cache-Control': 'public, max-age=3600'
            }
          });
        }

        const obj = await bucket.get(item.filename);
        if (!obj) return new Response('Arquivo não encontrado', { status: 404 });
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Content-Length': String(fileSize),
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'public, max-age=3600'
          }
        });
      }

      // Direct MP4 download
      const dlMatch = pathname.match(/^\/api\/videos\/([^/]+)\/download$/);
      if (dlMatch && method === 'GET') {
        const id = decodeURIComponent(dlMatch[1]);
        const library = await readLibrary(bucket);
        const item = library.find((v) => v.id === id);
        if (!item || !item.filename) return new Response('Vídeo não encontrado', { status: 404 });

        const obj = await bucket.get(item.filename);
        if (!obj) return new Response('Arquivo não encontrado', { status: 404 });

        const safeName = `${sanitizeFileName(item.title)}.mp4`;
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': item.mimeType || 'video/mp4',
            'Content-Length': String(obj.size),
            'Content-Disposition': `attachment; filename="${safeName}"`
          }
        });
      }

      // Rename, recategorize, or Delete video
      const videoMatch = pathname.match(/^\/api\/videos\/([^/]+)$/);
      if (videoMatch && method === 'PATCH') {
        const id = decodeURIComponent(videoMatch[1]);
        const body = await request.json();
        const library = await readLibrary(bucket);
        const item = library.find((v) => v.id === id);
        if (!item) return json({ error: 'Desenho não encontrado' }, 404);
        if (typeof body.title === 'string' && body.title.trim()) {
          item.title = body.title.trim();
        }
        if (typeof body.category === 'string' && VALID_CATEGORIES.has(body.category.toLowerCase())) {
          item.category = body.category.toLowerCase();
        }
        await writeLibrary(bucket, library);
        return json(item);
      }

      if (videoMatch && method === 'DELETE') {
        const id = decodeURIComponent(videoMatch[1]);
        const library = await readLibrary(bucket);
        const idx = library.findIndex((v) => v.id === id);
        if (idx === -1) return json({ error: 'Desenho não encontrado' }, 404);
        const [removed] = library.splice(idx, 1);
        await writeLibrary(bucket, library);
        if (removed.filename) {
          await bucket.delete(removed.filename).catch(() => {});
        }
        await bucket.delete(`thumbs/${id}.jpg`).catch(() => {});
        return json({ ok: true });
      }

      return json({ error: 'Rota não encontrada' }, 404);
    } catch (err) {
      return json({ error: err?.message || 'Erro interno no servidor' }, 500);
    }
  }
};
