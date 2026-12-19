'use client';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import AppLayout from '../components/AppLayout';
import { fetchAPI } from '../lib/api';
import { dialablePhone } from '../lib/phone';
import { motion } from 'framer-motion';

const LeafletMap = dynamic(() => import('../components/LeafletMap'), { ssr: false });
export default function Hospitals() {
    const [hospitals, setHospitals] = useState(null);
    const [center, setCenter] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [query, setQuery] = useState('');
    const [area, setArea] = useState('');
    const [specialty, setSpecialty] = useState('');
    const generation = useRef(0);
    useEffect(() => {
        setSpecialty((new URLSearchParams(window.location.search).get('specialty') || '').slice(0,80));
        return () => { generation.current++; };
    }, []);
    async function search(useGps) {
        const id = ++generation.current;
        setLoading(true); setError(''); setHospitals(null); setCenter(null); setArea('');
        try {
            let coords, label;
            if (useGps) {
                if (!navigator.geolocation) throw new Error('Location access is unavailable. Search by city instead.');
                const position = await new Promise((resolve,reject) => navigator.geolocation.getCurrentPosition(resolve,
                    () => reject(new Error('Location unavailable. Enter your city or postal code instead.')), { timeout:12000, maximumAge:60000 }));
                coords = { lat:position.coords.latitude, lng:position.coords.longitude };
                label = 'your device location';
            } else {
                const lookup = new URL('https://nominatim.openstreetmap.org/search');
                lookup.search = new URLSearchParams({ q:query.trim(), format:'jsonv2', limit:'1' });
                const response = await fetch(lookup, { signal:AbortSignal.timeout(10000), credentials:'omit' });
                if (!response.ok) throw new Error('Place search is unavailable. Try using your device location.');
                const [place] = await response.json();
                if (!place) throw new Error('No matching place found. Enter a city and country or a postal code.');
                coords = {lat:Number(place.lat), lng:Number(place.lon)};
                label = place.display_name;
            }
            if (id !== generation.current) return;
            const params = new URLSearchParams({ lat:coords.lat, lng:coords.lng });
            if (specialty) params.set('specialty',specialty);
            const data = await fetchAPI('/hospitals?' + params);
            if (!Array.isArray(data)) throw new Error('The directory service returned an incomplete response.');
            if (id === generation.current) {
                setCenter(coords); setArea(label);
                setHospitals(data.filter(h => typeof h.name === 'string' && Number.isFinite(h.lat) && Number.isFinite(h.lng)));
            }
        } catch (err) {
            if (id === generation.current) setError(err.name === 'TimeoutError' || err instanceof TypeError ? 'The directory is unavailable. Check your connection and retry.' : err.message);
        } finally { if (id === generation.current) setLoading(false); }
    }
    return <AppLayout title="Hospital directory"><section className="card care-flow">
        <h2>{specialty ? 'Search hospitals · ' + specialty : 'Search hospitals'}</h2>
        <p>Use a city name or share your location to look up facilities. Listings may be incomplete. Contact the facility to confirm its services.</p>
        <form onSubmit={e => { e.preventDefault(); if (!loading && query.trim()) search(false); }} className="care-flow">
            <label htmlFor="city">City, area or postal code</label><input id="city" className="form-control" value={query} maxLength={160} onChange={e => setQuery(e.target.value)} placeholder="e.g. Noida, India"/>
            <div className="care-actions"><button disabled={loading || !query.trim()} className="btn btn-primary">Search area</button><button disabled={loading} type="button" className="btn btn-outline" onClick={() => search(true)}>Use my location</button></div>
        </form><small>Place searches and map tiles use OpenStreetMap. Device coordinates are shared with the directory service only when you choose that option.</small>
        {loading && <p role="status" className="searching"><span className="spinner" aria-hidden="true" />Searching the directory…</p>}{error && <p role="alert">{error}</p>}
    </section>
    {center && <section className="card care-flow"><h2>Results near {area}</h2>
        <div className="map-frame"><LeafletMap userLocation={center} hospitals={hospitals}/></div>
        {hospitals.length === 0 ? <p>No facilities were returned for this search.</p> : <ul className="care-results hospital-results">{hospitals.map((h,i) => <motion.li key={h.place_id || i} initial={{opacity:0, y:12}} animate={{opacity:1, y:0}} transition={{delay: Math.min(i, 10) * .05}}>
            <strong>{h.name}</strong><p>{h.address}</p><p>{h.distance}</p><div className="care-actions">{dialablePhone(h.phone) && <a href={'tel:'+dialablePhone(h.phone)}>Call {h.name}</a>}<a target="_blank" rel="noopener noreferrer" href={'https://www.google.com/maps/dir/?api=1&destination='+h.lat+','+h.lng}>Directions</a></div>
        </motion.li>)}</ul>}
    </section>}</AppLayout>;
}
