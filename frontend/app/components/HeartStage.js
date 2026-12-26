"use client";
// Hero visual: a realistic anatomical heart floating on its own with a soft
// glow, circled by transparent orbit rings. Three glass "satellites" (each a
// different shape and tint) travel round the heart in 3D: they grow and come
// in front of it on the near side of the orbit, and shrink, dim and pass
// behind it on the far side. Hovering or focusing a satellite pauses the
// orbit so it is easy to press. Works without WebGL; reduced motion keeps
// everything still in a fixed arrangement.

import { useEffect, useRef, useState } from "react";
import { motion, useAnimationFrame, useMotionValue, useSpring, useReducedMotion } from "framer-motion";
import AnimatedIcon from "./AnimatedIcon";

const ECG =
  "M0 30 L70 30 L80 30 L88 22 L96 30 L112 30 L120 36 L130 2 L140 50 L148 30 L168 30 L180 24 L194 30 L400 30";

// The orbit the satellites ride: radii as % of the stage, tilted a little.
const ORBIT = { rx: 46, ry: 15, tilt: -12, period: 34 };
const RINGS = [
  { rx: 47, ry: 14, tilt: -12, dur: 16, dots: [{ cls: "dot-a" }, { cls: "dot-red", begin: -8 }] },
  { rx: 42, ry: 9, tilt: 24, dur: 21, dots: [{ cls: "dot-a", begin: -5 }] },
];

function ellipsePath(rx, ry) {
  return `M ${50 - rx} 50 a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`;
}

function Rings({ layer }) {
  const clip = "ring-clip-" + layer;
  return (
    <svg className={"heart-orbits " + layer} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id={clip} clipPathUnits="userSpaceOnUse">
          {layer === "back" ? <rect x="-10" y="-10" width="120" height="60" /> : <rect x="-10" y="50" width="120" height="60" />}
        </clipPath>
      </defs>
      {RINGS.map((o, i) => {
        const d = ellipsePath(o.rx, o.ry);
        return (
          <g key={i} transform={`rotate(${o.tilt} 50 50)`}>
            <g clipPath={`url(#${clip})`}>
              <path className="orbit-line" d={d} />
              <path className="orbit-flow" d={d} style={{ animationDuration: o.dur * 0.6 + "s" }} />
              {o.dots.map((dot, j) => (
                <circle key={j} className={"orbit-dot " + dot.cls} r={dot.cls === "dot-red" ? 1.4 : 1.05}>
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

function place(angle, ry = ORBIT.ry) {
  const t = (ORBIT.tilt * Math.PI) / 180;
  const ex = Math.cos(angle) * ORBIT.rx;
  const ey = Math.sin(angle) * ry;
  const x = 50 + ex * Math.cos(t) - ey * Math.sin(t);
  const y = 50 + ex * Math.sin(t) + ey * Math.cos(t);
  const depth = (Math.sin(angle) + 1) / 2; // 0 = far side, 1 = near side
  return { x, y, depth, front: Math.sin(angle) > 0 };
}

// The stretch straight behind the heart, where a satellite would be hidden,
// is skipped: a satellite leaves the back-left and reappears at once on the
// back-right, with a quick fade so the jump is soft. SKIP is the half-width of
// that stretch in radians, either side of the point directly behind.
const SKIP = 0.85;
const FULL_RUN = Math.PI * 2 - SKIP * 2;
const START = (Math.PI * 3) / 2 + SKIP;
const FADE = 0.14;
// With a button in the middle of the heart (SOS), the satellites guard it
// instead of circling: each keeps its own place around the heart (upper right,
// upper left, lower left) on a slightly taller orbit, and the three rock
// together along it, slowly, like one ring breathing. They never cross the
// front of the heart, never meet each other and never cover SOS.
const GUARD = { homes: [-0.42, Math.PI + 0.42, Math.PI - 0.36], ry: 24, sway: 0.2, period: 13 };

function Satellite({ item, index, total, clock, paused, setPaused, still, clearCenter }) {
  const ref = useRef(null);
  const RUN = FULL_RUN;
  const offset = (index / total) * RUN;
  const apply = (phase) => {
    const el = ref.current;
    if (!el) return;
    const ph = ((phase % RUN) + RUN) % RUN;
    let p;
    let fade = 1;
    if (clearCenter) {
      // phase here is the shared clock; one gentle swing every GUARD.period seconds.
      const swing = Math.sin((phase * ORBIT.period) / GUARD.period) * GUARD.sway;
      p = place(GUARD.homes[index % GUARD.homes.length] + swing, GUARD.ry);
    } else {
      p = place(START + ph);
      fade = Math.min(1, ph / FADE, (RUN - ph) / FADE);
    }
    // Keep the whole satellite on screen: on a narrow phone the far ends of
    // the orbit would otherwise push the wider shapes past the edge.
    const stage = el.parentElement;
    const sw = stage ? stage.clientWidth : 0;
    let left = p.x + "%";
    if (sw) {
      // Squeeze the orbit sideways just enough (instead of pinning at the edge),
      // so satellites keep their spacing and never stack up on one side.
      const half = Math.min(sw / 2, (el.offsetWidth * 1.08) / 2 + 6);
      const reach = (ORBIT.rx / 100) * sw; // furthest a centre goes from the middle
      const room = sw / 2 - half; // furthest it may go and stay fully on screen
      const squeeze = Math.min(1, room / Math.max(1, reach));
      left = sw / 2 + ((p.x / 100) * sw - sw / 2) * squeeze + "px";
    }
    el.style.left = left;
    el.style.top = p.y + "%";
    el.style.setProperty("--depth", p.depth.toFixed(3));
    el.style.setProperty("--fade", fade.toFixed(3));
    el.style.zIndex = p.front ? "6" : "2";
  };
  useEffect(() => {
    apply(still ? (clearCenter ? 0 : [0.5, 1.9, 3.4][index % 3]) : clearCenter ? 0 : offset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);
  useAnimationFrame(() => {
    if (still) return;
    apply(clearCenter ? clock.current : offset + clock.current);
  });
  return (
    <a
      ref={ref}
      href={item.href || "#access"}
      onClick={item.onClick}
      className={"satellite sat-" + item.shape}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      aria-label={item.label}
      data-paused={paused ? "true" : undefined}
    >
      <span className="sat-body">
        <AnimatedIcon name={item.icon} size={item.shape === "orb" ? 40 : 36} className="sat-art" />
        <span className="sat-label">{item.label}</span>
      </span>
    </a>
  );
}

export default function HeartStage({ className = "", satellites = [], center = null }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const clock = useRef(0);
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const rotateX = useSpring(rx, { stiffness: 90, damping: 20 });
  const rotateY = useSpring(ry, { stiffness: 90, damping: 20 });

  useAnimationFrame((_, delta) => {
    if (reduce || paused) return;
    clock.current += (Math.min(delta, 64) / 1000) * ((Math.PI * 2) / ORBIT.period);
  });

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
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [reduce, rx, ry]);

  return (
    <div ref={ref} className={"heart-stage " + (center ? "is-guarding " : "") + className}>
      <div className="heart-aura" aria-hidden="true" />
      <Rings layer="back" />
      <div className="heart-core">
        <div className="heart-halo" aria-hidden="true" />
        <motion.div className="heart-tilt" style={{ rotateX, rotateY, transformPerspective: 900 }}>
          <img className="heart-img bloom" src="/heart-glow.webp" alt="" aria-hidden="true" draggable="false" />
          <img className="heart-img" src="/heart-glow.webp" alt="A realistic human heart, beating" width="760" height="760" draggable="false" fetchPriority="high" />
        </motion.div>
        <svg className="ecg" viewBox="0 0 400 52" preserveAspectRatio="none" aria-hidden="true">
          <path className="ecg-base" d={ECG} />
          <path d={ECG} />
        </svg>
      </div>
      <Rings layer="front" />
      {center && <div className="heart-center">{center}</div>}
      {satellites.map((item, i) => (
        <Satellite key={item.label} item={item} index={i} total={satellites.length} clock={clock} paused={paused} setPaused={setPaused} still={reduce} clearCenter={Boolean(center)} />
      ))}
    </div>
  );
}
