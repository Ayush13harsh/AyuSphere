"""Exercise the HTTP service across restarts using an isolated loopback MongoDB."""
import argparse
import os
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4

import httpx
from pymongo import MongoClient

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def stop(proc):
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5)


def wait_until_ready(process, client, path):
    for _ in range(100):
        if process.poll() is not None:
            raise RuntimeError(f"Service stopped before {path} became ready")
        try:
            if client.get(path).is_success:
                return
        except httpx.TransportError:
            pass
        time.sleep(.15)
    raise RuntimeError(f"Service did not become ready at {path}")


@contextmanager
def web_client(api_port):
    node = shutil.which('node')
    next_cli = FRONTEND / 'node_modules/next/dist/bin/next'
    if not node or not next_cli.is_file() or not (FRONTEND / '.next/BUILD_ID').is_file():
        raise RuntimeError('Install the frontend dependencies and run npm run build before using --web.')
    port = free_port()
    origin = f'http://127.0.0.1:{port}'
    env = {'PATH': os.environ.get('PATH', ''), 'NODE_ENV': 'production', 'NEXT_TELEMETRY_DISABLED': '1',
           'AYUSPHERE_API_URL': f'http://127.0.0.1:{api_port}/api/v1'}
    process = subprocess.Popen([node, str(next_cli), 'start', '-H', '127.0.0.1', '-p', str(port)],
                               cwd=FRONTEND, env=env)
    try:
        with httpx.Client(base_url=origin, headers={'Origin': origin}, trust_env=False, timeout=8) as client:
            wait_until_ready(process, client, '/api/service/session')
            yield client
    finally:
        stop(process)


def verify_web(api_port, email, password, database):
    service = '/api/service'

    def sign_in(client):
        response = client.post(service + '/auth/login', data={'username': email, 'password': password})
        response.raise_for_status()
        assert response.json() == {'signedIn': True}
        cookies = response.headers.get_list('set-cookie')
        assert {c.split('=', 1)[0] for c in cookies} == {'ayu_access', 'ayu_refresh'}
        assert all('httponly' in c.lower() and 'samesite=strict' in c.lower() for c in cookies)
        assert client.get(service + '/session').json() == {'signedIn': True}

    with web_client(api_port) as client:
        client.get('/').raise_for_status()
        assert client.get(service + '/profile').status_code == 401
        sign_in(client)
        assert client.get(service + '/profile').raise_for_status().json()['name'] == 'Integration fixture'
        updated = client.put(service + '/profile', json={'name': 'Web fixture'})
        assert updated.raise_for_status().json()['name'] == 'Web fixture'
        contact = {'name': 'Directory fixture', 'phone': '2025550110', 'relationship': 'friend'}
        entry = client.post(service + '/contacts', json=contact).raise_for_status().json()
        entries = client.get(service + '/contacts').raise_for_status().json()
        assert any(c['_id'] == entry['_id'] and c['name'] == contact['name'] for c in entries)
        client.delete(service + '/contacts/' + entry['_id']).raise_for_status()
        assert client.get(service + '/contacts').raise_for_status().json() == []
        assert client.post(service + '/logout').raise_for_status().json() == {'signedIn': False}
        assert client.get(service + '/profile').status_code == 401
        sign_in(client)
        assert client.get(service + '/profile').raise_for_status().json()['name'] == 'Web fixture'
        client.post(service + '/contacts', json=contact).raise_for_status()
        client.delete(service + '/auth/account').raise_for_status()
        assert client.get(service + '/session').json() == {'signedIn': False}
        assert client.get(service + '/profile').status_code == 401
        assert client.post(service + '/auth/login', data={'username': email, 'password': password}).status_code == 401
        assert database.users.count_documents({'email': email}) == 0
        assert database.profiles.count_documents({}) == database.contacts.count_documents({}) == 0
    print('Verified production web sign-in, HttpOnly session cookies, profile and contact changes, sign-out, '
          'sign-in again, account deletion and associated MongoDB cleanup.')


def run(web=False):
    # Deliberately ignore any deployed URL or database name in the caller's environment.
    mongo_port = int(os.environ.get("AYUSPHERE_TEST_MONGO_PORT", "27017"))
    db_name = "ayusphere_smoke_" + uuid4().hex
    uri = f"mongodb://127.0.0.1:{mongo_port}/"
    api_port = free_port()
    env = {
        "PATH": os.environ.get("PATH", ""),
        "PYTHONUTF8": "1", "PYTHONUNBUFFERED": "1", "ENVIRONMENT": "production",
        "SECRET_KEY": secrets.token_hex(32), "ALLOW_IN_MEMORY_DB": "false",
        "MONGODB_URL": uri, "DB_NAME": db_name,
        "BREVO_API_KEY": "", "TWILIO_ACCOUNT_SID": "", "TWILIO_AUTH_TOKEN": "",
        "TWILIO_PHONE_NUMBER": "", "GOOGLE_MAPS_API_KEY": "", "GEMINI_API_KEY": "",
    }
    # The application reads .env from the current directory. An empty temporary
    # working directory keeps local provider credentials away from this smoke test.
    with tempfile.TemporaryDirectory() as tmp, MongoClient(uri, serverSelectionTimeoutMS=4000) as mongo, httpx.Client(base_url=f"http://127.0.0.1:{api_port}", trust_env=False, timeout=5) as api:
        env["PYTHONPATH"] = str(BACKEND)
        def start():
            proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(api_port), "--no-access-log"], env=env, cwd=tmp)
            try:
                wait_until_ready(proc, api, '/health')
                return proc
            except BaseException:
                stop(proc)
                raise

        database = mongo[db_name]
        process = None
        try:
            mongo.admin.command("ping")
            process = start()
            assert api.get("/api/v1/auth/me").status_code in (401,403)
            email = "integration@example.com"
            password = "Disposable-" + secrets.token_hex(12)
            # Hash with the same implementation in a separate clean process.
            hashed = subprocess.run([sys.executable, "-c", "import sys;from app.core.security import get_password_hash;print(get_password_hash(sys.stdin.read()))"], cwd=tmp, env=env, input=password, text=True, capture_output=True, check=True).stdout.strip()
            database.users.insert_one({"email": email, "hashed_password": hashed})
            session = api.post("/api/v1/auth/login", data={"username":email,"password":password})
            session.raise_for_status()
            headers = {"Authorization": "Bearer " + session.json()["access_token"]}
            profile_path = "/api/v1/profile/"
            saved = api.put(profile_path, headers=headers, json={"name":"Integration fixture"})
            saved.raise_for_status()
            stop(process)
            process = start()
            result = api.get(profile_path, headers=headers)
            result.raise_for_status()
            assert result.json()["name"] == "Integration fixture"
            assert database.profiles.count_documents({}) == 1
            print("Verified real MongoDB readiness, authenticated HTTP writes and persistence across API restart.")
            if web:
                verify_web(api_port, email, password, database)
        finally:
            if process is not None:
                stop(process)
            mongo.drop_database(db_name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web', action='store_true', help='Also run the compiled production Next.js frontend against the isolated API and database.')
    run(web=parser.parse_args().web)
