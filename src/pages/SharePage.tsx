import { useState, useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import {
  Box, Typography, TextField, Button, CircularProgress, Paper,
  InputAdornment, IconButton, Alert, useTheme,
} from '@mui/material';
import { Lock, Eye, EyeOff, Download, ExternalLink, ShieldOff, Clock, FileQuestion } from 'lucide-react';
import {
  ApiError,
  getPublicWorkspaceShareDownloadUrl,
  getPublicWorkspaceShareInfo,
  getShareInfo,
  getSharedDownloadUrl,
  getTargetedWorkspaceShareDownloadUrl,
  getTargetedWorkspaceShareInfo,
  resolvePublicShare,
  resolvePublicWorkspaceShare,
  resolveTargetedWorkspaceShare,
  type ShareInfoResponse,
  type WorkspaceShareInfo,
} from '@/api';
import { useAuth } from '@/hooks/useAuth';
import AnimatedIconSwap from '@/components/AnimatedIconSwap';
import SectionSkeleton from '@/components/SectionSkeleton';
import FadeInContent from '@/components/FadeInContent';
import { useDelayedLoading } from '@/hooks/useDelayedLoading';

const MAX_ATTEMPTS = 5;

type PageState =
  | { kind: 'loading' }
  | { kind: 'not_found' }
  | { kind: 'expired' }
  | { kind: 'blocked' }
  | { kind: 'auth_required' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; info: ShareInfoResponse | WorkspaceShareInfo; target: 'public' | 'targeted' };

function loadErrorState(err: unknown): PageState {
  if (err instanceof ApiError) {
    if (err.status === 404) return { kind: 'not_found' };
    if (err.status === 403) {
      const msg = err.message ?? '';
      if (msg.includes('expired') || msg.includes('expiration')) return { kind: 'expired' };
      return msg.includes('blocked') ? { kind: 'blocked' } : { kind: 'expired' };
    }
  }
  return { kind: 'error', message: err instanceof Error ? err.message : 'Unknown error' };
}

interface Props {
  workspaceShare?: boolean;
}

export default function SharePage({ workspaceShare = false }: Props) {
  const { token = '' } = useParams<{ token: string }>();
  const location = useLocation();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const theme = useTheme();

  const [state, setState] = useState<PageState>({ kind: 'loading' });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [attemptsLeft, setAttemptsLeft] = useState(MAX_ATTEMPTS);
  const showLoadingSkeleton = useDelayedLoading(state.kind === 'loading');

  // Fetch file bytes and trigger a browser download — avoids the "preview in new tab" issue
  // that occurs when the resolved URL is a CloudFront URL without Content-Disposition: attachment.
  // Falls back to window.open if CORS blocks the fetch.
  const triggerFetchDownload = async (url: string, fileName: string) => {
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error('Download failed');
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName.split('/').pop() || fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  useEffect(() => {
    if (workspaceShare) return;
    if (!token) {
      setState({ kind: 'not_found' });
      return;
    }
    let active = true;
    void getShareInfo(token)
      .then((info) => {
        if (active) setState({ kind: 'ready', info, target: 'public' });
      })
      .catch((err: unknown) => {
        if (active) setState(loadErrorState(err));
      });
    return () => {
      active = false;
    };
  }, [token, workspaceShare]);

  useEffect(() => {
    if (!workspaceShare || authLoading) return;
    if (!token) {
      setState({ kind: 'not_found' });
      return;
    }
    let active = true;
    const loadWorkspaceInfo = async () => {
      try {
        const info = await getPublicWorkspaceShareInfo(token);
        if (active) setState({ kind: 'ready', info, target: 'public' });
      } catch (err) {
        if (!(err instanceof ApiError) || err.status !== 404) throw err;
        if (!isAuthenticated) {
          if (active) setState({ kind: 'auth_required' });
          return;
        }
        const info = await getTargetedWorkspaceShareInfo(token);
        if (active) setState({ kind: 'ready', info, target: 'targeted' });
      }
    };
    void loadWorkspaceInfo()
      .catch((err: unknown) => {
        if (active) setState(loadErrorState(err));
      });
    return () => {
      active = false;
    };
  }, [authLoading, isAuthenticated, token, workspaceShare]);

  const handleResolve = async (targetMode: 'inline' | 'download') => {
    if (state.kind !== 'ready') return;
    setSubmitting(true);
    setPasswordError('');
    try {
      const resolveShare = (mode: 'inline' | 'download') => {
        if (!workspaceShare) return resolvePublicShare(token, mode, password);
        return state.target === 'targeted'
          ? resolveTargetedWorkspaceShare(token, mode, password)
          : resolvePublicWorkspaceShare(token, mode, password);
      };
      if (targetMode === 'download') {
        if (!state.info.password_protected) {
          // Route directly through the backend download endpoint which correctly sets
          // Content-Disposition: attachment (via proxy for CloudFront, or via signed URL params for S3).
          // Using window.location.href keeps the user on the current page when the browser
          // triggers the file download.
          window.location.href = workspaceShare
            ? state.target === 'targeted'
              ? getTargetedWorkspaceShareDownloadUrl(token, 'download')
              : getPublicWorkspaceShareDownloadUrl(token, 'download')
            : getSharedDownloadUrl(token, 'download');
          setSubmitting(false);
          return;
        }
        // Password-protected: verify password then use fetch+blob to force download
        const result = await resolveShare('download');
        await triggerFetchDownload(result.url, result.file_name);
        setSubmitting(false);
        return;
      }
      const result = await resolveShare(targetMode);
      window.open(result.url, '_blank', 'noopener,noreferrer');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 403 && err.message?.includes('blocked')) {
          setState({ kind: 'blocked' });
          return;
        }
        if (err.status === 403 || err.status === 401) {
          const remaining = attemptsLeft - 1;
          setAttemptsLeft(remaining);
          if (remaining <= 0) {
            setState({ kind: 'blocked' });
          } else {
            setPasswordError(`Incorrect password. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`);
          }
          return;
        }
        if (err.status === 404) { setState({ kind: 'not_found' }); return; }
        if (err.status === 403) { setState({ kind: 'expired' }); return; }
      }
      setPasswordError(err instanceof Error ? err.message : 'Failed to resolve share');
    } finally {
      setSubmitting(false);
    }
  };

  // Auto-resolve when share is not password-protected
  useEffect(() => {
    if (state.kind === 'ready' && !state.info.password_protected) {
      // Don't auto-redirect — show the two buttons
    }
  }, [state]);

  const card = (children: React.ReactNode) => (
    <Box
      className="flex items-center justify-center min-h-screen px-4"
      sx={{ bgcolor: 'background.default' }}
    >
      <Paper
        className="surface-enter"
        variant="outlined"
        sx={{
          p: { xs: 3, sm: 4 },
          width: '100%',
          maxWidth: 420,
        }}
      >
        {children}
      </Paper>
    </Box>
  );

  const logo = (
    <Box className="flex items-center gap-2 mb-6">
      <img src="/fs.png" alt="" width="28" height="28" className="h-7 w-auto" />
      <Typography variant="body1" fontWeight={700} sx={{ letterSpacing: '-0.03em', color: 'text.primary' }}>
        FLUX<span style={{ color: theme.palette.secondary.main }}>SEND</span>
      </Typography>
    </Box>
  );

  if (state.kind === 'loading') {
    return card(
      <Box className="flex flex-col items-center gap-3 py-4">
        {logo}
        {showLoadingSkeleton && (
          <FadeInContent>
            <Box sx={{ width: '100%' }}>
              <SectionSkeleton label="Loading share" variant="panel" rows={5} />
            </Box>
          </FadeInContent>
        )}
      </Box>,
    );
  }

  if (state.kind === 'auth_required') {
    return card(
      <>
        {logo}
        <Box className="flex flex-col items-center gap-3 py-2 text-center">
          <Box component="span" sx={{ display: 'inline-flex', color: 'secondary.main' }}><Lock size={40} /></Box>
          <Typography variant="h4" component="h1">Sign in required</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            This workspace file was shared with a specific member. Sign in with the recipient email to open it.
          </Typography>
          <Button component={Link} to="/login" state={{ from: location }} variant="contained">
            Sign in to continue
          </Button>
        </Box>
      </>,
    );
  }

  if (state.kind === 'not_found') {
    return card(
      <>
        {logo}
        <Box className="flex flex-col items-center gap-3 py-2 text-center">
          <Box component="span" sx={{ display: 'inline-flex', color: 'text.secondary' }}><FileQuestion size={40} /></Box>
          <Typography variant="h4" component="h1">Share not found</Typography>
          <Typography variant="body2" color="text.secondary">
            This link doesn't exist or has already been used.
          </Typography>
        </Box>
      </>,
    );
  }

  if (state.kind === 'expired') {
    return card(
      <>
        {logo}
        <Box className="flex flex-col items-center gap-3 py-2 text-center">
          <Box component="span" sx={{ display: 'inline-flex', color: 'warning.main' }}><Clock size={40} /></Box>
          <Typography variant="h4" component="h1">Link expired</Typography>
          <Typography variant="body2" color="text.secondary">
            This share link is no longer valid. Ask the sender for a new one.
          </Typography>
        </Box>
      </>,
    );
  }

  if (state.kind === 'blocked') {
    return card(
      <>
        {logo}
        <Box className="flex flex-col items-center gap-3 py-2 text-center">
          <Box component="span" sx={{ display: 'inline-flex', color: 'error.main' }}><ShieldOff size={40} /></Box>
          <Typography variant="h4" component="h1" color="error">Access blocked</Typography>
          <Typography variant="body2" color="text.secondary">
            Too many incorrect password attempts. This share has been revoked for security.
          </Typography>
        </Box>
      </>,
    );
  }

  if (state.kind === 'error') {
    return card(
      <>
        {logo}
        <Typography variant="h4" component="h1" sx={{ mb: 2 }}>Could not open share</Typography>
        <Alert severity="error" sx={{ mt: 1 }}>{state.message}</Alert>
      </>,
    );
  }

  // state.kind === 'ready'
  const { info } = state;
  const shortName = info.file_name.split('/').pop() ?? info.file_name;
  const expiresAt = new Date(info.expires_at).toLocaleString();
  const workspaceInfo = workspaceShare ? info as WorkspaceShareInfo : null;
  const versionCopy = workspaceInfo
    ? workspaceInfo.target === 'pinned'
      ? `Pinned to version ${workspaceInfo.pinned_version_number} — future uploads will not change this file.`
      : 'Follows the current version — later uploads replace the file available here.'
    : null;

  if (!info.password_protected) {
    return card(
      <>
        {logo}
        <Typography variant="h4" component="h1" sx={{ mb: 1 }}>Shared file</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }} className="truncate">
          {shortName}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 3 }}>
          Expires {expiresAt}
        </Typography>
        {versionCopy && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
            {versionCopy}
          </Typography>
        )}
        <Box className="flex flex-col gap-2">
          <Button
            fullWidth
            variant="contained"
            startIcon={submitting ? <CircularProgress size={14} sx={{ color: 'white' }} /> : <ExternalLink size={16} />}
            onClick={() => handleResolve('inline')}
            disabled={submitting}
          >
            View in browser
          </Button>
          <Button
            fullWidth
            variant="outlined"
            startIcon={<Download size={16} />}
            onClick={() => handleResolve('download')}
            disabled={submitting}
          >
            Download file
          </Button>
        </Box>
      </>,
    );
  }

  // Password-protected
  return card(
    <>
      {logo}
      <Box className="flex items-center gap-2 mb-1">
        <Box component="span" sx={{ display: 'inline-flex', color: 'secondary.main' }}><Lock size={18} /></Box>
        <Typography variant="h4" component="h1">Password required</Typography>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }} className="truncate">
        {shortName}
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 3 }}>
        Expires {expiresAt}
      </Typography>
      {versionCopy && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
          {versionCopy}
        </Typography>
      )}

      {passwordError && (
        <Alert severity="error" sx={{ mb: 2, py: 0.5 }}>{passwordError}</Alert>
      )}

      <Box
        component="form"
        onSubmit={(e) => { e.preventDefault(); handleResolve('inline'); }}
        className="flex flex-col gap-3"
      >
        <TextField
          fullWidth
          size="small"
          label="Password"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
          disabled={submitting}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  size="small"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  edge="end"
                >
                  <AnimatedIconSwap state={showPassword ? 'hidden' : 'visible'} size={16}>
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </AnimatedIconSwap>
                </IconButton>
              </InputAdornment>
            ),
          }}
        />
        <Button
          fullWidth
          variant="contained"
          type="submit"
          disabled={submitting || !password}
          startIcon={submitting ? <CircularProgress size={14} sx={{ color: 'white' }} /> : <ExternalLink size={16} />}
        >
          View in browser
        </Button>
        <Button
          fullWidth
          variant="outlined"
          disabled={submitting || !password}
          startIcon={<Download size={16} />}
          onClick={() => handleResolve('download')}
        >
          Download file
        </Button>
      </Box>
    </>,
  );
}
