import { useMemo, useState } from 'react';
import { useLocation, useSearchParams, Navigate, useNavigate } from 'react-router';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Divider,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { Database, KeyRound, Link2, Moon, Sun } from 'lucide-react';
import { ApiError, passwordLogin, passwordRegister, requestPasswordReset } from '@/api';
import { useAuth } from '@/hooks/useAuth';
import { useThemeMode } from '@/hooks/useThemeMode';
import { useToast } from '@/hooks/useToast';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function validateCredentials(emailRaw: string, password: string): string | null {
  const email = normalizeEmail(emailRaw);
  if (!email || !password) return 'Email and password are required.';
  if (!emailPattern.test(email)) return 'Please provide a valid email address.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  return null;
}

export default function LoginPage() {
  const { isAuthenticated, isLoading, authProviders, login, refresh } = useAuth();
  const { toast } = useToast();
  const { mode, toggleMode } = useThemeMode();
  const [search] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const from = (location.state as {
    from?: { pathname?: string; search?: string; hash?: string };
  } | null)?.from;
  const returnTo = from?.pathname?.startsWith('/')
    ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`
    : '/files';

  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pendingChallengeId, setPendingChallengeId] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [loginFailed, setLoginFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const verificationNotice = useMemo(() => search.get('verified') === '1', [search]);
  const resetNotice = useMemo(() => search.get('reset') === '1', [search]);

  if (isLoading) {
    return (
      <Box className="flex items-center justify-center h-screen" sx={{ bgcolor: 'background.default' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={returnTo} replace />;
  }

  async function onPasswordSignIn(event: React.FormEvent) {
    event.preventDefault();
    setLoginFailed(false);
    setFormError(null);

    const validationError = validateCredentials(email, password);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await passwordLogin(normalizeEmail(email), password);
      await refresh();
      navigate(returnTo, { replace: true });
    } catch (error) {
      setLoginFailed(true);
      setFormError(error instanceof ApiError ? error.message || 'We could not sign you in. Try again.' : 'We could not sign you in. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function onPasswordRegister(event: React.FormEvent) {
    event.preventDefault();
    setLoginFailed(false);
    setFormError(null);

    const validationError = validateCredentials(email, password);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const response = await passwordRegister(normalizeEmail(email), password);
      setPendingChallengeId(response.challenge_id);
      setPassword('');
      toast('success', 'Check your email for the verification link.');
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message || 'We could not create the account. Try again.' : 'We could not create the account. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function onPasswordResetRequest(event: React.FormEvent) {
  event.preventDefault();
  const normalizedEmail = normalizeEmail(resetEmail);
  if (!normalizedEmail || !emailPattern.test(normalizedEmail)) {
    toast('error', 'Please provide a valid email address.');
    return;
  }

  setResetSubmitting(true);
  try {
    await requestPasswordReset(normalizedEmail);
    toast('success', 'If that email has a password identity, a reset link will arrive shortly.');
    setResetOpen(false);
  } catch (error) {
    if (error instanceof ApiError) {
      toast('error', error.message || 'Password reset request failed.');
    } else {
      toast('error', 'Password reset request failed.');
    }
  } finally {
    setResetSubmitting(false);
  }
  }

  const supportingPoints = [
    { icon: Database, title: 'Your storage', desc: 'MinIO, AWS S3, or Google Cloud Storage.' },
    { icon: Link2, title: 'Signed sharing', desc: 'Expiring links and password protected public shares.' },
    { icon: KeyRound, title: 'Scoped access', desc: 'Workspace roles and API keys with explicit permissions.' },
  ];

  return (
    <Box
      component="main"
      sx={{
        minHeight: '100vh',
        width: '100%',
        bgcolor: 'background.paper',
      }}
    >
      <Box
        sx={{
          width: '100%',
          minHeight: '100vh',
          display: 'grid',
          gridTemplateColumns: { md: 'minmax(0, 1.05fr) minmax(0, 0.95fr)' },
          bgcolor: 'background.paper',
        }}
      >
        <Box
          sx={{
            order: { xs: 0, md: 1 },
            minWidth: 0,
            p: { xs: 3, sm: 5, md: 'clamp(40px, 6vw, 112px)' },
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <Box className="login-form-enter" sx={{ width: '100%', maxWidth: 480, mx: 'auto' }}>
            <Box className="mb-6 flex items-center justify-between gap-3">
              <Box className="flex items-center gap-3">
                <img src="/fs.png" alt="" width="32" height="32" />
                <Typography component="span" sx={{ fontWeight: 700, letterSpacing: '-0.035em' }}>
                  FLUX<span style={{ color: 'secondary.main' }}>SEND</span>
                </Typography>
              </Box>
              <IconButton
                aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                onClick={toggleMode}
                size="small"
              >
                {mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </IconButton>
            </Box>

            <Typography variant="h4" component="h1" sx={{ mb: 1 }}>
              Sign in to FluxSend
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Access your files, workspaces, and secure shares.
            </Typography>

            {verificationNotice && (
              <Alert severity="success" sx={{ mb: 2 }}>
                Email verified. You can now sign in.
              </Alert>
            )}

            {resetNotice && (
              <Alert severity="success" sx={{ mb: 2 }}>
                Password updated. Sign in with your new password.
              </Alert>
            )}

            <Tabs
              value={tab}
              onChange={(_, value) => {
                setTab(value);
                setFormError(null);
                setLoginFailed(false);
              }}
              sx={{ mb: 3 }}
              textColor="inherit"
              indicatorColor="primary"
            >
              <Tab value="signin" label="Sign in" />
              <Tab value="register" label="Create account" />
            </Tabs>

            {formError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {formError}
              </Alert>
            )}

            <Stack component="form" spacing={2} onSubmit={tab === 'signin' ? onPasswordSignIn : onPasswordRegister}>
              <TextField
                fullWidth
                label="Email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFormError(null);
                  if (loginFailed) setLoginFailed(false);
                }}
                autoComplete="email"
                error={tab === 'signin' && loginFailed}
                disabled={submitting}
              />
              <TextField
                fullWidth
                label="Password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFormError(null);
                  if (loginFailed) setLoginFailed(false);
                }}
                autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                error={tab === 'signin' && loginFailed}
                helperText={tab === 'signin' && loginFailed ? 'Check your email and password, then try again.' : undefined}
                disabled={submitting}
              />

              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={submitting}
                startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
              >
                {submitting
                  ? tab === 'signin' ? 'Signing in…' : 'Creating account…'
                  : tab === 'signin' ? 'Sign in' : 'Create account'}
              </Button>

              {tab === 'signin' && authProviders.password && (
                <Button
                  type="button"
                  variant="text"
                  onClick={() => {
                    setResetEmail(email);
                    setResetOpen(true);
                  }}
                  sx={{ alignSelf: 'flex-start' }}
                >
                  Forgot password?
                </Button>
              )}
            </Stack>

            {tab === 'register' && pendingChallengeId && (
              <Alert severity="info" sx={{ mt: 2 }}>
                Verification email sent. Open the link in that email, then return here to sign in.
              </Alert>
            )}

            <Divider sx={{ my: 3 }}>or</Divider>

            {authProviders.google && (
              <Button
                type="button"
                variant="outlined"
                size="large"
                fullWidth
                onClick={() => login('google')}
                startIcon={
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                    <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 01-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
                    <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z" fill="#34A853"/>
                    <path d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
                    <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 6.29C4.672 4.163 6.656 2.58 9 3.58z" fill="#EA4335"/>
                  </svg>
                }
              >
                Continue with Google
              </Button>
            )}

            {authProviders.github && (
              <Button
                type="button"
                variant="outlined"
                size="large"
                fullWidth
                onClick={() => login('github')}
                startIcon={
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z"/>
                  </svg>
                }
                sx={{ mt: authProviders.google ? 1.5 : 0 }}
              >
                Continue with GitHub
              </Button>
            )}
          </Box>
        </Box>

        <Box
          sx={{
            order: { xs: 1, md: 0 },
            minWidth: 0,
            p: { xs: 3, sm: 5, md: 'clamp(40px, 6vw, 112px)' },
            bgcolor: 'background.default',
            borderRight: { xs: 0, md: 1 },
            borderTop: { xs: 1, md: 0 },
            borderColor: 'divider',
            display: { xs: 'none', md: 'flex' },
            alignItems: 'center',
          }}
        >
          <Box className="login-copy-enter" sx={{ width: '100%', maxWidth: 600, mx: 'auto' }}>
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                px: 1.5,
                py: 0.75,
                mb: 3,
                border: 1,
                borderColor: 'divider',
                borderRadius: 999,
                bgcolor: 'background.paper',
                color: 'secondary.main',
                typography: 'caption',
                fontWeight: 600,
              }}
            >
              Open source file sharing
            </Box>
            <Typography
              variant="h2"
              component="h2"
              sx={{
                mb: 2.5,
                fontSize: { xs: '2rem', sm: '2.5rem', md: 'clamp(2.75rem, 4vw, 4rem)' },
                lineHeight: 1.05,
                letterSpacing: '-0.045em',
              }}
            >
              Your files stay in your storage.
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 4 }}>
              Sign in to manage private files, workspaces, and sharing links on your FluxSend instance.
            </Typography>
            <Stack spacing={3}>
              {supportingPoints.map((point) => (
                <Box key={point.title} className="flex items-start gap-3">
                  <Box sx={{ color: 'secondary.main', mt: 0.25 }}>
                    <point.icon size={18} aria-hidden="true" />
                  </Box>
                  <Box>
                    <Typography variant="subtitle2">{point.title}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {point.desc}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Stack>
          </Box>
        </Box>
      </Box>

      <Dialog open={resetOpen} onClose={() => setResetOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Reset password</DialogTitle>
        <DialogContent>
          <Stack component="form" spacing={2} onSubmit={onPasswordResetRequest} sx={{ pt: 1 }}>
            <Alert severity="info">
              Enter the email tied to your password identity. If the account exists, we will send a reset link.
            </Alert>
            <TextField
              fullWidth
              label="Email"
              type="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              autoComplete="email"
              disabled={resetSubmitting}
            />
            <DialogActions sx={{ px: 0, pb: 0 }}>
              <Button onClick={() => setResetOpen(false)} disabled={resetSubmitting}>
                Cancel
              </Button>
              <Button type="submit" variant="contained" disabled={resetSubmitting}>
                {resetSubmitting ? 'Sending…' : 'Send reset link'}
              </Button>
            </DialogActions>
          </Stack>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
