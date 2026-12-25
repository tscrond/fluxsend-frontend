import { Box, Button, MenuItem, TextField, Typography } from '@mui/material';
import type { FileVersion } from '@/api';
import {
  FOLLOW_CURRENT_VERSION,
  resolveShareVersionTarget,
} from '@/lib/shareVersions';

interface Props {
  fileId?: number | string;
  selectedVersionId: string;
  versions: FileVersion[];
  loading: boolean;
  loadError: boolean;
  disabled?: boolean;
  onSelectionChange: (versionId: string) => void;
}

export default function ShareVersionField({
  fileId,
  selectedVersionId,
  versions,
  loading,
  loadError,
  disabled = false,
  onSelectionChange,
}: Props) {
  const target = resolveShareVersionTarget({
    fileId,
    selectedVersionId,
    versions,
    loading,
    loadError,
  });

  return (
    <Box className="flex flex-col gap-1.5">
      <TextField
        select
        fullWidth
        size="small"
        label="Version shared"
        value={selectedVersionId}
        disabled={disabled || target.disabled}
        error={Boolean(target.pinnedVersionId && target.message)}
        helperText={target.message || undefined}
        onChange={(event) => onSelectionChange(event.target.value)}
      >
        {target.options.map((option) => (
          <MenuItem key={option.value || 'current'} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </TextField>
      {target.pinnedVersionId && !disabled && (
        <Box className="flex justify-end">
          <Button size="small" onClick={() => onSelectionChange(FOLLOW_CURRENT_VERSION)}>
            Use latest version
          </Button>
        </Box>
      )}
      <Typography
        variant="caption"
        color={target.valid ? 'text.secondary' : 'error'}
        role="status"
      >
        {target.confirmation}
      </Typography>
    </Box>
  );
}
