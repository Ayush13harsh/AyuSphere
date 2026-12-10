import "./globals.css";
import InstallSupport from "./components/InstallSupport";
import { AuthProvider } from "./contexts/AuthContext";

export const metadata = {
  title: "AyuSphere | Personal health workspace",
  description:
    "Find hospitals, manage personal medical information, and share location alerts with saved contacts.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <InstallSupport />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
