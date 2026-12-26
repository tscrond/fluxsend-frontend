import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import {
  Alert,
  Box,
  Button,
  IconButton,
  LinearProgress,
  Paper,
  Stack,
  Typography,
  useTheme,
} from '@mui/material';
import {
  AlertCircle,
  CheckCircle,
  Clock,
  Clock3,
  FileQuestion,
  LoaderCircle,
  RotateCcw,
  ShieldOff,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ApiError,
  getSendMeLinkInfo,
  uploadSendMeFile,
  type SendMeLinkPublicInfo,
} from '@/api';
import SectionSkeleton from '@/components/SectionSkeleton';
import FadeInContent from '@/components/FadeInContent';
import { useDelayedLoading } from '@/hooks/useDelayedLoading';
import { formatBytes, formatDateFull } from '@/lib/utils';

const MAX_CONCURRENT_UPLOADS = 2;

type InfoState =
  | { kind: 'loading' }
  | { kind: 'not_found' }
  | { kind: 'error'; message: string }
  | { kind: 'loaded'; info: SendMeLinkPublicInfo };

interface SendMeUploadItem {
  id: string;
  file: File;
  progress: number;
  status: 'queued' | 'uploading' | 'success' | 'error';
  error?: string;
}

function normalizeFolder(value: string | undefined): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed || trimmed === '/') return '/';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

async function loadSendMeInfo(token: string): Promise<InfoState> {
  if (!token) return { kind: 'not_found' };
  try {
    const info = await getSendMeLinkInfo(token);
    return { kind: 'loaded', info };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return { kind: 'not_found' };
    }
    return {
      kind: 'error',
      message: error instanceof Error && error.message.trim() !== ''
        ? error.message
        : 'Failed to load upload link',
    };
  }
}

export default function SendMePage() {
  const { token = '' } = useParams<{ token: string }>();
  const theme = useTheme();
  const [infoState, setInfoState] = useState<InfoState>(() => (
    token ? { kind: 'loading' } : { kind: 'not_found' }
  ));
  const [uploads, setUploads] = useState<SendMeUploadItem[]>([]);
  const showLoadingSkeleton = useDelayedLoading(infoState.kind === 'loading');

  const mountedRef = useRef(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadIdRef = useRef(0);
  const queueRef = useRef<string[]>([]);
  const filesRef = useRef(new Map<string, File>());
  const controllersRef = useRef(new Map<string, AbortController>());
  const activeCountRef = useRef(0);

  const refreshInfo = () => {
    void loadSendMeInfo(token).then((nextState) => {
      if (mountedRef.current) setInfoState(nextState);
    });
  };

  useEffect(() => {
    mountedRef.current = true;
    queueRef.current = [];
    const files = filesRef.current;
    const controllers = controllersRef.current;
    files.clear();
    controllers.clear();
    activeCountRef.current = 0;
    void loadSendMeInfo(token).then((nextState) => {
      if (mountedRef.current) setInfoState(nextState);
    });
    return () => {
      mountedRef.current = false;
      controllers.forEach((controller) => controller.abort());
      controllers.clear();
      queueRef.current = [];
      files.clear();
      activeCountRef.current = 0;
    };
  }, [token]);

  const updateUploadItem = (id: string, patch: Partial<SendMeUploadItem>) => {
    setUploads((current) => current.map((item) => (
      item.id === id ? { ...item, ...patch } : item
    )));
  };

  const pumpQueue = () => {
    while (activeCountRef.current < MAX_CONCURRENT_UPLOADS && queueRef.current.length > 0) {
      const id = queueRef.current.shift();
      if (!id) break;
      const file = filesRef.current.get(id);
      if (!file) continue;

      const controller = new AbortController();
      controllersRef.current.set(id, controller);
      activeCountRef.current += 1;
      updateUploadItem(id, { status: 'uploading', progress: 0, error: undefined });

      void uploadSendMeFile(token, file, {
        signal: controller.signal,
        onProgress: ({ fraction }) => {
          if (!mountedRef.current || controller.signal.aborted) return;
          updateUploadItem(id, { progress: Math.round(fraction * 100) });
        },
      })
        .then(() => {
          if (!mountedRef.current || controller.signal.aborted) return;
          updateUploadItem(id, { status: 'success', progress: 100, error: undefined });
        })
        .catch((error: unknown) => {
          if (!mountedRef.current || controller.signal.aborted) return;
          const message = error instanceof Error && error.message.trim() !== ''
            ? error.message
            : 'Upload failed';
          updateUploadItem(id, { status: 'error', error: message });
          if (error instanceof ApiError && (error.status === 404 || error.status === 410)) {
            refreshInfo();
          }
        })
        .finally(() => {
          controllersRef.current.delete(id);
          activeCountRef.current = Math.max(0, activeCountRef.current - 1);
          if (mountedRef.current) pumpQueue();
        });
    }
  };

  const addFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    const created: SendMeUploadItem[] = files.map((file) => {
      uploadIdRef.current += 1;
      const id = `send-me-upload-${uploadIdRef.current}`;
      filesRef.current.set(id, file);
      queueRef.current.push(id);
      return { id, file, progress: 0, status: 'queued' };
    });
    setUploads((current) => [...current, ...created]);
    pumpQueue();
  };

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) addFiles(event.target.files);
    event.target.value = '';
  };

  const retryUpload = (item: SendMeUploadItem) => {
    if (!filesRef.current.has(item.id)) {
      filesRef.current.set(item.id, item.file);
    }
    if (!queueRef.current.includes(item.id)) queueRef.current.push(item.id);
    updateUploadItem(item.id, { status: 'queued', progress: 0, error: undefined });
    pumpQueue();
  };

  const removeUpload = (item: SendMeUploadItem) => {
    const controller = controllersRef.current.get(item.id);
    if (controller) {
      controller.abort();
      controllersRef.current.delete(item.id);
    }
    queueRef.current = queueRef.current.filter((id) => id !== item.id);
    filesRef.current.delete(item.id);
    setUploads((current) => current.filter((entry) => entry.id !== item.id));
  };

  const card = (children: React.ReactNode, maxWidth = 420) => (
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
          maxWidth,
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

  if (infoState.kind === 'loading') {
    return card(
      <Box className="flex flex-col items-center gap-3 py-4">
        {logo}
        {showLoadingSkeleton && (
          <FadeInContent>
            <Box sx={{ width: '100%' }}>
              <SectionSkeleton label="Loading send-me link" variant="panel" rows={5} />
            </Box>
          </FadeInContent>
        )}
      </Box>,
    );
  }

  if (infoState.kind === 'not_found') {
    return card(
      <>
        {logo}
        <Box className="flex flex-col items-center gap-3 py-2 text-center">
          <Box component="span" sx={{ display: 'inline-flex', color: 'text.secondary' }}>
            <FileQuestion size={40} />
          </Box>
          <Typography variant="h4" component="h1">Link not found</Typography>
          <Typography variant="body2" color="text.secondary">
            This upload link doesn’t exist or has been removed.
          </Typography>
        </Box>
      </>,
    );
  }

  if (infoState.kind === 'error') {
    return card(
      <>
        {logo}
        <Typography variant="h4" component="h1" sx={{ mb: 2 }}>Could not open upload link</Typography>
        <Alert severity="error">{infoState.message}</Alert>
      </>,
    );
  }

  const { info } = infoState;
  const isPersonalScope = info.scope === 'personal';

  if (info.status === 'expired') {
    return card(
      <>
        {logo}
        <Box className="flex flex-col items-center gap-3 py-2 text-center">
          <Box component="span" sx={{ display: 'inline-flex', color: 'warning.main' }}>
            <Clock size={40} />
          </Box>
          <Typography variant="h4" component="h1">Link expired</Typography>
          <Typography variant="body2" color="text.secondary">
            {isPersonalScope
              ? 'This upload link has expired. Ask the link owner for a new link.'
              : 'This upload link has expired. Ask the workspace owner for a new link.'}
          </Typography>
        </Box>
      </>,
    );
  }

  if (info.status !== 'active') {
    return card(
      <>
        {logo}
        <Box className="flex flex-col items-center gap-3 py-2 text-center">
          <Box component="span" sx={{ display: 'inline-flex', color: 'error.main' }}>
            <ShieldOff size={40} />
          </Box>
          <Typography variant="h4" component="h1">Link revoked</Typography>
          <Typography variant="body2" color="text.secondary">
            This upload link was revoked and can no longer accept files.
          </Typography>
        </Box>
      </>,
    );
  }

  const folder = normalizeFolder(info.destination_folder);
  const pendingCount = uploads.filter((item) => item.status === 'queued' || item.status === 'uploading').length;
  const successCount = uploads.filter((item) => item.status === 'success').length;
  const errorCount = uploads.filter((item) => item.status === 'error').length;
  const allFinished = uploads.length > 0 && pendingCount === 0;

  return card(
    <>
      {logo}
      <Typography variant="h4" component="h1" sx={{ mb: 1 }}>Send files</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
        {isPersonalScope ? (
          <>Upload files to your private storage destination. No account is needed.</>
        ) : (
          <>Upload files to <strong>{info.workspace_name}</strong>. No account is needed.</>
        )}
      </Typography>

      <Stack spacing={2}>
        <Box sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 1 }}>
          <Typography variant="caption" color="text.secondary">
            {isPersonalScope ? 'Upload target' : 'Workspace'}
          </Typography>
          <Typography variant="body2" fontWeight={700} sx={{ mb: 1.25 }}>
            {isPersonalScope ? 'Private storage' : info.workspace_name}
          </Typography>
          <Typography variant="caption" color="text.secondary">Destination folder</Typography>
          <Typography variant="body2" fontWeight={700} sx={{ wordBreak: 'break-word' }}>
            {folder}
          </Typography>
        </Box>

        {(info.expires_at || info.max_file_size_bytes > 0) && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            {info.expires_at && (
              <Typography variant="caption" color="text.secondary">
                Link expires {formatDateFull(info.expires_at)}
              </Typography>
            )}
            {info.max_file_size_bytes > 0 && (
              <Typography variant="caption" color="text.secondary">
                Maximum file size: {formatBytes(info.max_file_size_bytes)} per file
              </Typography>
            )}
          </Box>
        )}

        <Box>
          <input
            ref={inputRef}
            type="file"
            multiple
            aria-label="Select files to upload"
            style={{ display: 'none' }}
            onChange={handleFileInputChange}
          />
          <Button
            fullWidth
            variant="contained"
            startIcon={<Upload size={16} />}
            onClick={() => inputRef.current?.click()}
          >
            Select files
          </Button>
        </Box>

        {uploads.length > 0 && (
          <Box component="section" aria-label="Uploads">
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
              Uploads
            </Typography>
            <Stack spacing={1.5}>
              {uploads.map((item) => {
                const statusLabel = item.status === 'queued'
                  ? 'Queued'
                  : item.status === 'uploading'
                    ? `${item.progress}%`
                    : item.status === 'success'
                      ? 'Uploaded'
                      : 'Failed';
                const statusColor = item.status === 'success'
                  ? 'success'
                  : item.status === 'error'
                    ? 'error'
                    : 'primary';
                return (
                  <Box
                    key={item.id}
                    sx={{
                      p: 1.5,
                      border: 1,
                      borderColor: item.status === 'error' ? 'error.light' : 'divider',
                      borderRadius: 1,
                    }}
                  >
                    <Box className="flex items-start gap-2">
                      <Box
                        component="span"
                        sx={{
                          display: 'inline-flex',
                          mt: 0.25,
                          flexShrink: 0,
                          color: item.status === 'success'
                            ? 'success.main'
                            : item.status === 'error'
                              ? 'error.main'
                              : 'text.secondary',
                        }}
                      >
                        {item.status === 'success'
                          ? <CheckCircle size={18} />
                          : item.status === 'error'
                            ? <AlertCircle size={18} />
                            : item.status === 'uploading'
                              ? <LoaderCircle size={18} className="animate-spin" />
                              : <Clock3 size={18} />}
                      </Box>
                      <Box className="flex-1 min-w-0">
                        <Typography variant="body2" fontWeight={600} sx={{ wordBreak: 'break-word' }}>
                          {item.file.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {formatBytes(item.file.size)} · {statusLabel}
                        </Typography>
                        <Box sx={{ mt: 1 }}>
                          <LinearProgress
                            variant="determinate"
                            value={item.progress}
                            color={statusColor}
                            aria-label={`Upload progress for ${item.file.name}`}
                          />
                        </Box>
                        {item.error && (
                          <Typography
                            role="alert"
                            variant="caption"
                            color="error"
                            sx={{ display: 'block', mt: 0.75, wordBreak: 'break-word' }}
                          >
                            {item.error}
                          </Typography>
                        )}
                      </Box>
                      <Box className="flex gap-0.5 shrink-0">
                        {item.status === 'error' && (
                          <IconButton
                            size="small"
                            aria-label={`Retry ${item.file.name}`}
                            onClick={() => retryUpload(item)}
                          >
                            <RotateCcw size={15} />
                          </IconButton>
                        )}
                        {item.status !== 'uploading' && (
                          <IconButton
                            size="small"
                            aria-label={`Remove ${item.file.name}`}
                            onClick={() => removeUpload(item)}
                          >
                            <Trash2 size={15} />
                          </IconButton>
                        )}
                      </Box>
                    </Box>
                  </Box>
                );
              })}
            </Stack>
          </Box>
        )}

        {allFinished && (
          errorCount === 0 ? (
            <Alert severity="success" role="status">
              All {successCount} file{successCount === 1 ? '' : 's'} uploaded successfully.
            </Alert>
          ) : successCount > 0 ? (
            <Alert severity="warning" role="status">
              {successCount} uploaded, {errorCount} failed. You can retry failed files.
            </Alert>
          ) : (
            <Alert severity="error">
              {errorCount} upload{errorCount === 1 ? '' : 's'} failed.
            </Alert>
          )
        )}
      </Stack>
    </>,
    520,
  );
}
