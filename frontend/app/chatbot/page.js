'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import AppLayout from '../components/AppLayout';
import EmergencyCall from '../components/EmergencyCall';
import AnimatedIcon from '../components/AnimatedIcon';
import { Icon } from '../components/CareIcon';
import { fetchAPI } from '../lib/api';
import { AnimatePresence, motion } from 'framer-motion';

const suggestions = [
    ['map', 'How do I find an eye clinic?'],
    ['pin', 'How do I share my location?'],
    ['id', 'Where is my medical ID?'],
    ['gauge', 'Check my blood pressure reading'],
];
const links = new Set(['tel:112','/analytics','/dashboard','/contacts','/medical-id','/profile','/hospitals','/risk-assessment','/symptom-checker','/privacy']);

export default function CareChat() {
    const [messages,setMessages] = useState([]);
    const [message,setMessage] = useState('');
    const [share,setShare] = useState(false);
    const [googleEnabled,setGoogleEnabled] = useState(false);
    const [busy,setBusy] = useState(false);
    const [error,setError] = useState('');
    const scroller = useRef(null);
    const input = useRef(null);

    useEffect(() => {
        const box = scroller.current;
        if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    }, [messages, busy]);

    async function send(raw) {
        const text = (raw ?? message).trim();
        if (!text || busy) return;
        setBusy(true); setError(''); setShare(false);
        setMessages(prev => [...prev, { role: 'user', text }]);
        setMessage('');
        try {
            const history = messages.slice(-6).map(({ role, text }) => ({ role, text: text.slice(0, 1200) }));
            const data = await fetchAPI('/chatbot/message', { method: 'POST', body: JSON.stringify({ message: text, history, share_with_google: share, adult_confirmed: share }) });
            if (data?.kind !== 'care-chat' || !data.response) throw new Error('Chat is unavailable. The app guide below works without it.');
            setGoogleEnabled(data.google_enabled === true);
            let href = links.has(data.link) ? data.link : null;
            if (href === '/hospitals' && data.specialty_keyword) href += '?specialty=' + encodeURIComponent(data.specialty_keyword);
            setMessages(prev => [...prev, { role: 'assistant', text: data.response, href, label: data.label, source: data.source }]);
        } catch (err) {
            setError(err.message);
            setMessages(prev => prev.slice(0, -1));
            setMessage(text);
        } finally {
            setBusy(false);
            input.current?.focus();
        }
    }

    function onKeyDown(event) {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); }
    }

    return <AppLayout title="Health chat"><EmergencyCall/>
        <section className="card chat-shell" aria-labelledby="chat-title">
            <header className="chat-head">
                <span className="chat-avatar" aria-hidden="true"><i /></span>
                <div>
                    <h2 id="chat-title">AyuSphere care guide</h2>
                    <p><span className="live-dot" aria-hidden="true" /> Finds care, explains your readings and shows you around the app</p>
                </div>
                {messages.length > 0 && <button className="text-button" disabled={busy} onClick={() => { setMessages([]); setMessage(''); setShare(false); setError(''); }}>New chat</button>}
            </header>
            <div className="chat-scroll" ref={scroller}>
                <div role="log" aria-live="polite" aria-label="Conversation" className="chat-log">
                    <div className="chat-row assistant">
                        <span className="chat-avatar sm" aria-hidden="true"><i /></span>
                        <div className="chat-bubble assistant"><p>Hi, I can help you find a hospital or department, read a blood pressure or BMI number, or get around your workspace. For personal medical advice, a clinician is the right person to ask.</p></div>
                    </div>
                    <AnimatePresence initial={false}>
                    {messages.map((item, i) => <motion.div key={i} className={'chat-row ' + item.role} initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.3 }}>
                        {item.role === 'assistant' && <span className="chat-avatar sm" aria-hidden="true"><i /></span>}
                        <div className={'chat-bubble ' + item.role}>
                            <span className="sr-only">{item.role === 'user' ? 'You said' : 'AyuSphere said'}</span>
                            <p>{item.text}</p>
                            {item.href && (item.href.startsWith('tel:') ? <a className="chat-action" href={item.href}>{item.label} <Icon name="arrow" size={15} /></a>
                                : <Link className="chat-action" href={item.href}>{item.label} <Icon name="arrow" size={15} /></Link>)}
                            {item.source === 'local-fallback' && <small>Google topic matching was unavailable. AyuSphere answered locally.</small>}
                            {item.source === 'google-topic' && <small>Google matched the topic. AyuSphere supplied the reply.</small>}
                        </div>
                    </motion.div>)}
                    </AnimatePresence>
                    {busy && <div className="chat-row assistant" aria-hidden="true"><span className="chat-avatar sm"><i /></span><div className="chat-bubble assistant typing"><i/><i/><i/></div></div>}
                </div>
                {messages.length === 0 && <div className="chat-starters" role="group" aria-label="Suggested questions">
                    {suggestions.map(([icon, q]) => <button type="button" key={q} className="chat-starter" onClick={() => send(q)} disabled={busy}>
                        <AnimatedIcon name={icon} size={30} /><span>{q}</span>
                    </button>)}
                </div>}
            </div>
            {error && <p role="alert" className="alert alert-error">{error}</p>}
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="chat-composer">
                <label htmlFor="chat-message" className="sr-only">Your message</label>
                <textarea id="chat-message" ref={input} rows={1} maxLength={1200} required value={message} disabled={busy}
                    onChange={e => setMessage(e.target.value)} onKeyDown={onKeyDown} placeholder="Ask about care, readings or the app…" />
                <button className="chat-send" disabled={busy || !message.trim()} aria-label="Send message"><Icon name="arrow" size={20} /></button>
            </form>
            {googleEnabled && <details className="chat-google"><summary>Optional Google Gemini topic matching</summary>
                <p>For a general app question, you can send just this message to Google to help match its topic. Leave out names, medical details and other private information. Google may retain or review submitted text under its terms. Your history and profile stay with AyuSphere. <a href="https://ai.google.dev/gemini-api/terms" rel="noreferrer" target="_blank">Google’s API terms</a></p>
                <label><input type="checkbox" checked={share} disabled={busy} onChange={e => setShare(e.target.checked)}/> I am 18 or older and allow Google to process this message</label>
            </details>}
        </section>
        <section className="card care-flow"><h2>App guide</h2>
            <details><summary>How do I share my location?</summary><p>Save a number in <Link href="/contacts">Contacts</Link>, then confirm an alert on the <Link href="/dashboard">dashboard</Link>. <Link href="/analytics">Alert history</Link> records what the messaging service reported.</p></details>
            <details><summary>How do I find a hospital?</summary><p>Open the <Link href="/hospitals">hospital directory</Link> to enter a city or share your location.</p></details>
            <details><summary>What can I bring to a visit?</summary><p>Update your <Link href="/medical-id">medical ID</Link>, use the <Link href="/symptom-checker">symptom checker</Link> or prepare <Link href="/risk-assessment">measurements and visit notes</Link>.</p></details>
        </section></AppLayout>;
}
