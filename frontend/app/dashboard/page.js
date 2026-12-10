'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import AppLayout from '../components/AppLayout';
import EmergencyTools from '../components/EmergencyTools';
import EmergencyCall from '../components/EmergencyCall';
import { fetchAPI } from '../lib/api';
import { Icon } from '../components/CareIcon';
import { dialablePhone } from '../lib/phone';

const tools = [
    ['/hospitals', 'map', 'Find hospitals', 'Search a city or use your location.'],
    ['/contacts', 'people', 'Emergency contacts', 'Choose who receives your location alerts.'],
    ['/medical-id', 'id', 'Medical ID', 'View your saved health information.'],
    ['/analytics', 'pulse', 'Alert analytics', 'Explore trends and recorded contact alerts.'],
    ['/symptom-checker', 'pin', 'Symptom checker', 'Review symptoms and find a care department.'],
    ['/risk-assessment', 'notes', 'Risk assessment', 'Review measurements and prepare visit notes.'],
    ['/chatbot', 'guide', 'Health chat', 'Ask a question or explore the app guide.'],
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
    useEffect(() => {
        fetchAPI('/contacts/').then(setContacts).catch(err => setContactError(err.message));
    }, []);
    async function sendAlert() {
        if (busy.current) return;
        busy.current = true;
        setState('sending');
        setNotice('Getting your device location…');
        try {
            if (!navigator.geolocation) throw new Error('This device cannot provide a location. Call your contacts directly.');
            const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve,
                () => reject(new Error('Your location was unavailable. No alert was sent. You can call your contacts below.')),
                { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }));
            setNotice('Submitting your alert to the messaging service…');
            const result = await fetchAPI('/sos/trigger', { method: 'POST', body: JSON.stringify({
                lat: position.coords.latitude, lng: position.coords.longitude, request_id: alertRequestId(),
            }) });
            if (['accepted','partial'].includes(result?.status) && Number.isInteger(result.accepted_count) && result.accepted_count > 0 && Number.isInteger(result.total_count) && result.accepted_count <= result.total_count) {
                clearPendingAlert();
                setNotice(`The SMS provider accepted ${result.accepted_count} of ${result.total_count} contact messages. Delivery and a response from your contacts are unconfirmed.`);
            } else if (result?.status === 'failed') {
                clearPendingAlert();
                setNotice('The provider did not accept any messages. Call your contacts directly or prepare another alert.');
            } else if (result?.status === 'pending') {
                setNotice('Your request is being processed. Check alert history for an update or call your contacts directly.');
            } else setNotice('The service did not confirm acceptance by an SMS provider. Call your contacts directly.');
        } catch (err) {
            setNotice(err.message + ' Check alert history before repeating a request.');
        } finally {
            setState('idle');
            busy.current = false;
        }
    }
    return <AppLayout title="AyuSphere"><EmergencyCall/>
        <section ref={alertPanel} tabIndex="-1" className="card care-flow"><h2>Alert my contacts</h2>
            <p>Share your current location by SMS with your saved contacts. Your device will request location access.</p>
            {contactError && <p role="alert">{contactError}</p>}
            {contacts?.length > 0 && <ul>{contacts.map(c => <li key={c._id}>{c.name} · {dialablePhone(c.phone) ? <a href={'tel:' + dialablePhone(c.phone)}>{c.phone}</a> : c.phone}</li>)}</ul>}
            {state === 'confirm' ? <><p>Send your location now to {contacts.length} saved contact(s)? Standard messaging charges may apply.</p>
                <div className="care-actions"><button className="btn btn-primary" onClick={sendAlert}>Confirm and send</button><button className="btn btn-outline" onClick={() => setState('idle')}>Cancel</button></div></> :
                contacts?.length ? <button className="btn btn-primary" disabled={state === 'sending'} onClick={() => { setNotice(''); setState('confirm'); }}>Prepare contact alert</button> :
                <p>{contacts === null && !contactError ? 'Loading contacts…' : <Link href="/contacts">Manage emergency contacts</Link>}</p>}
            {notice && <p role="status">{notice} <Link href="/analytics">Alert history</Link></p>}
        </section>
        <EmergencyTools onReady={() => {
            alertPanel.current?.focus();
            setNotice('Call 112 for emergency help or choose a saved contact.');
            if (contacts?.length && !busy.current) setState('confirm');
        }}/>
        <h2 className="care-section-title">Your tools</h2>
        <div className="care-grid">{tools.map(([href,icon,title,detail]) => <Link key={href} href={href} className="card care-tool"><span className="tool-glyph"><Icon name={icon}/></span><div><strong>{title}</strong><span>{detail}</span></div><Icon name="northeast" size={15}/></Link>)}</div>
    </AppLayout>;
}
