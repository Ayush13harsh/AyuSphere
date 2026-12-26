'use client';
import { useState } from 'react';
import Link from 'next/link';
import AppLayout from '../components/AppLayout';
import EmergencyCall from '../components/EmergencyCall';
import { fetchAPI } from '../lib/api';

const departments = [['Primary care','general physician'],['Child health','pediatrics'],['Eye care','ophthalmology'],['Skin care','dermatology'],['Heart care','cardiology'],['Bone and joint care','orthopedics'],['Ear, nose and throat','ENT']];
export default function SymptomChecker() {
    const [department, setDepartment] = useState('');
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function check(event) {
        event.preventDefault();
        if (busy) return;
        const form = new FormData(event.currentTarget);
        setBusy(true); setError(''); setResult(null);
        try {
            const response = await fetchAPI('/symptoms/check', {method:'POST', body:JSON.stringify({
                symptoms_text:form.get('symptoms').trim(), age_group:form.get('age') || null, duration:form.get('duration') || null,
                pain_level:form.get('pain') === '' ? null : Number(form.get('pain')), existing_conditions:form.get('history') || null,
                fever:form.get('fever') === '' ? null : form.get('fever') === 'yes',
            })});
            if (response?.kind !== 'symptom-navigation') throw new Error('The symptom service is unavailable. You can still browse the directory below.');
            setResult(response);
        } catch (err) { setError(err.message); } finally { setBusy(false); }
    }
    return <AppLayout title="Symptom checker"><EmergencyCall/>
        <section className="card care-flow"><h2>Describe your symptoms</h2>
            <p>Describe how you feel to get a short note for your doctor and the right department to visit. This is not a diagnosis and cannot rule out an emergency.</p>
            <p>If you have chest pain, severe breathing difficulty or sudden trouble speaking, call emergency services now. <a href="https://www.londonambulance.nhs.uk/our-services/emergency-care/calling-999/" target="_blank" rel="noreferrer">Emergency warning signs</a></p>
            <form className="care-flow" onSubmit={check} onChange={()=>setResult(null)}>
                <label htmlFor="symptoms">What are you experiencing?</label><textarea id="symptoms" name="symptoms" className="form-control" rows={3} required maxLength={1200} placeholder="Describe the concern in your own words."/>
                <label htmlFor="symptom-age">Age group</label><select className="form-control" id="symptom-age" name="age"><option value="">Prefer not to say</option><option value="infant">Infant or toddler</option><option value="child">Child or teen</option><option value="adult">Adult</option><option value="senior">Older adult</option></select>
                <label htmlFor="duration">When did it start?</label><input id="duration" name="duration" className="form-control" maxLength={100} placeholder="For example, two days ago"/>
                <label htmlFor="pain">Pain level, if relevant (0–10)</label><input id="pain" type="number" name="pain" className="form-control" min={0} max={10} step={1}/>
                <label htmlFor="symptom-fever">Have you noticed a fever?</label><select name="fever" id="symptom-fever" className="form-control"><option value="">Unsure or prefer not to say</option><option value="yes">Yes</option><option value="no">No</option></select>
                <label htmlFor="symptom-history">Relevant conditions, if any</label><input name="history" id="symptom-history" className="form-control" maxLength={500}/>
                <button className="btn btn-primary" disabled={busy}>{busy ? 'Preparing summary…' : 'Review symptoms'}</button>
            </form>{error && <p role="alert">{error}</p>}
        </section>
        {result && <section className="card care-flow" aria-live="polite"><h2>{result.urgent ? 'Emergency guidance' : result.recommended_specialist}</h2>
            <p>{result.guidance}</p>{result.urgent ? <a className="btn btn-primary" href="tel:112">Call 112 in India</a> :
            <Link className="btn btn-primary" href={'/hospitals?specialty='+encodeURIComponent(result.specialty_keyword)}>Find this department</Link>}
            <h3>Your visit summary</h3><ul>{result.visit_summary.map((line,i)=><li key={i}>{line}</li>)}</ul></section>}
        <section className="card care-flow"><h2>Browse departments</h2><label htmlFor="department">Department</label>
            <select id="department" className="form-control" value={department} onChange={e=>setDepartment(e.target.value)}><option value="">All hospitals</option>{departments.map(([name,value])=><option key={value} value={value}>{name}</option>)}</select>
            <Link className="btn btn-outline" href={'/hospitals'+(department ? '?specialty='+encodeURIComponent(department) : '')}>Search hospitals</Link>
        </section></AppLayout>;
}
