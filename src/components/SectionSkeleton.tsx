import { Box, Skeleton } from '@mui/material';

interface SectionSkeletonProps {
  label: string;
  variant?: 'cards' | 'panel' | 'preview' | 'table';
  rows?: number;
  showHeading?: boolean;
}

export default function SectionSkeleton({
  label,
  variant = 'panel',
  rows = 3,
  showHeading = true,
}: SectionSkeletonProps) {
  return (
    <Box role="status" aria-label={label}>
      <Box component="span" className="sr-only">{label}</Box>
      {variant === 'table' && (
        <Box sx={{ display: 'grid', gap: 1 }}>
          <Skeleton variant="rounded" height={38} />
          {Array.from({ length: rows }, (_, index) => (
            <Skeleton key={index} variant="rounded" height={54} />
          ))}
        </Box>
      )}

      {variant === 'cards' && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' },
            gap: 2,
          }}
        >
          {Array.from({ length: rows }, (_, index) => (
            <Skeleton key={index} variant="rounded" height={160} />
          ))}
        </Box>
      )}

      {variant === 'panel' && (
        <Box sx={{ display: 'grid', gap: 1.25 }}>
          {showHeading && <Skeleton variant="rounded" width="38%" height={26} />}
          {Array.from({ length: rows }, (_, index) => (
            <Skeleton
              key={index}
              variant="rounded"
              width={index === rows - 1 ? '72%' : '100%'}
              height={18}
            />
          ))}
        </Box>
      )}

      {variant === 'preview' && (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <Skeleton variant="rounded" width="45%" height={24} />
          <Skeleton variant="rounded" height={300} />
          <Skeleton variant="rounded" width="84%" height={18} />
        </Box>
      )}
    </Box>
  );
}
