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
export const rise = {
  hidden: { opacity: 0, y: 70, rotateX: 22, scale: 0.94 },
  show: { opacity: 1, y: 0, rotateX: 0, scale: 1, transition: { duration: 1, ease } },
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

// Moves its children at a different speed from the page, for depth.
export function Parallax({ speed = 0.2, children, className, style }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const yv = useTransform(scrollYProgress, [0, 1], [speed * 200, speed * -200]);
  return (
    <motion.div ref={ref} className={className} style={{ ...style, y: reduce ? 0 : yv }}>
      {children}
    </motion.div>
  );
}

export { motion };
