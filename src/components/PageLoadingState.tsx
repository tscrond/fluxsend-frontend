import { Box, Skeleton } from '@mui/material';

interface PageLoadingStateProps {
  label: string;
  variant?: 'cards' | 'rows';
}

export default function PageLoadingState({ label, variant = 'rows' }: PageLoadingStateProps) {
  return (
    <Box role="status" aria-label={label}>
      <Skeleton variant="rounded" width={180} height={36} />
      <Skeleton variant="rounded" width={280} height={20} sx={{ mt: 1, mb: 4 }} />
      {variant === 'cards' ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }, gap: 2 }}>
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} variant="rounded" height={176} />
          ))}
        </Box>
      ) : (
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} variant="rounded" height={item === 0 ? 176 : 112} />
          ))}
        </Box>
      )}
    </Box>
  );
}
