'use client';
import { useState } from 'react';
import Link from 'next/link';
import AppLayout from '../components/AppLayout';
import EmergencyCall from '../components/EmergencyCall';
import { fetchAPI } from '../lib/api';
import { motion } from 'framer-motion';

const suggestions = ['How do I find an eye clinic?', 'How do I share my location?', 'Where is my medical ID?', 'Check my blood pressure reading'];
const links = new Set(['tel:112','/analytics','/dashboard','/contacts','/medical-id','/profile','/hospitals','/risk-assessment','/symptom-checker','/privacy']);
export default function CareChat() {
    const [messages,setMessages] = useState([]);
    const [message,setMessage] = useState('');
    const [share,setShare] = useState(false);
    const [googleEnabled,setGoogleEnabled] = useState(false);
    const [busy,setBusy] = useState(false);
    const [error,setError] = useState('');
    async function send(event) {
        event.preventDefault();
        const text=message.trim();
        if (!text || busy) return;
        setBusy(true);setError('');setShare(false);
        try {
            const data=await fetchAPI('/chatbot/message',{method:'POST',body:JSON.stringify({message:text,
                history:messages.slice(-6).map(({role,text})=>({role,text:text.slice(0,1200)})),share_with_google:share,adult_confirmed:share})});
            if(data?.kind !== 'care-chat' || !data.response) throw new Error('Chat is unavailable. The app guide below works without it.');
            setGoogleEnabled(data.google_enabled === true);
            let href=links.has(data.link) ? data.link : null;
            if(href === '/hospitals' && data.specialty_keyword) href+='?specialty='+encodeURIComponent(data.specialty_keyword);
            setMessages(prev=>[...prev,{role:'user',text},{role:'assistant',text:data.response,href,label:data.label,source:data.source}]);
            setMessage('');
        } catch(err) {setError(err.message);} finally {setBusy(false);}
    }
    return <AppLayout title="Care chat"><EmergencyCall/><section className="card care-flow"><h2>How can AyuSphere help?</h2>
        <p>Ask about finding care, reviewing readings or using your workspace. Replies provide navigation. A clinician can answer personal medical questions.</p>
        <div role="log" aria-live="polite" aria-label="Conversation" className="care-flow">{messages.map((item,i)=><motion.div className={'chat-bubble ' + item.role} key={i} initial={{opacity:0, y:10, scale:.97}} animate={{opacity:1, y:0, scale:1}}><strong>{item.role === 'user' ? 'You' : 'AyuSphere'}</strong><p>{item.text}</p>
            {item.href && (item.href.startsWith('tel:') ? <a href={item.href}>{item.label}</a> : <Link href={item.href}>{item.label}</Link>)}
            {item.source === 'local-fallback' && <p><small>Google topic matching was unavailable. AyuSphere answered locally.</small></p>}
            {item.source === 'google-topic' && <p><small>Google matched the topic. AyuSphere supplied the reply.</small></p>}</motion.div>)}
            {busy && <div className="chat-bubble assistant typing" aria-hidden="true"><i/><i/><i/></div>}</div>
        {messages.length === 0 && <div className="chip-row" role="group" aria-label="Suggested questions">{suggestions.map(q => <button type="button" key={q} className="chip" onClick={() => setMessage(q)}>{q}</button>)}</div>}
        <form onSubmit={send} className="care-flow"><label htmlFor="chat-message">Your message</label><textarea id="chat-message" className="form-control" rows={3} maxLength={1200} required value={message} disabled={busy} onChange={e=>setMessage(e.target.value)} placeholder="How do I find an eye clinic?"/>
            {googleEnabled && <details><summary>Optional Google Gemini topic matching</summary>
                <p>For a general app question, you can send just this message to Google to help match its topic. Leave out names, medical details and other private information. Google may retain or review submitted text under its terms. Your history and profile stay with AyuSphere. <a href="https://ai.google.dev/gemini-api/terms" rel="noreferrer" target="_blank">Google’s API terms</a></p>
                <label><input type="checkbox" checked={share} disabled={busy} onChange={e=>setShare(e.target.checked)}/> I am 18 or older and allow Google to process this message</label>
            </details>}<button className="btn btn-primary" disabled={busy || !message.trim()}>{busy ? 'Sending…' : 'Send message'}</button>
        </form>{error && <p role="alert">{error}</p>}{messages.length > 0 && <button className="btn btn-outline" disabled={busy} onClick={()=>{setMessages([]);setMessage('');setShare(false);setError('');}}>Clear conversation</button>}
    </section><section className="card care-flow"><h2>App guide</h2>
        <details><summary>How do I share my location?</summary><p>Save a number in <Link href="/contacts">Contacts</Link>, then confirm an alert on the <Link href="/dashboard">dashboard</Link>. <Link href="/analytics">Alert history</Link> records what the messaging service reported.</p></details>
        <details><summary>How do I find a hospital?</summary><p>Open the <Link href="/hospitals">hospital directory</Link> to enter a city or share your location.</p></details>
        <details><summary>What can I bring to a visit?</summary><p>Update your <Link href="/medical-id">medical ID</Link>, use the <Link href="/symptom-checker">symptom checker</Link> or prepare <Link href="/risk-assessment">measurements and visit notes</Link>.</p></details>
    </section></AppLayout>;
}
