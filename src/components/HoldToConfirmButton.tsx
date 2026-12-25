import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Button, Box } from '@mui/material';

interface HoldToConfirmButtonProps {
  label: string;
  holdingLabel: string;
  confirmingLabel: string;
  onConfirm: () => void;
  disabled?: boolean;
  busy?: boolean;
  describedBy?: string;
  size?: 'small' | 'medium';
  ariaLabel?: string;
  idleVariant?: 'outlined' | 'contained';
  idleIcon?: ReactNode;
}

const HOLD_DURATION_MS = 1200;

export default function HoldToConfirmButton({
  label,
  holdingLabel,
  confirmingLabel,
  onConfirm,
  disabled = false,
  busy = false,
  describedBy,
  size = 'medium',
  ariaLabel,
  idleVariant = 'contained',
  idleIcon,
}: HoldToConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const [completed, setCompleted] = useState(false);
  const timerRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopHolding = () => {
    clearTimer();
    setHolding(false);
    if (completedRef.current) {
      completedRef.current = false;
      setCompleted(false);
    }
  };

  const startHolding = () => {
    if (disabled || busy || holding) return;
    completedRef.current = false;
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      completedRef.current = true;
      setCompleted(true);
      onConfirm();
    }, HOLD_DURATION_MS);
  };

  useEffect(() => {
    if (!holding) return;
    const cancel = () => stopHolding();
    window.addEventListener('blur', cancel);
    return () => window.removeEventListener('blur', cancel);
  });

  useEffect(() => () => clearTimer(), []);

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    startHolding();
  };

  const handlePointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    stopHolding();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
      event.preventDefault();
      startHolding();
    }
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      stopHolding();
    }
  };

  const text = busy || completed ? confirmingLabel : holding ? holdingLabel : label;
  const active = holding || busy || completed;

  return (
    <Button
      type="button"
      variant={active ? 'contained' : idleVariant}
      color="error"
      size={size}
      className={`hold-confirm-button${holding ? ' is-holding' : ''}`}
      disabled={disabled || busy}
      aria-label={ariaLabel ?? label}
      aria-describedby={describedBy}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={stopHolding}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Box component="span" className="hold-confirm-fill" aria-hidden="true" />
      <Box component="span" className="hold-confirm-label">
        {!active && idleIcon}
        {text}
      </Box>
    </Button>
  );
}
