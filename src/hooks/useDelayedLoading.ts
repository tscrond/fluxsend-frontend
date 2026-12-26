import { useEffect, useRef, useState } from 'react';

export const DEFAULT_LOADING_DELAY_MS = 250;
export const DEFAULT_LOADING_MIN_VISIBLE_MS = 250;

/**
 * Shows a loading indicator only after `delay` has elapsed, so fast responses
 * never flash a skeleton. Once shown, the indicator stays visible for at least
 * `minVisible` so it cannot flicker away immediately.
 */
export function useDelayedLoading(
  loading: boolean,
  delay: number = DEFAULT_LOADING_DELAY_MS,
  minVisible: number = DEFAULT_LOADING_MIN_VISIBLE_MS,
): boolean {
  const [showLoading, setShowLoading] = useState(false);
  const shownAtRef = useRef(0);

  useEffect(() => {
    let timer: number | null = null;

    if (loading && !showLoading) {
      timer = window.setTimeout(() => {
        shownAtRef.current = Date.now();
        setShowLoading(true);
      }, delay);
    } else if (!loading && showLoading) {
      const elapsed = Date.now() - shownAtRef.current;
      const remaining = Math.max(0, minVisible - elapsed);
      timer = window.setTimeout(() => {
        setShowLoading(false);
      }, remaining);
    }

    return () => {
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [loading, showLoading, delay, minVisible]);

  return showLoading;
}
