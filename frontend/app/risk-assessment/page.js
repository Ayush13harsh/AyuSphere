'use client';
import { useState } from 'react';
import Link from 'next/link';
import AppLayout from '../components/AppLayout';
import EmergencyCall from '../components/EmergencyCall';
import { fetchAPI } from '../lib/api';

const inputs = [
    ['age','Age (years)',0,130,1], ['systolic','Upper blood pressure (systolic, mm Hg)',1,400,1],
    ['diastolic','Lower blood pressure (diastolic, mm Hg)',1,300,1], ['height','Height (cm)',1,280,'any'], ['weight','Weight (kg)',0.1,750,'any'],
];
export default function Assessment() {
    const [notes,setNotes] = useState('');
    const [message,setMessage] = useState('');
    const [busy,setBusy] = useState(false);
    const [error,setError] = useState('');
    const [result,setResult] = useState(null);
    async function assess(event) {
        event.preventDefault();
        if (busy) return;
        const form=new FormData(event.currentTarget);
        const body={};
        for (const [name] of inputs) body[name]=form.get(name) === '' ? null : Number(form.get(name));
        body.symptoms=form.get('symptoms').split(',').map(s=>s.trim()).filter(Boolean);
        body.pregnancy=form.get('pregnancy'); body.smoke=form.has('smoke'); body.diabetes=form.has('diabetes');
        setBusy(true); setError(''); setResult(null);
        try {
            const data=await fetchAPI('/symptoms/risk-assess',{method:'POST',body:JSON.stringify(body)});
            if(data?.kind !== 'measurement-reference') throw new Error('The measurement reference is unavailable. You can still use visit notes below.');
            setResult(data);
        } catch(err) {setError(err.message);} finally {setBusy(false);}
    }
    async function copy() {
        try {await navigator.clipboard.writeText(notes);setMessage('Notes copied.');}
        catch {setMessage('Select and copy the notes manually.');}
    }
    return <AppLayout title="BP and BMI check"><EmergencyCall/>
        <section className="card care-flow"><h2>Check your numbers</h2><p>Enter your blood pressure, height and weight to see what the numbers mean for adults. Your doctor can tell you what they mean for you. If you feel seriously unwell, seek help now.</p>
        <form className="care-flow" onSubmit={assess} onChange={()=>setResult(null)}>
            {inputs.map(([name,label,min,max,step])=><div className="form-group" key={name}><label htmlFor={'vital-'+name}>{label}</label><input name={name} id={'vital-'+name} className="form-control" type="number" min={min} max={max} step={step}/></div>)}
            <label htmlFor="pregnancy">Pregnant or gave birth in the past year?</label><select id="pregnancy" name="pregnancy" className="form-control"><option value="unspecified">Prefer not to say</option><option value="no">No / not applicable</option><option value="pregnant-or-postpartum">Yes</option></select>
            <label htmlFor="assessment-symptoms">Symptoms to discuss (separate with commas)</label><input className="form-control" id="assessment-symptoms" name="symptoms" maxLength={100}/>
            <label><input type="checkbox" name="smoke"/> I currently smoke</label><label><input type="checkbox" name="diabetes"/> I have been diagnosed with diabetes</label>
            <button disabled={busy} className="btn btn-primary">{busy ? 'Reviewing measurements…' : 'Review measurements'}</button>
        </form>{error && <p role="alert">{error}</p>}</section>
        {result && <section className="card care-flow" aria-live="polite"><h2>Your measurement review</h2>
            {result.urgent && <p role="alert">{result.guidance} <a href="tel:112">Call 112 in India</a></p>}
            {result.blood_pressure && <><h3>{result.blood_pressure.systolic}/{result.blood_pressure.diastolic} mm Hg · {result.blood_pressure.range}</h3><p>{result.blood_pressure.guidance}</p></>}
            {result.bmi != null && <h3>BMI {result.bmi} kg/m²</h3>}
            {result.symptoms.length > 0 && <p>Symptoms you reported · {result.symptoms.join(', ')}</p>}
            {result.factors.map(item=><p key={item}>{item}</p>)}<p>{result.disclaimer}</p>
            {!result.urgent && <Link href="/hospitals" className="btn btn-outline">Find care</Link>}
        </section>}
        <section className="card care-flow"><h2>Reference sources</h2><p><a href="https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings" rel="noreferrer" target="_blank">American Heart Association blood pressure ranges</a> · <a href="https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html" rel="noreferrer" target="_blank">CDC adult BMI</a> · <a href="https://www.cdc.gov/hearher/maternal-warning-signs/index.html" rel="noreferrer" target="_blank">CDC maternal warning signs</a> · <a href="https://www.cdc.gov/high-blood-pressure/about/high-blood-pressure-during-pregnancy.html" rel="noreferrer" target="_blank">CDC blood pressure in pregnancy</a></p></section>
        <section className="card care-flow"><h2>Notes for your doctor</h2><p>Write down questions to ask at your visit. These notes are not saved and clear when you leave this page.</p>
            <label htmlFor="visit-notes">My notes</label><textarea id="visit-notes" className="form-control" rows={5} value={notes} onChange={e=>{setNotes(e.target.value);setMessage('');}}/>
            <button className="btn btn-outline" disabled={!notes.trim()} onClick={copy}>Copy my notes</button><p role="status">{message}</p></section></AppLayout>;
}
