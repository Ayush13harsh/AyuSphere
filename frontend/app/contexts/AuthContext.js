'use client';
import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { fetchAPI } from '../lib/api';

const AuthContext = createContext({});
const publicPages = new Set(['/', '/privacy', '/delete-account']);
export function AuthProvider({ children }) {
    const [signedIn, setSignedIn] = useState(null);
    const [error, setError] = useState('');
    const landing = useRef('/dashboard');
    const sessionChanged = useRef(false);
    const router = useRouter();
    const pathname = usePathname();
    useEffect(() => {
        // Invalidate the previous release's browser-readable credentials on this device.
        try { localStorage.removeItem('access_token'); localStorage.removeItem('refresh_token'); } catch {}
        let active = true;
        // Wake the free API host in the background on every first visit, signed in or not.
        fetch('/api/service/wake', { cache: 'no-store' }).catch(() => {});
        // The session hint cookie answers at once; the server check below confirms it.
        if (/(?:^|; )ayu_session=1(?:;|$)/.test(document.cookie)) setSignedIn(true);
        fetchAPI('/session').then(data => { if (active && !sessionChanged.current) setSignedIn(data.signedIn); })
            .catch(() => { if (active && !sessionChanged.current) setError('Unable to check this session. Reload to try again.'); });
        return () => { active = false; };
    }, []);
    useEffect(() => {
        if (signedIn === false && !publicPages.has(pathname)) router.replace('/');
        if (signedIn && pathname === '/') router.replace(landing.current);
    }, [pathname, signedIn, router]);
    const login = useCallback((path = '/dashboard') => { sessionChanged.current = true; landing.current = path; setError(''); setSignedIn(true); router.replace(path); }, [router]);
    const logout = useCallback(async () => {
        try { await fetchAPI('/logout', { method: 'POST' }); sessionChanged.current = true; setError(''); setSignedIn(false); router.replace('/'); }
        catch { setError('Could not sign out. Reconnect and try again.'); }
    }, [router]);
    return <AuthContext.Provider value={{ login, logout }}>
        {error && <p className="alert alert-error" role="alert">{error}</p>}
        {publicPages.has(pathname) || signedIn ? children : <main className="loading-screen"><span className="loader-orb" aria-hidden="true" /><p>Checking your session…</p><a href="tel:112">Call 112 in India</a></main>}
    </AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
