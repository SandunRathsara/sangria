// Motion durations from design-spec §2.6 and §5.6.

export const DURATION = {
  fast: 120,
  base: 200,
  slow: 320,
  progress: 1000,
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function motionDuration(ms: number): number {
  return prefersReducedMotion() ? 0 : ms;
}
