import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { motionCurves, motionDurations } from '@/theme';

interface FadeInContentProps {
  children: ReactNode;
  animateOnMount?: boolean;
}

export default function FadeInContent({ children, animateOnMount = true }: FadeInContentProps) {
  const reduceMotion = useReducedMotion();
  const shouldAnimate = animateOnMount && !reduceMotion;

  return (
    <motion.div
      initial={shouldAnimate ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={reduceMotion
        ? { duration: 0 }
        : { duration: motionDurations.normal, ease: motionCurves.standard }}
      style={{ willChange: reduceMotion ? undefined : 'opacity' }}
    >
      {children}
    </motion.div>
  );
}
