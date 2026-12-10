"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { Brand, Icon } from "./CareIcon";

const pages = [
  ["/dashboard", "Overview", "home"],
  ["/medical-id", "Medical ID", "id"],
  ["/contacts", "Contacts", "people"],
  ["/hospitals", "Find hospitals", "map"],
  ["/analytics", "Alert analytics", "pulse"],
  ["/risk-assessment", "Risk assessment", "notes"],
  ["/symptom-checker", "Symptom checker", "pin"],
  ["/chatbot", "Health chat", "guide"],
  ["/profile", "Profile", "profile"],
];
export default function AppLayout({ children, title }) {
  const { logout } = useAuth();
  const pathname = usePathname();
  const [dark, setDark] = useState(false);
  useEffect(() => {
    try {
      const enabled = localStorage.getItem("healthsos-theme") === "dark";
      setDark(enabled);
      document.documentElement.dataset.theme = enabled ? "dark" : "light";
    } catch {}
  }, []);
  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try {
      localStorage.setItem("healthsos-theme", next ? "dark" : "light");
    } catch {}
  }
  const overview = pathname === "/dashboard";
  return (
    <div className="workspace">
      <a className="skip-link" href="#workspace-main">
        Skip to content
      </a>
      <header className="workspace-header">
        <Link className="wordmark" href="/dashboard">
          <Brand />
        </Link>
        <div className="header-actions">
          <a className="call-link" href="tel:112">
            <Icon name="call" size={16} />
            Call 112 <small>· India</small>
          </a>
          <button
            type="button"
            title={dark ? "Use light theme" : "Use dark theme"}
            aria-label={dark ? "Use light theme" : "Use dark theme"}
            className="icon-button"
            onClick={toggle}
          >
            <Icon name="theme" />
          </button>
          <button
            type="button"
            onClick={logout}
            aria-label="Sign out"
            className="signout"
          >
            <Icon name="exit" size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </header>
      <div className="workspace-body">
        <aside className="side-nav">
          <p className="eyebrow">Workspace</p>
          <nav aria-label="Workspace tools">
            {pages.map(([path, label, icon]) => (
              <Link
                key={path}
                href={path}
                aria-current={pathname === path ? "page" : undefined}
              >
                <Icon name={icon} size={18} />
                {label}
              </Link>
            ))}
          </nav>
        </aside>
        <main className="workspace-main" id="workspace-main">
          <div
            className={"work-heading" + (overview ? " overview-heading" : "")}
          >
            <div>
              {overview ? (
                <p className="eyebrow">Personal health workspace</p>
              ) : (
                <Link href="/dashboard" className="breadcrumb">
                  ← Overview
                </Link>
              )}
              <h1>{overview ? "Care overview" : title}</h1>
              {overview && (
                <p>Your contacts, health details and nearby care.</p>
              )}
            </div>
            {overview && (
              <img src="/heart-atlas.webp" width="145" height="145" alt="" />
            )}
          </div>
          {children}
          <footer className="care-foot">
            <Link href="/privacy">Privacy</Link>
            <Link href="/delete-account">Delete account</Link>
          </footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Main navigation">
        {[pages[0], pages[1], pages[2], pages[8]].map(([path, label, icon]) => (
          <Link
            key={path}
            href={path}
            aria-current={pathname === path ? "page" : undefined}
          >
            <Icon name={icon} size={19} />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
