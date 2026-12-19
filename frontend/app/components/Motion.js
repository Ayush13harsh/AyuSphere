"use client";
// Small motion helpers shared by every page. MotionConfig with
// reducedMotion="user" turns transforms off for people who ask for less motion.
import { MotionConfig, motion, useMotionValue, useSpring, useTransform } from "framer-motion";

const ease = [0.22, 1, 0.36, 1];

export function MotionRoot({ children }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.6, ease }}>
      {children}
    </MotionConfig>
  );
}

export function Reveal({ as = "div", delay = 0, y = 26, children, className, ...rest }) {
  const Tag = motion[as] || motion.div;
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.7, ease, delay }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};
export const rise = {
  hidden: { opacity: 0, y: 22, scale: 0.98 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease } },
};

export function Stagger({ as = "div", children, className, ...rest }) {
  const Tag = motion[as] || motion.div;
  return (
    <Tag className={className} variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-40px" }} {...rest}>
      {children}
    </Tag>
  );
}

// A card that leans toward the pointer on devices with a fine pointer.
export function Tilt({ as = "div", children, className, max = 7, ...rest }) {
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const rx = useSpring(useTransform(y, [0, 1], [max, -max]), { stiffness: 220, damping: 18 });
  const ry = useSpring(useTransform(x, [0, 1], [-max, max]), { stiffness: 220, damping: 18 });
  const Tag = motion[as] || motion.div;
  function move(e) {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - r.left) / r.width);
    y.set((e.clientY - r.top) / r.height);
    e.currentTarget.style.setProperty("--mx", ((e.clientX - r.left) / r.width) * 100 + "%");
    e.currentTarget.style.setProperty("--my", ((e.clientY - r.top) / r.height) * 100 + "%");
  }
  function leave() {
    x.set(0.5);
    y.set(0.5);
  }
  return (
    <Tag
      className={className}
      variants={rise}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }}
      onPointerMove={move}
      onPointerLeave={leave}
      whileTap={{ scale: 0.98 }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export { motion };
