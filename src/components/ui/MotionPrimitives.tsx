import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useMotionValue
} from 'motion/react';

/** Top scroll-linked reading progress indicator */
export const ScrollProgressBar: React.FC<{ colorClassName?: string }> = ({
  colorClassName = 'bg-[#1E3A5F]'
}) => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  return (
    <motion.div
      aria-hidden="true"
      className={`fixed top-0 left-0 right-0 h-[2.5px] ${colorClassName} origin-left z-50 pointer-events-none`}
      style={{ scaleX }}
    />
  );
};

/** Word-by-word headline reveal (reserve for short hero headlines) */
export const WordReveal: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => {
  const prefersReduced = useReducedMotion();
  const words = text.split(' ');

  if (prefersReduced) {
    return <h1 className={className}>{text}</h1>;
  }

  return (
    <h1 className={className} aria-label={text}>
      {words.map((word, idx) => (
        <span key={`${word}-${idx}`} className="inline-block overflow-hidden mr-[0.26em] align-bottom">
          <motion.span
            className="inline-block"
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{
              duration: 0.48,
              delay: idx * 0.045,
              ease: [0.22, 1, 0.36, 1]
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </h1>
  );
};

/** Subtle viewport-triggered fade-up reveal */
export const RevealSection: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
}> = ({ children, delay = 0, className = '' }) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.42, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
};

/** Staggered container & item for grid cards */
export const StaggerGrid: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = ''
}) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.12 }}
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.07 } }
      }}
    >
      {children}
    </motion.div>
  );
};

export const StaggerItem: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = ''
}) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] }
        }
      }}
    >
      {children}
    </motion.div>
  );
};

/** Subtle magnetic button wrapper for primary CTAs */
export const MagneticButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({
  children,
  className = '',
  ...props
}) => {
  const prefersReduced = useReducedMotion();
  const ref = useRef<HTMLButtonElement | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 260, damping: 20 });
  const springY = useSpring(y, { stiffness: 260, damping: 20 });

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (prefersReduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.14;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.14;
    x.set(Math.max(-6, Math.min(6, dx)));
    y.set(Math.max(-5, Math.min(5, dy)));
  };

  const handleLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.button
      ref={ref}
      style={prefersReduced ? undefined : { x: springX, y: springY }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      whileTap={prefersReduced ? undefined : { scale: 0.98 }}
      className={className}
      {...(props as any)}
    >
      {children}
    </motion.button>
  );
};

/** Subtle 3D tilt container for hero preview */
export const TiltCard: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = ''
}) => {
  const prefersReduced = useReducedMotion();
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const springRx = useSpring(rx, { stiffness: 180, damping: 22 });
  const springRy = useSpring(ry, { stiffness: 180, damping: 22 });

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    ry.set(px * 4);
    rx.set(-py * 4);
  };

  const onLeave = () => {
    rx.set(0);
    ry.set(0);
  };

  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{ rotateX: springRx, rotateY: springRy, transformPerspective: 1000 }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/** Smooth numeric counter that preserves exact backend value */
export const AnimatedCounter: React.FC<{ value: number; decimals?: number; suffix?: string }> = ({
  value,
  decimals = 0,
  suffix = ''
}) => {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(prefersReduced ? value : 0);

  useEffect(() => {
    if (prefersReduced) {
      setDisplay(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 550;
    const from = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (value - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, prefersReduced]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString();
  return <span className="tabular-nums">{formatted}{suffix}</span>;
};

/** Circular SVG progress ring for plagiarism similarity scores */
export const CircularScoreRing: React.FC<{
  percentage: number;
  label: string;
  sublabel?: string;
  colorClass?: string;
  strokeColor?: string;
}> = ({
  percentage,
  label,
  sublabel,
  colorClass = 'text-[#1E3A5F]',
  strokeColor = '#1E3A5F'
}) => {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, percentage));
  const r = 34;
  const circ = 2 * Math.PI * r;

  return (
    <div className="flex items-center gap-3.5 bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
      <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
        <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r={r} fill="none" stroke="#E2E8F0" strokeWidth="7" />
          <motion.circle
            cx="40"
            cy="40"
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circ}
            initial={prefersReduced ? { strokeDashoffset: circ * (1 - clamped / 100) } : { strokeDashoffset: circ }}
            animate={{ strokeDashoffset: circ * (1 - clamped / 100) }}
            transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
        <span className={`absolute text-sm font-bold tabular-nums ${colorClass}`}>
          {clamped}%
        </span>
      </div>
      <div className="min-w-0">
        <span className="text-xs font-bold text-slate-900 block">{label}</span>
        {sublabel && <span className="text-[11px] text-slate-600 block mt-0.5">{sublabel}</span>}
      </div>
    </div>
  );
};
