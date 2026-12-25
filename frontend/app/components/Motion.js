"use client";
// Small motion helpers shared by every page. MotionConfig with
// reducedMotion="user" turns transforms off for people who ask for less motion.
import { useRef } from "react";
import { MotionConfig, motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";

const ease = [0.22, 1, 0.36, 1];

export function MotionRoot({ children }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.6, ease }}>
      {children}
    </MotionConfig>
  );
}

export function Reveal({ as = "div", delay = 0, y = 48, children, className, style, ...rest }) {
  const Tag = motion[as] || motion.div;
  return (
    <Tag
      className={className}
      style={{ transformPerspective: 1100, transformOrigin: "50% 100%", ...style }}
      initial={{ opacity: 0, y, rotateX: 14, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
      viewport={{ once: true, margin: "-70px" }}
      transition={{ duration: 0.95, ease, delay }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.05 } },
};
// Cards rise out of the page and swing up into place.
// Only transform and opacity move, which phones animate smoothly; the earlier
// blur filter made scrolling stutter on slower phones.
export const rise = {
  hidden: { opacity: 0, y: 56, rotateX: 18, scale: 0.95 },
  show: { opacity: 1, y: 0, rotateX: 0, scale: 1, transition: { type: "spring", stiffness: 70, damping: 16, mass: 0.9 } },
};

export function Stagger({ as = "div", children, className, ...rest }) {
  const Tag = motion[as] || motion.div;
  return (
    <Tag className={className} variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-40px" }} {...rest}>
      {children}
    </Tag>
  );
}

// A card in 3D: on a mouse it leans toward the pointer, lifts toward the
// viewer with a deeper shadow, and a light glare follows the pointer. Touch
// devices get a gentle press instead. `standalone` lets it reveal itself
// without a Stagger parent.
export function Tilt({ as = "div", children, className, max = 11, standalone = false, delay = 0, style, ...rest }) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const spring = { stiffness: 170, damping: 16, mass: 0.6 };
  const rx = useSpring(useTransform(y, [0, 1], [max, -max]), spring);
  const ry = useSpring(useTransform(x, [0, 1], [-max, max]), spring);
  const Tag = motion[as] || motion.div;
  function move(e) {
    if (e.pointerType !== "mouse" || reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    x.set(px);
    y.set(py);
    e.currentTarget.style.setProperty("--mx", px * 100 + "%");
    e.currentTarget.style.setProperty("--my", py * 100 + "%");
  }
  function leave() {
    x.set(0.5);
    y.set(0.5);
  }
  const reveal = standalone
    ? { initial: "hidden", whileInView: "show", viewport: { once: true, margin: "-60px" }, transition: { delay } }
    : {};
  // Outer shell rises and swings into place; inner card follows the pointer.
  return (
    <motion.div className="lift3d-shell" variants={rise} {...reveal} style={{ transformPerspective: 1100, transformOrigin: "50% 100%" }}>
      <Tag
        className={"lift3d " + (className || "")}
        style={{ rotateX: rx, rotateY: ry, transformPerspective: 1000, transformStyle: "preserve-3d", ...style }}
        onPointerMove={move}
        onPointerLeave={leave}
        whileHover={reduce ? undefined : { y: -12, scale: 1.025, transition: { type: "spring", stiffness: 260, damping: 20 } }}
        whileTap={{ scale: 0.98 }}
        {...rest}
      >
        {children}
        <span className="glare" aria-hidden="true" />
      </Tag>
    </motion.div>
  );
}

// Thin bar at the top that fills as the page scrolls.
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.3 });
  return <motion.div className="scroll-progress" style={{ scaleX }} aria-hidden="true" />;
}

// Moves at a different speed from the page, for depth. With `glow`, it also
// brightens as its section reaches the middle of the screen and dims after.
export function Parallax({ speed = 0.2, glow = false, children, className, style }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const yv = useTransform(scrollYProgress, [0, 1], [speed * 200, speed * -200]);
  const op = useTransform(scrollYProgress, [0, 0.35, 0.65, 1], [0.15, 1, 1, 0.15]);
  const sc = useTransform(scrollYProgress, [0, 0.5, 1], [0.85, 1.08, 0.9]);
  return (
    <motion.div
      ref={ref}
      className={className}
      style={{ ...style, ...(reduce ? {} : { y: yv }), ...(glow && !reduce ? { opacity: op, scale: sc } : {}) }}
    >
      {children}
    </motion.div>
  );
}

// A fixed wash of light behind the whole page whose colours shift as you
// scroll from section to section: crimson, then peach, violet and teal.
export function ScrollAtmosphere() {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const a = useTransform(scrollYProgress, [0, 0.3, 0.6, 1], ["rgba(225,29,72,0.22)", "rgba(246,167,127,0.2)", "rgba(139,92,246,0.2)", "rgba(45,212,191,0.14)"]);
  const b = useTransform(scrollYProgress, [0, 0.3, 0.6, 1], ["rgba(246,167,127,0.12)", "rgba(139,92,246,0.16)", "rgba(225,29,72,0.18)", "rgba(246,167,127,0.16)"]);
  const x = useTransform(scrollYProgress, [0, 1], ["20%", "80%"]);
  const y = useTransform(scrollYProgress, [0, 1], ["10%", "90%"]);
  const bg = useTransform([a, b, x, y], ([ca, cb, px, py]) => `radial-gradient(60vmax 50vmax at ${px} ${py}, ${ca}, transparent 70%), radial-gradient(50vmax 40vmax at calc(100% - ${px}) calc(100% - ${py}), ${cb}, transparent 70%)`);
  if (reduce) return null;
  return <motion.div className="scroll-atmosphere" style={{ background: bg }} aria-hidden="true" />;
}

export { motion };
