import { Box } from '@mui/material';

interface APIScopeOptionLabelProps {
  label: string;
  scope: string;
}

export default function APIScopeOptionLabel({ label, scope }: APIScopeOptionLabelProps) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        flexWrap: 'wrap',
        minWidth: 0,
      }}
    >
      <Box component="span">{label}</Box>
      <Box
        component="code"
        sx={{
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          fontSize: '0.72rem',
          lineHeight: 1.4,
          px: 0.5,
          borderRadius: 0.5,
          bgcolor: 'action.hover',
          color: 'text.secondary',
          wordBreak: 'break-all',
        }}
      >
        {scope}
      </Box>
    </Box>
  );
}
