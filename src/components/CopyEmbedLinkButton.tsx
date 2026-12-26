import { useEffect, useRef, useState } from 'react';
import { Button, type ButtonProps } from '@mui/material';
import { Check, Code } from 'lucide-react';
import AnimatedButtonContent from '@/components/AnimatedButtonContent';

interface CopyEmbedLinkButtonProps {
  url: string;
  label?: string;
  copiedLabel?: string;
  ariaLabel?: string;
  size?: ButtonProps['size'];
  variant?: ButtonProps['variant'];
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
  minWidth?: number;
}

export default function CopyEmbedLinkButton({
  url,
  label = 'Copy embed link',
  copiedLabel = 'Link copied',
  ariaLabel,
  size = 'small',
  variant = 'outlined',
  fullWidth = false,
  disabled = false,
  className,
  minWidth = 148,
}: CopyEmbedLinkButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      return;
    }
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setCopied(false);
    }, 2000);
  };

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      fullWidth={fullWidth}
      disabled={disabled}
      className={className}
      aria-label={ariaLabel ?? label}
      onClick={() => void handleCopy()}
    >
      <AnimatedButtonContent
        state={copied ? 'copied' : 'copy'}
        minWidth={minWidth}
        icon={copied ? <Check size={14} /> : <Code size={14} />}
        label={copied ? copiedLabel : label}
      />
    </Button>
  );
}
