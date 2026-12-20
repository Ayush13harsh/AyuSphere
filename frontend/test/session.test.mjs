import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function listen(server) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return server.address().port;
}
test('a browser session keeps credentials server-side and never blindly retries alerts', {timeout:45000}, async t => {
    const seen = [];
    let releaseReady = false;
    const backend = http.createServer(async (req, res) => {
        let body = '';
        for await (const chunk of req) body += chunk;
        seen.push({path:req.url, method:req.method, auth:req.headers.authorization, body});
        const reply = (status, data) => { res.writeHead(status, {'Content-Type':'application/json'}); res.end(JSON.stringify(data)); };
        if (req.url === '/health') return reply(200, releaseReady ? {care_tools:'private-v1'} : {});
        if (req.url === '/api/v1/auth/login') return reply(200, {access_token:'fixture-access',refresh_token:'fixture-refresh'});
        if (req.url === '/api/v1/auth/refresh') return reply(200, {access_token:'new-access',refresh_token:'new-refresh'});
        if (req.url === '/api/v1/profile/' && req.headers.authorization === 'Bearer expired') return reply(401, {detail:'Expired'});
        if (req.url === '/api/v1/profile/') return reply(200, {name:'Fixture'});
        if (req.url === '/api/v1/sos/trigger') return reply(503, {detail:'No SMS accepted'});
        if (req.url === '/api/v1/auth/account') return reply(200,{status:'deleted'});
        return reply(404, {});
    });
    const apiPort = await listen(backend);
    t.after(() => backend.close());
    const allocated = http.createServer();
    const webPort = await listen(allocated);
    await new Promise(resolve => allocated.close(resolve));
    const base = 'http://127.0.0.1:' + webPort;
    const next = spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(webPort)],
        {cwd:root, env:{...process.env, NEXT_TELEMETRY_DISABLED:'1', AYUSPHERE_API_URL:'http://127.0.0.1:'+apiPort+'/api/v1'}, stdio:['ignore','pipe','pipe']});
    let log = '';
    next.stdout.on('data',chunk => { log += chunk; }); next.stderr.on('data',chunk => {log += chunk;});
    t.after(async () => { if (next.exitCode === null) { const done=once(next, 'exit');next.kill();await done; }});
    let ready = false;
    for (let i=0;i<80;i++) {
        try { if ((await fetch(base+'/api/service/session')).ok) {ready = true;break;} } catch {}
        await delay(150);
    }
    assert.ok(ready,log);
    const req = (path, opts={}) => fetch(base+'/api/service/'+path,opts);
    assert.equal((await req('profile')).status,401);
    const oversized = await req('auth/login', {method:'POST', headers:{origin:base}, body:'a'.repeat(32001)});
    assert.equal(oversized.status,413);
    assert.equal(seen.length,0);
    const auth = await req('auth/login',{method:'POST',headers:{origin:base,'content-type':'application/x-www-form-urlencoded'},body:'username=fixture&password=fixture'});
    assert.equal(auth.status,200);
    assert.deepEqual(await auth.json(),{signedIn:true});
    const all=auth.headers.getSetCookie();
    // The two credentials stay unreadable to page scripts; the third is a plain signed-in hint.
    const raw=all.filter(c=>/^ayu_(access|refresh)=/.test(c));
    assert.ok(raw.length===2 && raw.every(c=>/httponly/i.test(c) && /samesite=strict/i.test(c)));
    const hint=all.find(c=>c.startsWith('ayu_session='));
    assert.ok(hint && /^ayu_session=1;/.test(hint) && !/httponly/i.test(hint) && !/fixture/.test(hint));
    const cookie=raw.map(c=>c.split(';')[0]).join('; ');
    assert.deepEqual(await (await req('profile',{headers:{cookie}})).json(),{name:'Fixture'});
    assert.equal(seen.at(-1).auth, 'Bearer fixture-access');
    const denied = await req('sos/trigger',{method:'POST',headers:{origin:'https://unrelated.invalid',cookie},body:'{}'});
    assert.equal(denied.status,403);
    const renewed = await req('profile',{headers:{cookie:'ayu_access=expired; ayu_refresh=fixture-refresh'}});
    assert.equal(renewed.status,200);assert.equal(renewed.headers.getSetCookie().length,3);
    const expired = await req('profile',{headers:{cookie:'ayu_access=expired'}});
    assert.equal(expired.status,401);
    assert.ok(expired.headers.getSetCookie().every(cookie=>/max-age=0/i.test(cookie)));
    for (const endpoint of ['chatbot/message', 'symptoms/check', 'symptoms/risk-assess', 'sos/trigger']) {
        const blocked = await req(endpoint, {method:'POST',headers:{origin:base,cookie,'content-type':'application/json'},body:'{}'});
        assert.equal(blocked.status,503);
        assert.ok(!seen.some(item=>item.path==='/api/v1/'+endpoint));
    }
    releaseReady = true;
    const failed = await req('sos/trigger',{method:'POST',headers:{origin:base,cookie,'content-type':'application/json'},body:'{"lat":0,"lng":0}'});
    assert.equal(failed.status,503);assert.equal(seen.filter(x=>x.path==='/api/v1/sos/trigger').length,1);
    const deleted=await req('auth/account',{method:'DELETE',headers:{origin:base,cookie}});
    assert.equal(deleted.status,200);assert.ok(deleted.headers.getSetCookie().every(c=>/max-age=0/i.test(c)));
    const loggedOut=await req('logout',{method:'POST',headers:{origin:base,cookie}});
    assert.equal(loggedOut.status,200);assert.equal(loggedOut.headers.getSetCookie().length,3);assert.ok(loggedOut.headers.getSetCookie().every(c=>/max-age=0/i.test(c)));
});
