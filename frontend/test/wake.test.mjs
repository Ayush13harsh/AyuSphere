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
test('a sleeping API host is woken and the request goes through once it answers', {timeout:60000}, async t => {
    let asleepFor = 0;
    const seen = [];
    const backend = http.createServer(async (req, res) => {
        for await (const chunk of req) void chunk;
        seen.push(req.url);
        if (asleepFor > 0) {
            // The host's own loading page, not the app.
            asleepFor -= 1;
            res.writeHead(503, {'Content-Type':'text/html'});
            return res.end('<html><body>Application loading</body></html>');
        }
        const reply = (status, data) => { res.writeHead(status, {'Content-Type':'application/json'}); res.end(JSON.stringify(data)); };
        if (req.url === '/health') return reply(200, {status:'healthy', care_tools:'private-v1'});
        if (req.url === '/api/v1/auth/login') return reply(200, {access_token:'a', refresh_token:'r'});
        if (req.url === '/api/v1/sos/trigger') return reply(200, {status:'sent'});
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
    // Sign-in while the host sleeps: the first answers are loading pages.
    asleepFor = 3;
    const auth = await req('auth/login',{method:'POST',headers:{origin:base,'content-type':'application/x-www-form-urlencoded'},body:'username=x&password=y'});
    assert.equal(auth.status,200,log);
    assert.deepEqual(await auth.json(),{signedIn:true});
    assert.equal(seen.filter(p=>p==='/api/v1/auth/login').length,2);
    // An alert while the host sleeps waits for the app, then goes exactly once.
    asleepFor = 2;
    const cookie = 'ayu_access=a; ayu_refresh=r';
    const sent = await req('sos/trigger',{method:'POST',headers:{origin:base,cookie,'content-type':'application/json'},body:'{"lat":0,"lng":0}'});
    assert.equal(sent.status,200,log);
    assert.equal(seen.filter(p=>p==='/api/v1/sos/trigger').length,1);
});
