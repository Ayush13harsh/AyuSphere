"use client";
// Hero visual: a realistic anatomical heart held inside a glass sphere, with
// two orbit rings that pass behind the sphere and come round in front of it.
// Each ring is drawn twice: its far half behind the sphere (dim) and its near
// half in front (bright), so the heart reads as sitting inside real 3D space.
// Pure image, SVG and CSS, so it works on every phone and in the Android
// WebView without WebGL. Reduced motion stops every animation.

import { useEffect, useRef } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion } from "framer-motion";

const ECG =
  "M0 30 L70 30 L80 30 L88 22 L96 30 L112 30 L120 36 L130 2 L140 50 L148 30 L168 30 L180 24 L194 30 L400 30";

// Two tilted orbits. rx/ry are the ellipse radii, tilt its angle.
const ORBITS = [
  { rx: 47, ry: 13, tilt: -16, dur: 14, dots: [{ cls: "dot-a" }, { cls: "dot-red", begin: -7 }] },
  { rx: 44, ry: 10, tilt: 22, dur: 19, dots: [{ cls: "dot-a", begin: -4 }] },
];

function ellipsePath(rx, ry) {
  return `M ${50 - rx} 50 a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`;
}

// layer = "back" shows the far half of each orbit, "front" the near half.
function Orbits({ layer }) {
  const clip = "orbit-clip-" + layer;
  return (
    <svg className={"heart-orbits " + layer} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id={clip} clipPathUnits="userSpaceOnUse">
          {layer === "back" ? <rect x="-10" y="-10" width="120" height="60" /> : <rect x="-10" y="50" width="120" height="60" />}
        </clipPath>
      </defs>
      {ORBITS.map((o, i) => {
        const d = ellipsePath(o.rx, o.ry);
        return (
          <g key={i} transform={`rotate(${o.tilt} 50 50)`}>
            <g clipPath={`url(#${clip})`}>
              <path className="orbit-line" d={d} />
              <path className="orbit-flow" d={d} style={{ animationDuration: o.dur * 0.6 + "s" }} />
              {o.dots.map((dot, j) => (
                <circle key={j} className={"orbit-dot " + dot.cls} r={dot.cls === "dot-red" ? 1.5 : 1.15}>
                  <animateMotion dur={o.dur + "s"} begin={(dot.begin || 0) + "s"} repeatCount="indefinite" path={d} />
                </circle>
              ))}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

export default function HeartStage({ className = "" }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const rotateX = useSpring(rx, { stiffness: 90, damping: 20 });
  const rotateY = useSpring(ry, { stiffness: 90, damping: 20 });

  useEffect(() => {
    if (reduce) return undefined;
    if (typeof window === "undefined" || !window.matchMedia("(pointer: fine)").matches) return undefined;
    const onMove = (e) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) / r.width;
      const y = (e.clientY - (r.top + r.height / 2)) / r.height;
      ry.set(Math.max(-1, Math.min(1, x)) * 12);
      rx.set(Math.max(-1, Math.min(1, y)) * -8);
    };
    const onLeave = () => {
      rx.set(0);
      ry.set(0);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [reduce, rx, ry]);

  return (
    <div ref={ref} className={"heart-stage " + className}>
      <div className="heart-aura" aria-hidden="true" />
      <Orbits layer="back" />
      <div className="heart-sphere">
        <div className="heart-halo" aria-hidden="true" />
        <motion.div className="heart-tilt" style={{ rotateX, rotateY, transformPerspective: 900 }}>
          <img className="heart-img bloom" src="/heart-crimson.webp" alt="" aria-hidden="true" draggable="false" />
          <img
            className="heart-img"
            src="/heart-crimson.webp"
            alt="A realistic human heart, beating"
            width="930"
            height="930"
            draggable="false"
            fetchPriority="high"
          />
        </motion.div>
        <svg className="ecg" viewBox="0 0 400 52" preserveAspectRatio="none" aria-hidden="true">
          <path className="ecg-base" d={ECG} />
          <path d={ECG} />
        </svg>
        <div className="heart-gloss" aria-hidden="true" />
      </div>
      <Orbits layer="front" />
    </div>
  );
}
