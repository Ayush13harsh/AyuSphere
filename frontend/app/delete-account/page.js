import Link from 'next/link';
import styles from '../privacy/policy.module.css';

export const metadata = { title: 'Delete your account | AyuSphere' };

export default function DeleteAccountPage() {
  return (
    <main className={styles.page}>
      <Link href="/">AyuSphere home</Link>
      <h1>Delete your AyuSphere account</h1>
      <p>You can start here from any browser, including if you have uninstalled the Android app.</p>
      <h2>Delete it yourself</h2>
      <ol><li><Link href="/">Sign in</Link> with your AyuSphere account.</li><li>Open <Link href="/profile">Profile</Link> and select the account deletion option.</li><li>Read and confirm the permanent deletion request.</li></ol>
      <p>This removes your account, medical profile, saved contacts, account-linked incident records and pending verification entries from the active application database. The action cannot retract messages your contacts already received.</p>
      <h2>If you cannot sign in</h2>
      <p>Request deletion by emailing <a href="mailto:ayush13032003harsh@gmail.com?subject=AyuSphere%20account%20deletion">ayush13032003harsh@gmail.com</a> from the address registered with AyuSphere. Include only your request and account email. The operator may verify control of the email address before processing deletion.</p>
      <p><Link href="/privacy">Read the privacy policy</Link></p>
    </main>
  );
}
