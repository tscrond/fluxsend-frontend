import { forwardRef, type ReactElement } from 'react';
import Fade from '@mui/material/Fade';
import type { TransitionProps } from '@mui/material/transitions';
import { useReducedMotion } from 'motion/react';
import { cssEasing, motionCurves, motionDurations } from '@/motion';

type DialogMotionTransitionProps = TransitionProps & {
  children: ReactElement;
};

const DialogMotionTransition = forwardRef<unknown, DialogMotionTransitionProps>(
  function DialogMotionTransition({ children, ...props }, ref) {
    const reduceMotion = useReducedMotion();

    return (
      <Fade
        {...props}
        ref={ref}
        timeout={reduceMotion
          ? 0
          : {
              enter: motionDurations.normal * 1000,
              exit: motionDurations.fast * 1000,
            }}
        easing={reduceMotion
          ? undefined
          : {
              enter: cssEasing(motionCurves.standard),
              exit: cssEasing(motionCurves.exit),
            }}
      >
        {children}
      </Fade>
    );
  },
);

export default DialogMotionTransition;
