import type { Key, ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { motionCurves, motionDurations } from '@/theme';

interface SectionTransitionProps {
  transitionKey: Key;
  children: ReactNode;
}

const enter = {
  duration: motionDurations.normal,
  ease: motionCurves.standard,
};

const exit = {
  duration: motionDurations.fast,
  ease: motionCurves.exit,
};

export default function SectionTransition({
  transitionKey,
  children,
}: SectionTransitionProps) {
  const reduceMotion = useReducedMotion();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={transitionKey}
        initial={reduceMotion ? false : { opacity: 0 }}
        animate={reduceMotion ? { opacity: 1 } : { opacity: 1, transition: enter }}
        exit={reduceMotion
          ? { opacity: 0, transition: { duration: 0 } }
          : { opacity: 0, transition: exit }}
        style={{ willChange: reduceMotion ? undefined : 'opacity' }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
