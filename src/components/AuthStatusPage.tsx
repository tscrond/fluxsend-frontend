import type { ReactNode } from 'react';
import { Box, Paper, Stack, Typography } from '@mui/material';

interface AuthStatusPageProps {
  title: string;
  children: ReactNode;
}

export default function AuthStatusPage({ title, children }: AuthStatusPageProps) {
  return (
    <Box
      component="main"
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        px: 2,
        py: 6,
        bgcolor: 'background.default',
      }}
    >
      <Paper
        className="surface-enter"
        variant="outlined"
        sx={{
          width: '100%',
          maxWidth: 520,
          p: { xs: 3, sm: 4 },
          bgcolor: 'background.paper',
        }}
      >
        <Stack spacing={3}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <img src="/fs.png" alt="" width="32" height="32" />
            <Typography
              component="span"
              sx={{ fontWeight: 700, letterSpacing: '-0.035em', color: 'text.primary' }}
            >
              FLUX<span style={{ color: 'secondary.main' }}>SEND</span>
            </Typography>
          </Box>
          <Typography variant="h4" component="h1">
            {title}
          </Typography>
          {children}
        </Stack>
      </Paper>
    </Box>
  );
}
