"use client";
import { useState, useEffect, Suspense } from "react";
import { useAuth } from "./contexts/AuthContext";
import Link from "next/link";
import { Brand, Icon } from "./components/CareIcon";
import HeartPlate from "./components/HeartPlate";
import { useSearchParams } from "next/navigation";
import { API_URL, fetchWithRetry, getNetworkErrorMessage } from "./lib/api";

function HomeContent() {
  const searchParams = useSearchParams();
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

  const resetState = (mode) => {
    setAuthMode(mode);
    setIsOtpSent(false);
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
        if (!res.ok) throw new Error(data.detail || "Login failed");

        login(destination);
      } else if (authMode === "signup") {
        if (!isOtpSent) {
          const res = await fetchWithRetry(`${API_URL}/auth/signup`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
          });
          const data = await parseResponse(res);
          if (!res.ok) {
            if (Array.isArray(data.detail))
              throw new Error(data.detail[0]?.msg || "Signup failed");
            throw new Error(data.detail || "Signup failed");
          }

          setIsOtpSent(true);
          setSuccess("OTP sent to your email! (Check spam folder too)");
        } else {
          const res = await fetchWithRetry(`${API_URL}/auth/verify-signup`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password, otp }),
          });
          const data = await parseResponse(res);
          if (!res.ok) {
            if (Array.isArray(data.detail))
              throw new Error(data.detail[0]?.msg || "Verification failed");
            throw new Error(data.detail || "Verification failed");
          }

          setSuccess("Account created and verified!");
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
          if (!res.ok)
            throw new Error(data.detail || "Failed to send reset email");

          setIsOtpSent(true);
          setSuccess(
            "If the account exists, an OTP has been sent to your email.",
          );
        } else {
          const res = await fetchWithRetry(`${API_URL}/auth/reset-password`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, otp, new_password: newPassword }),
          });
          const data = await parseResponse(res);
          if (!res.ok) {
            if (Array.isArray(data.detail))
              throw new Error(data.detail[0]?.msg || "Password reset failed");
            throw new Error(data.detail || "Password reset failed");
          }

          setSuccess("Password updated successfully! Please login.");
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
  const tools = [
    {
      icon: "id",
      title: "Medical ID",
      detail:
        "Keep allergies, medicines and health conditions in a card you can show to a clinician.",
      path: "/medical-id",
    },
    {
      icon: "people",
      title: "Trusted contacts",
      detail:
        "Keep the right numbers close and choose when to share your location by text.",
      path: "/contacts",
    },
    {
      icon: "map",
      title: "Hospital directory",
      detail:
        "Find nearby facilities, open directions and call a listed number before you travel.",
      path: "/hospitals",
    },
  ];
  function choose(path) {
    setDestination(path);
    if (authMode !== "login") resetState("login");
  }
  return (
    <div className="public-site">
      <a className="skip-link" href="#access">
        Skip to sign in
      </a>
      <header className="public-header">
        <div className="header-inner">
          <a href="#top" className="wordmark" aria-label="AyuSphere home">
            <Brand />
          </a>
          <nav className="site-links" aria-label="Website navigation">
            <a href="#care-tools">Care tools</a>
            <Link href="/privacy">Privacy</Link>
          </nav>
          <div className="header-actions">
            <a href="tel:112" className="call-link">
              <Icon name="call" size={16} />
              <span>
                Call 112 <small>· India</small>
              </span>
            </a>
            <a
              href="#access"
              className="header-signin"
              onClick={() => choose("/dashboard")}
            >
              Sign in <Icon name="arrow" size={16} />
            </a>
          </div>
        </div>
      </header>
      <main id="top" className="public-main">
        <section className="landing-hero" aria-labelledby="hero-title">
          <div className="hero-inner">
            <div className="hero-copy">
              <p className="eyebrow hero-label">
                <span /> Personal health workspace
              </p>
              <h1 id="hero-title">
                Care starts
                <br />
                <em>before the call.</em>
              </h1>
              <p className="hero-description">
                Keep your medical ID, the people you trust, and a map to nearby
                care in one place.
              </p>
              <div className="hero-actions">
                <a
                  className="btn hero-primary"
                  href="#access"
                  onClick={() => choose("/dashboard")}
                >
                  Open my workspace <Icon name="arrow" size={18} />
                </a>
                <a className="hero-secondary" href="#care-tools">
                  Explore care tools <span aria-hidden="true">↓</span>
                </a>
              </div>
            </div>
            <HeartPlate />
          </div>
        </section>
        <section
          className="landing-section tools-section"
          id="care-tools"
          aria-labelledby="tools-title"
        >
          <div className="section-heading">
            <h2 id="tools-title">Your care tools</h2>
            <span className="section-rule" />
          </div>
          <div className="feature-grid">
            {tools.map((item) => (
              <a
                href="#access"
                className="feature"
                key={item.path}
                onClick={() => choose(item.path)}
              >
                <span className={"feature-icon icon-" + item.icon}>
                  <Icon name={item.icon} size={28} />
                </span>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.detail}</p>
                </div>
                <Icon name="northeast" size={17} />
              </a>
            ))}
          </div>
        </section>
        <section
          id="access"
          tabIndex="-1"
          className="landing-section access-section"
          aria-labelledby="access-title"
        >
          <div className="access-intro">
            <span className="eyebrow">
              <Icon name="lock" size={15} /> Account access
            </span>
            <h2>
              Your personal
              <br />
              <em>care space.</em>
            </h2>
            <p>
              Sign in to manage your details. You can open the emergency dialer
              without an account.
            </p>
            <div className="dial-note">
              <Icon name="call" />
              <div>
                <a href="tel:112">Call 112 in India</a>
                <p>
                  Use a phone if your computer cannot place calls. Outside
                  India, dial your local emergency number. AyuSphere does not
                  dispatch ambulances.
                </p>
              </div>
            </div>
          </div>
          <div className="auth-panel">
            <h2 id="access-title">{title}</h2>
            <p>{subtitle}</p>
            {error && (
              <div role="alert" className="alert alert-error">
                {error}
              </div>
            )}
            {success && (
              <div role="status" className="alert alert-success">
                {success}
              </div>
            )}
            <form onSubmit={handleSubmit}>
              {(!isOtpSent || loginMode) && (
                <div className="form-group">
                  <label htmlFor="auth-email">Email address</label>
                  <input
                    id="auth-email"
                    type="email"
                    className="form-control"
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              )}
              {(loginMode || (signup && !isOtpSent)) && (
                <div className="form-group">
                  <div className="field-heading">
                    <label htmlFor="auth-password">Password</label>
                    {loginMode && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => resetState("forgot")}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    id="auth-password"
                    type="password"
                    className="form-control"
                    required
                    minLength={loginMode ? 1 : 8}
                    autoComplete={
                      loginMode ? "current-password" : "new-password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              )}
              {isOtpSent && !loginMode && (
                <div className="form-group">
                  <label htmlFor="auth-code">Verification code</label>
                  <input
                    id="auth-code"
                    className="form-control"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    required
                    maxLength={6}
                    minLength={6}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                  />
                </div>
              )}
              {isOtpSent && authMode === "forgot" && (
                <div className="form-group">
                  <label htmlFor="auth-new">New password</label>
                  <input
                    id="auth-new"
                    className="form-control"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                  />
                </div>
              )}
              {((signup && !isOtpSent) ||
                (authMode === "forgot" && isOtpSent)) && (
                <p className="field-help">
                  Use at least 8 characters including an uppercase letter, a
                  lowercase letter and a number.
                </p>
              )}
              <button
                className="btn btn-primary auth-submit"
                type="submit"
                disabled={loading}
              >
                {loading ? "Please wait…" : label}
                <Icon name="arrow" size={17} />
              </button>
            </form>
            <button
              type="button"
              className="text-button auth-switch"
              onClick={() => resetState(loginMode ? "signup" : "login")}
            >
              {loginMode ? "Create a new account" : "Back to sign in"}
            </button>
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <Brand />
        <nav
          className="owner-links"
          aria-label="Project and account information"
        >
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

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="loading-screen">
          Opening AyuSphere… <a href="tel:112">Call 112 in India</a>
        </main>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
