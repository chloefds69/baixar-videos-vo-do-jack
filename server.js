const express = require('express');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const multer = require('multer');
const ffmpegPath = require('ffmpeg-static');
const QRCode = require('qrcode');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'data');
const VIDEOS_DIR = path.join(DATA_DIR, 'videos');
const THUMBS_DIR = path.join(DATA_DIR, 'thumbnails');
const LIBRARY_FILE = path.join(DATA_DIR, 'library.json');

for (const dir of [DATA_DIR, VIDEOS_DIR, THUMBS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

if (!fs.existsSync(LIBRARY_FILE)) {
  fs.writeFileSync(LIBRARY_FILE, JSON.stringify([], null, 2), 'utf8');
}

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, filePath) {
    if (filePath.endsWith('sw.js')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));
app.use('/thumbnails', express.static(THUMBS_DIR));

// Active YouTube download jobs in memory
const jobs = new Map();

function readLibrary() {
  try {
    const raw = fs.readFileSync(LIBRARY_FILE, 'utf8');
    const items = JSON.parse(raw);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

function writeLibrary(items) {
  fs.writeFileSync(LIBRARY_FILE, JSON.stringify(items, null, 2), 'utf8');
}

function getLocalIPv4() {
  const interfaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    const lower = name.toLowerCase();
    const isVirtual = lower.includes('vethernet') || lower.includes('wsl') || lower.includes('virtual') || lower.includes('docker') || lower.includes('vmware') || lower.includes('loopback');
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        candidates.push({
          address: addr.address,
          priority: isVirtual ? 10 : (addr.address.startsWith('192.168.') ? 1 : addr.address.startsWith('10.') ? 2 : 3)
        });
      }
    }
  }
  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0]?.address || '127.0.0.1';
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
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function runFfmpegThumbnailAndDuration(videoPath, thumbPath) {
  return new Promise((resolve) => {
    let duration = 0;
    const args = [
      '-y',
      '-ss', '00:00:05',
      '-i', videoPath,
      '-vframes', '1',
      '-vf', 'scale=640:-1',
      '-q:v', '4',
      thumbPath
    ];

    const proc = spawn(ffmpegPath, args, { windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('close', () => {
      const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      if (match) {
        duration = Math.round(Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]));
      }
      resolve({ duration, hasThumb: fs.existsSync(thumbPath) });
    });
    proc.on('error', () => resolve({ duration: 0, hasThumb: false }));
  });
}

// Multer storage for local video uploads (supports huge files up to 12GB streaming to disk)
const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, VIDEOS_DIR),
  filename: (_req, file, cb) => {
    const id = crypto.randomUUID();
    const ext = path.extname(file.originalname).toLowerCase() || '.mp4';
    cb(null, `${id}${ext}`);
  }
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 12 * 1024 * 1024 * 1024 }
});

// --- API Routes ---

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: Date.now() });
});

app.get('/api/network-info', async (_req, res) => {
  const ip = getLocalIPv4();
  const url = `http://${ip}:${PORT}`;
  let qrDataUrl = '';
  try {
    qrDataUrl = await QRCode.toDataURL(url, {
      width: 240,
      margin: 2,
      color: { dark: '#4A3B32', light: '#FFFDF9' }
    });
  } catch {
    qrDataUrl = '';
  }
  res.json({
    ip,
    port: PORT,
    url,
    qrDataUrl,
    chromeFlag: 'chrome://flags/#unsafely-treat-insecure-origin-as-secure'
  });
});

app.get('/api/videos', (_req, res) => {
  const library = readLibrary();
  const valid = library
    .filter((v) => v.sourceType === 'youtube' || (v.filename && fs.existsSync(path.join(VIDEOS_DIR, v.filename))))
    .map((v) => ({ ...v, category: inferCategory(v.title, v.category) }));
  if (valid.length !== library.length) {
    writeLibrary(valid);
  }
  res.json(valid);
});

app.post('/api/links', async (req, res) => {
  const { url, title = '', category = '', duration = 0, durationText = '' } = req.body || {};
  const youtubeId = extractYouTubeId(url);
  if (!youtubeId) {
    return res.status(400).json({ error: 'Cole um link válido do YouTube.' });
  }
  let cleanTitle = String(title || '').trim();
  let channel = 'YouTube';
  if (!cleanTitle) {
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${youtubeId}`)}&format=json`
      );
      if (oembedRes.ok) {
        const info = await oembedRes.json();
        if (info?.title) cleanTitle = String(info.title).trim();
        if (info?.author_name) channel = String(info.author_name).trim();
      }
    } catch {}
  }
  const finalTitle = cleanTitle || 'Desenho do YouTube';
  const cat = inferCategory(finalTitle, category);
  const library = readLibrary();
  const existingIdx = library.findIndex((v) => v.youtubeId === youtubeId && v.sourceType === 'youtube');
  const entry = {
    id: existingIdx >= 0 ? library[existingIdx].id : `yt-${cat}-${youtubeId}`,
    youtubeId,
    sourceType: 'youtube',
    category: cat,
    title: finalTitle,
    channel,
    sourceUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
    filename: '',
    mimeType: 'video/mp4',
    size: 0,
    duration: Number(duration) || 0,
    durationText: String(durationText || '').trim() || formatDuration(duration),
    quality: 'YouTube',
    thumbnail: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
    addedAt: Date.now()
  };
  if (existingIdx >= 0) {
    library[existingIdx] = entry;
  } else {
    library.unshift(entry);
  }
  writeLibrary(library);
  res.status(201).json(entry);
});

app.get('/api/jobs', (_req, res) => {
  const list = Array.from(jobs.values()).map(({ proc, ...rest }) => rest);
  res.json(list);
});

app.post('/api/import-youtube', (req, res) => {
  const { url, quality = '360', customTitle = '', category = '' } = req.body || {};
  if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) {
    return res.status(400).json({ error: 'Cole um link válido do YouTube.' });
  }

  const cleanUrl = url.trim();
  const youtubeId = extractYouTubeId(cleanUrl);
  const maxHeight = ['360', '480', '720'].includes(String(quality)) ? String(quality) : '360';
  const id = crypto.randomUUID();
  const outputTemplate = path.join(VIDEOS_DIR, `${id}.%(ext)s`);

  const job = {
    id,
    url: cleanUrl,
    youtubeId,
    category: category || '',
    title: customTitle.trim() || 'Buscando desenho no YouTube...',
    quality: `${maxHeight}p`,
    status: 'starting',
    stageText: 'Conectando ao YouTube...',
    percent: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    speed: '',
    eta: '',
    error: null,
    createdAt: Date.now(),
    proc: null
  };
  jobs.set(id, job);

  const formatSelector =
    `bestvideo[height<=${maxHeight}][ext=mp4]+bestaudio[ext=m4a]/` +
    `bestvideo[height<=${maxHeight}]+bestaudio/` +
    `best[height<=${maxHeight}]/best`;

  const ytArgs = [
    '-m', 'yt_dlp',
    '--no-playlist',
    '--newline',
    '--continue',
    '--retries', '15',
    '--fragment-retries', '15',
    '--ffmpeg-location', ffmpegPath,
    '-f', formatSelector,
    '--merge-output-format', 'mp4',
    '--postprocessor-args', 'Merger:-movflags +faststart',
    '--write-thumbnail',
    '--convert-thumbnails', 'jpg',
    '--write-info-json',
    '--progress-template', 'download:PROGRESS|%(progress._percent_str)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress._speed_str)s|%(progress._eta_str)s',
    '-o', outputTemplate,
    cleanUrl
  ];

  const proc = spawn('python', ytArgs, { windowsHide: true });
  job.proc = proc;
  job.status = 'downloading';
  job.stageText = 'Obtendo informações do vídeo...';

  let stderrBuf = '';

  proc.stdout.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith('PROGRESS|')) {
        const parts = line.split('|');
        const pct = parseFloat((parts[1] || '0').replace('%', '').trim());
        const dlBytes = Number(parts[2]) || 0;
        const totBytes = Number(parts[3]) || Number(parts[4]) || 0;
        if (!Number.isNaN(pct)) job.percent = Math.min(99, Math.max(0, pct));
        if (dlBytes > 0) job.downloadedBytes = dlBytes;
        if (totBytes > 0) job.totalBytes = totBytes;
        job.speed = (parts[5] || '').trim();
        job.eta = (parts[6] || '').trim();
        job.stageText = 'Baixando desenho do YouTube...';
      } else if (line.includes('[Merger]') || line.includes('Merging formats')) {
        job.status = 'processing';
        job.percent = 99;
        job.stageText = 'Finalizando vídeo para tocar sem travar...';
      } else if (line.includes('[download] Destination:')) {
        job.stageText = 'Baixando desenho do YouTube...';
      }
    }
  });

  proc.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString();
    if (stderrBuf.length > 4000) stderrBuf = stderrBuf.slice(-4000);
  });

  proc.on('close', async (code) => {
    job.proc = null;

    if (job.status === 'cancelled') {
      cleanupJobFiles(id);
      return;
    }

    if (code !== 0) {
      job.status = 'error';
      const friendly = stderrBuf.includes('Sign in') || stderrBuf.includes('confirm you')
        ? 'O YouTube pediu verificação para esse link. Tente outro vídeo ou envie o arquivo MP4.'
        : stderrBuf.includes('Video unavailable') || stderrBuf.includes('Private video')
        ? 'Esse vídeo está indisponível ou privado no YouTube.'
        : 'Não foi possível baixar esse vídeo. Verifique o link e tente novamente.';
      job.error = friendly;
      job.stageText = friendly;
      cleanupJobFiles(id);
      return;
    }

    try {
      const files = fs.readdirSync(VIDEOS_DIR).filter((f) => f.startsWith(`${id}.`));
      const videoFile = files.find((f) => /\.(mp4|webm|mkv|mov)$/i.test(f));
      const infoFile = files.find((f) => f.endsWith('.info.json'));
      const thumbFile = files.find((f) => /\.(jpg|jpeg|png|webp)$/i.test(f));

      if (!videoFile) {
        throw new Error('Arquivo de vídeo não encontrado após o download.');
      }

      let metaTitle = customTitle.trim();
      let duration = 0;
      let channel = '';

      if (infoFile) {
        try {
          const info = JSON.parse(fs.readFileSync(path.join(VIDEOS_DIR, infoFile), 'utf8'));
          if (!metaTitle && info.title) metaTitle = info.title;
          if (info.duration) duration = Math.round(Number(info.duration));
          if (info.uploader || info.channel) channel = info.uploader || info.channel;
        } catch {
          // ignore json parse error
        }
        try { fs.unlinkSync(path.join(VIDEOS_DIR, infoFile)); } catch {}
      }

      let thumbUrl = '';
      if (thumbFile) {
        const destThumb = `${id}${path.extname(thumbFile)}`;
        fs.renameSync(path.join(VIDEOS_DIR, thumbFile), path.join(THUMBS_DIR, destThumb));
        thumbUrl = `/thumbnails/${destThumb}`;
      } else {
        const fallbackThumbPath = path.join(THUMBS_DIR, `${id}.jpg`);
        const probe = await runFfmpegThumbnailAndDuration(path.join(VIDEOS_DIR, videoFile), fallbackThumbPath);
        if (probe.hasThumb) thumbUrl = `/thumbnails/${id}.jpg`;
        if (!duration && probe.duration) duration = probe.duration;
      }

      const stat = fs.statSync(path.join(VIDEOS_DIR, videoFile));
      const finalTitle = metaTitle || 'Desenho sem título';
      const newVideo = {
        id,
        title: finalTitle,
        category: inferCategory(finalTitle, category),
        youtubeId,
        sourceType: 'local',
        channel,
        sourceUrl: cleanUrl,
        filename: videoFile,
        mimeType: videoFile.endsWith('.webm') ? 'video/webm' : 'video/mp4',
        size: stat.size,
        duration,
        durationText: formatDuration(duration),
        quality: `${maxHeight}p`,
        thumbnail: thumbUrl,
        addedAt: Date.now()
      };

      const library = readLibrary();
      library.unshift(newVideo);
      writeLibrary(library);

      job.title = newVideo.title;
      job.status = 'done';
      job.percent = 100;
      job.stageText = 'Pronto! Agora você pode salvar no celular dela.';
      job.videoId = id;

      setTimeout(() => jobs.delete(id), 15 * 60 * 1000);
    } catch (err) {
      job.status = 'error';
      job.error = err.message || 'Erro ao finalizar o vídeo.';
      job.stageText = job.error;
    }
  });

  res.status(202).json({ jobId: id });
});

function cleanupJobFiles(id) {
  try {
    const files = fs.readdirSync(VIDEOS_DIR).filter((f) => f.startsWith(`${id}.`));
    for (const f of files) {
      try { fs.unlinkSync(path.join(VIDEOS_DIR, f)); } catch {}
    }
  } catch {}
}

app.delete('/api/jobs/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Tarefa não encontrada.' });
  job.status = 'cancelled';
  job.stageText = 'Download cancelado.';
  if (job.proc) {
    try { job.proc.kill('SIGTERM'); } catch {}
  }
  cleanupJobFiles(job.id);
  jobs.delete(job.id);
  res.json({ ok: true });
});

app.post('/api/upload', upload.single('video'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Nenhum arquivo de vídeo foi enviado.' });
  }

  const ext = path.extname(req.file.filename);
  const id = path.basename(req.file.filename, ext);
  const rawTitle = (req.body.title || '').trim() || path.basename(req.file.originalname, path.extname(req.file.originalname));
  const thumbPath = path.join(THUMBS_DIR, `${id}.jpg`);
  const probe = await runFfmpegThumbnailAndDuration(req.file.path, thumbPath);

  const newVideo = {
    id,
    title: rawTitle,
    category: inferCategory(rawTitle, req.body.category),
    youtubeId: (req.body.youtubeId || '').trim(),
    sourceType: 'local',
    channel: 'Enviado do computador',
    sourceUrl: '',
    filename: req.file.filename,
    mimeType: req.file.mimetype || 'video/mp4',
    size: req.file.size,
    duration: probe.duration,
    durationText: formatDuration(probe.duration),
    quality: 'Original',
    thumbnail: probe.hasThumb ? `/thumbnails/${id}.jpg` : '',
    addedAt: Date.now()
  };

  const library = readLibrary();
  library.unshift(newVideo);
  writeLibrary(library);

  res.status(201).json(newVideo);
});

app.patch('/api/videos/:id', (req, res) => {
  const library = readLibrary();
  const item = library.find((v) => v.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Desenho não encontrado.' });

  if (typeof req.body.title === 'string' && req.body.title.trim()) {
    item.title = req.body.title.trim();
  }
  if (typeof req.body.category === 'string' && VALID_CATEGORIES.has(req.body.category.toLowerCase())) {
    item.category = req.body.category.toLowerCase();
  }
  writeLibrary(library);
  res.json(item);
});

app.delete('/api/videos/:id', (req, res) => {
  const library = readLibrary();
  const idx = library.findIndex((v) => v.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Desenho não encontrado.' });

  const [removed] = library.splice(idx, 1);
  writeLibrary(library);

  if (removed.filename) {
    try { fs.unlinkSync(path.join(VIDEOS_DIR, removed.filename)); } catch {}
  }
  if (removed.thumbnail && removed.thumbnail.startsWith('/thumbnails/')) {
    const thumbFile = path.basename(removed.thumbnail);
    try { fs.unlinkSync(path.join(THUMBS_DIR, thumbFile)); } catch {}
  }

  res.json({ ok: true });
});

// Range-enabled streaming endpoint (works for both live playback and chunked offline download!)
app.get('/api/videos/:id/stream', (req, res) => {
  const library = readLibrary();
  const item = library.find((v) => v.id === req.params.id);
  if (!item || !item.filename) return res.status(404).send('Vídeo não encontrado');

  const filePath = path.join(VIDEOS_DIR, item.filename);
  if (!fs.existsSync(filePath)) return res.status(404).send('Arquivo não encontrado');

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;
  const contentType = item.mimeType || 'video/mp4';

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'no-store');

  if (range) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (!match) {
      return res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
    }
    const start = parseInt(match[1], 10);
    const end = match[2] ? Math.min(parseInt(match[2], 10), fileSize - 1) : fileSize - 1;
    if (start >= fileSize || start > end) {
      return res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': chunkSize,
      'Content-Type': contentType
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': contentType
    });
    fs.createReadStream(filePath).pipe(res);
  }
});

// Direct MP4 file download fallback (saves directly to Android Downloads / Gallery)
app.get('/api/videos/:id/download', (req, res) => {
  const library = readLibrary();
  const item = library.find((v) => v.id === req.params.id);
  if (!item) return res.status(404).send('Vídeo não encontrado');

  const filePath = path.join(VIDEOS_DIR, item.filename);
  if (!fs.existsSync(filePath)) return res.status(404).send('Arquivo não encontrado');

  const ext = path.extname(item.filename) || '.mp4';
  const safeName = `${sanitizeFileName(item.title)}${ext}`;
  res.download(filePath, safeName);
});

app.listen(PORT, '0.0.0.0', () => {
  const ip = getLocalIPv4();
  console.log('');
  console.log('=======================================================');
  console.log('   Cantinho dos Desenhos — Servidor Iniciado!');
  console.log('=======================================================');
  console.log(`   Neste computador:  http://localhost:${PORT}`);
  console.log(`   No celular (Wi-Fi): http://${ip}:${PORT}`);
  console.log('=======================================================');
  console.log('   Mantenha esta janela aberta enquanto baixa desenhos');
  console.log('   ou transfere para o celular no Wi-Fi.');
  console.log('=======================================================');
  console.log('');
});
