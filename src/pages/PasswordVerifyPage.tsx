import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';
import { Button, Skeleton, Stack, Typography } from '@mui/material';
import { passwordVerifyNewUser, ApiError } from '@/api';
import AuthStatusPage from '@/components/AuthStatusPage';

export default function PasswordVerifyPage() {
  const { id } = useParams<{ id: string }>();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'pending' | 'success' | 'error'>('pending');
  const [message, setMessage] = useState('Verifying your email...');

  const email = useMemo(() => (search.get('email') ?? '').trim().toLowerCase(), [search]);
  const code = useMemo(() => (search.get('code') ?? '').trim(), [search]);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      if (!id || !email || !code) {
        setStatus('error');
        setMessage('The verification link is invalid or incomplete.');
        return;
      }

      try {
        await passwordVerifyNewUser(id, email, code);
        if (cancelled) return;
        setStatus('success');
        setMessage('Email verified. Redirecting to login...');
        window.setTimeout(() => {
          navigate('/login?verified=1', { replace: true });
        }, 1200);
      } catch (error) {
        if (cancelled) return;
        setStatus('error');
        if (error instanceof ApiError) {
          setMessage(error.message || 'Verification failed.');
          return;
        }
        setMessage('Verification failed. Please try again.');
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [id, email, code, navigate]);

  return (
    <AuthStatusPage title="Confirm your email">
      <Stack spacing={2} alignItems="flex-start">
        {status === 'pending' && <Skeleton variant="rounded" width={180} height={24} />}
        <Typography role="status" aria-live="polite" color="text.secondary">
          {message}
        </Typography>
        {status !== 'pending' && (
          <Button component={RouterLink} to="/login" variant="contained">
            Go to login
          </Button>
        )}
      </Stack>
    </AuthStatusPage>
  );
}
