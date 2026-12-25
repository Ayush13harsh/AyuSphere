import "./globals.css";
import InstallSupport from "./components/InstallSupport";
import { MotionRoot } from "./components/Motion";
import { AuthProvider } from "./contexts/AuthContext";

const description = "Your medical ID, the people you trust and a live map to nearby care, in one calm place on your phone and the web.";

export const metadata = {
  metadataBase: new URL("https://ayusphere.vercel.app"),
  title: "AyuSphere | Personal health workspace",
  description,
  applicationName: "AyuSphere",
  appleWebApp: { capable: true, title: "AyuSphere", statusBarStyle: "black" },
  formatDetection: { telephone: false },
  openGraph: { type: "website", siteName: "AyuSphere", title: "AyuSphere | Care starts before the call", description, url: "/", locale: "en_IN" },
  twitter: { card: "summary_large_image", title: "AyuSphere | Care starts before the call", description },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#100d0c" },
    { media: "(prefers-color-scheme: light)", color: "#faf6f2" },
  ],
};

// Set the saved theme before the first paint so the page never flashes.
const themeScript = `try{document.documentElement.dataset.theme=localStorage.getItem("healthsos-theme")==="light"?"light":"dark"}catch(e){document.documentElement.dataset.theme="dark"}`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <div className="aurora" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <InstallSupport />
        <MotionRoot>
          <AuthProvider>{children}</AuthProvider>
        </MotionRoot>
      </body>
    </html>
  );
}
