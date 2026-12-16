import type { MetadataRoute } from 'next';

/** Installs BookVerse as an app; downloaded books open from /downloads. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'BookVerse',
    short_name: 'BookVerse',
    description:
      'Discover books, follow their authors, keep reading lists, and read downloaded books offline.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#FFFDF8',
    theme_color: '#741529',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/icons/maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [{ name: 'Downloads', url: '/downloads' }],
  };
}
