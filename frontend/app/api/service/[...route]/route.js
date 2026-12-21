import { NextResponse } from 'next/server';
import { geocode } from '../../../lib/geocode';

export const dynamic = 'force-dynamic';
// Run next to the API server (Render, Oregon) so each call to it is a short hop.
export const preferredRegion = 'pdx1';
// The free API host sleeps when idle and takes about a minute to wake, so leave room to wait for it.
export const maxDuration = 120;
const noStore = { 'Cache-Control': 'private, no-store' };
const respond = (data, status = 200) => NextResponse.json(data, { status, headers: noStore });
const cookieNames = { access: 'ayu_access', refresh: 'ayu_refresh' };
const publicPosts = ['auth/login', 'auth/signup', 'auth/verify-signup', 'auth/forgot-password', 'auth/reset-password'];
const methods = {
    'auth/me': ['GET'], 'auth/account': ['DELETE'], 'profile': ['GET', 'PUT'],
    'contacts': ['GET', 'POST'], 'hospitals': ['GET'], 'sos/trigger': ['POST'],
    'sos/incidents': ['GET'], 'symptoms/check': ['POST'], 'symptoms/risk-assess': ['POST'], 'chatbot/message': ['POST'],
};
const protectedOperations = new Set(['symptoms/check','symptoms/risk-assess','chatbot/message','sos/trigger']);
const bodyLimit = 32000;
let healthy = { base: '', until: 0 };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const parse = text => { try { return { ok: true, value: JSON.parse(text) }; } catch { return { ok: false }; } };
// While the API host wakes, its edge answers with a loading page instead of the app's JSON,
// so the app never saw the request. Ask /health until the app itself answers, within the budget.
async function wake(base, deadline) {
    while (Date.now() < deadline) {
        try {
            const left = Math.max(1000, Math.min(10000, deadline - Date.now()));
            const answer = await fetch(new URL('/health', base), { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(left) });
            if (parse(await answer.text()).ok) return true;
        } catch {}
        await pause(2500);
    }
    return false;
}
async function readPayload(request) {
    if (Number(request.headers.get('content-length')) > bodyLimit) return null;
    const reader = request.body?.getReader();
    if (!reader) return '';
    const decoder = new TextDecoder();
    let length = 0;
    let content = '';
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) return content + decoder.decode();
            length += value.byteLength;
            if (length > bodyLimit) { await reader.cancel(); return null; }
            content += decoder.decode(value, { stream: true });
        }
    } finally { reader.releaseLock(); }
}
function setSession(response, tokens, secure) {
    const options = { path: '/api/service', httpOnly: true, secure, sameSite: 'strict' };
    response.cookies.set(cookieNames.access, tokens?.access_token || '', { ...options, maxAge: tokens ? 7 * 86400 : 0 });
    response.cookies.set(cookieNames.refresh, tokens?.refresh_token || '', { ...options, maxAge: tokens ? 7 * 86400 : 0 });
    // A readable hint with no secret in it, so pages can tell at once whether to show the workspace.
    response.cookies.set('ayu_session', tokens ? '1' : '', { path: '/', httpOnly: false, secure, sameSite: 'strict', maxAge: tokens ? 7 * 86400 : 0 });
    return response;
}
async function handle(request, context) {
    const { route } = await context.params;
    const path = route.join('/');
    const method = request.method;
    // Next may normalize a loopback URL or use an internal origin behind the TLS proxy.
    // Browsers control Host and Origin; never take either from the JSON payload.
    const host = (request.headers.get('host') || '').toLowerCase();
    const local = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host);
    const secure = !local || request.nextUrl.protocol === 'https:';
    if (method !== 'GET') {
        const scheme = secure ? 'https:' : 'http:';
        if (!host || request.headers.get('origin') !== scheme + '//' + host) {
            return respond({ detail: 'This request must come from this site.' }, 403);
        }
    }
    const access = request.cookies.get(cookieNames.access)?.value;
    const refresh = request.cookies.get(cookieNames.refresh)?.value;
    if (path === 'session' && method === 'GET') return respond({ signedIn: Boolean(access || refresh) });
    if (path === 'logout' && method === 'POST') return setSession(respond({ signedIn: false }), null, secure);
    if (path === 'geocode' && method === 'GET') {
        if (!access && !refresh) return respond({ detail: 'Please sign in.' }, 401);
        const places = await geocode(request.nextUrl.searchParams.get('q'));
        if (places === null) return respond({ detail: 'Place search is unavailable right now. Try Use my location.' }, 503);
        return respond(places);
    }
    // Start the free API host waking as soon as someone opens the site, so it is ready by sign-in.
    if (path === 'wake' && method === 'GET') {
        let target = (process.env.AYUSPHERE_API_URL || process.env.NEXT_PUBLIC_API_URL || 'https://ayusphere-backend.onrender.com/api/v1').trim();
        try {
            const url = new URL('/health', target);
            if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error();
            if (!(healthy.until > Date.now())) await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(2500) }).catch(() => {});
        } catch {}
        return respond({ ok: true });
    }
    const isPublic = method === 'POST' && publicPosts.includes(path);
    const isContact = /^contacts\/[a-f\d]{24}$/i.test(path) && ['DELETE','PUT'].includes(method);
    if (!isPublic && !isContact && !methods[path]?.includes(method)) return respond({ detail: 'Unavailable operation.' }, 404);
    if (!isPublic && !access && !refresh) return respond({ detail: 'Please sign in.' }, 401);
    let base = (process.env.AYUSPHERE_API_URL || process.env.NEXT_PUBLIC_API_URL || 'https://ayusphere-backend.onrender.com/api/v1').trim().replace(/\\n/g,'').replace(/\/+$/, '');
    let url;
    try {
        url = new URL(base);
        const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
        if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error();
        if (url.username || url.password || url.search || url.hash) throw new Error();
        if (url.pathname === '/') base += '/api/v1';
    } catch { return respond({ detail: 'API host configuration needs attention.' }, 503); }
    // Check before forwarding sensitive text or sending a contact alert during a mixed-version rollout.
    const started = Date.now();
    const wakeBy = started + 60000;
    if (protectedOperations.has(path) && !(healthy.until > Date.now() && healthy.base === base)) {
        try {
            const check = () => fetch(new URL('/health', base), {
                cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
            });
            let health = await check();
            let reading = parse(await health.text());
            if (!reading.ok && await wake(base, wakeBy)) { health = await check(); reading = parse(await health.text()); }
            const status = reading.ok && reading.value ? reading.value : {};
            if (status.storage === 'unavailable') {
                return respond({detail:'AyuSphere storage is temporarily unavailable. Your request was not submitted. For urgent help, use the emergency dialer.'}, 503);
            }
            if (!health.ok || status.care_tools !== 'private-v1') throw new Error();
            // A healthy answer holds for a minute, so chat and checks don't wait on it every time.
            healthy = { base, until: Date.now() + 60000 };
        } catch {
            return respond({detail:'This service is updating. Your request was not submitted. For urgent help, use the emergency dialer.'}, 503);
        }
    }
    const upstreamPath = ['profile','contacts'].includes(path) ? path + '/' : path;
    let body;
    if (method !== 'GET' && method !== 'DELETE') {
        try { body = await readPayload(request); }
        catch { return respond({detail: 'Unable to read the request.'}, 400); }
        if (body === null) return respond({ detail: 'Request is too large.' }, 413);
    }
    const call = (name, verb, token, payload, search = '') => {
        const headers = {};
        if (payload !== undefined) headers['Content-Type'] = request.headers.get('content-type') || 'application/json';
        if (token) headers.Authorization = 'Bearer ' + token;
        // Vercel sets x-real-ip to the visitor's address; the API uses it so visitors don't share one rate limit.
        const visitor = (request.headers.get('x-real-ip') || '').trim();
        if (/^[0-9a-f:.]{2,45}$/i.test(visitor)) headers['X-AyuSphere-Client'] = visitor;
        const left = Math.max(5000, Math.min(45000, started + 110000 - Date.now()));
        return fetch(base + '/' + name + search, { method: verb, body: payload, headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(left) });
    };
    // Read an answer; if it is the host's loading page, wait for the app and ask once more.
    // An alert is never sent twice: it only goes after the health check above found the app awake.
    const ask = async (name, verb, token, payload, search) => {
        let answer = await call(name, verb, token, payload, search);
        let text = await answer.text();
        if (answer.status !== 204 && !parse(text).ok && path !== 'sos/trigger' && await wake(base, wakeBy)) {
            answer = await call(name, verb, token, payload, search);
            text = await answer.text();
        }
        return { status: answer.status, ok: answer.ok, text };
    };
    try {
        let updated = null;
        let result = (isPublic || access) ? await ask(upstreamPath, method, isPublic ? null : access, body, request.nextUrl.search) : null;
        if (!isPublic && refresh && (!result || result.status === 401)) {
            const renewal = await ask('auth/refresh', 'POST', refresh);
            if (!renewal.ok) {
                if (renewal.status === 401 || renewal.status === 403) return setSession(respond({ detail: 'Session expired. Please sign in.' }, 401), null, secure);
                return respond({ detail: 'Sign-in service unavailable. Please try again.' }, 503);
            }
            updated = parse(renewal.text).value || {};
            if (!updated.access_token || !updated.refresh_token) return respond({ detail: 'Sign-in service unavailable.' }, 502);
            result = await ask(upstreamPath, method, updated.access_token, body, request.nextUrl.search);
        }
        if (!result) return respond({ detail: 'Please sign in.' }, 401);
        let response;
        const text = result.text;
        if (result.status === 204) response = new NextResponse(null, { status: 204, headers: noStore });
        else {
            let data;
            try { data = JSON.parse(text); }
            catch { return respond({ detail: 'The service is unavailable. Please try again.' }, 502); }
            if (result.ok && ['auth/login','auth/verify-signup'].includes(path)) {
                if (!data.access_token || !data.refresh_token) return respond({ detail: 'The sign-in response was incomplete.' }, 502);
                return setSession(respond({ signedIn: true }), data, secure);
            }
            response = respond(data, result.status);
        }
        if ((!isPublic && result.status === 401) || (path === 'auth/account' && result.ok)) {
            return setSession(response, null, secure);
        }
        if (updated) setSession(response, updated, secure);
        return response;
    } catch {
        return respond({ detail: 'The service did not confirm the request. Check your connection. For an alert, check your alert history before sending again.' }, 503);
    }
}
export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
