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

function collectPublicPrecacheEntries(basePath: string) {
  const publicDir = path.resolve(process.cwd(), 'public');
  if (!fs.existsSync(publicDir)) return [];

  const entries: Array<{ url: string; revision: string }> = [];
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
  // Build public precache entries explicitly so Windows path separators never leak into sw.js URLs.
  additionalPrecacheEntries: isDev ? [] : collectPublicPrecacheEntries(basePath),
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
