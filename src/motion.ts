export const motionDurations = {
  fast: 0.14,
  normal: 0.22,
  moderate: 0.3,
  slow: 0.38,
} as const;

export const motionCurves = {
  standard: [0.32, 0.72, 0, 1] as [number, number, number, number],
  exit: [0.3, 0, 1, 0.3] as [number, number, number, number],
} as const;

export const cssEasing = (curve: readonly number[]) => `cubic-bezier(${curve.join(', ')})`;
