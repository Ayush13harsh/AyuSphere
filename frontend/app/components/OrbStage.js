"use client";
// Decides how to show the 3D orb: full motion, a still frame (reduced motion
// or data saver), or a CSS-only glow when WebGL is unavailable. The three.js
// bundle is fetched only after the page is interactive.
import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState } from "react";
import { useTheme } from "./useTheme";

const HealthOrb = dynamic(() => import("./HealthOrb"), { ssr: false, loading: () => null });

// If the GPU refuses a context after all, keep the CSS glow instead of
// letting the error take the whole page down.
class OrbBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function canUseWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

export default function OrbStage({ className = "", label }) {
  const holder = useRef(null);
  const theme = useTheme();
  const [mode, setMode] = useState("pending"); // pending | live | still | flat
  const [visible, setVisible] = useState(true);
  const [ready, setReady] = useState(false);
  const [phone, setPhone] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saver = navigator.connection?.saveData;
    setPhone(window.matchMedia("(max-width: 760px)").matches || (navigator.hardwareConcurrency || 8) <= 4);
    if (!canUseWebGL()) setMode("flat");
    else setMode(reduce || saver ? "still" : "live");
  }, []);

  useEffect(() => {
    const el = holder.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    const onHide = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  return (
    <div ref={holder} className={"orb-stage " + className + (ready ? " orb-ready" : "")} role={label ? "img" : undefined} aria-label={label}>
      <div className="orb-fallback" aria-hidden="true">
        <span />
      </div>
      {(mode === "live" || mode === "still") && (
        <div className="orb-canvas">
          <OrbBoundary>
            <HealthOrb
              active={visible}
              still={mode === "still"}
              theme={theme}
              dense={!phone}
              onReady={() => setReady(true)}
            />
          </OrbBoundary>
        </div>
      )}
    </div>
  );
}
