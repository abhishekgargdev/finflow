import type { Transition, Variants } from 'motion/react';

/**
 * Smooth deceleration curve tuned for 150-220ms fintech UI feedback.
 * All presets strictly animate compositor-only properties (opacity, transform).
 */
export const SMOOTH_EASE = [0.16, 1, 0.3, 1] as const;

export const FAST_TRANSITION: Transition = {
  duration: 0.18,
  ease: SMOOTH_EASE,
};

export const BASE_TRANSITION: Transition = {
  duration: 0.24,
  ease: SMOOTH_EASE,
};

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: BASE_TRANSITION,
  },
  exit: {
    opacity: 0,
    y: 8,
    transition: FAST_TRANSITION,
  },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: FAST_TRANSITION,
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.14 },
  },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.2, ease: SMOOTH_EASE },
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    transition: { duration: 0.14, ease: SMOOTH_EASE },
  },
};

export const stagger: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.02,
    },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: BASE_TRANSITION,
  },
};

export const pageTransition: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.22, ease: SMOOTH_EASE },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.15, ease: SMOOTH_EASE },
  },
};

export const slideInRight: Variants = {
  hidden: { x: '100%' },
  visible: {
    x: 0,
    transition: { duration: 0.24, ease: SMOOTH_EASE },
  },
  exit: {
    x: '100%',
    transition: { duration: 0.18, ease: SMOOTH_EASE },
  },
};

export const slideUpSheet: Variants = {
  hidden: { y: '100%' },
  visible: {
    y: 0,
    transition: { duration: 0.24, ease: SMOOTH_EASE },
  },
  exit: {
    y: '100%',
    transition: { duration: 0.18, ease: SMOOTH_EASE },
  },
};
