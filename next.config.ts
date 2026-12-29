import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';
import withSerwistInit from '@serwist/next';

function normalizeBasePath(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '/') return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

const APP_STATIC_ROUTES = [
  '/',
  '/onboarding/',
  '/pyq/',
  '/pyq/drill/',
  '/osce/',
  '/osce/session/',
  '/medico-legal/',
  '/ward-cards/',
  '/videos/',
  '/settings/',
  '/manifest.webmanifest',
];

function computeSourceRevision(): string {
  const hash = crypto.createHash('md5');
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const dirent of entries) {
      if (dirent.name.startsWith('.')) continue;
      const fullPath = path.join(dir, dirent.name);
      if (dirent.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (dirent.name.endsWith('.test.ts') || dirent.name.endsWith('.test.tsx')) {
        continue;
      }
      hash.update(path.relative(process.cwd(), fullPath).replace(/\\/g, '/'));
      hash.update(fs.readFileSync(fullPath));
    }
  };

  walk(path.resolve(process.cwd(), 'src'));
  return hash.digest('hex');
}

function collectPrecacheEntries(basePath: string) {
  const publicDir = path.resolve(process.cwd(), 'public');
  const entries: Array<{ url: string; revision: string }> = [];

  if (fs.existsSync(publicDir)) {
    const walk = (dir: string) => {
      for (const dirent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (dirent.name.startsWith('.')) continue;
        const fullPath = path.join(dir, dirent.name);
        if (dirent.isDirectory()) {
          walk(fullPath);
          continue;
        }
        const relPosix = path.relative(publicDir, fullPath).replace(/\\/g, '/');
        if (
          relPosix === 'sw.js' ||
          relPosix === 'sw.js.map' ||
          /^swe-worker-.*\.js(\.map)?$/.test(relPosix) ||
          /^workbox-.*\.js(\.map)?$/.test(relPosix)
        ) {
          continue;
        }
        const revision = crypto
          .createHash('md5')
          .update(fs.readFileSync(fullPath))
          .digest('hex');
        entries.push({
          url: path.posix.join(basePath || '/', relPosix),
          revision,
        });
      }
    };

    walk(publicDir);
  }

  // Precache all static exported HTML shells and manifest so cold offline navigation works
  // even for routes the resident has not visited online yet.
  const sourceRevision = computeSourceRevision();
  for (const route of APP_STATIC_ROUTES) {
    entries.push({
      url: path.posix.join(basePath || '/', route),
      revision: sourceRevision,
    });
  }

  return entries.sort((a, b) => a.url.localeCompare(b.url));
}

const basePath = normalizeBasePath(process.env.NEXT_PUBLIC_BASE_PATH);
const isDev = process.env.NODE_ENV === 'development';

const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  // @serwist/next automatically joins nextConfig.basePath with swUrl, so keep swUrl relative.
  swUrl: '/sw.js',
  scope: `${basePath}/`,
  reloadOnOnline: false,
  disable: isDev,
  // Build public + static-route precache entries explicitly so Windows path separators never leak
  // into sw.js URLs and every static shell is available immediately in airplane mode.
  additionalPrecacheEntries: isDev ? [] : collectPrecacheEntries(basePath),
});

const nextConfig: NextConfig = {
  output: 'export',
  outputFileTracingRoot: process.cwd(),
  basePath: basePath || undefined,
  assetPrefix: basePath || undefined,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default withSerwist(nextConfig);
