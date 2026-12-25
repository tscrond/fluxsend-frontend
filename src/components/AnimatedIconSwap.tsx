import type { ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface AnimatedIconSwapProps {
  state: string;
  size?: number;
  children: ReactNode;
}

export default function AnimatedIconSwap({ state, size = 18, children }: AnimatedIconSwapProps) {
  const reduceMotion = useReducedMotion();

  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        display: 'inline-grid',
        placeItems: 'center',
        flexShrink: 0,
      }}
    >
      <AnimatePresence initial={false}>
        <motion.span
          key={state}
          initial={reduceMotion ? false : { opacity: 0, scale: 0.55, filter: 'blur(4px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 1.2, filter: 'blur(4px)' }}
          transition={reduceMotion
            ? { duration: 0 }
            : { duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
          style={{ gridArea: '1 / 1', display: 'inline-flex', willChange: reduceMotion ? undefined : 'transform, opacity, filter' }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
