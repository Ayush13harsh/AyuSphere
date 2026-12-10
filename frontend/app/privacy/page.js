import Link from 'next/link';
import styles from './policy.module.css';

export const metadata = { title: 'Privacy policy | AyuSphere' };

export default function PrivacyPage() {
  return (
    <main className={styles.page}>
      <Link href="/">AyuSphere home</Link>
      <h1>AyuSphere privacy policy</h1>
      <p>AyuSphere is a personal health information and contact tool operated by Ayush Harsh. For privacy questions or deletion requests, email <a href="mailto:ayush13032003harsh@gmail.com">ayush13032003harsh@gmail.com</a>. Please keep medical records, passwords and verification codes out of email.</p>
      <h2>Account and information you provide</h2>
      <p>The account service uses your email, password hash and temporary verification records for sign-in and recovery. The service stores the profile fields you choose to fill in, which can include your name, blood type, allergies, medicines and medical conditions. Emergency contacts include names, phone numbers and relationships. Add someone only with their permission.</p>
      <h2>Symptom checks, risk assessment and chat</h2>
      <p>Submitted symptoms, health measurements and chat questions are processed by the AyuSphere API. These tools do not save your submissions in your account. If you choose the optional Google Gemini chat feature, the current question is sent to Google for topic matching. Your saved profile, location and earlier messages are excluded. Avoid putting names or other identifying details in a question.</p>
      <h2>Location, alerts and phone calls</h2>
      <p>If you choose to use your location, your device asks for permission. Hospital searches use the coordinates or place you supply. Directory and map requests may go to OpenStreetMap services, a tile provider or Google Maps. These services may receive the search area, map area or IP address needed to answer the request.</p>
      <p>When you choose to alert saved contacts, AyuSphere records an account-linked incident with its time, submission status and message counts. New incident records omit precise coordinates. Older records may contain a previously submitted location. A configured SMS provider (Twilio) receives the recipients’ numbers, the alert text and a map link. Recipients can keep or forward a message. Email verification is processed by the configured email provider (Brevo). Opening your phone dialer leaves the actual call under your control. AyuSphere does not dispatch an ambulance.</p>
      <p>The optional voice shortcut uses your browser’s speech service when you turn it on. Depending on the browser, audio may be processed by its provider. A location link you choose to share goes to the app or recipient you select. A tracking link you enter opens the operator’s website.</p>
      <h2>App infrastructure and device storage</h2>
      <p>The web client is hosted on Vercel. The API and its configured MongoDB database process account data. Hosting and communication providers may keep technical records under their own service policies. The web app uses session cookies for sign-in and browser storage for interface preferences. Signing out clears the app’s session information from that browser. A location permission can be changed in browser or device settings.</p>
      <h2>Android offline contacts</h2>
      <p>The Android phone panel lets you enter optional names and dial numbers on your device. These entries stay in the app’s private storage, are excluded from app backup, and are separate from online contacts. Remove them in the phone panel, or clear the app’s storage. Deleting an online account does not erase entries on a separate device.</p>
      <h2>Retention and deletion</h2>
      <p>Your account, saved profile, contacts and account-linked incident records are held in the service’s active database until deleted. You can update your profile, remove individual contacts, or delete your account. Account deletion removes these records and pending verification entries from the active database. Copies already sent to recipients, independent providers’ delivery records and backups, where present, have separate lifecycles.</p>
      <p><Link href="/delete-account">Delete an account or request deletion</Link></p>
    </main>
  );
}
