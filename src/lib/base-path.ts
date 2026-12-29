export function getBasePath(): string {
  const raw = process.env.NEXT_PUBLIC_BASE_PATH;
  if (!raw) return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '/') return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export function withBasePath(path: string): string {
  const base = getBasePath();
  if (!path || path === '/') {
    return `${base}/`;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (base && (normalizedPath === base || normalizedPath.startsWith(`${base}/`))) {
    return normalizedPath;
  }
  return `${base}${normalizedPath}`;
}
