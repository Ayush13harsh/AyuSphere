export const API_URL = '/api/service';

// Retrying an alert, an OTP request or a write after a lost response can duplicate it.
export async function fetchWithRetry(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const attempts = method === 'GET' ? 2 : 1;
    for (let i = 0; i < attempts; i++) {
        try {
            return await fetch(url, { ...options, credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(100000) });
        } catch (error) {
            if (i + 1 === attempts) throw new Error(getNetworkErrorMessage(error));
        }
    }
}
// Turn the API's field checks into plain words people can act on.
export function friendlyMessage(message) {
    const text = String(message || '').replace(/^Value error,\s*/i, '');
    if (/valid email/i.test(text)) return 'Please enter a valid email address.';
    if (!text) return text;
    const sentence = text.charAt(0).toUpperCase() + text.slice(1);
    return /[.!?]$/.test(sentence) ? sentence : sentence + '.';
}
export function getNetworkErrorMessage() {
    return navigator.onLine ? 'The service did not confirm the request. Check your connection and try again.' : 'You are offline. Please check your connection.';
}
// Pages share a few account reads (contacts, profile, alert history). Keep each answer for
// a short while and share requests already on their way, so moving between pages is instant.
// Any change (a non-GET request) or sign-out clears the store.
const SHARED = /^\/(contacts|profile|sos\/incidents|auth\/me)\/?$/;
const FRESH_MS = 30000;
const store = new Map();
export function clearCache() { store.clear(); }
export async function fetchAPI(endpoint, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    if (method !== 'GET') { clearCache(); return request(endpoint, options); }
    if (!SHARED.test(endpoint)) return request(endpoint, options);
    const key = endpoint.replace(/\/$/, '');
    const hit = store.get(key);
    if (hit && hit.until > Date.now()) return copy(await hit.value);
    const value = request(endpoint, options);
    store.set(key, { value, until: Date.now() + FRESH_MS });
    value.catch(() => store.delete(key));
    return copy(await value);
}
function copy(value) {
    try { return structuredClone(value); } catch { return value; }
}
async function request(endpoint, options = {}) {
    const response = await fetchWithRetry(API_URL + endpoint.replace(/\/(?=\?|$)/g, ''), {
        ...options, headers: { 'Content-Type': 'application/json', ...options.headers },
    });
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        if (response.status === 401 && window.location.pathname !== '/') window.location.replace('/');
        const detail = data?.detail;
        const error = new Error(Array.isArray(detail) ? [...new Set(detail.map(item => friendlyMessage(item?.msg)).filter(Boolean))].join(' ') :
            typeof detail === 'string' ? detail : 'The service could not complete the request.');
        error.status = response.status;
        throw error;
    }
    return data;
}
