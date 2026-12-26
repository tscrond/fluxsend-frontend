import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Alert,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { Check, Copy, Eye, EyeOff, Send, X } from 'lucide-react';
import AnimatedIconSwap from '@/components/AnimatedIconSwap';
import AnimatedButtonContent from '@/components/AnimatedButtonContent';
import CopyEmbedLinkButton from '@/components/CopyEmbedLinkButton';
import {
  createWorkspaceShare,
  getWorkspaceFileVersions,
  type FileVersion,
  type WorkspaceFileEntry,
  type WorkspaceShare,
} from '@/api';
import ShareVersionField from '@/components/ShareVersionField';
import { useToast } from '@/hooks/useToast';
import { resolveEmbedLink } from '@/lib/shareLinks';
import { resolveShareVersionTarget } from '@/lib/shareVersions';

interface Props {
  workspaceId: string;
  file: WorkspaceFileEntry;
  onClose: () => void;
}

const durationOptions = [
  { value: '30m', label: '30 minutes' },
  { value: '1h', label: '1 hour' },
  { value: '6h', label: '6 hours' },
  { value: '24h', label: '24 hours' },
  { value: '72h', label: '3 days' },
  { value: '168h', label: '7 days' },
  { value: '720h', label: '30 days' },
];

export default function WorkspaceShareModal({ workspaceId, file, onClose }: Props) {
  const [access, setAccess] = useState<'public' | 'member'>('public');
  const [email, setEmail] = useState('');
  const [duration, setDuration] = useState('24h');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState('');
  const [versions, setVersions] = useState<FileVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(true);
  const [versionsError, setVersionsError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [creationCompleted, setCreationCompleted] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [result, setResult] = useState<WorkspaceShare | null>(null);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();
  const reduceMotion = useReducedMotion();
  const resultTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (resultTimerRef.current !== null) window.clearTimeout(resultTimerRef.current);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadVersions() {
      setVersionsLoading(true);
      try {
        const loaded: FileVersion[] = [];
        let cursor: string | undefined;
        do {
          const page = await getWorkspaceFileVersions(workspaceId, file.id, cursor);
          loaded.push(...(page.versions ?? []));
          const nextCursor = page.next_cursor;
          if (!nextCursor || nextCursor === cursor) break;
          cursor = nextCursor;
        } while (active);
        if (active) {
          setVersions(loaded);
          setVersionsError(false);
        }
      } catch {
        if (active) {
          setVersions([]);
          setVersionsError(true);
        }
      } finally {
        if (active) setVersionsLoading(false);
      }
    }
    void loadVersions();
    return () => {
      active = false;
    };
  }, [file.id, workspaceId]);

  const versionTarget = resolveShareVersionTarget({
    fileId: file.id,
    selectedVersionId,
    versions,
    loading: versionsLoading,
    loadError: versionsError,
  });
  const fileName = file.name.split('/').pop() || file.name;
  const memberMissing = access === 'member' && !email.trim();

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (memberMissing || !versionTarget.valid) {
      if (!versionTarget.valid) {
        toast('error', versionTarget.message || 'The selected version is unavailable.');
      }
      return;
    }
    setLoading(true);
    try {
      const created = await createWorkspaceShare(workspaceId, file.id, {
        ...(access === 'member' ? { email: email.trim() } : {}),
        duration,
        ...(password ? { password } : {}),
        ...(versionTarget.pinnedVersionId ? { version_id: versionTarget.pinnedVersionId } : {}),
      });
      setResult(created);
      setCreationCompleted(true);
      resultTimerRef.current = window.setTimeout(() => setShowResult(true), 650);
      setCopied(false);
      toast('success', created.target === 'pinned' ? 'Pinned workspace share created' : 'Workspace share created');
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Failed to create workspace share');
    } finally {
      setLoading(false);
    }
  };

  const copyLink = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.sharing_link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle className="flex items-center justify-between gap-3">
        <span className="truncate">Share “{fileName}”</span>
        <IconButton size="small" onClick={onClose} edge="end" aria-label="Close share dialog">
          <X size={18} />
        </IconButton>
      </DialogTitle>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={showResult ? 'result' : 'form'}
          initial={reduceMotion ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
          style={{ willChange: reduceMotion ? undefined : 'transform, opacity' }}
        >
      {showResult && result ? (
        <>
          <DialogContent className="flex flex-col gap-3">
            <Alert severity="success" role="status">
              Workspace share created. Copy the link before closing this dialog.
            </Alert>
            <Alert severity="info">
              {result.recipient_email
                ? `Members only: ${result.recipient_email} must sign in with this email to open the link.`
                : 'Public link: anyone who receives the URL can open it until it expires or is revoked.'}
            </Alert>
            <Stack direction="row" gap={1} useFlexGap flexWrap="wrap">
              <Chip
                size="small"
                label={result.password_protected ? 'Password protected' : 'No password'}
                color={result.password_protected ? 'warning' : 'default'}
                variant="outlined"
              />
              <Chip
                size="small"
                label={result.target === 'pinned'
                  ? `Pinned to version ${result.pinned_version_number}`
                  : 'Follows current version'}
                color={result.target === 'pinned' ? 'primary' : 'success'}
                variant="outlined"
              />
            </Stack>
            <Typography variant="body2" color="text.secondary">
              {result.target === 'pinned'
                ? `This immutable snapshot stays at version ${result.pinned_version_number}, even after new uploads.`
                : 'New uploads will replace the version available through this link.'}
            </Typography>
            <TextField
              fullWidth
              size="small"
              label="Share link"
              value={result.sharing_link}
              slotProps={{
                input: {
                  readOnly: true,
                  endAdornment: (
                    <InputAdornment position="end">
                      <Button
                        size="small"
                        className={copied ? 'confirmation-pulse' : undefined}
                        onClick={copyLink}
                      >
                        <AnimatedButtonContent
                          state={copied ? 'copied' : 'copy'}
                          minWidth={76}
                          icon={copied ? <Check size={14} /> : <Copy size={14} />}
                          label={copied ? 'Copied' : 'Copy'}
                        />
                      </Button>
                    </InputAdornment>
                  ),
                },
              }}
            />
            <Typography variant="caption" color="text.secondary">
              Expires {new Date(result.expires_at).toLocaleString()}
            </Typography>
            {!result.recipient_email && (
              <>
                <CopyEmbedLinkButton
                  url={resolveEmbedLink(result.embed_link, result.sharing_token)}
                  label="Copy embed link"
                  ariaLabel="Copy embed link"
                  size="small"
                  variant="outlined"
                  fullWidth
                />
                <Typography variant="caption" color="text.secondary">
                  Embed link opens the file inline in chats and browsers.
                </Typography>
              </>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={onClose}>Close</Button>
          </DialogActions>
        </>
      ) : (
        <form onSubmit={handleCreate}>
          <DialogContent className="flex flex-col gap-4">
            <Typography variant="body2" color="text.secondary">
              {file.name}
            </Typography>
            <ToggleButtonGroup
              exclusive
              fullWidth
              size="small"
              color="primary"
              value={access}
              aria-label="Share access"
              onChange={(_, value: 'public' | 'member' | null) => {
                if (value) setAccess(value);
              }}
            >
              <ToggleButton value="public">Public link</ToggleButton>
              <ToggleButton value="member">Specific member</ToggleButton>
            </ToggleButtonGroup>
            <Typography variant="caption" color="text.secondary" role="status">
              {access === 'public'
                ? 'Anyone with the link can open the shared file. No FluxSend account is needed.'
                : 'Only the named workspace member can open the link after signing in.'}
            </Typography>
            {access === 'member' && (
              <TextField
                type="email"
                label="Member email"
                size="small"
                fullWidth
                required
                autoFocus
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="member@example.com"
              />
            )}
            <TextField
              select
              label="Link expires in"
              size="small"
              fullWidth
              value={duration}
              onChange={(event) => setDuration(event.target.value)}
            >
              {durationOptions.map((option) => (
                <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
              ))}
            </TextField>
            <ShareVersionField
              fileId={file.id}
              selectedVersionId={selectedVersionId}
              versions={versions}
              loading={versionsLoading}
              loadError={versionsError}
              onSelectionChange={setSelectedVersionId}
            />
            <TextField
              label="Password (optional)"
              placeholder="Leave blank for no password"
              size="small"
              fullWidth
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => setShowPassword((visible) => !visible)}
                        edge="end"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        <AnimatedIconSwap state={showPassword ? 'hidden' : 'visible'} size={16}>
                          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </AnimatedIconSwap>
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={onClose}>Cancel</Button>
            <Button
              type="submit"
              variant="contained"
              className={creationCompleted ? 'confirmation-pulse' : undefined}
              disabled={loading || creationCompleted || memberMissing || !versionTarget.valid}
            >
              <AnimatedButtonContent
                state={loading ? 'loading' : creationCompleted ? 'completed' : 'idle'}
                minWidth={152}
                icon={loading
                  ? <CircularProgress size={14} color="inherit" />
                  : creationCompleted
                    ? <Check size={14} />
                    : <Send size={14} />}
                label={loading ? 'Creating…' : creationCompleted ? 'Completed' : 'Create share'}
              />
            </Button>
          </DialogActions>
        </form>
      )}
        </motion.div>
      </AnimatePresence>
    </Dialog>
  );
}
