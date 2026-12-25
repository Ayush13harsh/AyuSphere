// QA-ONLY sample backend for a private preview branch. Never merge this file to main.
import { NextResponse } from 'next/server';
import { geocode } from '../../../lib/geocode';

export const dynamic = 'force-dynamic';
const json = (data, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
let profile = { _id: 'p1', user_id: 'u1', name: 'Ayush Harsh', blood_type: 'B+', allergies: 'Penicillin', medications: 'Cetirizine 10 mg at night', medical_conditions: 'Mild asthma' };
let contacts = [
  { _id: '64b000000000000000000001', name: 'Priya Sharma', phone: '+919876543210', relationship: 'sister' },
  { _id: '64b000000000000000000002', name: 'Rahul Verma', phone: '+919812345678', relationship: 'friend' },
  { _id: '64b000000000000000000003', name: 'Dr. Mehta', phone: '+911204567890', relationship: 'doctor' },
];
const day = 86400000;
const incidents = [
  { id: 'i1', timestamp: new Date(Date.now() - 1 * day).toISOString(), status: 'accepted', accepted_count: 3, failed_count: 0, unknown_count: 0, total_count: 3 },
  { id: 'i2', timestamp: new Date(Date.now() - 3 * day).toISOString(), status: 'partial', accepted_count: 2, failed_count: 1, unknown_count: 0, total_count: 3 },
  { id: 'i3', timestamp: new Date(Date.now() - 6 * day).toISOString(), status: 'failed', accepted_count: 0, failed_count: 3, unknown_count: 0, total_count: 3 },
];
function haversine(a, b, c, d) {
  const r = (x) => x * Math.PI / 180;
  const h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
async function hospitals(lat, lng) {
  const area = `(around:15000,${lat.toFixed(5)},${lng.toFixed(5)})`;
  const query = `[out:json][timeout:15];(nwr["amenity"~"^(hospital|clinic)$"]${area};nwr["healthcare"~"^(hospital|clinic)$"]${area};);out center;`;
  const mirrors = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  let data = null;
  for (const url of mirrors) {
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'AyuSphere-QA/1' }, signal: AbortSignal.timeout(20000) });
      const text = await res.text();
      console.log('overpass', url, res.status, text.slice(0, 160).replace(/\s+/g, ' '));
      if (!res.ok) continue;
      const parsed = JSON.parse(text);
      if (parsed.remark || !Array.isArray(parsed.elements)) continue;
      data = parsed; break;
    } catch (e) { console.log('overpass', url, 'error', String(e).slice(0, 120)); }
  }
  if (!data) {
    const d = 15000 / 111320, e = 15000 / (111320 * Math.cos(lat * Math.PI / 180));
    try {
      const out = [];
      for (const phrase of ['hospital', 'clinic']) {
        const u = new URL('https://nominatim.openstreetmap.org/search');
        Object.entries({ q: phrase, format: 'jsonv2', limit: 40, bounded: 1, extratags: 1, viewbox: `${lng - e},${lat + d},${lng + e},${lat - d}` }).forEach(([k, v]) => u.searchParams.set(k, v));
        const r = await fetch(u, { headers: { 'User-Agent': 'AyuSphere-QA/1' }, signal: AbortSignal.timeout(8000) });
        console.log('nominatim', r.status);
        const list = await r.json();
        for (const p of list) if (['hospital', 'clinic'].includes(p.type)) out.push({ tags: { name: p.name || p.display_name.split(',')[0], phone: (p.extratags || {}).phone }, lat: Number(p.lat), lon: Number(p.lon), type: p.osm_type, id: p.osm_id });
      }
      data = { elements: out };
    } catch (err) { console.log('nominatim error', String(err).slice(0, 120)); }
  }
  if (!data) {
    const d = 15000 / 111320, e = 15000 / (111320 * Math.cos(lat * Math.PI / 180));
    const out = [];
    for (const [phrase, tag] of [['hospital', 'amenity:hospital'], ['clinic', 'amenity:clinic']]) {
      const u = new URL('https://photon.komoot.io/api/');
      Object.entries({ q: phrase, osm_tag: tag, limit: 40, lang: 'en', bbox: `${lng - e},${lat - d},${lng + e},${lat + d}`, lat, lon: lng }).forEach(([k, v]) => u.searchParams.set(k, v));
      const r = await fetch(u, { headers: { 'User-Agent': 'AyuSphere-QA/1' }, signal: AbortSignal.timeout(8000) });
      console.log('photon', r.status);
      const j = await r.json();
      for (const f of j.features || []) out.push({ tags: { name: f.properties.name }, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], type: f.properties.osm_type, id: f.properties.osm_id });
    }
    data = { elements: out };
  }
  return (data.elements || []).map((e) => {
    const t = e.tags || {}; const loc = e.center || e;
    if (!t.name || !Number.isFinite(loc.lat)) return null;
    const km = haversine(lat, lng, loc.lat, loc.lon);
    const phone = (t['contact:phone'] || t.phone || '').split(';')[0].replace(/[() .-]/g, '');
    return { name: t.name, address: t['addr:full'] || [t['addr:housenumber'], t['addr:street'], t['addr:city']].filter(Boolean).join(', ') || null,
      lat: loc.lat, lng: loc.lon, km, distance: km.toFixed(1) + ' km', phone: /^\+?\d{7,15}$/.test(phone) ? phone : null, rating: null, source: 'OpenStreetMap', place_id: `osm:${e.type}:${e.id}` };
  }).filter(Boolean).sort((a, b) => a.km - b.km).slice(0, 15);
}
async function handle(request, context) {
  const { route } = await context.params;
  const path = route.join('/');
  const m = request.method;
  const body = m === 'POST' || m === 'PUT' ? await request.json().catch(() => ({})) : null;
  if (path === 'session') return json({ signedIn: true });
  if (path === 'geocode') { const places = await geocode(request.nextUrl.searchParams.get('q')); return places === null ? json({ detail: 'Place search is unavailable right now. Try Use my location.' }, 503) : json(places); }
  if (path === 'logout') return json({ signedIn: false });
  if (path === 'auth/login' || path === 'auth/verify-signup') return json({ signedIn: true });
  if (path === 'auth/me') return json({ user_id: 'u1', email: 'sample@example.com' });
  if (path === 'profile') { if (m === 'PUT') profile = { ...profile, ...body }; return json(profile); }
  if (path === 'contacts' && m === 'GET') return json(contacts);
  if (path === 'contacts' && m === 'POST') { const row = { _id: (Date.now().toString(16) + '0'.repeat(24)).slice(0, 24), ...body }; contacts = [...contacts, row]; return json(row); }
  if (path.startsWith('contacts/')) { const id = path.split('/')[1]; if (m === 'DELETE') { contacts = contacts.filter((c) => c._id !== id); return json({ status: 'deleted' }); } contacts = contacts.map((c) => c._id === id ? { ...c, ...body } : c); return json(contacts.find((c) => c._id === id)); }
  if (path === 'sos/incidents') return json(incidents);
  if (path === 'sos/trigger') return json({ detail: 'Contact SMS is unavailable. Call your contacts directly.' }, 503);
  if (path === 'hospitals') { const q = request.nextUrl.searchParams; try { return json(await hospitals(Number(q.get('lat')), Number(q.get('lng')))); } catch { return json({ detail: 'The hospital directory is unavailable.' }, 503); } }
  if (path === 'symptoms/check') { const urgent = /chest pain|can't breathe|stroke/i.test(body.symptoms_text || ''); return json({ kind: 'symptom-navigation', urgent, recommended_specialist: urgent ? 'Emergency services' : 'Eye care', specialty_keyword: urgent ? 'hospital' : 'ophthalmology', possible_conditions: [], visit_summary: [body.symptoms_text, body.duration && 'Duration reported: ' + body.duration].filter(Boolean), guidance: urgent ? 'Call 112 in India now.' : 'Eye care is a directory starting point for the concern you entered. A clinician can assess it and advise on the right service.', disclaimer: 'Text matching cannot determine the cause or urgency of symptoms.' }); }
  if (path === 'symptoms/risk-assess') return json({ kind: 'measurement-reference', urgent: false, guidance: null, blood_pressure: body.systolic ? { systolic: body.systolic, diastolic: body.diastolic, range: 'Stage 1 high blood pressure range', guidance: 'Keep a record of your readings and discuss them with your clinician.' } : null, bmi: body.weight && body.height ? Math.round(body.weight / (body.height / 100) ** 2 * 100) / 100 : null, factors: ['BMI compares weight and height. A clinician can interpret it alongside your history and body composition.'], symptoms: body.symptoms || [], recommended_specialist: 'Primary care', specialty_keyword: 'general physician', disclaimer: 'These references describe individual measurements. They cannot estimate your personal disease risk.' });
  if (path === 'chatbot/message') return json({ kind: 'care-chat', response: 'The directory can search an area you type or use your location when you choose. Open a listing for directions or its published phone number. You can start your directory search with Eye care.', source: 'local', google_enabled: false, link: '/hospitals', label: 'Find hospitals', recommended_specialist: 'Eye care', specialty_keyword: 'ophthalmology', action: null, reference: null });
  if (path === 'auth/account') return json({ message: 'deleted' });
  return json({ detail: 'Unavailable operation.' }, 404);
}
export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
