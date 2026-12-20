"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "../contexts/AuthContext";
import { Brand, Icon } from "./CareIcon";
import { applyTheme, useTheme } from "./useTheme";

export const pages = [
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
const tints = {
  "/dashboard": "#fb923c", "/medical-id": "#fb7185", "/contacts": "#c084fc", "/hospitals": "#38bdf8", "/analytics": "#f472b6",
  "/risk-assessment": "#fbbf24", "/symptom-checker": "#f87171", "/chatbot": "#818cf8", "/profile": "#34d399",
};
const mobileMain = ["/dashboard", "/hospitals", "/contacts", "/medical-id"];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function AppLayout({ children, title }) {
  const { logout } = useAuth();
  const pathname = usePathname();
  const theme = useTheme();
  const [sheet, setSheet] = useState(false);
  const [hello, setHello] = useState("Welcome back");
  useEffect(() => setHello(greeting()), []);
  useEffect(() => setSheet(false), [pathname]);
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e) => e.key === "Escape" && setSheet(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet]);
  const toggle = () => applyTheme(theme === "dark" ? "light" : "dark");
  const overview = pathname === "/dashboard";
  const current = pages.find(([p]) => p === pathname);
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
            <span className="live-dot red" aria-hidden="true" />
            Call 112 <small>· India</small>
          </a>
          <motion.button
            type="button"
            title={theme === "dark" ? "Use light theme" : "Use dark theme"}
            aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}
            className="icon-button"
            onClick={toggle}
            whileTap={{ rotate: 180, scale: 0.9 }}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} />
          </motion.button>
          <button type="button" onClick={logout} aria-label="Sign out" className="signout">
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
              <Link key={path} href={path} aria-current={pathname === path ? "page" : undefined}>
                {pathname === path && <motion.span layoutId="side-pill" className="nav-pill" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                <span className="nav-glyph" style={{ "--tint": tints[path] }}><Icon name={icon} size={17} /></span>
                <span>{label}</span>
              </Link>
            ))}
          </nav>
          <a className="side-sos" href="tel:112">
            <span className="sos-ring" aria-hidden="true"><Icon name="call" size={16} /></span>
            <span>
              <strong>Emergency</strong>
              <small>Call 112 in India</small>
            </span>
          </a>
        </aside>
        <motion.main
          className="workspace-main"
          id="workspace-main"
          key={pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className={"work-heading" + (overview ? " overview-heading" : "")}>
            <div>
              {overview ? (
                <p className="eyebrow">{hello}</p>
              ) : (
                <Link href="/dashboard" className="breadcrumb">
                  <Icon name="back" size={15} /> Overview
                </Link>
              )}
              <h1>
                {!overview && current && (
                  <span className="heading-glyph" aria-hidden="true">
                    <Icon name={current[2]} size={22} />
                  </span>
                )}
                {overview ? "Care overview" : title}
              </h1>
              {overview && <p>Your contacts, health details and nearby care.</p>}
            </div>
          </div>
          <div className="page-stack">{children}</div>
          <footer className="care-foot">
            <Link href="/privacy">Privacy</Link>
            <Link href="/delete-account">Delete account</Link>
          </footer>
        </motion.main>
      </div>
      <nav className="mobile-nav" aria-label="Main navigation">
        {mobileMain.map((path) => {
          const [, label, icon] = pages.find(([p]) => p === path);
          const on = pathname === path;
          return (
            <Link key={path} href={path} aria-current={on ? "page" : undefined}>
              {on && <motion.span layoutId="mobile-pill" className="nav-pill" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <Icon name={icon} size={20} />
              <span>{label.replace("Find hospitals", "Hospitals")}</span>
            </Link>
          );
        })}
        <button type="button" onClick={() => setSheet(true)} aria-expanded={sheet} aria-controls="more-sheet">
          <Icon name="grid" size={20} />
          <span>More</span>
        </button>
      </nav>
      <AnimatePresence>
        {sheet && (
          <>
            <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet(false)} />
            <motion.div
              id="more-sheet"
              className="more-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="All tools"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 340, damping: 34 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => info.offset.y > 90 && setSheet(false)}
            >
              <span className="sheet-grip" aria-hidden="true" />
              <div className="sheet-grid">
                {pages.map(([path, label, icon], i) => (
                  <motion.div key={path} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i }}>
                    <Link href={path} aria-current={pathname === path ? "page" : undefined} onClick={() => setSheet(false)}>
                      <span className="tool-glyph"><Icon name={icon} size={20} /></span>
                      {label}
                    </Link>
                  </motion.div>
                ))}
              </div>
              <div className="sheet-actions">
                <button type="button" className="btn btn-outline" onClick={toggle}>
                  <Icon name={theme === "dark" ? "sun" : "moon"} size={16} /> {theme === "dark" ? "Light theme" : "Dark theme"}
                </button>
                <button type="button" className="btn btn-outline" onClick={logout}>
                  <Icon name="exit" size={16} /> Sign out
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
