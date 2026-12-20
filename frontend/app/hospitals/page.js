'use client';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import AppLayout from '../components/AppLayout';
import { Icon } from '../components/CareIcon';
import { fetchAPI } from '../lib/api';
import { dialablePhone } from '../lib/phone';

const LeafletMap = dynamic(() => import('../components/LeafletMap'), { ssr: false, loading: () => <div className="map-radar" aria-hidden="true"><i /></div> });
const departments = [
    ['', 'All care'], ['general physician', 'General'], ['ophthalmology', 'Eye'], ['cardiology', 'Heart'],
    ['pediatrics', 'Children'], ['orthopedics', 'Bone and joint'], ['dermatology', 'Skin'], ['ENT', 'Ear, nose, throat'],
    ['dentist', 'Dental'], ['gynecology', "Women's health"],
];
const labelFor = (value) => departments.find(([key]) => key.toLowerCase() === value.toLowerCase())?.[1] || value;

export default function Hospitals() {
    const [hospitals, setHospitals] = useState(null);
    const [center, setCenter] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [query, setQuery] = useState('');
    const [area, setArea] = useState('');
    const [specialty, setSpecialty] = useState('');
    const [suggestions, setSuggestions] = useState([]);
    const [open, setOpen] = useState(false);
    const [highlight, setHighlight] = useState(-1);
    const [active, setActive] = useState(null);
    const generation = useRef(0);
    const lastPlace = useRef(null);
    const typed = useRef(false);
    const pending = useRef(null);
    const listRef = useRef(null);

    useEffect(() => {
        setSpecialty((new URLSearchParams(window.location.search).get('specialty') || '').slice(0, 80));
        return () => { generation.current++; };
    }, []);

    // Suggest places while typing, after a short pause.
    useEffect(() => {
        const q = query.trim();
        if (!typed.current || q.length < 3) { setSuggestions([]); return; }
        let live = true;
        const timer = window.setTimeout(async () => {
            try {
                const places = await fetchAPI('/geocode?q=' + encodeURIComponent(q));
                if (live && typed.current && Array.isArray(places)) { setSuggestions(places.slice(0, 5)); setOpen(true); setHighlight(-1); }
            } catch { if (live) setSuggestions([]); }
        }, 350);
        return () => { live = false; window.clearTimeout(timer); };
    }, [query]);

    async function run(place, dept = specialty) {
        const id = ++generation.current;
        pending.current = { place, dept };
        setLoading(true); setError(''); setActive(null); setOpen(false);
        try {
            const params = new URLSearchParams({ lat: place.lat, lng: place.lng });
            if (dept) params.set('specialty', dept);
            const data = await fetchAPI('/hospitals?' + params);
            if (!Array.isArray(data)) throw new Error('The directory service returned an incomplete response.');
            if (id !== generation.current) return;
            lastPlace.current = place;
            setCenter({ lat: place.lat, lng: place.lng });
            setArea(place.label);
            setHospitals(data.filter((h) => typeof h.name === 'string' && Number.isFinite(h.lat) && Number.isFinite(h.lng)));
        } catch (err) {
            if (id === generation.current) setError(err.name === 'TimeoutError' || err instanceof TypeError ? 'The directory is unavailable. Check your connection and retry.' : err.message);
        } finally { if (id === generation.current) setLoading(false); }
    }

    async function searchTyped() {
        const q = query.trim();
        if (!q || loading) return;
        pending.current = null; typed.current = false;
        setSuggestions([]); setLoading(true); setError(''); setOpen(false);
        try {
            const places = await fetchAPI('/geocode?q=' + encodeURIComponent(q));
            if (!Array.isArray(places) || !places.length) throw new Error('No matching place found. Try a city and country, or a postal code.');
            await run(places[0]);
        } catch (err) { setError(err.message); setLoading(false); }
    }

    async function useLocation() {
        pending.current = null;
        setError(''); setOpen(false);
        if (!navigator.geolocation) { setError('Location access is unavailable. Search by city instead.'); return; }
        setLoading(true);
        try {
            const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve,
                () => reject(new Error('Location unavailable. Enter your city or postal code instead.')), { timeout: 12000, maximumAge: 60000 }));
            await run({ lat: position.coords.latitude, lng: position.coords.longitude, label: 'your location' });
        } catch (err) { setError(err.message); setLoading(false); }
    }

    function pickDepartment(value) {
        setSpecialty(value);
        const url = new URL(window.location.href);
        if (value) url.searchParams.set('specialty', value); else url.searchParams.delete('specialty');
        window.history.replaceState(null, '', url);
        if (lastPlace.current) run(lastPlace.current, value);
    }

    function choose(place) {
        typed.current = false;
        setQuery(place.label);
        setSuggestions([]);
        run(place);
    }

    function onKeyDown(event) {
        if (!open || !suggestions.length) return;
        if (event.key === 'ArrowDown') { event.preventDefault(); setHighlight((h) => (h + 1) % suggestions.length); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); setHighlight((h) => (h <= 0 ? suggestions.length - 1 : h - 1)); }
        else if (event.key === 'Enter' && highlight >= 0) { event.preventDefault(); choose(suggestions[highlight]); }
        else if (event.key === 'Escape') setOpen(false);
    }

    function select(index, fromMap) {
        setActive(index);
        if (fromMap) listRef.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    const matches = hospitals?.filter((h) => h.specialty_match).length || 0;
    return <AppLayout title="Hospital directory">
        <section className="card care-flow finder">
            <div>
                <h2>Find care near you</h2>
                <p className="muted">Search a city, area or postal code, or use your location. Contact the facility to confirm its services.</p>
            </div>
            <form className="finder-form" role="search" onSubmit={(e) => { e.preventDefault(); searchTyped(); }}>
                <div className="finder-field">
                    <label htmlFor="city" className="sr-only">City, area or postal code</label>
                    <Icon name="pin" size={19} />
                    <input id="city" className="form-control" value={query} maxLength={160} autoComplete="off"
                        role="combobox" aria-expanded={open && suggestions.length > 0} aria-controls="place-list" aria-autocomplete="list"
                        aria-activedescendant={highlight >= 0 ? 'place-' + highlight : undefined}
                        onChange={(e) => { typed.current = true; setQuery(e.target.value); }} onKeyDown={onKeyDown}
                        onFocus={() => suggestions.length && setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 150)}
                        placeholder="City, area or postal code" />
                    <AnimatePresence>
                        {open && suggestions.length > 0 && <motion.ul id="place-list" role="listbox" className="place-list"
                            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
                            {suggestions.map((place, i) => <li key={place.label + i} id={'place-' + i} role="option" aria-selected={highlight === i}
                                onMouseDown={(e) => { e.preventDefault(); choose(place); }} onMouseEnter={() => setHighlight(i)}>
                                <Icon name="pin" size={15} /><span>{place.label}</span>
                            </li>)}
                        </motion.ul>}
                    </AnimatePresence>
                </div>
                <button disabled={loading || !query.trim()} className="btn btn-primary">Search</button>
                <button disabled={loading} type="button" className="btn btn-outline locate-btn" onClick={useLocation}>
                    <span className="locate-dot" aria-hidden="true" /> Use my location
                </button>
            </form>
            <div className="chip-row dept-chips" role="group" aria-label="Department">
                {departments.map(([value, label]) => <button type="button" key={label} aria-pressed={specialty.toLowerCase() === value.toLowerCase()}
                    className={'chip' + (specialty.toLowerCase() === value.toLowerCase() ? ' is-on' : '')} onClick={() => pickDepartment(value)}>{label}</button>)}
            </div>
            <small className="muted">Place names are looked up through AyuSphere. Your device location is shared with the directory only when you choose Use my location.</small>
            {error && <div role="alert" className="alert alert-error finder-error">
                <span>{error}</span>
                {pending.current && !loading && <button type="button" className="btn btn-outline btn-sm" onClick={() => run(pending.current.place, pending.current.dept)}>Try again</button>}
            </div>}
        </section>

        {(loading || center) && <section className="card finder-results" aria-busy={loading}>
            <div className="results-head">
                <div>
                    <p className="eyebrow">{loading ? 'Scanning the area' : hospitals.length + ' places within 15 km'}</p>
                    <h2>{loading ? 'Searching nearby care…' : 'Near ' + area.split(',').slice(0, 2).join(',')}</h2>
                </div>
                {!loading && specialty && <span className="dept-badge">{labelFor(specialty)}{matches ? ' · ' + matches + ' named' : ''}</span>}
            </div>
            <div className="results-grid">
                <div className="map-frame">
                    {loading || !center ? <div className="map-radar" role="status"><i /><span>Scanning for hospitals and clinics</span></div>
                        : <LeafletMap userLocation={center} hospitals={hospitals} active={active} onSelect={(i) => select(i, true)} />}
                </div>
                <div className="hospital-list" ref={listRef}>
                    {!loading && hospitals?.length === 0 && <div className="empty-state"><span className="tool-glyph"><Icon name="map" /></span><p>No facilities were listed within 15 km. Try a nearby city or another department.</p></div>}
                    {!loading && hospitals?.length > 0 && <ol className="hospital-results">{hospitals.map((h, i) => <motion.li key={h.place_id || i} data-index={i}
                        className={active === i ? 'is-active' : ''} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.04 }}>
                        <button type="button" className="hospital-pick" onClick={() => select(i)} aria-label={'Show ' + h.name + ' on the map'}>
                            <span className="pin-number">{i + 1}</span>
                            <span className="hospital-copy">
                                <strong>{h.name}</strong>
                                {h.address && <small>{h.address}</small>}
                            </span>
                            <span className="distance-chip">{h.distance}</span>
                        </button>
                        {h.specialty_match && <span className="match-chip">Lists {labelFor(specialty).toLowerCase()} care</span>}
                        <div className="care-actions">
                            {dialablePhone(h.phone) && <a className="btn btn-outline btn-sm" href={'tel:' + dialablePhone(h.phone)}><Icon name="call" size={15} /> Call</a>}
                            <a className="btn btn-outline btn-sm" target="_blank" rel="noopener noreferrer" href={'https://www.google.com/maps/dir/?api=1&destination=' + h.lat + ',' + h.lng}><Icon name="northeast" size={15} /> Directions</a>
                        </div>
                    </motion.li>)}</ol>}
                </div>
            </div>
        </section>}
    </AppLayout>;
}
