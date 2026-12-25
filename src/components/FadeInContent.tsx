import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface FadeInContentProps {
  children: ReactNode;
}

export default function FadeInContent({ children }: FadeInContentProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
      style={{ willChange: reduceMotion ? undefined : 'transform, opacity' }}
    >
      {children}
    </motion.div>
  );
}
