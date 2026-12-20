"use client";
import { useState, useEffect, useRef, Suspense } from "react";
import { useAuth } from "./contexts/AuthContext";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Brand, Icon } from "./components/CareIcon";
import HeartStage from "./components/HeartStage";
import { Parallax, Reveal, ScrollAtmosphere, ScrollProgress, Stagger, Tilt } from "./components/Motion";
import AnimatedIcon from "./components/AnimatedIcon";
import { useSearchParams } from "next/navigation";
import { applyTheme, useTheme } from "./components/useTheme";
import { API_URL, fetchWithRetry, friendlyMessage, getNetworkErrorMessage } from "./lib/api";

const tools = [
  { art: "id", icon: "id", tone: "blue", title: "Medical ID", detail: "Allergies, medicines and conditions on a card you can show a clinician in seconds.", path: "/medical-id" },
  { art: "people", icon: "people", tone: "coral", title: "Trusted contacts", detail: "Keep the right numbers close and choose when to text them your location.", path: "/contacts" },
  { art: "map", icon: "map", tone: "sky", title: "Hospital map", detail: "Find nearby facilities, get directions and call a listed number before you travel.", path: "/hospitals" },
  { art: "symptom", icon: "pin", tone: "violet", title: "Symptom checker", detail: "Turn what you feel into a clear visit summary and the right department.", path: "/symptom-checker" },
  { art: "gauge", icon: "notes", tone: "amber", title: "Measurement review", detail: "Check blood pressure ranges and BMI against trusted references.", path: "/risk-assessment" },
  { art: "chat", icon: "guide", tone: "sky", title: "Health chat", detail: "Ask how to find care or use your workspace, any time.", path: "/chatbot" },
];
const steps = [
  ["Save what matters", "Add your blood type, allergies, medicines and the people to call.", "shield"],
  ["Find care fast", "Search a city or share your location to see hospitals on a live map.", "map"],
  ["Reach your people", "Confirm one alert and your saved contacts get your location by SMS.", "people"],
];
const ticker = [
  { label: "Medical ID", icon: "id", path: "/medical-id" },
  { label: "Trusted contacts", icon: "people", path: "/contacts" },
  { label: "Hospital map", icon: "map", path: "/hospitals" },
  { label: "Location alerts", icon: "alert", path: "/dashboard" },
  { label: "Symptom checker", icon: "symptom", path: "/symptom-checker" },
  { label: "Visit notes", icon: "notes", path: "/risk-assessment" },
  { label: "Works on phone and web", icon: "devices", href: "#how" },
  { label: "Dark and light themes", icon: "theme", action: "theme" },
];
const headline = ["Care", "starts"];

function HomeContent() {
  const searchParams = useSearchParams();
  const heroRef = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress: heroP } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heartY = useTransform(heroP, [0, 1], [0, 160]);
  const heartScale = useTransform(heroP, [0, 1], [1, 0.84]);
  const heartTurn = useTransform(heroP, [0, 1], [0, 14]);
  const copyY = useTransform(heroP, [0, 1], [0, -90]);
  const copyFade = useTransform(heroP, [0, 0.8], [1, 0.15]);
  const initialMode =
    searchParams.get("mode") === "signup" ? "signup" : "login";
  const [destination, setDestination] = useState("/dashboard");
  const [authMode, setAuthMode] = useState(initialMode); // login | signup | forgot
  const [isOtpSent, setIsOtpSent] = useState(false);

  useEffect(() => {
    if (searchParams.get("mode") === "signup") {
      setAuthMode("signup");
      document.getElementById("access")?.scrollIntoView();
    }
  }, [searchParams]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // The free API host sleeps when idle, so the first request can take a while.
  useEffect(() => {
    if (!loading) { setSlow(false); return; }
    const timer = window.setTimeout(() => setSlow(true), 6000);
    return () => window.clearTimeout(timer);
  }, [loading]);
  const { login } = useAuth();

  const parseResponse = async (res) => {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(
        "The service could not confirm this request. Please try again.",
      );
    }
  };

  const detail = (data, fallback) => {
    const value = data?.detail;
    if (Array.isArray(value)) return [...new Set(value.map((item) => friendlyMessage(item?.msg)).filter(Boolean))].join(" ") || fallback;
    return typeof value === "string" && value ? value : fallback;
  };

  const resetState = (mode) => {
    setAuthMode(mode);
    setIsOtpSent(false);
    setShowPassword(false);
    setError("");
    setSuccess("");
    setOtp("");
    if (mode === "login") {
      setPassword("");
      setNewPassword("");
    } else if (mode === "forgot") {
      setPassword("");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      if (authMode === "login") {
        const formData = new URLSearchParams();
        formData.append("username", email);
        formData.append("password", password);

        const res = await fetchWithRetry(`${API_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: formData,
        });

        const data = await parseResponse(res);
        if (!res.ok) throw new Error(detail(data, "Sign in failed. Please try again."));

        login(destination);
      } else if (authMode === "signup") {
        if (!isOtpSent) {
          const res = await fetchWithRetry(`${API_URL}/auth/signup`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
          });
          const data = await parseResponse(res);
          if (!res.ok) throw new Error(detail(data, "Could not start sign up."));

          setIsOtpSent(true);
          setSuccess("We sent a six-digit code to " + email.trim() + ". It can take a minute, so check spam too.");
        } else {
          const res = await fetchWithRetry(`${API_URL}/auth/verify-signup`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password, otp }),
          });
          const data = await parseResponse(res);
          if (!res.ok) throw new Error(detail(data, "Verification failed."));

          setSuccess("Account created. Opening your workspace…");
          login(destination);
        }
      } else if (authMode === "forgot") {
        if (!isOtpSent) {
          const res = await fetchWithRetry(`${API_URL}/auth/forgot-password`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email }),
          });
          const data = await parseResponse(res);
          if (!res.ok) throw new Error(detail(data, "Could not send a reset code."));

          setIsOtpSent(true);
          setSuccess("If an account uses " + email.trim() + ", a six-digit code is on its way.");
        } else {
          const res = await fetchWithRetry(`${API_URL}/auth/reset-password`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, otp, new_password: newPassword }),
          });
          const data = await parseResponse(res);
          if (!res.ok) throw new Error(detail(data, "Password reset failed."));

          setSuccess("Password updated. Sign in with your new password.");
          setTimeout(() => resetState("login"), 2000);
        }
      }
    } catch (err) {
      if (err instanceof TypeError && err.message.includes("fetch")) {
        setError(getNetworkErrorMessage(err));
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const loginMode = authMode === "login";
  const signup = authMode === "signup";
  const title = loginMode
    ? "Sign in"
    : signup
      ? isOtpSent
        ? "Verify your email"
        : "Create an account"
      : isOtpSent
        ? "Choose a new password"
        : "Reset your password";
  const subtitle = isOtpSent
    ? "Enter the six-digit code from your email."
    : loginMode
      ? "Open your personal health workspace."
      : signup
        ? "Save your medical ID and trusted contacts."
        : "Enter the email address you use for AyuSphere.";
  const label = loginMode
    ? "Sign in"
    : isOtpSent
      ? signup
        ? "Verify and create account"
        : "Update password"
      : signup
        ? "Continue"
        : "Send reset code";
  async function resendCode() {
    if (loading) return;
    setLoading(true); setError(""); setSuccess("");
    try {
      const signupFlow = authMode === "signup";
      const res = await fetchWithRetry(`${API_URL}/auth/${signupFlow ? "signup" : "forgot-password"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(signupFlow ? { email, password } : { email }),
      });
      const data = await parseResponse(res);
      if (!res.ok) throw new Error(detail(data, "Could not send a new code."));
      setOtp("");
      setSuccess("A new code is on its way to " + email.trim() + ".");
    } catch (err) {
      setError(err instanceof TypeError ? getNetworkErrorMessage(err) : err.message);
    } finally {
      setLoading(false);
    }
  }
  function changeEmail() {
    setIsOtpSent(false); setOtp(""); setError(""); setSuccess("");
  }
  function choose(path) {
    setDestination(path);
    if (authMode !== "login") resetState("login");
  }
  function startSignup() {
    setDestination("/dashboard");
    resetState("signup");
  }
  return (
    <div className="public-site" id="top">
      <a className="skip-link" href="#access">
        Skip to sign in
      </a>
      <ScrollAtmosphere />
      <ScrollProgress />
      <SiteHeader onSignIn={() => choose("/dashboard")} />
      <main>
        <section ref={heroRef} className="landing-hero" aria-labelledby="hero-title">
          <div className="hero-inner">
            <motion.div className="hero-copy" style={reduce ? undefined : { y: copyY, opacity: copyFade }}>
              <motion.p className="hero-label" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                <span className="live-dot" aria-hidden="true" /> Personal health workspace
              </motion.p>
              <h1 id="hero-title">
                <span className="sr-only">Care starts before the call.</span>
                <span aria-hidden="true" className="headline">
                  {headline.map((word, i) => (
                    <motion.span key={word} className="word" initial={{ opacity: 0, y: "0.6em", rotateX: -60 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ delay: 0.15 + i * 0.12, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
                      {word}
                    </motion.span>
                  ))}
                  <motion.em initial={{ opacity: 0, y: "0.5em" }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}>
                    before the call.
                  </motion.em>
                </span>
              </h1>
              <motion.p className="hero-description" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
                Your medical ID, the people you trust and a live map to nearby care, in one calm place on your phone and the web.
              </motion.p>
              <motion.div className="hero-actions" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.85 }}>
                <a className="btn btn-glow" href="#access" onClick={() => choose("/dashboard")}>
                  Open my workspace <Icon name="arrow" size={18} />
                </a>
                <a className="btn btn-ghost" href="#access" onClick={startSignup}>
                  Create a free account
                </a>
              </motion.div>
              <motion.a href="tel:112" className="hero-sos" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.05 }}>
                <span className="sos-ring" aria-hidden="true"><Icon name="call" size={16} /></span>
                <span>
                  <strong>Emergency? Call 112</strong>
                  <small>No account needed · India</small>
                </span>
              </motion.a>
            </motion.div>
            <motion.div className="hero-visual" style={reduce ? undefined : { y: heartY, scale: heartScale, rotateX: heartTurn, transformPerspective: 1200 }}>
              <HeartStage
                satellites={[
                  { icon: "id", label: "Medical ID", shape: "hex", onClick: () => choose("/medical-id") },
                  { icon: "pin", label: "Nearby care", shape: "orb", onClick: () => choose("/hospitals") },
                  { icon: "people", label: "Trusted contacts", shape: "card", onClick: () => choose("/contacts") },
                ]}
              />
            </motion.div>
          </div>
          <a href="#care-tools" className="scroll-cue" aria-label="Scroll to care tools">
            <span />
          </a>
        </section>

        <nav className="ticker" aria-label="AyuSphere features">
          <div className="ticker-track">
            {[0, 1].map((copy) =>
              ticker.map((item) => {
                const hidden = copy === 1;
                const common = {
                  key: copy + item.label,
                  className: "tick-chip",
                  "aria-hidden": hidden || undefined,
                  tabIndex: hidden ? -1 : undefined,
                };
                const inner = (
                  <>
                    <AnimatedIcon name={item.icon} size={30} className="tick-art" />
                    <span>{item.label}</span>
                  </>
                );
                if (item.action === "theme")
                  return (
                    <button
                      type="button"
                      {...common}
                      onClick={() => applyTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light")}
                    >
                      {inner}
                    </button>
                  );
                return (
                  <a {...common} href={item.href || "#access"} onClick={item.path ? () => choose(item.path) : undefined}>
                    {inner}
                  </a>
                );
              })
            )}
          </div>
        </nav>

        <section className="landing-section tools-section" id="care-tools" aria-labelledby="tools-title">
          <Parallax glow speed={0.1} className="section-glow" />
          <Parallax glow speed={0.35} className="glow-field f1" />
          <Parallax glow speed={-0.25} className="glow-field f2" />
          <Parallax glow speed={0.2} className="glow-field f3" />
          <Parallax glow speed={-0.4} className="glow-field f4" />
          <Reveal className="section-heading">
            <p className="eyebrow">Everything in one place</p>
            <h2 id="tools-title">
              Your care tools, <em className="headline-shine">ready when you are.</em>
            </h2>
          </Reveal>
          <Stagger className="feature-grid">
            {tools.map((item) => (
              <Tilt as="a" href="#access" className={"feature tone-" + item.tone} key={item.path} onClick={() => choose(item.path)}>
                <AnimatedIcon name={item.art} className="feature-art" />
                <h3>{item.title}</h3>
                <p>{item.detail}</p>
                <span className="feature-go">
                  Open <Icon name="northeast" size={15} />
                </span>
              </Tilt>
            ))}
          </Stagger>
        </section>

        <HowItWorks />

        <section id="access" tabIndex="-1" className="landing-section access-section" aria-labelledby="access-title">
          <Parallax glow speed={0.25} className="glow-field f1" />
          <Parallax glow speed={-0.2} className="glow-field f3" />
          <Reveal className="access-intro">
            <span className="eyebrow">
              <Icon name="lock" size={15} /> Account access
            </span>
            <h2>
              Your personal <em>care space.</em>
            </h2>
            <p>Sign in to manage your details. You can open the emergency dialer without an account.</p>
            <div className="dial-note">
              <span className="sos-ring" aria-hidden="true"><Icon name="call" /></span>
              <div>
                <a href="tel:112">Call 112 in India</a>
                <p>Use a phone if your computer cannot place calls. Outside India, dial your local emergency number. AyuSphere does not dispatch ambulances.</p>
              </div>
            </div>
          </Reveal>
          <Reveal className="auth-panel" delay={0.1}>
            {authMode !== "forgot" && !isOtpSent && (
              <div className="segmented" role="group" aria-label="Choose sign in or sign up">
                {[["login", "Sign in"], ["signup", "Create account"]].map(([mode, text]) => (
                  <button key={mode} type="button" aria-pressed={authMode === mode} onClick={() => authMode !== mode && resetState(mode)}>
                    {authMode === mode && <motion.span layoutId="seg-pill" className="seg-pill" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                    <span>{text}</span>
                  </button>
                ))}
              </div>
            )}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={authMode + String(isOtpSent)} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.28 }}>
                <h2 id="access-title">{title}</h2>
                <p className="auth-sub">{subtitle}</p>
              </motion.div>
            </AnimatePresence>
            <AnimatePresence>
              {error && (
                <motion.div role="alert" className="alert alert-error" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                  {error}
                </motion.div>
              )}
              {success && (
                <motion.div role="status" className="alert alert-success" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                  {success}
                </motion.div>
              )}
            </AnimatePresence>
            <form onSubmit={handleSubmit}>
              {(!isOtpSent || loginMode) && (
                <div className="form-group">
                  <label htmlFor="auth-email">Email address</label>
                  <input id="auth-email" type="email" className="form-control" placeholder="you@example.com" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              )}
              {(loginMode || (signup && !isOtpSent)) && (
                <div className="form-group">
                  <div className="field-heading">
                    <label htmlFor="auth-password">Password</label>
                    {loginMode && (
                      <button type="button" className="text-button" onClick={() => resetState("forgot")}>
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="pw-field">
                    <input id="auth-password" type={showPassword ? "text" : "password"} className="form-control" required minLength={loginMode ? 1 : 8} autoComplete={loginMode ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
                    <button type="button" className="pw-toggle" aria-controls="auth-password" aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
              )}
              {isOtpSent && !loginMode && (
                <div className="form-group">
                  <label htmlFor="auth-code">Verification code</label>
                  <input id="auth-code" className="form-control otp-input" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} required maxLength={6} minLength={6} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" placeholder="••••••" />
                </div>
              )}
              {isOtpSent && !loginMode && (
                <div className="code-actions">
                  <button type="button" className="text-button" disabled={loading} onClick={resendCode}>Send a new code</button>
                  <button type="button" className="text-button" disabled={loading} onClick={changeEmail}>Change email</button>
                </div>
              )}
              {isOtpSent && authMode === "forgot" && (
                <div className="form-group">
                  <label htmlFor="auth-new">New password</label>
                  <div className="pw-field">
                    <input id="auth-new" className="form-control" type={showPassword ? "text" : "password"} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
                    <button type="button" className="pw-toggle" aria-controls="auth-new" aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
              )}
              {((signup && !isOtpSent) || (authMode === "forgot" && isOtpSent)) && (
                <p className="field-help">Use at least 8 characters including an uppercase letter, a lowercase letter and a number.</p>
              )}
              <motion.button className="btn btn-glow auth-submit" type="submit" disabled={loading} whileTap={{ scale: 0.97 }}>
                {loading ? <span className="spinner" aria-hidden="true" /> : null}
                {loading ? "Please wait…" : label}
                {!loading && <Icon name="arrow" size={17} />}
              </motion.button>
              {slow && (
                <p className="field-help" role="status">Waking up the secure service. The first request can take up to a minute.</p>
              )}
            </form>
            {(authMode === "forgot" || isOtpSent) && (
              <button type="button" className="text-button auth-switch" onClick={() => resetState("login")}>
                Back to sign in
              </button>
            )}
          </Reveal>
        </section>
      </main>
      <footer className="site-footer">
        <Brand />
        <nav className="owner-links" aria-label="Project and account information">
          <a href="https://www.linkedin.com/in/ayush13harsh/" rel="noreferrer">
            Ayush Harsh
          </a>
          <a href="https://www.instagram.com/ayustance/" rel="noreferrer">
            Instagram
          </a>
          <a href="mailto:ayush13032003harsh@gmail.com">Email</a>
          <Link href="/privacy">Privacy</Link>
          <Link href="/delete-account">Delete account</Link>
        </nav>
      </footer>
    </div>
  );
}

function SiteHeader({ onSignIn }) {
  const [scrolled, setScrolled] = useState(false);
  const theme = useTheme();
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header className={"public-header" + (scrolled ? " is-scrolled" : "")}>
      <div className="header-inner">
        <a href="#top" className="wordmark" aria-label="AyuSphere home">
          <Brand />
        </a>
        <nav className="site-links" aria-label="Website navigation">
          <a href="#care-tools">Care tools</a>
          <a href="#how">How it works</a>
          <Link href="/privacy">Privacy</Link>
        </nav>
        <div className="header-actions">
          <a href="tel:112" className="call-link">
            <span className="live-dot red" aria-hidden="true" />
            <span>
              Call 112 <small>· India</small>
            </span>
          </a>
          <motion.button
            type="button"
            className="icon-button"
            aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}
            title={theme === "dark" ? "Use light theme" : "Use dark theme"}
            onClick={() => applyTheme(theme === "dark" ? "light" : "dark")}
            whileTap={{ rotate: 180, scale: 0.9 }}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
          </motion.button>
          <a href="#access" className="header-signin" onClick={onSignIn}>
            Sign in <Icon name="arrow" size={16} />
          </a>
        </div>
      </div>
    </header>
  );
}

function HowItWorks() {
  const { scrollYProgress } = useScroll();
  const fill = useTransform(scrollYProgress, [0.25, 0.7], ["0%", "100%"]);
  return (
    <section className="landing-section how-section" id="how" aria-labelledby="how-title">
      <Parallax glow speed={0.1} className="section-glow" />
      <Parallax glow speed={0.3} className="glow-field f2" />
      <Parallax glow speed={-0.3} className="glow-field f3" />
      <Reveal className="section-heading">
        <p className="eyebrow">How it works</p>
        <h2 id="how-title">
          Three steps, <em className="headline-shine">set up once.</em>
        </h2>
      </Reveal>
      <div className="how-steps">
        <div className="how-line" aria-hidden="true">
          <motion.i style={{ width: fill }} />
        </div>
        {steps.map(([title, text, art], i) => (
          <Tilt key={title} className="how-step" standalone delay={i * 0.12} max={8}>
            <div className="how-top">
              <span className="how-num">0{i + 1}</span>
              <AnimatedIcon name={art} size={52} className="how-art" />
            </div>
            <h3>{title}</h3>
            <p>{text}</p>
          </Tilt>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="loading-screen">
          <span className="loader-orb" aria-hidden="true" />
          Opening AyuSphere… <a href="tel:112">Call 112 in India</a>
        </main>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
