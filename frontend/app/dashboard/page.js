'use client';
import Link from 'next/link';
import AnimatedIcon from '../components/AnimatedIcon';
import { useEffect, useRef, useState } from 'react';
import AppLayout from '../components/AppLayout';
import EmergencyTools from '../components/EmergencyTools';
import EmergencyCall from '../components/EmergencyCall';
import { fetchAPI } from '../lib/api';
import { Icon } from '../components/CareIcon';
import { dialablePhone } from '../lib/phone';
import { AnimatePresence, motion } from 'framer-motion';
import { Stagger, Tilt } from '../components/Motion';

const tools = [
    ['/hospitals', 'map', 'Find hospitals', 'Search a city or use your location.'],
    ['/contacts', 'people', 'Emergency contacts', 'Choose who receives your location alerts.'],
    ['/medical-id', 'id', 'Medical ID', 'View your saved health information.'],
    ['/analytics', 'chart', 'Alert analytics', 'Explore trends and recorded contact alerts.'],
    ['/symptom-checker', 'symptom', 'Symptom checker', 'Review symptoms and find a care department.'],
    ['/risk-assessment', 'gauge', 'Risk assessment', 'Review measurements and prepare visit notes.'],
    ['/chatbot', 'chat', 'Health chat', 'Ask a question or explore the app guide.'],
];
// Retain only a random request identifier across a reload or a visit to alert history.
// The API can then recognize a retry after a lost response. No location is stored here.
const pendingAlertKey = 'ayusphere.pending-alert';
let pendingAlert;
function alertRequestId() {
    try { pendingAlert = JSON.parse(sessionStorage.getItem(pendingAlertKey)) || pendingAlert; } catch {}
    if (!pendingAlert || pendingAlert.until <= Date.now()) {
        pendingAlert = { id: crypto.randomUUID(), until: Date.now() + 10 * 60 * 1000 };
        try { sessionStorage.setItem(pendingAlertKey, JSON.stringify(pendingAlert)); } catch {}
    }
    return pendingAlert.id;
}
function clearPendingAlert() {
    pendingAlert = undefined;
    try { sessionStorage.removeItem(pendingAlertKey); } catch {}
}
export default function Dashboard() {
    const [contacts, setContacts] = useState(null);
    const [contactError, setContactError] = useState('');
    const [state, setState] = useState('idle');
    const [notice, setNotice] = useState('');
    const busy = useRef(false);
    const alertPanel = useRef(null);
    const [profile, setProfile] = useState(null);
    const [locationState, setLocationState] = useState('unknown');
    // When the server can't send texts, keep the location only in memory so the person can send it from their own phone.
    const [fallback, setFallback] = useState(null);
    useEffect(() => {
        fetchAPI('/contacts/').then(setContacts).catch(err => setContactError(err.message));
        fetchAPI('/profile/').then(setProfile).catch(err => setProfile(err.status === 404 ? {} : null));
        let status;
        navigator.permissions?.query({ name: 'geolocation' }).then((result) => {
            status = result;
            setLocationState(result.state);
            result.onchange = () => setLocationState(result.state);
        }).catch(() => {});
        return () => { if (status) status.onchange = null; };
    }, []);
    async function sendAlert() {
        if (busy.current) return;
        busy.current = true;
        setState('sending');
        setFallback(null);
        setNotice('Getting your device location…');
        let spot = null;
        try {
            if (!navigator.geolocation) throw new Error('This device cannot provide a location. Call your contacts directly.');
            const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve,
                () => reject(Object.assign(new Error('Your location was unavailable, so no alert was sent.'), { noLocation: true })),
                { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }));
            spot = { lat: position.coords.latitude, lng: position.coords.longitude };
            setNotice('Submitting your alert to the messaging service…');
            const result = await fetchAPI('/sos/trigger', { method: 'POST', body: JSON.stringify({
                lat: position.coords.latitude, lng: position.coords.longitude, request_id: alertRequestId(),
            }) });
            if (['accepted','partial'].includes(result?.status) && Number.isInteger(result.accepted_count) && result.accepted_count > 0 && Number.isInteger(result.total_count) && result.accepted_count <= result.total_count) {
                clearPendingAlert();
                setNotice(`The SMS provider accepted ${result.accepted_count} of ${result.total_count} contact messages. Delivery and a response from your contacts are unconfirmed.`);
            } else if (result?.status === 'failed') {
                clearPendingAlert();
                setFallback(spot);
                setNotice('The provider did not accept any messages. Send it from your phone below, or call your contacts.');
            } else if (result?.status === 'pending') {
                setNotice('Your request is being processed. Check alert history for an update or call your contacts directly.');
            } else {
                setFallback(spot);
                setNotice('The service did not confirm the texts were sent. Send it from your phone below, or call your contacts.');
            }
        } catch (err) {
            if (spot) {
                setFallback(spot);
                setNotice((err.status === 503 ? 'AyuSphere can\'t send texts right now.' : err.message) + ' Send your location from your own phone below, or tap a contact to call.');
            } else if (err.noLocation) {
                setFallback({});
                setNotice(err.message + ' You can still text your contacts from your phone below, or tap a contact to call.');
            } else setNotice(err.message + ' Check alert history before repeating a request.');
        } finally {
            setState('idle');
            busy.current = false;
        }
    }
    const tone = ['sky','coral','blue','violet','violet','amber','sky'];
    return <AppLayout title="AyuSphere">
        <section ref={alertPanel} tabIndex="-1" className="card sos-hero" aria-labelledby="sos-title">
            <div className="sos-copy">
                <p className="eyebrow"><span className="live-dot red" aria-hidden="true" /> Contact alert</p>
                <h2 id="sos-title">Alert my contacts</h2>
                <p>Share your current location by SMS with your saved contacts. Your device will request location access.</p>
                {contactError && <p role="alert" className="alert alert-error">{contactError}</p>}
                {contacts?.length > 0 && <ul className="avatar-row" aria-label="Saved contacts">{contacts.map((c, i) => <motion.li key={c._id} initial={{opacity:0, scale:.6}} animate={{opacity:1, scale:1}} transition={{delay:.1 + i*.06}}>
                    {dialablePhone(c.phone) ? <a href={'tel:' + dialablePhone(c.phone)} title={'Call ' + c.name}><span className="avatar">{initials(c.name)}</span><span className="avatar-name">{c.name}</span><small>{c.phone}</small></a>
                        : <span><span className="avatar">{initials(c.name)}</span><span className="avatar-name">{c.name}</span><small>{c.phone}</small></span>}
                </motion.li>)}</ul>}
                <AnimatePresence mode="wait">
                {state === 'confirm' ? <motion.div key="confirm" className="confirm-box" initial={{opacity:0, y:10}} animate={{opacity:1, y:0}} exit={{opacity:0, y:-10}}>
                    <p>Send your location now to {contacts.length} saved contact(s)? Standard messaging charges may apply.</p>
                    <div className="care-actions"><button className="btn btn-danger" onClick={sendAlert}>Confirm and send</button><button className="btn btn-outline" onClick={() => setState('idle')}>Cancel</button></div></motion.div> :
                    contacts?.length ? null :
                    <motion.p key="empty" initial={{opacity:0}} animate={{opacity:1}}>{contacts === null && !contactError ? <span className="skeleton-line" role="status">Loading contacts…</span> : <Link className="btn btn-outline" href="/contacts">Add emergency contacts <Icon name="arrow" size={16}/></Link>}</motion.p>}
                </AnimatePresence>
                {notice && <p role="status" className="sos-notice">{notice} <Link href="/analytics">Alert history</Link></p>}
                {fallback && contacts?.length > 0 && <PhoneAlert spot={fallback} contacts={contacts} name={profile?.name} />}
            </div>
            <div className="sos-button-wrap">
                <motion.button
                    type="button"
                    className={'sos-button' + (state === 'sending' ? ' is-sending' : '')}
                    disabled={!contacts?.length || state === 'sending'}
                    onClick={() => { if (state !== 'confirm') { setNotice(''); setState('confirm'); } }}
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.94 }}
                    aria-describedby="sos-title"
                >
                    <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
                    <span className="sos-core"><Icon name="pulse" size={30} /><strong>{state === 'sending' ? 'Sending…' : 'SOS'}</strong><small>{state === 'sending' ? 'Please wait' : contacts?.length ? 'Prepare contact alert' : 'Add contacts first'}</small></span>
                </motion.button>
            </div>
        </section>
        <Readiness profile={profile} contacts={contacts} location={locationState} />
        <EmergencyCall/>
        <EmergencyTools onReady={() => {
            alertPanel.current?.focus();
            setNotice('Call 112 for emergency help or choose a saved contact.');
            if (contacts?.length && !busy.current) setState('confirm');
        }}/>
        <h2 className="care-section-title">Your tools</h2>
        <Stagger className="care-grid">{tools.map(([href,icon,title,detail], i) => <Tilt key={href} className={'tilt-wrap tone-' + tone[i]}><Link href={href} className="card care-tool"><AnimatedIcon name={icon} size={40} className="tool-art" /><div><strong>{title}</strong><span>{detail}</span></div><Icon name="northeast" size={15}/></Link></Tilt>)}</Stagger>
    </AppLayout>;
}
function PhoneAlert({ spot, contacts, name }) {
    const [copied, setCopied] = useState(false);
    const who = (name || '').trim().split(/\s+/)[0];
    const where = Number.isFinite(spot.lat) && Number.isFinite(spot.lng)
        ? ` My location: https://maps.google.com/?q=${spot.lat.toFixed(6)},${spot.lng.toFixed(6)}` : ' Please call me.';
    const message = `${who ? who + ' here. ' : ''}I need help.${where}`;
    const numbers = [...new Set(contacts.map((c) => dialablePhone(c.phone)).filter(Boolean))];
    // "?&body=" is read by both iPhone and Android messaging apps.
    const smsLink = `sms:${numbers.join(',')}?&body=${encodeURIComponent(message)}`;
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
    async function copy() {
        try { await navigator.clipboard.writeText(message); setCopied(true); } catch { setCopied(false); }
    }
    return <motion.div className="phone-alert" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <strong>Send from your phone</strong>
        <p>Your messaging app opens with {Number.isFinite(spot.lat) ? 'your location' : 'a request to call you'} filled in for {numbers.length} contact{numbers.length === 1 ? '' : 's'}. You press send.</p>
        <div className="care-actions">
            {numbers.length > 0 && <a className="btn btn-danger" href={smsLink}><Icon name="pin" size={16} /> Text my contacts</a>}
            {canShare && <button type="button" className="btn btn-outline" onClick={() => navigator.share({ text: message }).catch(() => {})}>Share another way</button>}
            <button type="button" className="btn btn-outline" onClick={copy}>{copied ? 'Copied' : 'Copy message'}</button>
        </div>
    </motion.div>;
}
function Readiness({ profile, contacts, location }) {
    if (!profile || !contacts) return <section className="card readiness" aria-busy="true"><span className="skeleton-line">Checking your readiness…</span></section>;
    const fields = ['name', 'blood_type', 'allergies', 'medications', 'medical_conditions'].filter((k) => profile[k]).length;
    const items = [
        { done: fields >= 4, label: 'Medical ID', detail: fields + ' of 5 details filled in', href: '/profile', action: 'Fill in details' },
        { done: contacts.length >= 2, label: 'Trusted contacts', detail: contacts.length === 1 ? '1 contact saved, 2 or more is safer' : contacts.length + ' contacts saved', href: '/contacts', action: 'Add contacts' },
        { done: location === 'granted', label: 'Location access', detail: location === 'granted' ? 'Allowed on this device' : location === 'denied' ? 'Blocked in your browser settings' : 'Asked when you send an alert or search', href: '/hospitals', action: 'Try it now' },
    ];
    const score = Math.round((items.filter((i) => i.done).length / items.length) * 100);
    const ring = 2 * Math.PI * 40;
    return <section className="card readiness" aria-labelledby="ready-title">
        <div className="ready-ring" aria-label={score + ' percent ready'}>
            <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" className="ring-track" />
                <motion.circle cx="50" cy="50" r="40" className="ring-fill" strokeDasharray={ring} initial={{ strokeDashoffset: ring }} animate={{ strokeDashoffset: ring * (1 - score / 100) }} transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1] }} /></svg>
            <b>{score}%</b><span>ready</span>
        </div>
        <div className="ready-copy">
            <h2 id="ready-title">Emergency readiness</h2>
            <ul>{items.map((item) => <li key={item.label} className={item.done ? 'is-done' : ''}>
                <span className="ready-mark" aria-hidden="true">{item.done ? <Icon name="check" size={14} /> : '!'}</span>
                <span><strong>{item.label}</strong><small>{item.detail}</small></span>
                {!item.done && <Link href={item.href} className="text-button">{item.action}</Link>}
            </li>)}</ul>
        </div>
    </section>;
}
function initials(name = '') {
    return name.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() || '').join('') || '?';
}
