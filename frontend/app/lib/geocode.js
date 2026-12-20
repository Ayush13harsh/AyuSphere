// Server-side place lookup. Several free providers in turn, so one outage or block
// does not stop a hospital search. Only the typed place name leaves AyuSphere.
const UA = 'AyuSphere/3 (+https://ayusphere.vercel.app/privacy)';
const finite = (n) => Number.isFinite(n) && Math.abs(n) <= 180;

function clean(list) {
  const seen = new Set();
  return list.filter((p) => {
    if (!p || !p.label || !finite(p.lat) || !finite(p.lng) || Math.abs(p.lat) > 90) return false;
    const key = p.label.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 6);
}

async function getJSON(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json', 'Accept-Language': 'en' },
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('lookup failed');
  return response.json();
}

async function photon(q) {
  const url = new URL('https://photon.komoot.io/api/');
  url.search = new URLSearchParams({ q, limit: '6', lang: 'en' });
  const data = await getJSON(url);
  return (data.features || []).map((f) => {
    const p = f.properties || {};
    const [lng, lat] = f.geometry?.coordinates || [];
    const label = [p.name, p.district || p.locality, p.city !== p.name ? p.city : null, p.state, p.country]
      .filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ');
    return { label, lat, lng };
  });
}

async function openMeteo(q) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name: q.split(',')[0].trim(), count: '6', language: 'en', format: 'json' });
  const data = await getJSON(url);
  return (data.results || []).map((r) => ({
    label: [r.name, r.admin2 !== r.name ? r.admin2 : null, r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude, lng: r.longitude,
  }));
}

async function nominatim(q) {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({ q, format: 'jsonv2', limit: '6' });
  const data = await getJSON(url);
  return (Array.isArray(data) ? data : []).map((r) => ({ label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) }));
}

export async function geocode(raw) {
  const q = String(raw || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 160);
  if (q.length < 2) return [];
  for (const provider of [photon, openMeteo, nominatim]) {
    try {
      const places = clean(await provider(q));
      if (places.length) return places;
    } catch {
      // Try the next provider.
    }
  }
  return null;
}
