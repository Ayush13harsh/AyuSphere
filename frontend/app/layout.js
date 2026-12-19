import "./globals.css";
import InstallSupport from "./components/InstallSupport";
import { MotionRoot } from "./components/Motion";
import { AuthProvider } from "./contexts/AuthContext";

export const metadata = {
  title: "AyuSphere | Personal health workspace",
  description:
    "Find hospitals, manage personal medical information, and share location alerts with saved contacts.",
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
