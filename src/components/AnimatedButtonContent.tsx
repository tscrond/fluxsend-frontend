import type { ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Box } from '@mui/material';

interface AnimatedButtonContentProps {
  state: string;
  icon: ReactNode;
  label: string;
  minWidth?: number;
}

export default function AnimatedButtonContent({
  state,
  icon,
  label,
  minWidth = 96,
}: AnimatedButtonContentProps) {
  const reduceMotion = useReducedMotion();

  return (
    <>
      <Box
        component="span"
        aria-hidden="true"
        sx={{
          minWidth,
          display: 'inline-grid',
          placeItems: 'center',
        }}
      >
        <AnimatePresence initial={false}>
          <motion.span
            key={state}
            initial={reduceMotion ? false : { opacity: 0, scale: 0.82, filter: 'blur(2px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 1.08, filter: 'blur(2px)' }}
            transition={reduceMotion
              ? { duration: 0 }
              : { duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
            style={{
              gridArea: '1 / 1',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              whiteSpace: 'nowrap',
              willChange: reduceMotion ? undefined : 'transform, opacity, filter',
            }}
          >
            {icon}
            <span>{label}</span>
          </motion.span>
        </AnimatePresence>
      </Box>
      <Box component="span" className="sr-only">{label}</Box>
    </>
  );
}
