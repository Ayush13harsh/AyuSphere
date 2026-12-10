# AyuSphere

AyuSphere helps people keep a medical profile, find listed healthcare facilities and contact people they trust. The website runs in a browser. The Android client includes the website and an offline phone and contacts panel.

[Website](https://ayu-sphere-jade.vercel.app/) · [Privacy](https://ayu-sphere-jade.vercel.app/privacy) · [Delete an account](https://ayu-sphere-jade.vercel.app/delete-account)

## How an alert works

Opening the emergency dialer hands a number to the device’s phone app. The person holding the phone places the call. In India, the national emergency number is [112](https://112.gov.in/). Elsewhere use the local emergency number. Calls depend on the device and telephone network.

Sending a contact alert is a separate, deliberate action. The website needs network access and a reported location. Its API records the request and submits SMS messages to saved contacts through the configured provider. Provider acceptance does not establish delivery, acknowledgement, or that anyone has sent an ambulance. The app has no connection to a staffed emergency dispatch center. Facility listings come from third-party directories and do not establish opening hours, bed availability or specialist availability. The tracker can open an operator-supplied link. Its separate practice route uses fictional positions. Alert analytics use recent account records. The symptom checker, measurement review and health chat provide informational guidance. Local chat works without a model key. Optional adult, per-message Google topic matching requires explicitly setting `GEMINI_NAVIGATION_ENABLED=true` and configuring `GEMINI_API_KEY` and `GEMINI_MODEL` on the backend.

## Run the web app

Use Python 3.11, Node.js 22 and a reachable MongoDB server. Use an isolated database for development. Install backend dependencies in a virtual environment and start the service from the backend directory.

```sh
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
# Set MONGODB_URL, DB_NAME and a securely generated SECRET_KEY in .env.
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In another terminal, start the Next.js server. Its same-origin API handles session cookies and forwards requests to FastAPI.

```sh
cd frontend
npm ci
AYUSPHERE_API_URL=http://127.0.0.1:8000/api/v1 npm run dev
```

Open `http://localhost:3000`. Sign-up and password reset need a configured email sender. Real text messages need a configured SMS sender. Run isolated tests when those integrations are unavailable. Never use patient information or emergency numbers to test delivery.

## Deployment and verification

| Component | Configuration |
| --- | --- |
| Web | Existing Vercel Next.js project, root `frontend`. Set server-side `AYUSPHERE_API_URL` to the HTTPS API base ending in `/api/v1`. The existing `NEXT_PUBLIC_API_URL` name is also supported. Use a server-capable deployment for session handling. |
| API | Existing Render web service, root `backend`. Install `requirements.txt`. Start with `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Configure `/health` as the health check. |
| Storage and access | Configure a durable `MONGODB_URL`, existing `DB_NAME`, a stable `SECRET_KEY` of at least 32 bytes, and `ENVIRONMENT=production`. Keep established account data, backup access and signing secret across releases. Store credentials in the provider’s secret settings. |
| Integrations | Brevo requires `BREVO_API_KEY` and a verified `SMTP_FROM_EMAIL`. Twilio requires `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, and permission to send to the recipient’s country. Directory searches can use OpenStreetMap or configured Google Places. |
| Android | Source and Gradle wrapper in `android/`. See the Android build instructions there. The native phone panel can work without mobile data. The web account and internet services require connectivity. |

The backend uses distinct readiness and request outcomes. Check database readiness after deployment. Verify email with a designated tester’s own address, and use a consenting non-emergency recipient to confirm delivery and the sender identity before advertising alerts. Confirm both an initial request and a repeat attempt after a delayed response. For a service requiring continuous availability, verify the actual hosting plan, uptime monitoring, capacity and backups. [Render’s free service can sleep when idle](https://render.com/docs/free).

CI builds the web client and tests the API against disposable fixtures. The database smoke test creates a unique local database, authenticates a synthetic account, saves a profile, restarts the API and verifies the saved profile. To run it with a local disposable MongoDB instance:

```sh
backend/.venv/bin/python scripts/db_smoke.py
```

It uses loopback, port 27017 by default, and never uses an external database URL. Set `AYUSPHERE_TEST_MONGO_PORT` to use another local port.

## Publishing on Google Play

The Android release bundle is an upload artifact. The verified Play Console owner must sign it with the app’s upload key and complete the listing, app access for reviewers, country availability, privacy, Data safety and Health apps declarations before submission. Use the public privacy and account-deletion pages above. Review [Google Play’s health app requirements](https://support.google.com/googleplay/android-developer/answer/14738291) and [developer account type requirements](https://support.google.com/googleplay/android-developer/answer/13634885). Store approval and submission are separate from a successful local build or a working website.
