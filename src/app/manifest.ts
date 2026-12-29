import type { MetadataRoute } from 'next';
import { withBasePath } from '@/lib/base-path';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  const root = withBasePath('/');
  return {
    name: 'DNB Psychiatry Prep',
    short_name: 'DNB Psych',
    description:
      'Focused exam practice for Indian NBEMS DNB Psychiatry trainees — essays, timed stations, Indian medico-legal guides, and quick revision cards.',
    start_url: root,
    scope: root,
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F6F8F6',
    theme_color: '#1F6B5C',
    icons: [
      {
        src: withBasePath('/icons/icon-192.png'),
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: withBasePath('/icons/icon-512.png'),
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: withBasePath('/icons/icon-512.png'),
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
