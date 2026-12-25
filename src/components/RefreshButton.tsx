import { IconButton, Tooltip } from '@mui/material';
import { RefreshCw } from 'lucide-react';

interface RefreshButtonProps {
  label: string;
  onClick: () => void;
  busy?: boolean;
}

export default function RefreshButton({ label, onClick, busy = false }: RefreshButtonProps) {
  return (
    <Tooltip title={label}>
      <span>
        <IconButton size="small" aria-label={label} onClick={onClick} disabled={busy}>
          <RefreshCw size={16} className={busy ? 'animate-spin' : undefined} aria-hidden="true" />
        </IconButton>
      </span>
    </Tooltip>
  );
}
