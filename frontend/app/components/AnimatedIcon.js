"use client";
// Colourful animated icons for feature cards. Each one is a small layered SVG
// scene with its own gradient and a looping micro-animation (CSS, so it costs
// nothing in JS and stops for people who ask for reduced motion). The tile
// floats in front of its card in 3D.

import { useId } from "react";

const PALETTES = {
  id: ["#ff6b81", "#e11d48"],
  people: ["#f9a8d4", "#c084fc"],
  map: ["#5eead4", "#38bdf8"],
  symptom: ["#fdba74", "#f43f5e"],
  gauge: ["#fcd34d", "#f97316"],
  chat: ["#a5b4fc", "#8b5cf6"],
  chart: ["#fda4af", "#fb7185"],
  alert: ["#fca5a5", "#ef4444"],
  notes: ["#fde68a", "#f59e0b"],
  devices: ["#93c5fd", "#6366f1"],
  theme: ["#fcd34d", "#a78bfa"],
  shield: ["#fda4af", "#e11d48"],
  pin: ["#5eead4", "#38bdf8"],
};

function Scene({ name, g, s }) {
  switch (name) {
    case "id":
      return (
        <>
          <rect x="10" y="16" width="44" height="32" rx="7" fill={`url(#${g})`} />
          <rect x="10" y="16" width="44" height="32" rx="7" fill="url(#gloss)" />
          <circle cx="22" cy="29" r="5" fill="#fff" opacity=".95" />
          <path d="M14 41c1.5-4 4.5-5.5 8-5.5s6.5 1.5 8 5.5" fill="#fff" opacity=".9" />
          <path className="ai-draw" d="M33 31h4l2-4 3 8 2-4h4" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="33" y="38" width="15" height="2.6" rx="1.3" fill="#fff" opacity=".6" />
        </>
      );
    case "people":
      return (
        <>
          <circle className="ai-ripple" cx="32" cy="34" r="20" fill="none" stroke={`url(#${s})`} strokeWidth="2" />
          <circle cx="24" cy="25" r="7" fill={`url(#${g})`} />
          <path d="M11 47c1.6-7 6.6-10 13-10s11.4 3 13 10Z" fill={`url(#${g})`} />
          <circle className="ai-float" cx="41" cy="23" r="6" fill={`url(#${s})`} />
          <path className="ai-float" d="M32 45c1.4-6 5-8.6 9-8.6s8 2.6 9.4 8.6Z" fill={`url(#${s})`} />
          <circle cx="50" cy="15" r="4" fill="#fff">
            <animate attributeName="r" values="3.4;4.4;3.4" dur="2.4s" repeatCount="indefinite" />
          </circle>
        </>
      );
    case "map":
    case "pin":
      return (
        <>
          <path d="M8 22l14-6 20 6 14-6v28l-14 6-20-6-14 6Z" fill={`url(#${s})`} opacity=".55" />
          <path d="M22 16v28M42 22v28" stroke="#fff" strokeOpacity=".5" strokeWidth="1.5" />
          <ellipse className="ai-shadow" cx="32" cy="46" rx="7" ry="2.2" fill="#000" opacity=".25" />
          <g className="ai-bounce">
            <path d="M32 10c-7.2 0-12 5.3-12 11.8 0 8 12 19.2 12 19.2s12-11.2 12-19.2C44 15.3 39.2 10 32 10Z" fill={`url(#${g})`} />
            <path d="M32 10c-7.2 0-12 5.3-12 11.8 0 8 12 19.2 12 19.2s12-11.2 12-19.2C44 15.3 39.2 10 32 10Z" fill="url(#gloss)" />
            <circle cx="32" cy="22" r="4.6" fill="#fff" />
          </g>
        </>
      );
    case "symptom":
      return (
        <>
          <circle cx="28" cy="28" r="15" fill={`url(#${g})`} />
          <circle cx="28" cy="28" r="15" fill="url(#gloss)" />
          <path className="ai-draw" d="M17 28h5l3-6 4 12 3-6h4" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M39 39l11 11" stroke={`url(#${s})`} strokeWidth="6" strokeLinecap="round" />
          <circle className="ai-ripple" cx="28" cy="28" r="18" fill="none" stroke={`url(#${s})`} strokeWidth="1.6" />
        </>
      );
    case "gauge":
      return (
        <>
          <path d="M10 42a22 22 0 0 1 44 0" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="7" strokeLinecap="round" />
          <path d="M10 42a22 22 0 0 1 44 0" fill="none" stroke={`url(#${g})`} strokeWidth="7" strokeLinecap="round" strokeDasharray="70" className="ai-arc" />
          <g className="ai-needle" style={{ transformOrigin: "32px 42px" }}>
            <path d="M32 42 44 26" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          </g>
          <circle cx="32" cy="42" r="4.5" fill={`url(#${s})`} />
          <rect x="22" y="48" width="20" height="4" rx="2" fill="#fff" opacity=".55" />
        </>
      );
    case "chat":
      return (
        <>
          <path d="M8 16a6 6 0 0 1 6-6h24a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H22l-8 7v-7a6 6 0 0 1-6-6Z" fill={`url(#${g})`} />
          <path d="M8 16a6 6 0 0 1 6-6h24a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H22l-8 7v-7a6 6 0 0 1-6-6Z" fill="url(#gloss)" />
          <circle className="ai-dot d1" cx="18" cy="23" r="2.6" fill="#fff" />
          <circle className="ai-dot d2" cx="26" cy="23" r="2.6" fill="#fff" />
          <circle className="ai-dot d3" cx="34" cy="23" r="2.6" fill="#fff" />
          <path className="ai-float" d="M30 40a5 5 0 0 1 5-5h16a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5v5l-6-5H35a5 5 0 0 1-5-5Z" fill={`url(#${s})`} />
        </>
      );
    case "chart":
      return (
        <>
          <rect x="10" y="12" width="44" height="40" rx="8" fill={`url(#${s})`} opacity=".35" />
          <rect className="ai-bar b1" x="16" y="30" width="7" height="16" rx="2" fill={`url(#${g})`} />
          <rect className="ai-bar b2" x="28.5" y="22" width="7" height="24" rx="2" fill={`url(#${g})`} />
          <rect className="ai-bar b3" x="41" y="16" width="7" height="30" rx="2" fill={`url(#${g})`} />
          <path className="ai-draw" d="M15 28l12-8 10 5 12-10" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case "alert":
      return (
        <>
          <circle className="ai-ripple" cx="32" cy="30" r="20" fill="none" stroke={`url(#${s})`} strokeWidth="2" />
          <circle className="ai-ripple r2" cx="32" cy="30" r="20" fill="none" stroke={`url(#${s})`} strokeWidth="2" />
          <path d="M32 12c-6.6 0-11 4.9-11 10.8 0 7.4 11 17.6 11 17.6s11-10.2 11-17.6C43 16.9 38.6 12 32 12Z" fill={`url(#${g})`} />
          <path d="M32 12c-6.6 0-11 4.9-11 10.8 0 7.4 11 17.6 11 17.6s11-10.2 11-17.6C43 16.9 38.6 12 32 12Z" fill="url(#gloss)" />
          <path d="M32 18v6m0 4v.5" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          <rect x="22" y="46" width="20" height="4" rx="2" fill={`url(#${s})`} opacity=".6" />
        </>
      );
    case "notes":
      return (
        <>
          <rect x="14" y="12" width="36" height="42" rx="6" fill={`url(#${g})`} />
          <rect x="14" y="12" width="36" height="42" rx="6" fill="url(#gloss)" />
          <rect x="24" y="8" width="16" height="8" rx="3" fill={`url(#${s})`} />
          <path className="ai-draw" d="M21 27h22M21 35h22M21 43h14" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        </>
      );
    case "devices":
      return (
        <>
          <rect x="8" y="14" width="38" height="26" rx="4" fill={`url(#${s})`} opacity=".7" />
          <rect x="12" y="18" width="30" height="18" rx="2" fill="#fff" opacity=".2" />
          <path d="M4 44h46" stroke={`url(#${s})`} strokeWidth="4" strokeLinecap="round" />
          <g className="ai-float">
            <rect x="38" y="24" width="18" height="30" rx="4" fill={`url(#${g})`} />
            <rect x="38" y="24" width="18" height="30" rx="4" fill="url(#gloss)" />
            <circle cx="47" cy="49" r="1.6" fill="#fff" />
          </g>
        </>
      );
    case "theme":
      return (
        <>
          <g className="ai-spin-slow" style={{ transformOrigin: "26px 30px" }}>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <path key={a} d="M26 12v4" stroke={`url(#${g})`} strokeWidth="3" strokeLinecap="round" transform={`rotate(${a} 26 30)`} />
            ))}
          </g>
          <circle cx="26" cy="30" r="10" fill={`url(#${g})`} />
          <path d="M50 38a13 13 0 1 1-12-18 10 10 0 0 0 12 18Z" fill={`url(#${s})`} />
          <path d="M50 38a13 13 0 1 1-12-18 10 10 0 0 0 12 18Z" fill="url(#gloss)" />
        </>
      );
    case "shield":
    default:
      return (
        <>
          <path d="M32 8 12 15v14c0 12 8.5 21.5 20 25 11.5-3.5 20-13 20-25V15Z" fill={`url(#${g})`} />
          <path d="M32 8 12 15v14c0 12 8.5 21.5 20 25 11.5-3.5 20-13 20-25V15Z" fill="url(#gloss)" />
          <path className="ai-draw" d="M23 31l6 6 12-13" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
  }
}

export default function AnimatedIcon({ name = "shield", size = 64, className = "" }) {
  const uid = useId().replace(/:/g, "");
  const [a, b] = PALETTES[name] || PALETTES.shield;
  const g = "g" + uid;
  const s = "s" + uid;
  return (
    <span className={"ai-tile " + className} style={{ "--ai-a": a, "--ai-b": b }} aria-hidden="true">
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <defs>
          <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={a} />
            <stop offset="1" stopColor={b} />
          </linearGradient>
          <linearGradient id={s} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={b} />
            <stop offset="1" stopColor={a} />
          </linearGradient>
          <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".35" />
            <stop offset=".5" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <Scene name={name} g={g} s={s} />
      </svg>
    </span>
  );
}
