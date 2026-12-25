import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';
import { Alert, Button, Skeleton, Stack, Typography } from '@mui/material';
import { ApiError, verifyPasswordAttach } from '@/api';
import AuthStatusPage from '@/components/AuthStatusPage';

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export default function PasswordAttachVerifyPage() {
  const { id } = useParams<{ id: string }>();
  const [search] = useSearchParams();
  const navigate = useNavigate();

  const email = useMemo(() => normalizeEmail(search.get('email') ?? ''), [search]);
  const code = useMemo(() => (search.get('code') ?? '').trim(), [search]);

  const [status, setStatus] = useState<'pending' | 'success' | 'error'>('pending');
  const [message, setMessage] = useState('Verifying your password setup request...');

  useEffect(() => {
    let cancelled = false;

    async function run() {
      if (!id || !email || !code) {
        setStatus('error');
        setMessage('The verification link is invalid or incomplete.');
        return;
      }

      try {
        await verifyPasswordAttach(id, email, code);
        if (cancelled) return;
        setStatus('success');
        setMessage('Password login is now linked to your account. Redirecting...');
        window.setTimeout(() => {
          navigate('/settings?password_attached=1', { replace: true });
        }, 1200);
      } catch (error) {
        if (cancelled) return;
        setStatus('error');
        if (error instanceof ApiError) {
          setMessage(error.message || 'Password setup verification failed.');
          return;
        }
        setMessage('Password setup verification failed. Please try again.');
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [id, email, code, navigate]);

  return (
    <AuthStatusPage title="Link password login">
      <Stack spacing={2} alignItems="flex-start">
        {status === 'pending' && <Skeleton variant="rounded" width={180} height={24} />}
        <Typography role="status" aria-live="polite" color="text.secondary">
          {message}
        </Typography>
        {status === 'success' && (
          <Alert severity="success" sx={{ width: '100%' }}>
            You can now use email and password authentication for this account.
          </Alert>
        )}
        {status !== 'pending' && (
          <Stack direction="row" spacing={1.5}>
            <Button component={RouterLink} to="/settings" variant="contained">
              Go to settings
            </Button>
            <Button component={RouterLink} to="/login" variant="outlined">
              Go to login
            </Button>
          </Stack>
        )}
      </Stack>
    </AuthStatusPage>
  );
}
