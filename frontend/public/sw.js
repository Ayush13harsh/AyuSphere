// Personal health data and authenticated responses are never written to Cache Storage.
const offlinePage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0d1929"><title>AyuSphere · Offline</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0d1929;color:#f7f9ff;font:18px/1.6 system-ui,sans-serif}main{max-width:36rem;padding:1.5rem}a{display:inline-block;color:#a8e9ff;margin-right:1rem;padding:.5rem 0}</style></head><body><main><h1>You’re offline</h1><p>Reconnect to access your AyuSphere account. In India, use 112 for emergency assistance. Outside India, use your local emergency number.</p><a href="tel:112">Open dialer for India 112</a><a href="/">Try AyuSphere again</a></main></body></html>`;

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate' ||
      new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).catch(() => new Response(offlinePage, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
    },
  })));
});
