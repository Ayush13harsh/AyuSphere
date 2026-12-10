const production = process.env.NODE_ENV === 'production';
const csp = [
  "default-src 'self'", "object-src 'none'",
  production ? "script-src 'self' 'unsafe-inline'" : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'", "font-src 'self'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "connect-src 'self' https://nominatim.openstreetmap.org" + (production ? '' : " ws://localhost:* ws://127.0.0.1:*"),
  "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ');
export default {
  devIndicators: false,
  async headers() {
    return [{ source: '/(.*)', headers: [
      { key:'X-Frame-Options', value:'DENY' },
      { key:'X-Content-Type-Options', value:'nosniff' },
      { key:'Referrer-Policy', value:'strict-origin-when-cross-origin' },
      { key:'Permissions-Policy', value:'camera=(), microphone=(self), geolocation=(self), payment=()' },
      { key:'Strict-Transport-Security', value:'max-age=63072000' },
      { key:'Content-Security-Policy', value:csp },
    ] }];
  },
};
