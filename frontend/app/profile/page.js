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
            {error && <div className="alert alert-error">{error}</div>}
            {success && <div className="alert alert-success">{success}</div>}

            <div className="card">
                <form onSubmit={handleSave}>
                    <div className="form-group">
                        <label htmlFor="profile-name">Full Name</label>
                        <input id="profile-name" className="form-control" value={profile.name || ''} onChange={e => setProfile({ ...profile, name: e.target.value })} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="profile-blood">Blood Type</label>
                        <input id="profile-blood" className="form-control" value={profile.blood_type || ''} onChange={e => setProfile({ ...profile, blood_type: e.target.value })} placeholder="A+, B-, O+..." />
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
                    <button type="submit" disabled={!ready || saving} className="btn btn-primary">Save Profile</button>
                </form>
            </div>

            {/* Danger Zone */}
            <div className="card" style={{ marginTop: '2rem', border: '1px solid #fee2e2', background: '#fff1f2' }}>
                <h3 style={{ color: '#ef4444', marginBottom: '10px', fontSize: '1.2rem', fontWeight: 600 }}>Danger Zone</h3>
                <p style={{ color: '#991b1b', fontSize: '0.9rem', marginBottom: '20px' }}>
                    Permanently delete your account and all associated data. This action cannot be reversed.
                </p>
                <button
                    onClick={handleDeleteAccount}
                    disabled={isDeleting}
                    style={{
                        background: '#ef4444',
                        color: 'white',
                        border: 'none',
                        padding: '10px 20px',
                        borderRadius: '8px',
                        cursor: isDeleting ? 'not-allowed' : 'pointer',
                        fontWeight: 'bold',
                        transition: 'background 0.2s',
                        opacity: isDeleting ? 0.7 : 1
                    }}
                >
                    {isDeleting ? 'Deleting Account...' : 'Delete My Account'}
                </button>
            </div>
        </AppLayout>
    );
}
