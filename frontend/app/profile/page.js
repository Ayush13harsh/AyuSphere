'use client';
import { useState, useEffect } from 'react';
import AppLayout from '../components/AppLayout';
import { fetchAPI } from '../lib/api';


export default function Profile() {
    const [profile, setProfile] = useState({ name: '', blood_type: '', allergies: '', medications: '', medical_conditions: '' });
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [ready, setReady] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const loadProfile = async () => {
            try {
                const data = await fetchAPI('/profile/');
                setProfile(data);
                setReady(true);
            } catch (err) {
                if (err.status === 404) setReady(true);
                else setError(err.message);
            }
        };
        loadProfile();
    }, []);

    const handleSave = async (e) => {
        e.preventDefault();
        if (!ready || saving) return;
        setSaving(true);
        setError('');
        setSuccess('');
        try {
            const { name, blood_type, allergies, medications, medical_conditions } = profile;
            const data = await fetchAPI('/profile/', {
                method: 'PUT',
                body: JSON.stringify({ name, blood_type, allergies, medications, medical_conditions })
            });
            setProfile(data);
            setSuccess('Profile saved!');
        } catch (err) {
            setError(err.message);
        } finally { setSaving(false); }
    };

    const handleDeleteAccount = async () => {
        const confirmDelete = window.confirm(
            "DANGER: Are you absolutely sure you want to delete your account? \n\nThis action is permanent and will instantly erase your profile, emergency contacts, and SOS incident history. This cannot be undone."
        );

        if (!confirmDelete) return;

        setIsDeleting(true);
        setError('');

        try {
            await fetchAPI('/auth/account', {
                method: 'DELETE'
            });

            // The API has cleared the session cookies. Drop in-memory private data.
            window.location.href = '/?mode=signup';
        } catch (err) {
            setError(err.message || "Failed to delete account");
            setIsDeleting(false);
        }
    };

    return (
        <AppLayout title="My Profile">
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            {success && <div className="alert alert-success" role="status">{success}</div>}

            <div className="card form-card">
                <h2>Your health details</h2>
                <p className="muted">These appear on your medical ID card.</p>
                <form onSubmit={handleSave} className="form-grid">
                    <div className="form-group">
                        <label htmlFor="profile-name">Full Name</label>
                        <input id="profile-name" className="form-control" value={profile.name || ''} onChange={e => setProfile({ ...profile, name: e.target.value })} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="profile-blood">Blood Type</label>
                        <input id="profile-blood" className="form-control" value={profile.blood_type || ''} onChange={e => setProfile({ ...profile, blood_type: e.target.value })} placeholder="A+, B-, O+..." />
                        <div className="chip-row" role="group" aria-label="Quick blood type">
                            {['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(t => <button type="button" key={t} className={'chip' + (profile.blood_type === t ? ' is-on' : '')} aria-pressed={profile.blood_type === t} onClick={() => setProfile({ ...profile, blood_type: t })}>{t}</button>)}
                        </div>
                    </div>
                    <div className="form-group">
                        <label htmlFor="profile-allergies">Allergies</label>
                        <input id="profile-allergies" className="form-control" value={profile.allergies || ''} onChange={e => setProfile({ ...profile, allergies: e.target.value })} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="profile-medications">Medications</label>
                        <input id="profile-medications" className="form-control" value={profile.medications || ''} onChange={e => setProfile({ ...profile, medications: e.target.value })} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="profile-conditions">Medical Conditions</label>
                        <input id="profile-conditions" className="form-control" value={profile.medical_conditions || ''} onChange={e => setProfile({ ...profile, medical_conditions: e.target.value })} />
                    </div>
                    <button type="submit" disabled={!ready || saving} className="btn btn-primary form-submit">{saving ? 'Saving…' : 'Save profile'}</button>
                </form>
            </div>

            <div className="card danger-zone">
                <h2>Danger zone</h2>
                <p>Permanently delete your account and all associated data. This action cannot be reversed.</p>
                <button onClick={handleDeleteAccount} disabled={isDeleting} className="btn btn-danger">
                    {isDeleting ? 'Deleting account…' : 'Delete my account'}
                </button>
            </div>
        </AppLayout>
    );
}
