import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

function normalizeBasePath(raw) {
  if (raw === undefined) return '/dnb-psychiatry-prep';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '/') return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 4173);
const basePath = normalizeBasePath(process.env.NEXT_PUBLIC_BASE_PATH);
const outDir = path.resolve(process.cwd(), 'out');

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
};

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] ?? 'application/octet-stream';
}

function getCacheControl(relativePosix) {
  if (
    relativePosix === 'sw.js' ||
    relativePosix.endsWith('.html') ||
    relativePosix.endsWith('.webmanifest')
  ) {
    return 'no-cache';
  }
  if (relativePosix.startsWith('_next/static/')) {
    return 'public, max-age=31536000, immutable';
  }
  return 'public, max-age=3600';
}

function sendPlain(res, statusCode, body) {
  res.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(body);
}

function sendRedirect(res, location) {
  res.writeHead(301, { Location: location });
  res.end();
}

const server = http.createServer((req, res) => {
  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, {
      Allow: 'GET, HEAD',
      'Content-Type': 'text/plain; charset=utf-8',
    });
    res.end('Method Not Allowed');
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url ?? '/', `http://${host}:${port}`);
  } catch {
    sendPlain(res, 400, 'Bad Request');
    return;
  }

  const pathname = parsedUrl.pathname;

  if (basePath) {
    if (pathname === basePath) {
      sendRedirect(res, `${basePath}/${parsedUrl.search}`);
      return;
    }
    if (!pathname.startsWith(`${basePath}/`)) {
      sendPlain(res, 404, 'Not Found');
      return;
    }
  }

  const rawSubPath = basePath ? pathname.slice(basePath.length) : pathname;
  let decodedSubPath;
  try {
    decodedSubPath = decodeURIComponent(rawSubPath);
  } catch {
    sendPlain(res, 400, 'Bad Request');
    return;
  }

  if (decodedSubPath.includes('\0')) {
    sendPlain(res, 400, 'Bad Request');
    return;
  }

  const relativeRequestPath = decodedSubPath.replace(/^\/+/, '');
  const resolvedPath = path.resolve(outDir, relativeRequestPath);

  if (
    resolvedPath !== outDir &&
    !resolvedPath.startsWith(`${outDir}${path.sep}`)
  ) {
    sendPlain(res, 403, 'Forbidden');
    return;
  }

  let targetFile = resolvedPath;
  let stats;
  try {
    stats = fs.statSync(targetFile);
  } catch {
    sendPlain(res, 404, 'Not Found');
    return;
  }

  if (stats.isDirectory()) {
    if (!pathname.endsWith('/')) {
      sendRedirect(res, `${pathname}/${parsedUrl.search}`);
      return;
    }
    targetFile = path.join(resolvedPath, 'index.html');
    try {
      stats = fs.statSync(targetFile);
    } catch {
      sendPlain(res, 404, 'Not Found');
      return;
    }
  }

  if (!stats.isFile()) {
    sendPlain(res, 404, 'Not Found');
    return;
  }

  const relativePosix = path.relative(outDir, targetFile).replace(/\\/g, '/');
  res.writeHead(200, {
    'Content-Type': getMimeType(targetFile),
    'Content-Length': stats.size,
    'Cache-Control': getCacheControl(relativePosix),
  });

  if (method === 'HEAD') {
    res.end();
    return;
  }

  const stream = fs.createReadStream(targetFile);
  stream.on('error', () => {
    if (!res.headersSent) {
      sendPlain(res, 500, 'Internal Server Error');
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
});

server.listen(port, host, () => {
  const mount = basePath ? `${basePath}/` : '/';
  console.log(`Serving ${outDir} at http://${host}:${port}${mount}`);
});

function shutdown() {
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
