"use client";
import { useState } from "react";

export default function AmbulanceTracker() {
  const [value, setValue] = useState("");
  const [showDemo, setShowDemo] = useState(false);
  const [step, setStep] = useState(0);
  const stages = [
    "At the ambulance station",
    "Travelling to pickup",
    "At the pickup point",
  ];
  let trackingUrl;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password)
      trackingUrl = url;
  } catch {}
  return (
    <details className="card tracker">
      <summary>Ambulance tracking</summary>
      <p>
        Your ambulance operator can confirm an assignment and may provide a
        tracking link. AyuSphere has no connected dispatch feed.
      </p>
      <label htmlFor="operator-link">Tracking link from your operator</label>
      <input
        className="form-control"
        type="url"
        id="operator-link"
        placeholder="https://"
        value={value}
        maxLength={2048}
        onChange={(e) => setValue(e.target.value)}
      />
      {trackingUrl ? (
        <a
          href={trackingUrl.href}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-outline"
        >
          Open {trackingUrl.hostname}
        </a>
      ) : (
        value && (
          <p role="status">
            Enter the complete HTTPS link supplied by your operator.
          </p>
        )
      )}
      <button
        className="text-button"
        aria-expanded={showDemo}
        onClick={() => setShowDemo(!showDemo)}
      >
        {showDemo ? "Close practice tracker" : "Explore a practice route"}
      </button>
      {showDemo && (
        <div className="practice-route">
          <strong>Practice route · fictional journey</strong>
          <svg viewBox="0 0 400 86" aria-hidden="true">
            <path
              d="M20 68H92L152 24h86l55 34h86"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeDasharray="5 5"
            />
            <circle
              cx={[20, 197, 379][step]}
              cy={[68, 24, 58][step]}
              r="9"
              fill="currentColor"
            />
          </svg>
          <p aria-live="polite">{stages[step]}</p>
          <button
            className="btn btn-outline"
            onClick={() => setStep((step + 1) % 3)}
          >
            {step === 2 ? "Restart practice" : "Next practice step"}
          </button>
        </div>
      )}
    </details>
  );
}
