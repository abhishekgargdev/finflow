'use client';

import { ArrowLeft, Bell, Lock, ShieldCheck, Smartphone, Sparkles, TrendingUp } from 'lucide-react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import {
  AUTH_BRAND_TRUST_HIGHLIGHTS,
  AUTH_PREVIEW_SNAPSHOT,
  AUTH_SUPPORT_STATEMENT,
} from '@/content/auth';
import { stagger, staggerItem } from '@/lib/motion';

export interface AuthBrandPanelProps {
  headline: string;
  subheadline: string;
}

const HIGHLIGHT_ICONS = {
  'shield-check': ShieldCheck,
  lock: Lock,
  smartphone: Smartphone,
} as const;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

function useAnimatedCounter(target: number, disabled: boolean): number {
  const [value, setValue] = useState(Math.round(target * 0.72));

  useEffect(() => {
    if (disabled) return;

    let rafId = 0;
    const startValue = Math.round(target * 0.72);
    const startTime = performance.now();
    const duration = 950;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setValue(Math.round(startValue + (target - startValue) * eased));
      if (elapsed < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, disabled]);

  return disabled ? target : value;
}

function formatInrPreview(amount: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount);
}

/**
 * Desktop-only animated fintech brand panel with floating Live Preview widgets,
 * subtle pointer parallax, and visibility-aware ambient particles.
 */
export function AuthBrandPanel({ headline, subheadline }: AuthBrandPanelProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 120, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 120, damping: 24 });

  const primaryParallaxX = useTransform(smoothX, [-1, 1], [-8, 8]);
  const primaryParallaxY = useTransform(smoothY, [-1, 1], [-6, 6]);
  const secondaryParallaxX = useTransform(smoothX, [-1, 1], [6, -6]);
  const secondaryParallaxY = useTransform(smoothY, [-1, 1], [5, -5]);

  const animatedNetWorth = useAnimatedCounter(AUTH_PREVIEW_SNAPSHOT.netWorthValue, prefersReduced);

  useEffect(() => {
    if (prefersReduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let paused = document.hidden;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(parent.clientWidth * dpr);
      canvas.height = Math.floor(parent.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const width = () => canvas.parentElement?.clientWidth ?? 640;
    const height = () => canvas.parentElement?.clientHeight ?? 800;

    const particles: Particle[] = Array.from({ length: 24 }, (_, idx) => ({
      x: ((idx * 97) % Math.max(width(), 200)) + (idx % 3) * 12,
      y: ((idx * 131) % Math.max(height(), 200)) + (idx % 5) * 10,
      vx: ((idx % 2 === 0 ? 1 : -1) * (0.12 + (idx % 4) * 0.04)),
      vy: ((idx % 3 === 0 ? -1 : 1) * (0.1 + (idx % 3) * 0.04)),
      r: 1.2 + (idx % 3) * 0.5,
      alpha: 0.14 + (idx % 4) * 0.06,
    }));

    const draw = () => {
      if (paused) return;
      const w = width();
      const h = height();
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = w;
        if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h;
        if (p.y > h) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(56, 189, 248, ${p.alpha})`;
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    const handleVisibility = () => {
      paused = document.hidden;
      if (!paused) {
        rafId = window.requestAnimationFrame(draw);
      } else {
        window.cancelAnimationFrame(rafId);
      }
    };

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', handleVisibility);
    if (!paused) {
      rafId = window.requestAnimationFrame(draw);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [prefersReduced]);

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (prefersReduced || event.pointerType !== 'mouse') return;
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouseX.set(nx);
    mouseY.set(ny);
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const budgetRadius = 21;
  const budgetCircumference = 2 * Math.PI * budgetRadius;
  const budgetDashOffset =
    budgetCircumference * (1 - AUTH_PREVIEW_SNAPSHOT.budgetRing.usedPercent / 100);

  return (
    <aside
      ref={panelRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-label="FinFlow workspace preview"
      className="hidden lg:flex min-w-0 relative overflow-hidden flex-col justify-between p-10 xl:p-14 bg-[#060b18] text-slate-100 border-r border-slate-800/80 select-none"
    >
      {/* Subtle architectural grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Ambient blurred gradient orbs */}
      <motion.div
        aria-hidden="true"
        animate={
          prefersReduced
            ? undefined
            : { x: [0, 18, 0], y: [0, 14, 0], opacity: [0.45, 0.7, 0.45] }
        }
        transition={prefersReduced ? undefined : { duration: 12, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full bg-sky-500/18 blur-3xl"
      />
      <motion.div
        aria-hidden="true"
        animate={
          prefersReduced
            ? undefined
            : { x: [0, -16, 0], y: [0, -14, 0], opacity: [0.35, 0.6, 0.35] }
        }
        transition={prefersReduced ? undefined : { duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -bottom-28 right-0 h-[400px] w-[400px] rounded-full bg-emerald-500/14 blur-3xl"
      />

      {/* Visibility-aware subtle particles */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Top Navigation Row */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <Link
          href={ROUTES.HOME}
          className="inline-flex items-center gap-2.5 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-xl"
        >
          <span className="h-10 w-10 rounded-xl bg-sky-400/15 border border-sky-400/35 text-sky-300 font-bold text-lg flex items-center justify-center shadow-sm">
            F
          </span>
          <span className="text-xl font-semibold tracking-tight text-white">{APP_CONFIG.NAME}</span>
        </Link>

        <Link
          href={ROUTES.HOME}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-2 text-xs font-medium text-slate-300 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to website
        </Link>
      </div>

      {/* Main Content Stack */}
      <motion.div
        variants={stagger}
        initial={prefersReduced ? false : 'hidden'}
        animate="visible"
        className="relative z-10 w-full max-w-xl mx-auto space-y-6 my-auto py-6"
      >
        <motion.div variants={staggerItem} className="space-y-3">
          <h1 className="text-3xl xl:text-[2.35rem] font-semibold tracking-tight leading-[1.14] text-white [text-wrap:balance]">
            {headline}
          </h1>
          <p className="text-sm xl:text-base text-slate-300 leading-relaxed max-w-lg">
            {subheadline}
          </p>
        </motion.div>

        {/* Floating Glass Live Preview Widget Stack */}
        <motion.div variants={staggerItem} className="space-y-3">
          <motion.div
            style={prefersReduced ? undefined : { x: primaryParallaxX, y: primaryParallaxY }}
            className="rounded-2xl border border-slate-700/65 bg-slate-900/75 backdrop-blur-xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                <span>{AUTH_PREVIEW_SNAPSHOT.label}</span>
              </div>
              <div className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 tabular-nums">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{AUTH_PREVIEW_SNAPSHOT.netWorthChangeLabel}</span>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-4 items-end">
              <div className="col-span-7 min-w-0">
                <p className="text-xs text-slate-400">Consolidated Net Worth</p>
                <p className="text-2xl xl:text-[1.7rem] font-semibold text-white tabular-nums tracking-tight mt-0.5">
                  {AUTH_PREVIEW_SNAPSHOT.netWorthPrefix}
                  {formatInrPreview(animatedNetWorth)}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {AUTH_PREVIEW_SNAPSHOT.savingsRateLabel}
                </p>
              </div>

              {/* Sparkline */}
              <div className="col-span-5 h-14 flex items-end justify-end">
                <svg
                  viewBox="0 0 140 52"
                  className="w-full h-full overflow-visible"
                  role="img"
                  aria-label="Sample net worth upward trendline"
                >
                  <defs>
                    <linearGradient id="auth-spark-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgb(56, 189, 248)" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="rgb(56, 189, 248)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M2,42 C24,38 36,33 52,29 C68,25 82,27 98,16 C112,8 124,9 138,4 L138,50 L2,50 Z"
                    fill="url(#auth-spark-fill)"
                  />
                  <path
                    d="M2,42 C24,38 36,33 52,29 C68,25 82,27 98,16 C112,8 124,9 138,4"
                    fill="none"
                    stroke="rgb(56, 189, 248)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle cx="138" cy="4" r="3.2" fill="rgb(52, 211, 153)" />
                </svg>
              </div>
            </div>
          </motion.div>

          {/* Secondary Row: Allocation Donut + Budget Ring + AI Insight */}
          <motion.div
            style={prefersReduced ? undefined : { x: secondaryParallaxX, y: secondaryParallaxY }}
            className="grid grid-cols-12 gap-3"
          >
            {/* Allocation Mini Card */}
            <div className="col-span-7 rounded-2xl border border-slate-700/60 bg-slate-900/70 backdrop-blur-xl p-4 flex items-center gap-3.5">
              <svg viewBox="0 0 56 56" className="h-12 w-12 shrink-0 -rotate-90" aria-hidden="true">
                <circle
                  cx="28"
                  cy="28"
                  r="20"
                  fill="none"
                  stroke="rgba(148,163,184,0.18)"
                  strokeWidth="7"
                />
                <circle
                  cx="28"
                  cy="28"
                  r="20"
                  fill="none"
                  stroke="rgb(52, 211, 153)"
                  strokeWidth="7"
                  strokeDasharray="72.8 125.6"
                  strokeLinecap="round"
                />
                <circle
                  cx="28"
                  cy="28"
                  r="20"
                  fill="none"
                  stroke="rgb(56, 189, 248)"
                  strokeWidth="7"
                  strokeDasharray="35.1 125.6"
                  strokeDashoffset="-74"
                  strokeLinecap="round"
                />
                <circle
                  cx="28"
                  cy="28"
                  r="20"
                  fill="none"
                  stroke="rgb(251, 191, 36)"
                  strokeWidth="7"
                  strokeDasharray="16 125.6"
                  strokeDashoffset="-110"
                  strokeLinecap="round"
                />
              </svg>
              <div className="min-w-0 space-y-1 flex-1">
                {AUTH_PREVIEW_SNAPSHOT.allocations.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="text-slate-300 truncate">{item.label}</span>
                    <span className="font-medium text-white tabular-nums">{item.percent}%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Budget Ring Mini Card */}
            <div className="col-span-5 rounded-2xl border border-slate-700/60 bg-slate-900/70 backdrop-blur-xl p-4 flex items-center gap-3">
              <div className="relative h-12 w-12 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 54 54" className="h-12 w-12 -rotate-90" aria-hidden="true">
                  <circle
                    cx="27"
                    cy="27"
                    r={budgetRadius}
                    fill="none"
                    stroke="rgba(148,163,184,0.18)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="27"
                    cy="27"
                    r={budgetRadius}
                    fill="none"
                    stroke="rgb(56, 189, 248)"
                    strokeWidth="5"
                    strokeDasharray={budgetCircumference}
                    strokeDashoffset={budgetDashOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute text-[10px] font-semibold text-white tabular-nums">
                  {AUTH_PREVIEW_SNAPSHOT.budgetRing.usedPercent}%
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-white truncate">
                  {AUTH_PREVIEW_SNAPSHOT.budgetRing.label}
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  {AUTH_PREVIEW_SNAPSHOT.budgetRing.remainingText}
                </p>
              </div>
            </div>
          </motion.div>

          {/* AI Insight & Alert Chips */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-slate-700/55 bg-slate-900/65 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-slate-200">
              <Sparkles className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
              <span className="truncate">{AUTH_PREVIEW_SNAPSHOT.insightBubble}</span>
            </div>
            <div className="rounded-xl border border-slate-700/55 bg-slate-900/65 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-slate-300">
              <Bell className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="truncate">{AUTH_PREVIEW_SNAPSHOT.alertChip}</span>
            </div>
          </div>
        </motion.div>

        {/* Three Trust Highlights */}
        <motion.ul variants={staggerItem} className="space-y-3 pt-1">
          {AUTH_BRAND_TRUST_HIGHLIGHTS.map((item) => {
            const Icon = HIGHLIGHT_ICONS[item.icon];
            return (
              <li key={item.id} className="flex items-start gap-3">
                <span className="h-8 w-8 rounded-lg bg-slate-800/90 border border-slate-700/70 text-sky-300 flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-100">{item.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{item.detail}</p>
                </div>
              </li>
            );
          })}
        </motion.ul>
      </motion.div>

      {/* Neutral Product Footer Statement */}
      <div className="relative z-10 text-xs text-slate-400 leading-relaxed">
        {AUTH_SUPPORT_STATEMENT}
      </div>
    </aside>
  );
}
