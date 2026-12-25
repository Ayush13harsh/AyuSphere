export default function manifest() {
  return {
    id: '/',
    start_url: '/',
    scope: '/',
    name: 'AyuSphere',
    short_name: 'AyuSphere',
    description: 'Your medical ID, trusted contacts and a live map to nearby care, on your phone and the web.',
    lang: 'en-IN',
    dir: 'ltr',
    orientation: 'portrait',
    categories: ['health', 'medical', 'lifestyle'],
    display: 'standalone',
    background_color: '#100d0c',
    theme_color: '#100d0c',
    icons: [
      { src: '/icons/ayusphere-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/ayusphere-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/ayusphere-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
