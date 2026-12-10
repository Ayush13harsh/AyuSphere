export default function manifest() {
  return {
    id: '/',
    start_url: '/',
    scope: '/',
    name: 'AyuSphere',
    short_name: 'AyuSphere',
    description: 'Find nearby hospitals and manage your emergency contacts.',
    display: 'standalone',
    background_color: '#0d1929',
    theme_color: '#0d1929',
    icons: [
      { src: '/icons/ayusphere-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/ayusphere-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
