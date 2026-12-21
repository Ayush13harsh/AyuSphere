"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "../contexts/AuthContext";
import { Brand, Icon } from "./CareIcon";
import { applyTheme, useTheme } from "./useTheme";
import AnimatedIcon from "./AnimatedIcon";
import { Parallax, ScrollAtmosphere, ScrollProgress } from "./Motion";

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
// Each page opens like the landing page: a pill, a two-part headline and one line,
// beside its own moving picture.
const intros = {
  "/medical-id": ["id", "Your medical", "ID card.", "Your health details, ready to show a clinician in seconds."],
  "/contacts": ["people", "The people", "you trust.", "They get your location when you send an alert."],
  "/hospitals": ["map", "Care near", "you.", "Search a place or use your location to see care nearby."],
  "/analytics": ["chart", "Your alerts,", "at a glance.", "How often you reached out, and how each alert went."],
  "/risk-assessment": ["gauge", "Know your", "numbers.", "Check blood pressure and BMI against trusted ranges."],
  "/symptom-checker": ["symptom", "How are you", "feeling?", "Turn what you feel into a clear note and the right department."],
  "/chatbot": ["chat", "Ask AyuSphere", "anything.", "How to find care, read a number or use the app."],
  "/profile": ["shield", "Your", "profile.", "Your account and the health details you keep here."],
};
const mainLinks = ["/dashboard", "/medical-id", "/contacts", "/hospitals"];
const mobileMain = ["/dashboard", "/hospitals", "/contacts", "/medical-id"];

export default function AppLayout({ children, title }) {
  const { logout } = useAuth();
  const pathname = usePathname();
  const theme = useTheme();
  const [sheet, setSheet] = useState(false);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => { setSheet(false); setMenu(false); }, [pathname]);
  useEffect(() => {
    if (!menu) return;
    const close = (e) => { if (!(e.target instanceof Element) || !e.target.closest(".more-wrap")) setMenu(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);
  // Cards answer the mouse as on the landing page: a soft light follows the pointer and the
  // card tilts a little. Cards with fields, maps or chat only get the light, so typing stays steady.
  useEffect(() => {
    if (window.matchMedia("(hover: none), (prefers-reduced-motion: reduce)").matches) return;
    let last = null;
    let frame = 0;
    const clear = (card) => {
      if (!card) return;
      card.classList.remove("is-lit", "is-tilt");
      card.style.removeProperty("--rx");
      card.style.removeProperty("--ry");
    };
    const move = (e) => {
      const card = e.target instanceof Element ? e.target.closest(".app-content .card") : null;
      if (last !== card) { clear(last); last = card; }
      if (!card || card.closest(".lift3d")) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        card.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
        card.style.setProperty("--my", (y * 100).toFixed(1) + "%");
        card.classList.add("is-lit");
        if (card.querySelector("input, textarea, select, .leaflet-container, .map-frame, [role=log]")) return;
        const k = Math.min(1, 560 / Math.max(r.width, 1));
        card.style.setProperty("--ry", ((x - 0.5) * 6 * k).toFixed(2) + "deg");
        card.style.setProperty("--rx", ((0.5 - y) * 5 * k).toFixed(2) + "deg");
        card.classList.add("is-tilt");
      });
    };
    const out = () => { clear(last); last = null; };
    document.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", out);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", out);
      out();
    };
  }, []);
  useEffect(() => {
    if (!sheet && !menu) return;
    const onKey = (e) => { if (e.key === "Escape") { setSheet(false); setMenu(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet, menu]);
  const toggle = () => applyTheme(theme === "dark" ? "light" : "dark");
  const overview = pathname === "/dashboard";
  const current = pages.find(([p]) => p === pathname);
  const intro = intros[pathname];
  return (
    <div className="public-site app-shell">
      <ScrollProgress />
      <ScrollAtmosphere />
      <a className="skip-link" href="#workspace-main">
        Skip to content
      </a>
      <header className={"public-header app-header" + (scrolled ? " is-scrolled" : "")}>
        <div className="header-inner">
          <Link className="wordmark" href="/dashboard" aria-label="AyuSphere overview">
            <Brand />
          </Link>
          <nav className="site-links app-links" aria-label="Workspace">
            {mainLinks.map((path) => {
              const [, label] = pages.find(([p]) => p === path);
              const on = pathname === path;
              return (
                <Link key={path} href={path} aria-current={on ? "page" : undefined}>
                  {on && <motion.span layoutId="top-pill" className="top-pill" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <span>{label.replace("Find hospitals", "Hospitals")}</span>
                </Link>
              );
            })}
            <div className="more-wrap">
              <button type="button" className={"more-toggle" + (mainLinks.includes(pathname) ? "" : " is-on")} aria-expanded={menu} aria-controls="more-menu" onClick={() => setMenu((v) => !v)}>
                {mainLinks.includes(pathname) || !current ? "More" : current[1]} <Icon name="grid" size={15} />
              </button>
              <AnimatePresence>
                {menu && (
                  <motion.div id="more-menu" className="more-pop" initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.97 }} transition={{ duration: 0.2 }}>
                    {pages.filter(([p]) => !mainLinks.includes(p)).map(([path, label], i) => (
                      <Link key={path} href={path} aria-current={pathname === path ? "page" : undefined} onClick={() => setMenu(false)}>
                        <AnimatedIcon name={(intros[path] || ["shield"])[0]} size={30} className="pop-art" />
                        <span>{label}</span>
                      </Link>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>
          <div className="header-actions">
            <a className="call-link" href="tel:112">
              <span className="live-dot red" aria-hidden="true" />
              <span>Call 112 <small>· India</small></span>
            </a>
            <motion.button
              type="button"
              title={theme === "dark" ? "Use light theme" : "Use dark theme"}
              aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}
              className="icon-button"
              onClick={toggle}
              whileTap={{ rotate: 180, scale: 0.9 }}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
            </motion.button>
            <button type="button" onClick={logout} aria-label="Sign out" className="header-signin signout-pill">
              <span>Sign out</span> <Icon name="exit" size={16} />
            </button>
          </div>
        </div>
      </header>
      <motion.main
        className="workspace-main app-main"
        id="workspace-main"
        key={pathname}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      >
        {!overview && (
          <section className="page-hero" aria-labelledby="page-title">
            <Parallax glow speed={0.1} className="section-glow" />
            <Parallax glow speed={0.35} className="glow-field f1" />
            <Parallax glow speed={-0.25} className="glow-field f2" />
            <Parallax glow speed={0.2} className="glow-field f3" />
            <div className="page-hero-copy">
              <Link href="/dashboard" className="hero-label back-pill">
                <Icon name="back" size={15} /> Back to overview
              </Link>
              <h1 id="page-title">
                <span className="sr-only">{title}. </span>
                <span aria-hidden="true" className="headline">
                  {(intro ? intro[1] : title).split(" ").map((word, i) => (
                    <motion.span key={pathname + word + i} className="word" initial={{ opacity: 0, y: "0.6em", rotateX: -60 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ delay: 0.1 + i * 0.1, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
                      {word}
                    </motion.span>
                  ))}
                  {intro && (
                    <motion.em className="headline-shine" initial={{ opacity: 0, y: "0.5em" }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}>
                      {intro[2]}
                    </motion.em>
                  )}
                </span>
              </h1>
              {intro && <p className="hero-description">{intro[3]}</p>}
            </div>
            {intro && (
              <div className="page-hero-art" aria-hidden="true">
                <span className="art-ring r1" /><span className="art-ring r2" /><span className="art-glow" />
                <AnimatedIcon name={intro[0]} size={120} className="hero-art" />
              </div>
            )}
          </section>
        )}
        <div className={overview ? "app-content overview-content" : "app-content workspace"}>
          <div className="page-stack">{children}</div>
        </div>
        <footer className="site-footer app-footer">
          <Link href="/dashboard" className="wordmark"><Brand /></Link>
          <nav className="owner-links" aria-label="Account">
            <Link href="/privacy">Privacy</Link>
            <Link href="/delete-account">Delete account</Link>
          </nav>
        </footer>
      </motion.main>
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
