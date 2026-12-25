import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { motionCurves, motionDurations } from '@/theme';

interface FadeInContentProps {
  children: ReactNode;
}

export default function FadeInContent({ children }: FadeInContentProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion
        ? { duration: 0 }
        : { duration: motionDurations.normal, ease: motionCurves.standard }}
      style={{ willChange: reduceMotion ? undefined : 'transform, opacity' }}
    >
      {children}
    </motion.div>
  );
}
