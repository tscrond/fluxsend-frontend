import { Chip, Tooltip } from '@mui/material';

interface CurrentVersionChipProps {
  versionNumber?: number;
}

export default function CurrentVersionChip({ versionNumber }: CurrentVersionChipProps) {
  if (!versionNumber || versionNumber < 1) return null;

  return (
    <Tooltip title={`Current version v${versionNumber}`} arrow>
      <Chip
        label={`v${versionNumber}`}
        aria-label={`Current version ${versionNumber}`}
        size="small"
        color="primary"
        variant="outlined"
        sx={{
          height: 20,
          '& .MuiChip-label': { px: 0.75, fontWeight: 600 },
        }}
      />
    </Tooltip>
  );
}
