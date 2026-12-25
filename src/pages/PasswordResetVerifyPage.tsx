import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';
import { Alert, Button, Skeleton, Stack, TextField, Typography } from '@mui/material';
import { ApiError, verifyPasswordReset } from '@/api';
import AuthStatusPage from '@/components/AuthStatusPage';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export default function PasswordResetVerifyPage() {
  const { id } = useParams<{ id: string }>();
  const [search] = useSearchParams();
  const navigate = useNavigate();

  const email = useMemo(() => normalizeEmail(search.get('email') ?? ''), [search]);
  const code = useMemo(() => (search.get('code') ?? '').trim(), [search]);

  const [phase, setPhase] = useState<'verifying' | 'ready' | 'resetting' | 'error'>('verifying');
  const [message, setMessage] = useState('Verifying your reset link...');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function run() {
      if (!id || !email || !code || !emailPattern.test(email)) {
        setPhase('error');
        setMessage('The reset link is invalid or incomplete.');
        return;
      }

      try {
        await verifyPasswordReset(id, email, code);
        if (cancelled) return;
        setPhase('ready');
        setMessage('Reset link verified. Choose a new password below.');
      } catch (error) {
        if (cancelled) return;
        setPhase('error');
        if (error instanceof ApiError) {
          setMessage(error.message || 'Password reset verification failed.');
          return;
        }
        setMessage('Password reset verification failed. Please try again.');
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [id, email, code]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const normalizedPassword = newPassword.trim();
    if (normalizedPassword.length < 8) {
      setMessage('Password must be at least 8 characters.');
      return;
    }
    if (normalizedPassword !== confirmPassword.trim()) {
      setMessage('Passwords do not match.');
      return;
    }

    if (!id || !email || !code) {
      setMessage('The reset link is invalid or incomplete.');
      return;
    }

    setPhase('resetting');
    setMessage('Saving your new password...');
    try {
      await verifyPasswordReset(id, email, code, normalizedPassword);
      navigate('/login?reset=1', { replace: true });
    } catch (error) {
      setPhase('ready');
      if (error instanceof ApiError) {
        setMessage(error.message || 'Password reset failed.');
        return;
      }
      setMessage('Password reset failed. Please try again.');
    }
  }

  return (
    <AuthStatusPage title="Reset your password">
      <Stack spacing={2}>
        {(phase === 'verifying' || phase === 'resetting') && <Skeleton variant="rounded" width={220} height={28} />}
        <Typography role="status" aria-live="polite" color="text.secondary">
          {message}
        </Typography>
        {phase === 'ready' && (
          <Stack component="form" spacing={2} onSubmit={handleSubmit}>
            <TextField
              label="Email"
              type="email"
              value={email}
              disabled
              fullWidth
            />
            <TextField
              label="New password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              fullWidth
            />
            <TextField
              label="Confirm password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              fullWidth
            />
            <Button type="submit" variant="contained" size="large">
              Update password
            </Button>
          </Stack>
        )}
        {phase === 'error' && <Alert severity="error">{message}</Alert>}
        <Button component={RouterLink} to="/login" variant="outlined">
          Back to login
        </Button>
      </Stack>
    </AuthStatusPage>
  );
}
