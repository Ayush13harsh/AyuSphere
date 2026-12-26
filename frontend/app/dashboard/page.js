'use client';
import Link from 'next/link';
import AnimatedIcon from '../components/AnimatedIcon';
import { useCallback, useEffect, useRef, useState } from 'react';
import AppLayout from '../components/AppLayout';
import EmergencyTools from '../components/EmergencyTools';
import EmergencyCall from '../components/EmergencyCall';
import { fetchAPI } from '../lib/api';
import { Icon } from '../components/CareIcon';
import { dialablePhone } from '../lib/phone';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { applyTheme } from '../components/useTheme';
import { Parallax, Reveal, Stagger, Tilt } from '../components/Motion';
import HeartStage from '../components/HeartStage';
import { useRouter } from 'next/navigation';

const tools = [
    { art: 'id', tone: 'blue', title: 'Medical ID', detail: 'Allergies, medicines and conditions on a card you can show a doctor in seconds.', path: '/medical-id' },
    { art: 'people', tone: 'coral', title: 'Trusted contacts', detail: 'Keep the right numbers close and choose when to text them your location.', path: '/contacts' },
    { art: 'map', tone: 'sky', title: 'Hospital map', detail: 'Find hospitals near you, get directions and call before you go.', path: '/hospitals' },
    { art: 'symptom', tone: 'violet', title: 'Symptom checker', detail: 'Tell us how you feel and get a short note for your doctor.', path: '/symptom-checker' },
    { art: 'gauge', tone: 'amber', title: 'BP and BMI check', detail: 'See what your blood pressure and BMI numbers mean.', path: '/risk-assessment' },
    { art: 'chat', tone: 'sky', title: 'Health chat', detail: 'Ask how to find care or use the app, any time.', path: '/chatbot' },
];
const ticker = [
    { label: 'Medical ID', icon: 'id', path: '/medical-id' },
    { label: 'Trusted contacts', icon: 'people', path: '/contacts' },
    { label: 'Hospital map', icon: 'map', path: '/hospitals' },
    { label: 'Alert history', icon: 'chart', path: '/analytics' },
    { label: 'Symptom checker', icon: 'symptom', path: '/symptom-checker' },
    { label: 'BP and BMI check', icon: 'notes', path: '/risk-assessment' },
    { label: 'Health chat', icon: 'chat', path: '/chatbot' },
    { label: 'Dark and light themes', icon: 'theme', action: 'theme' },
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
    // The free server sleeps when nobody has used it for a while; say so instead of a bare "Loading".
    const [slow, setSlow] = useState(false);
    const router = useRouter();
    const [hello, setHello] = useState('Welcome back');
    useEffect(() => { const h = new Date().getHours(); setHello(h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'); }, []);
    useEffect(() => {
        if (contacts !== null || contactError) { setSlow(false); return; }
        const timer = setTimeout(() => setSlow(true), 3500);
        return () => clearTimeout(timer);
    }, [contacts, contactError]);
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
    const ready = contacts?.length > 0 && state !== 'sending';
    const confirmRef = useRef(null);
    const [pulse, setPulse] = useState(0);
    const prepare = () => { if (state !== 'confirm' && ready) { setNotice(''); setState('confirm'); setPulse((n) => n + 1); } };
    // Tapping SOS in the heart opens the confirm step in the text column, which on a phone
    // sits below the heart, so bring it into view once it appears and focus its first button.
    // A stable callback, so it runs once when the box appears and not on every render.
    const showConfirm = useCallback((node) => {
        confirmRef.current = node;
        if (!node) return;
        requestAnimationFrame(() => {
            const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            const r = node.getBoundingClientRect();
            if (r.top < 70 || r.bottom > window.innerHeight - 110) node.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
            node.querySelector('button')?.focus({ preventScroll: true });
        });
    }, []);
    const go = (path) => (e) => { e.preventDefault(); router.push(path); };
    const first = (profile?.name || '').trim().split(/\s+/)[0];
    const reduce = useReducedMotion();
    const { scrollYProgress: heroP } = useScroll({ target: alertPanel, offset: ['start start', 'end start'] });
    const heartY = useTransform(heroP, [0, 1], [0, 160]);
    const heartScale = useTransform(heroP, [0, 1], [1, 0.84]);
    const heartTurn = useTransform(heroP, [0, 1], [0, 14]);
    // The copy holds the SOS button and the 112 link, so it moves a little but never fades.
    const copyY = useTransform(heroP, [0, 1], [0, -40]);
    return <AppLayout title="Care overview">
        <section ref={alertPanel} tabIndex="-1" className="landing-hero app-hero" aria-labelledby="sos-title">
            <div className="hero-inner">
                <motion.div className="hero-copy" style={reduce ? undefined : { y: copyY }}>
                    <motion.p className="hero-label" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                        <span className="live-dot" aria-hidden="true" /> {hello}{first ? ', ' + first : ''}
                    </motion.p>
                    <h1 id="sos-title">
                        <span className="sr-only">Help is one tap away.</span>
                        <span aria-hidden="true" className="headline">
                            {['Help', 'is'].map((word, i) => <motion.span key={word} className="word" initial={{ opacity: 0, y: '0.6em', rotateX: -60 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ delay: 0.15 + i * 0.12, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>{word}</motion.span>)}
                            <motion.em initial={{ opacity: 0, y: '0.5em' }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}>one tap away.</motion.em>
                        </span>
                    </h1>
                    <motion.p className="hero-description" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
                        Tap SOS in the heart and the people you trust get your location by SMS. Your medical ID and nearby care are one tap away too.
                    </motion.p>
                    {contactError && <p role="alert" className="alert alert-error">{contactError}</p>}
                    <AnimatePresence mode="wait">
                    {state === 'confirm' ? <motion.div key="confirm" ref={showConfirm} className="confirm-box" initial={{opacity:0, y:10, scale:0.98}} animate={{opacity:1, y:0, scale:1}} exit={{opacity:0, y:-10}}>
                        <p>Send your location to {contacts.length === 1 ? 'your 1 saved contact' : `your ${contacts.length} saved contacts`} now? Normal text message charges may apply.</p>
                        <div className="care-actions"><button className="btn btn-danger" onClick={sendAlert}>Confirm and send</button><button className="btn btn-outline" onClick={() => setState('idle')}>Cancel</button></div></motion.div> :
                        contacts?.length ? <motion.div key="actions" className="hero-actions" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.85 }}>
                            <button type="button" className="btn btn-glow" onClick={prepare} disabled={!ready}>{state === 'sending' ? 'Sending…' : 'Send an SOS alert'} <Icon name="arrow" size={18} /></button>
                            <a className="btn btn-ghost" href="/medical-id" onClick={go('/medical-id')}>Open my medical ID</a>
                        </motion.div> :
                        <motion.p key="empty" initial={{opacity:0}} animate={{opacity:1}}>{contacts === null && !contactError ? <span className="skeleton-line" role="status">{slow ? 'Waking the server. After a quiet spell this takes about 20 seconds…' : 'Loading your contacts…'}</span> : <Link className="btn btn-glow" href="/contacts">Add emergency contacts <Icon name="arrow" size={16}/></Link>}</motion.p>}
                    </AnimatePresence>
                    {notice && <p role="status" className="sos-notice">{notice} <Link href="/analytics">Alert history</Link></p>}
                    {fallback && contacts?.length > 0 && <PhoneAlert spot={fallback} contacts={contacts} name={profile?.name} />}
                    {contacts?.length > 0 && <ul className="avatar-row" aria-label="Saved contacts">{contacts.map((c, i) => <motion.li key={c._id} initial={{opacity:0, scale:.6}} animate={{opacity:1, scale:1}} transition={{delay:.95 + i*.06}}>
                        {dialablePhone(c.phone) ? <a href={'tel:' + dialablePhone(c.phone)} title={'Call ' + c.name}><span className="avatar">{initials(c.name)}</span><span className="avatar-name">{c.name}</span><small>{c.phone}</small></a>
                            : <span><span className="avatar">{initials(c.name)}</span><span className="avatar-name">{c.name}</span><small>{c.phone}</small></span>}
                    </motion.li>)}</ul>}
                    <motion.a href="tel:112" className="hero-sos" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
                        <span className="sos-ring" aria-hidden="true"><Icon name="call" size={16} /></span>
                        <span><strong>Emergency? Call 112</strong><small>Ambulance 108 where available · India</small></span>
                    </motion.a>
                </motion.div>
                <motion.div className="hero-visual" style={reduce ? undefined : { y: heartY, scale: heartScale, rotateX: heartTurn, transformPerspective: 1200 }}>
                    <HeartStage
                        satellites={[
                            { icon: 'id', label: 'Medical ID', shape: 'hex', href: '/medical-id', onClick: go('/medical-id') },
                            { icon: 'pin', label: 'Nearby care', shape: 'orb', href: '/hospitals', onClick: go('/hospitals') },
                            { icon: 'people', label: 'Trusted contacts', shape: 'card', href: '/contacts', onClick: go('/contacts') },
                        ]}
                        center={<button
                            type="button"
                            className={'heart-sos' + (state === 'sending' ? ' is-sending' : '')}
                            disabled={!ready}
                            onClick={prepare}
                            aria-label={state === 'sending' ? 'Sending your alert' : contacts?.length ? 'SOS: prepare a contact alert' : 'SOS: add contacts first'}
                        >
                            {pulse > 0 && <span key={pulse} className="sos-wave" aria-hidden="true" />}
                            <span className="sos-beat" aria-hidden="true"><Icon name="pulse" size={24} /></span>
                            <strong>{state === 'sending' ? '…' : 'SOS'}</strong>
                            <small>{state === 'sending' ? 'Sending' : contacts === null ? 'Loading' : contacts.length ? 'Tap to alert' : 'Add contacts'}</small>
                        </button>}
                    />
                </motion.div>
            </div>
            <a href="#care-tools" className="scroll-cue" aria-label="Scroll to care tools"><span /></a>
        </section>

        <nav className="ticker" aria-label="AyuSphere features">
            <div className="ticker-track">
                {[0, 1].map((copy) => ticker.map((item) => {
                    const hidden = copy === 1;
                    const common = { key: copy + item.label, className: 'tick-chip', 'aria-hidden': hidden || undefined, tabIndex: hidden ? -1 : undefined };
                    const inner = <><AnimatedIcon name={item.icon} size={30} className="tick-art" /><span>{item.label}</span></>;
                    if (item.action === 'theme') return <button type="button" {...common} onClick={() => applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light')}>{inner}</button>;
                    if (item.href) return <a {...common} href={item.href}>{inner}</a>;
                    return <Link {...common} href={item.path}>{inner}</Link>;
                }))}
            </div>
        </nav>

        <section className="landing-section tools-section" id="care-tools" aria-labelledby="tools-title">
            <Parallax glow speed={0.1} className="section-glow" />
            <Parallax glow speed={0.35} className="glow-field f1" />
            <Parallax glow speed={-0.25} className="glow-field f2" />
            <Parallax glow speed={0.2} className="glow-field f3" />
            <Parallax glow speed={-0.4} className="glow-field f4" />
            <Reveal className="section-heading">
                <p className="eyebrow">Everything in one place</p>
                <h2 id="tools-title">Your care tools, <em className="headline-shine">ready when you are.</em></h2>
            </Reveal>
            <Stagger className="feature-grid">
                {tools.map((item) => (
                    <Tilt as="a" href={item.path} onClick={go(item.path)} className={'feature tone-' + item.tone} key={item.path}>
                        <AnimatedIcon name={item.art} className="feature-art" />
                        <h3>{item.title}</h3>
                        <p>{item.detail}</p>
                        <span className="feature-go">Open <Icon name="northeast" size={15} /></span>
                    </Tilt>
                ))}
            </Stagger>
        </section>

        <ReadySteps profile={profile} contacts={contacts} location={locationState} slow={slow} go={go} />

        <section className="landing-section app-section" id="help-now" aria-labelledby="help-title">
            <Parallax glow speed={0.1} className="section-glow" />
            <Parallax glow speed={0.3} className="glow-field f1" />
            <Parallax glow speed={-0.3} className="glow-field f4" />
            <Reveal className="section-heading">
                <p className="eyebrow">Emergency</p>
                <h2 id="help-title">If you need help <em className="headline-shine">right now.</em></h2>
            </Reveal>
            <div className="page-stack workspace help-stack">
                <EmergencyCall/>
                <EmergencyTools onReady={() => {
                    alertPanel.current?.focus();
                    alertPanel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    setNotice('Call 112 for emergency help or choose a saved contact.');
                    if (contacts?.length && !busy.current) setState('confirm');
                }}/>
            </div>
        </section>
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
// The landing page's "How it works" steps, made live: each step shows whether it is done.
function ReadySteps({ profile, contacts, location, slow, go }) {
    const { scrollYProgress } = useScroll();
    const fill = useTransform(scrollYProgress, [0.35, 0.75], ['0%', '100%']);
    const loaded = profile && contacts;
    const fields = loaded ? ['name', 'blood_type', 'allergies', 'medications', 'medical_conditions'].filter((k) => profile[k]).length : 0;
    const items = [
        { art: 'shield', done: fields >= 4, label: 'Save what matters', detail: loaded ? fields + ' of 5 medical ID details filled in.' : 'Your blood type, allergies, medicines and conditions.', href: '/profile', action: 'Fill in details', ok: 'Medical ID ready' },
        { art: 'people', done: (contacts?.length || 0) >= 2, label: 'Reach your people', detail: !loaded ? 'The people who get your location when you tap SOS.' : contacts.length === 1 ? '1 contact saved. 2 or more is safer.' : contacts.length + ' trusted contacts saved.', href: '/contacts', action: 'Add contacts', ok: 'Contacts ready' },
        { art: 'map', done: location === 'granted', label: 'Find care fast', detail: location === 'granted' ? 'Location is allowed on this device.' : location === 'denied' ? 'Location is blocked in your browser settings.' : 'Your device asks for location when you search or send an alert.', href: '/hospitals', action: 'Try it now', ok: 'Location ready' },
    ];
    const score = loaded ? Math.round((items.filter((i) => i.done).length / items.length) * 100) : 0;
    return <section className="landing-section how-section ready-section" id="readiness" aria-labelledby="ready-title">
        <Parallax glow speed={0.1} className="section-glow" />
        <Parallax glow speed={0.3} className="glow-field f2" />
        <Parallax glow speed={-0.3} className="glow-field f3" />
        <Reveal className="section-heading">
            <p className="eyebrow">Your readiness{loaded ? <> · <CountUp to={score} />% ready</> : ''}</p>
            <h2 id="ready-title">Three steps, <em className="headline-shine">ready when it matters.</em></h2>
        </Reveal>
        {!loaded && <p className="ready-wait" role="status">{slow ? 'Waking the server to check your readiness…' : 'Checking your readiness…'}</p>}
        <div className="how-steps">
            <div className="how-line" aria-hidden="true"><motion.i style={{ width: fill }} /></div>
            {items.map((item, i) => (
                <Tilt key={item.label} className={'how-step ready-step' + (item.done ? ' is-done' : '')} standalone delay={i * 0.12} max={8}>
                    <div className="how-top">
                        <span className="how-num">{item.done ? <Icon name="check" size={20} /> : '0' + (i + 1)}</span>
                        <AnimatedIcon name={item.art} size={52} className="how-art" />
                    </div>
                    <h3>{item.label}</h3>
                    <p>{item.detail}</p>
                    {loaded && (item.done
                        ? <span className="ready-badge">{item.ok}</span>
                        : <a className="feature-go" href={item.href} onClick={go(item.href)}>{item.action} <Icon name="northeast" size={15} /></a>)}
                </Tilt>
            ))}
        </div>
    </section>;
}
// Counts up to the readiness score as the ring fills.
function CountUp({ to }) {
    const [n, setN] = useState(0);
    useEffect(() => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(to); return; }
        let raf;
        const start = performance.now();
        const step = (t) => { const p = Math.min(1, Math.max(0, (t - start) / 1300)); setN(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(step); };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [to]);
    return n;
}
function initials(name = '') {
    return name.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() || '').join('') || '?';
}
