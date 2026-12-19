"use client";
// Hero visual: a realistic anatomical heart that beats, glows and tilts toward
// the pointer. Pure image + CSS + a little framer-motion, so it works on every
// phone and in the Android WebView without WebGL. Reduced motion is handled in
// globals.css (all animations stop) and by skipping the pointer tilt.

import { useEffect, useRef } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion } from "framer-motion";

const ECG =
  "M0 30 L70 30 L80 30 L88 22 L96 30 L112 30 L120 36 L130 2 L140 50 L148 30 L168 30 L180 24 L194 30 L400 30";

export default function HeartStage({ className = "" }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const rotateX = useSpring(rx, { stiffness: 120, damping: 18 });
  const rotateY = useSpring(ry, { stiffness: 120, damping: 18 });

  useEffect(() => {
    if (reduce) return undefined;
    if (typeof window === "undefined" || !window.matchMedia("(pointer: fine)").matches) return undefined;
    const onMove = (e) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) / r.width;
      const y = (e.clientY - (r.top + r.height / 2)) / r.height;
      ry.set(Math.max(-1, Math.min(1, x)) * 14);
      rx.set(Math.max(-1, Math.min(1, y)) * -10);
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
    <div ref={ref} className={"heart-stage " + className} style={{ perspective: 900 }}>
      <div className="heart-disc" aria-hidden="true" />
      <div className="heart-halo" aria-hidden="true" />
      <svg className="heart-rings" viewBox="0 0 100 100" aria-hidden="true">
        <g className="r1">
          <ellipse cx="50" cy="50" rx="47" ry="17" transform="rotate(-18 50 50)" />
          <circle cx="94" cy="38" r="0.9" />
          <circle className="dot-red" cx="7" cy="64" r="1.1" />
        </g>
        <g className="r2">
          <ellipse cx="50" cy="50" rx="45" ry="14" transform="rotate(24 50 50)" />
          <circle cx="12" cy="31" r="0.8" />
        </g>
      </svg>
      <motion.div className="heart-tilt" style={{ rotateX, rotateY }}>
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
    </div>
  );
}
