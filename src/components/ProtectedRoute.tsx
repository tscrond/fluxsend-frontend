import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { Box } from '@mui/material';
import PageLoadingState from '@/components/PageLoadingState';

export default function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <Box sx={{ maxWidth: 960, mx: 'auto', p: { xs: 3, sm: 6 } }}>
        <PageLoadingState label="Loading account" />
      </Box>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
