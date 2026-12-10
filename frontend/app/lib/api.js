export const API_URL = '/api/service';

// Retrying an alert, an OTP request or a write after a lost response can duplicate it.
export async function fetchWithRetry(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const attempts = method === 'GET' ? 2 : 1;
    for (let i = 0; i < attempts; i++) {
        try {
            return await fetch(url, { ...options, credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(50000) });
        } catch (error) {
            if (i + 1 === attempts) throw new Error(getNetworkErrorMessage(error));
        }
    }
}
export function getNetworkErrorMessage() {
    return navigator.onLine ? 'The service did not confirm the request. Check your connection and try again.' : 'You are offline. Please check your connection.';
}
export async function fetchAPI(endpoint, options = {}) {
    const response = await fetchWithRetry(API_URL + endpoint.replace(/\/(?=\?|$)/g, ''), {
        ...options, headers: { 'Content-Type': 'application/json', ...options.headers },
    });
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        if (response.status === 401 && window.location.pathname !== '/') window.location.replace('/');
        const detail = data?.detail;
        const error = new Error(Array.isArray(detail) ? detail.map(item => item.msg).join('. ') :
            typeof detail === 'string' ? detail : 'The service could not complete the request.');
        error.status = response.status;
        throw error;
    }
    return data;
}
