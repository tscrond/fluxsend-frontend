import { Fragment, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Alert,
  Box,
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
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { Check, Clock, Copy, History, Link2, Plus, Trash2, X } from 'lucide-react';
import {
  createPersonalSendMeLink,
  createSendMeLink,
  listPersonalSendMeLinkUploads,
  listPersonalSendMeLinks,
  listSendMeLinkUploads,
  listSendMeLinks,
  revokePersonalSendMeLink,
  revokeSendMeLink,
  type SendMeLink,
  type SendMeLinkCreateRequest,
  type SendMeLinkUpload,
} from '@/api';
import RefreshButton from '@/components/RefreshButton';
import AnimatedButtonContent from '@/components/AnimatedButtonContent';
import AnimatedIconSwap from '@/components/AnimatedIconSwap';
import FadeInContent from '@/components/FadeInContent';
import SectionSkeleton from '@/components/SectionSkeleton';
import HoldToConfirmButton from '@/components/HoldToConfirmButton';
import { useToast } from '@/hooks/useToast';
import { formatBytes, formatDateFull } from '@/lib/utils';

export type SendMeLinksScope = 'personal' | 'workspace';

export interface SendMeLinksPanelCopy {
  title: string;
  description: string;
  createLabel: string;
  dialogTitle: string;
  dialogDescription: string;
  destinationHelper: string;
  submitLabel: string;
  createdAlert: string;
  emptyTitle: string;
  emptyDescription: string;
}

interface Props {
  scope: SendMeLinksScope;
  workspaceId?: string;
  copy: SendMeLinksPanelCopy;
}

interface HistoryState {
  loading: boolean;
  error: string | null;
  items: SendMeLinkUpload[];
}

const durationOptions = [
  { value: '', label: 'Never' },
  { value: '30m', label: '30 minutes' },
  { value: '1h', label: '1 hour' },
  { value: '6h', label: '6 hours' },
  { value: '24h', label: '24 hours' },
  { value: '72h', label: '3 days' },
  { value: '168h', label: '7 days' },
  { value: '720h', label: '30 days' },
];

const statusConfig: Record<SendMeLink['status'], { label: string; color: 'success' | 'warning' | 'default' }> = {
  active: { label: 'Active', color: 'success' },
  expired: { label: 'Expired', color: 'warning' },
  revoked: { label: 'Revoked', color: 'default' },
};

function normalizeFolder(value: string | undefined): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed || trimmed === '/') return '/';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function requestErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() !== '' ? error.message : fallback;
}

function getLinkPresentation(link: SendMeLink) {
  const folder = normalizeFolder(link.destination_folder);
  const status = statusConfig[link.status] ?? statusConfig.revoked;
  const expiresAt = link.expires_at ? new Date(link.expires_at) : null;
  const expired = link.status === 'expired'
    || Boolean(expiresAt && expiresAt.getTime() <= Date.now());
  return { folder, status, expiresAt, expired };
}

async function fetchLinks(scope: SendMeLinksScope, workspaceId?: string): Promise<SendMeLink[]> {
  if (scope === 'personal') return listPersonalSendMeLinks();
  if (!workspaceId) return [];
  return listSendMeLinks(workspaceId);
}

async function createLinkForScope(
  scope: SendMeLinksScope,
  workspaceId: string | undefined,
  input: SendMeLinkCreateRequest,
): Promise<SendMeLink> {
  if (scope === 'personal') return createPersonalSendMeLink(input);
  return createSendMeLink(workspaceId ?? '', input);
}

async function revokeLinkForScope(
  scope: SendMeLinksScope,
  workspaceId: string | undefined,
  linkId: string,
): Promise<SendMeLink> {
  if (scope === 'personal') return revokePersonalSendMeLink(linkId);
  return revokeSendMeLink(workspaceId ?? '', linkId);
}

async function fetchLinkUploads(
  scope: SendMeLinksScope,
  workspaceId: string | undefined,
  linkId: string,
): Promise<SendMeLinkUpload[]> {
  if (scope === 'personal') return listPersonalSendMeLinkUploads(linkId);
  return listSendMeLinkUploads(workspaceId ?? '', linkId);
}

interface CreateDialogProps {
  scope: SendMeLinksScope;
  workspaceId?: string;
  copy: SendMeLinksPanelCopy;
  onClose: () => void;
  onCreated: (link: SendMeLink) => void;
}

function CreateSendMeLinkDialog({ scope, workspaceId, copy, onClose, onCreated }: CreateDialogProps) {
  const [destinationFolder, setDestinationFolder] = useState('/');
  const [duration, setDuration] = useState('24h');
  const [creating, setCreating] = useState(false);
  const [creationCompleted, setCreationCompleted] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [created, setCreated] = useState<SendMeLink | null>(null);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();
  const reduceMotion = useReducedMotion();
  const resultTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (resultTimerRef.current !== null) window.clearTimeout(resultTimerRef.current);
  }, []);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreating(true);
    try {
      const normalizedFolder = normalizeFolder(destinationFolder);
      const payload: SendMeLinkCreateRequest = {};
      if (normalizedFolder !== '/') payload.destination_folder = normalizedFolder;
      if (duration) payload.duration = duration;
      const link = await createLinkForScope(scope, workspaceId, payload);
      setCreated(link);
      setCopied(false);
      setCreationCompleted(true);
      onCreated(link);
      resultTimerRef.current = window.setTimeout(() => {
        setShowResult(true);
      }, 650);
      toast('success', 'Send-me link created');
    } catch (error) {
      toast('error', requestErrorMessage(error, 'Failed to create send-me link'));
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.sharing_link);
      setCopied(true);
      toast('success', 'Send-me link copied');
    } catch {
      toast('error', 'Failed to copy send-me link');
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle className="flex items-center justify-between gap-3">
        <span>{copy.dialogTitle}</span>
        <IconButton size="small" onClick={onClose} edge="end" aria-label="Close create send-me link dialog">
          <X size={16} />
        </IconButton>
      </DialogTitle>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={showResult && created ? 'result' : 'form'}
          initial={reduceMotion ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
          style={{ willChange: reduceMotion ? undefined : 'transform, opacity' }}
        >
          {showResult && created ? (
            <>
              <DialogContent className="flex flex-col gap-3">
                <Alert severity="success" role="status">
                  {copy.createdAlert}
                </Alert>
                <TextField
                  fullWidth
                  size="small"
                  label="Send-me link"
                  value={created.sharing_link}
                  slotProps={{
                    input: {
                      readOnly: true,
                      endAdornment: (
                        <InputAdornment position="end">
                          <Button
                            size="small"
                            className={copied ? 'confirmation-pulse' : undefined}
                            onClick={() => void handleCopy()}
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
                <Typography variant="body2" color="text.secondary">
                  Destination folder: {normalizeFolder(created.destination_folder)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {created.expires_at
                    ? `Expires ${formatDateFull(created.expires_at)}`
                    : 'Never expires'}
                </Typography>
              </DialogContent>
              <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button onClick={onClose}>Close</Button>
              </DialogActions>
            </>
          ) : (
            <form onSubmit={(event) => void handleCreate(event)}>
              <DialogContent className="flex flex-col gap-4">
                <Typography variant="body2" color="text.secondary">
                  {copy.dialogDescription}
                </Typography>
                <TextField
                  label="Destination folder"
                  size="small"
                  fullWidth
                  value={destinationFolder}
                  onChange={(event) => setDestinationFolder(event.target.value)}
                  helperText={copy.destinationHelper}
                  placeholder="/"
                  autoFocus
                />
                <TextField
                  select
                  label="Link expires in"
                  size="small"
                  fullWidth
                  value={duration}
                  onChange={(event) => setDuration(event.target.value)}
                  helperText="Choose Never for a link that does not expire."
                >
                  {durationOptions.map((option) => (
                    <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                  ))}
                </TextField>
              </DialogContent>
              <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button onClick={onClose}>Cancel</Button>
                <Button
                  type="submit"
                  variant="contained"
                  className={creationCompleted ? 'confirmation-pulse' : undefined}
                  disabled={creating || creationCompleted}
                >
                  <AnimatedButtonContent
                    state={creating ? 'loading' : creationCompleted ? 'completed' : 'idle'}
                    minWidth={152}
                    icon={creating
                      ? <CircularProgress size={14} color="inherit" />
                      : creationCompleted
                        ? <Check size={14} />
                        : <Plus size={14} />}
                    label={creating ? 'Creating…' : creationCompleted ? 'Completed' : copy.submitLabel}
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

export default function SendMeLinksPanel({ scope, workspaceId, copy }: Props) {
  const [links, setLinks] = useState<SendMeLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [historyByLink, setHistoryByLink] = useState<Record<string, HistoryState>>({});
  const { toast } = useToast();
  const theme = useTheme();
  const compactLayout = useMediaQuery(theme.breakpoints.down('md'));
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
  }, []);

  useEffect(() => {
    let active = true;
    fetchLinks(scope, workspaceId)
      .then((items) => {
        if (active) setLinks(items ?? []);
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(requestErrorMessage(error, 'Failed to load send-me links'));
          toast('error', 'Failed to load send-me links');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scope, toast, workspaceId]);

  const loadLinks = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const items = await fetchLinks(scope, workspaceId);
      setLinks(items ?? []);
    } catch (error) {
      setLoadError(requestErrorMessage(error, 'Failed to load send-me links'));
      toast('error', requestErrorMessage(error, 'Failed to load send-me links'));
    } finally {
      setLoading(false);
    }
  };

  const refreshLinksSilently = async () => {
    try {
      const items = await fetchLinks(scope, workspaceId);
      setLinks(items ?? []);
    } catch {
      // Keep the optimistic/returned state when a background refresh fails.
    }
  };

  const handleCreated = (link: SendMeLink) => {
    setLoadError(null);
    setLinks((current) => [link, ...current.filter((item) => item.id !== link.id)]);
  };

  const handleCopy = async (link: SendMeLink) => {
    try {
      await navigator.clipboard.writeText(link.sharing_link);
      setCopiedId(link.id);
      toast('success', 'Send-me link copied');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedId((current) => (current === link.id ? null : current));
      }, 2000);
    } catch {
      toast('error', 'Failed to copy send-me link');
    }
  };

  const handleRevoke = async (link: SendMeLink) => {
    setRevoking(link.id);
    try {
      const updated = await revokeLinkForScope(scope, workspaceId, link.id);
      setLinks((current) => current.map((item) => (
        item.id === link.id
          ? { ...item, ...updated, status: updated?.status ?? 'revoked' }
          : item
      )));
      toast('success', 'Send-me link revoked');
      await refreshLinksSilently();
    } catch (error) {
      toast('error', requestErrorMessage(error, 'Failed to revoke send-me link'));
    } finally {
      setRevoking(null);
    }
  };

  const toggleUploadHistory = async (link: SendMeLink) => {
    if (expandedId === link.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(link.id);
    setHistoryByLink((current) => ({
      ...current,
      [link.id]: {
        loading: true,
        error: null,
        items: current[link.id]?.items ?? [],
      },
    }));
    try {
      const items = await fetchLinkUploads(scope, workspaceId, link.id);
      setHistoryByLink((current) => ({
        ...current,
        [link.id]: { loading: false, error: null, items: items ?? [] },
      }));
    } catch (error) {
      setHistoryByLink((current) => ({
        ...current,
        [link.id]: {
          loading: false,
          error: requestErrorMessage(error, 'Failed to load upload history'),
          items: [],
        },
      }));
    }
  };

  const renderHistory = (link: SendMeLink, compact: boolean) => {
    const history = historyByLink[link.id];
    if (!history || history.loading) {
      return (
        <Box className="flex items-center gap-2 py-2" role="status">
          <CircularProgress size={16} />
          <Typography variant="caption" color="text.secondary">Loading uploads…</Typography>
        </Box>
      );
    }
    if (history.error) {
      return <Alert severity="error">{history.error}</Alert>;
    }
    if (history.items.length === 0) {
      return (
        <Typography variant="body2" color="text.secondary">
          No uploads yet
        </Typography>
      );
    }
    if (compact) {
      return (
        <Stack spacing={1} aria-label={`Uploads for ${normalizeFolder(link.destination_folder)}`}>
          {history.items.map((upload) => (
            <Box
              key={upload.id}
              sx={{
                p: 1.25,
                border: 1,
                borderColor: 'divider',
                borderRadius: 1,
                bgcolor: 'background.paper',
              }}
            >
              <Typography variant="body2" fontWeight={600} sx={{ wordBreak: 'break-word' }}>
                {upload.file_name}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                {formatBytes(upload.size)} · {formatDateFull(upload.uploaded_at)}
              </Typography>
            </Box>
          ))}
        </Stack>
      );
    }
    return (
      <Table size="small" aria-label={`Uploads for ${normalizeFolder(link.destination_folder)}`}>
        <TableHead>
          <TableRow>
            <TableCell>File</TableCell>
            <TableCell>Size</TableCell>
            <TableCell>Uploaded</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {history.items.map((upload) => (
            <TableRow key={upload.id}>
              <TableCell>
                <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>{upload.file_name}</Typography>
              </TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatBytes(upload.size)}</TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateFull(upload.uploaded_at)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  };

  return (
    <Box>
      <Box className="flex items-start justify-between gap-3 mb-4 flex-wrap">
        <Box>
          <Typography variant="h6" component="h2" fontWeight={700}>{copy.title}</Typography>
          <Typography variant="body2" color="text.secondary">
            {copy.description}
          </Typography>
        </Box>
        <Box className="flex items-center gap-1" sx={{ width: { xs: '100%', sm: 'auto' } }}>
          <RefreshButton label="Refresh send-me links" onClick={() => void loadLinks()} busy={loading} />
          <Button
            size="small"
            variant="contained"
            startIcon={<Plus size={15} />}
            onClick={() => setCreateOpen(true)}
            sx={{ flex: { xs: 1, sm: 'initial' } }}
          >
            {copy.createLabel}
          </Button>
        </Box>
      </Box>

      {loading ? (
        <SectionSkeleton label="Loading send-me links" variant="table" rows={4} />
      ) : (
        <FadeInContent>
          {loadError ? (
            <Alert severity="error">{loadError}</Alert>
          ) : links.length === 0 ? (
            <Paper variant="outlined" className="flex flex-col items-center py-16 text-center">
              <Link2 size={44} className="text-slate-400 mb-3" />
              <Typography variant="subtitle1" fontWeight={600}>{copy.emptyTitle}</Typography>
              <Typography variant="body2" color="text.secondary">
                {copy.emptyDescription}
              </Typography>
            </Paper>
          ) : compactLayout ? (
            <Stack component={Paper} variant="outlined" spacing={1.5} sx={{ p: 1.5 }}>
              {links.map((link) => {
                const { folder, status, expiresAt, expired } = getLinkPresentation(link);
                const historyOpen = expandedId === link.id;
                return (
                  <Paper key={link.id} variant="outlined" sx={{ p: 1.5, borderRadius: 2, minWidth: 0 }}>
                    <Box className="flex items-start justify-between gap-2">
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="caption" color="text.secondary">Destination folder</Typography>
                        <Typography variant="subtitle1" component="div" fontWeight={700} sx={{ wordBreak: 'break-word' }}>
                          {folder}
                        </Typography>
                      </Box>
                      <Chip
                        size="small"
                        label={status.label}
                        color={status.color}
                        variant={link.status === 'revoked' ? 'outlined' : undefined}
                        sx={{ flexShrink: 0 }}
                      />
                    </Box>

                    <Box
                      sx={{
                        mt: 1.5,
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                        gap: 1.25,
                      }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="caption" color="text.secondary">Created by</Typography>
                        <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>
                          {link.created_by_email || link.created_by}
                        </Typography>
                      </Box>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="caption" color="text.secondary">Uploads</Typography>
                        <Typography variant="body2">{link.upload_count}</Typography>
                      </Box>
                      <Box sx={{ minWidth: 0, gridColumn: '1 / -1' }}>
                        <Typography variant="caption" color="text.secondary">Expires</Typography>
                        <Typography variant="body2" color={expired ? 'error' : 'text.primary'}>
                          {expiresAt ? formatDateFull(link.expires_at ?? '') : 'Never'}
                        </Typography>
                      </Box>
                    </Box>

                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5 }}>
                      <Button
                        fullWidth
                        size="small"
                        variant="outlined"
                        startIcon={(
                          <AnimatedIconSwap state={copiedId === link.id ? 'copied' : 'copy'} size={14}>
                            {copiedId === link.id ? <Check size={14} /> : <Copy size={14} />}
                          </AnimatedIconSwap>
                        )}
                        disabled={link.status !== 'active'}
                        onClick={() => void handleCopy(link)}
                        aria-label={`Copy link for ${folder}`}
                      >
                        {copiedId === link.id ? 'Copied' : 'Copy link'}
                      </Button>
                      <Button
                        fullWidth
                        size="small"
                        variant="text"
                        startIcon={<History size={14} />}
                        onClick={() => void toggleUploadHistory(link)}
                        aria-expanded={historyOpen}
                        aria-label={`Upload history for ${folder}`}
                      >
                        {historyOpen ? 'Hide uploads' : 'Upload history'}
                      </Button>
                      <Box sx={{ display: 'flex', flex: 1, '& > button': { width: '100%' } }}>
                        <HoldToConfirmButton
                          size="small"
                          idleVariant="outlined"
                          idleIcon={<Trash2 size={14} />}
                          label="Revoke"
                          holdingLabel="Hold to revoke"
                          confirmingLabel="Revoking…"
                          busy={revoking === link.id}
                          disabled={link.status === 'revoked'}
                          ariaLabel={`Revoke send-me link for ${folder}`}
                          onConfirm={() => void handleRevoke(link)}
                        />
                      </Box>
                    </Stack>

                    {historyOpen && (
                      <Box sx={{ mt: 1.5, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
                        <FadeInContent>
                          <Box className="flex items-center gap-1.5 mb-1.5">
                            <Clock size={14} />
                            <Typography variant="caption" color="text.secondary" fontWeight={600}>
                              Upload history
                            </Typography>
                          </Box>
                          {renderHistory(link, true)}
                        </FadeInContent>
                      </Box>
                    )}
                  </Paper>
                );
              })}
            </Stack>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table size="small" sx={{ minWidth: 920 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Destination folder</TableCell>
                    <TableCell>Created by</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Uploads</TableCell>
                    <TableCell>Expires</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {links.map((link) => {
                    const { folder, status, expiresAt, expired } = getLinkPresentation(link);
                    const historyOpen = expandedId === link.id;
                    return (
                      <Fragment key={link.id}>
                        <TableRow hover>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600} sx={{ wordBreak: 'break-word' }}>
                              {folder}
                            </Typography>
                          </TableCell>
                          <TableCell>{link.created_by_email || link.created_by}</TableCell>
                          <TableCell>
                            <Chip size="small" label={status.label} color={status.color} variant={link.status === 'revoked' ? 'outlined' : undefined} />
                          </TableCell>
                          <TableCell>{link.upload_count}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {expiresAt ? (
                              <Typography variant="caption" color={expired ? 'error' : 'text.secondary'}>
                                {formatDateFull(link.expires_at ?? '')}
                              </Typography>
                            ) : (
                              <Typography variant="caption" color="text.secondary">Never</Typography>
                            )}
                          </TableCell>
                          <TableCell align="right">
                            <Stack direction="row" spacing={1} justifyContent="flex-end" alignItems="center" flexWrap="wrap" useFlexGap>
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={(
                                  <AnimatedIconSwap state={copiedId === link.id ? 'copied' : 'copy'} size={14}>
                                    {copiedId === link.id ? <Check size={14} /> : <Copy size={14} />}
                                  </AnimatedIconSwap>
                                )}
                                disabled={link.status !== 'active'}
                                onClick={() => void handleCopy(link)}
                                aria-label={`Copy link for ${folder}`}
                              >
                                {copiedId === link.id ? 'Copied' : 'Copy link'}
                              </Button>
                              <Button
                                size="small"
                                variant="text"
                                startIcon={<History size={14} />}
                                onClick={() => void toggleUploadHistory(link)}
                                aria-expanded={historyOpen}
                                aria-label={`Upload history for ${folder}`}
                              >
                                {historyOpen ? 'Hide uploads' : 'Upload history'}
                              </Button>
                              <HoldToConfirmButton
                                size="small"
                                idleVariant="outlined"
                                idleIcon={<Trash2 size={14} />}
                                label="Revoke"
                                holdingLabel="Hold to revoke"
                                confirmingLabel="Revoking…"
                                busy={revoking === link.id}
                                disabled={link.status === 'revoked'}
                                ariaLabel={`Revoke send-me link for ${folder}`}
                                onConfirm={() => void handleRevoke(link)}
                              />
                            </Stack>
                          </TableCell>
                        </TableRow>
                        {historyOpen && (
                          <TableRow>
                            <TableCell colSpan={6} sx={{ py: 1.5, bgcolor: 'action.hover' }}>
                              <FadeInContent>
                                <Box className="flex items-center gap-1.5 mb-1.5">
                                  <Clock size={14} />
                                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                                    Upload history
                                  </Typography>
                                </Box>
                                {renderHistory(link, false)}
                              </FadeInContent>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </FadeInContent>
      )}

      {createOpen && (
        <CreateSendMeLinkDialog
          scope={scope}
          workspaceId={workspaceId}
          copy={copy}
          onClose={() => setCreateOpen(false)}
          onCreated={handleCreated}
        />
      )}
    </Box>
  );
}
