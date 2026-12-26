'use client';
import { useState, useEffect } from 'react';
import AppLayout from '../components/AppLayout';
import { fetchAPI } from '../lib/api';
import { dialablePhone } from '../lib/phone';
import { Icon } from '../components/CareIcon';
import { AnimatePresence, motion } from 'framer-motion';

export default function Contacts() {
    const [contacts, setContacts] = useState([]);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [relationship, setRelationship] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [busy, setBusy] = useState(false);
    const [editingId, setEditingId] = useState(null);

    const loadContacts = async () => {
        try {
            const data = await fetchAPI('/contacts/');
            setContacts(data);
        } catch (err) {
            setError(err.message);
        }
    };

    useEffect(() => { loadContacts(); }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        setSuccess('');
        try {
            if (editingId) {
                await fetchAPI(`/contacts/${editingId}`, {
                    method: 'PUT',
                    body: JSON.stringify({ name, phone, relationship: relationship || 'other' })
                });
                setSuccess('Contact updated successfully!');
            } else {
                await fetchAPI('/contacts/', {
                    method: 'POST',
                    body: JSON.stringify({ name, phone, relationship: relationship || 'other' })
                });
                setSuccess('Contact added successfully!');
            }
            setName(''); setPhone(''); setRelationship(''); setEditingId(null);
            await loadContacts();
        } catch (err) {
            setError(err.message);
        } finally { setBusy(false); }
    };

    const handleEdit = (c) => {
        setName(c.name);
        setPhone(c.phone);
        setRelationship(c.relationship || '');
        setEditingId(c._id);
        setError('');
        setSuccess('');
        // On phones the list sits above the form, so bring the form into view.
        requestAnimationFrame(() => {
            const field = document.getElementById('contact-name');
            field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            field?.focus({ preventScroll: true });
        });
    };

    const cancelEdit = () => {
        setName(''); setPhone(''); setRelationship(''); setEditingId(null);
        setError('');
        setSuccess('');
    };

    const handleDelete = async (id) => {
        if (busy || !window.confirm('Remove this emergency contact?')) return;
        setBusy(true);
        try {
            await fetchAPI(`/contacts/${id}`, { method: 'DELETE' });
            await loadContacts();
        } catch (err) {
            setError(err.message);
        } finally { setBusy(false); }
    };

    return (
        <AppLayout title="Contacts">
            <AnimatePresence>
                {error && <motion.div key="e" className="alert alert-error" role="alert" initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} exit={{opacity:0}}>{error}</motion.div>}
                {success && <motion.div key="s" className="alert alert-success" role="status" initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} exit={{opacity:0}}>{success}</motion.div>}
            </AnimatePresence>
            <div className={'split' + (contacts.length ? ' has-contacts' : '')}>
                <motion.div className={'card form-card' + (editingId ? ' is-editing' : '')} layout>
                    <h2>{editingId ? "Update contact" : "Add a trusted contact"}</h2>
                    <p className="muted">They receive your location only when you confirm an alert.</p>
                    <form onSubmit={handleSubmit}>
                        <div className="form-group">
                            <label htmlFor="contact-name">Name</label>
                            <input id="contact-name" className="form-control" value={name} onChange={e => setName(e.target.value)} required autoComplete="off" />
                        </div>
                        <div className="form-group">
                            <label htmlFor="contact-phone">Phone number</label>
                            <input id="contact-phone"
                                className="form-control"
                                type="tel"
                                pattern="([0-9]{10}|\+[1-9][0-9]{7,14})"
                                maxLength="16"
                                minLength="9"
                                title="Use 10 digits for India or an international number beginning with +"
                                value={phone}
                                onChange={e => setPhone(e.target.value.replace(/[ ()-]/g, ''))}
                                required
                                placeholder="+country code and number"
                                aria-describedby="contact-phone-hint"
                            />
                            <small id="contact-phone-hint" className="field-hint">10 digits for India, or + and the country code for other countries.</small>
                        </div>
                        <div className="form-group">
                            <label htmlFor="contact-relationship">Relationship</label>
                            <input id="contact-relationship" className="form-control" value={relationship} onChange={e => setRelationship(e.target.value)} placeholder="parent, spouse, friend..." />
                            <div className="chip-row cap" role="group" aria-label="Quick relationship">
                                {['parent','spouse','sibling','friend','doctor'].map(r => <button type="button" key={r} className={'chip' + (relationship === r ? ' is-on' : '')} aria-pressed={relationship === r} onClick={() => setRelationship(r)}>{r}</button>)}
                            </div>
                        </div>
                        <div className="care-actions">
                            <button disabled={busy} type="submit" className="btn btn-primary">{editingId ? "Update contact" : "Add contact"}</button>
                            {editingId && (
                                <button type="button" onClick={cancelEdit} className="btn btn-outline">Cancel</button>
                            )}
                        </div>
                    </form>
                </motion.div>

                <div className="card list-card">
                    <h2>Saved contacts <span className="count-pill">{contacts.length}</span></h2>
                    {contacts.length === 0 ? (
                        <div className="empty-state"><span className="tool-glyph"><Icon name="people" /></span><p>No contacts saved yet. Add the first person you would call.</p></div>
                    ) : (
                        <motion.ul className="contact-list" layout>
                            <AnimatePresence initial={false}>
                            {contacts.map((c, i) => (
                                <motion.li className="list-item" key={c._id} layout initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0, transition: { delay: i * 0.04 } }} exit={{ opacity: 0, x: 30, height: 0 }}>
                                    <span className="avatar">{(c.name || '?').trim().split(/\s+/).slice(0,2).map(w => w[0]?.toUpperCase()).join('')}</span>
                                    <div className="list-content">
                                        <h3>{c.name}</h3>
                                        <p>{dialablePhone(c.phone) ? <a href={'tel:' + dialablePhone(c.phone)}>{c.phone}</a> : c.phone} · {c.relationship}</p>
                                    </div>
                                    <div className="row-actions">
                                        <button className="icon-button" aria-label={'Edit ' + c.name} title="Edit" onClick={() => handleEdit(c)}><Icon name="edit" size={17} /></button>
                                        <button className="icon-button danger" aria-label={'Delete ' + c.name} title="Delete" disabled={busy} onClick={() => handleDelete(c._id)}><Icon name="trash" size={17} /></button>
                                    </div>
                                </motion.li>
                            ))}
                            </AnimatePresence>
                        </motion.ul>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
