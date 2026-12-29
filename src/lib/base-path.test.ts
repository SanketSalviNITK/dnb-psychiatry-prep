import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBasePath, withBasePath } from './base-path';
import manifest, { dynamic } from '@/app/manifest';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getBasePath', () => {
  it('returns empty string when NEXT_PUBLIC_BASE_PATH is unset or empty', () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '');
    expect(getBasePath()).toBe('');

    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '   ');
    expect(getBasePath()).toBe('');
  });

  it('returns empty string when NEXT_PUBLIC_BASE_PATH is a single slash', () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/');
    expect(getBasePath()).toBe('');
  });

  it('normalizes trailing slash and ensures leading slash', () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/dnb-psychiatry-prep/');
    expect(getBasePath()).toBe('/dnb-psychiatry-prep');

    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', 'dnb-psychiatry-prep');
    expect(getBasePath()).toBe('/dnb-psychiatry-prep');

    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', 'dnb-psychiatry-prep/');
    expect(getBasePath()).toBe('/dnb-psychiatry-prep');
  });
});

describe('withBasePath', () => {
  it('joins paths cleanly when basePath is empty', () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '');
    expect(withBasePath('/')).toBe('/');
    expect(withBasePath('')).toBe('/');
    expect(withBasePath('/icons/icon-192.png')).toBe('/icons/icon-192.png');
    expect(withBasePath('icons/icon-192.png')).toBe('/icons/icon-192.png');
  });

  it('prefixes paths cleanly when basePath is set with trailing slash', () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/dnb-psychiatry-prep/');
    expect(withBasePath('/')).toBe('/dnb-psychiatry-prep/');
    expect(withBasePath('')).toBe('/dnb-psychiatry-prep/');
    expect(withBasePath('/icons/icon-192.png')).toBe('/dnb-psychiatry-prep/icons/icon-192.png');
    expect(withBasePath('icons/icon-512.png')).toBe('/dnb-psychiatry-prep/icons/icon-512.png');
    expect(withBasePath('/sw.js')).toBe('/dnb-psychiatry-prep/sw.js');
  });

  it('prefixes paths cleanly when basePath has no leading slash', () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', 'dnb-psychiatry-prep');
    expect(withBasePath('/pyq/')).toBe('/dnb-psychiatry-prep/pyq/');
    expect(withBasePath('osce/')).toBe('/dnb-psychiatry-prep/osce/');
  });
});

describe('manifest', () => {
  it('exports force-static for Next.js static export', () => {
    expect(dynamic).toBe('force-static');
  });

  it('returns subpath-prefixed start_url, scope, standalone display, and icons', () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/dnb-psychiatry-prep');
    const result = manifest();

    expect(result.start_url).toBe('/dnb-psychiatry-prep/');
    expect(result.scope).toBe('/dnb-psychiatry-prep/');
    expect(result.display).toBe('standalone');
    expect(result.theme_color).toBe('#1F6B5C');
    expect(result.background_color).toBe('#F6F8F6');
    expect(result.icons?.length).toBeGreaterThanOrEqual(2);
    for (const icon of result.icons ?? []) {
      expect(icon.src.startsWith('/dnb-psychiatry-prep/icons/')).toBe(true);
    }
  });
});
