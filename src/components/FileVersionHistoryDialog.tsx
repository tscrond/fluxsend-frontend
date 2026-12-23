import { useCallback, useEffect, useRef, useState } from 'react';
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
  Divider,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Typography,
} from '@mui/material';
import { Download, History, RefreshCw, X } from 'lucide-react';
import type { FileVersion, FileVersionPage } from '@/api';
import { formatBytes } from '@/lib/utils';

interface Props {
  open: boolean;
  fileName: string;
  loadPage: (cursor?: string) => Promise<FileVersionPage>;
  downloadUrl: (versionId: string, mode: 'inline' | 'download') => string;
  onClose: () => void;
}

function formatVersionDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function FileVersionHistoryDialog({
  open,
  fileName,
  loadPage,
  downloadUrl,
  onClose,
}: Props) {
  const [versions, setVersions] = useState<FileVersion[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadPageRef = useRef(loadPage);

  useEffect(() => {
    loadPageRef.current = loadPage;
  }, [loadPage]);

  const fetchFirstPage = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const page = await loadPageRef.current();
      setVersions(page.versions ?? []);
      setNextCursor(page.next_cursor);
    } catch (err) {
      setVersions([]);
      setNextCursor(undefined);
      setError(err instanceof Error ? err.message : 'Failed to load version history');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setVersions([]);
    setNextCursor(undefined);
    void fetchFirstPage();
  }, [fileName, open, fetchFirstPage]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await loadPageRef.current(nextCursor);
      setVersions((current) => [...current, ...(page.versions ?? [])]);
      setNextCursor(page.next_cursor);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more versions');
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      fullScreen={false}
      aria-labelledby="version-history-title"
    >
      <DialogTitle id="version-history-title" className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <History size={20} className="shrink-0" />
          <div className="min-w-0">
            <Typography variant="h6" component="div">Version history</Typography>
            <Typography variant="body2" color="text.secondary" noWrap>{fileName}</Typography>
          </div>
        </div>
        <IconButton aria-label="Close version history" onClick={onClose} disabled={loadingMore}>
          <X size={18} />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {loading ? (
          <Box className="flex flex-col items-center gap-3 py-10" role="status" aria-live="polite">
            <CircularProgress size={28} />
            <Typography variant="body2" color="text.secondary">Loading versions…</Typography>
          </Box>
        ) : error && versions.length === 0 ? (
          <Alert
            severity="error"
            action={(
              <Button color="inherit" size="small" onClick={() => void fetchFirstPage()}>
                Retry
              </Button>
            )}
          >
            {error}
          </Alert>
        ) : versions.length === 0 ? (
          <Box className="flex flex-col items-center gap-2 py-10 text-center">
            <History size={36} className="text-slate-400" />
            <Typography variant="subtitle2">No versions yet</Typography>
            <Typography variant="body2" color="text.secondary">
              A version will appear when this file is uploaded or restored again.
            </Typography>
          </Box>
        ) : (
          <List disablePadding aria-label={`Version history for ${fileName}`}>
            {versions.map((version, index) => (
              <div key={version.id}>
                <ListItem
                  alignItems="flex-start"
                  secondaryAction={(
                    <IconButton
                      component="a"
                      href={downloadUrl(version.id, 'download')}
                      aria-label={`Download version ${version.version_number}`}
                      title={`Download v${version.version_number}`}
                    >
                      <Download size={18} />
                    </IconButton>
                  )}
                >
                  <ListItemText
                    primary={(
                      <div className="flex items-center gap-2 flex-wrap">
                        <Typography variant="subtitle2">v{version.version_number}</Typography>
                        {version.is_current && <Chip label="Current" size="small" color="success" />}
                        {version.source_version_id && (
                          <Chip label="Restored" size="small" variant="outlined" />
                        )}
                      </div>
                    )}
                    secondary={(
                      <Box component="span" className="block">
                        <Typography variant="body2" color="text.secondary">
                          {formatBytes(version.size)}
                          {' · '}
                          {formatVersionDate(version.created_at)}
                          {version.created_by_email ? ` · ${version.created_by_email}` : ''}
                        </Typography>
                        {version.comment && (
                          <Typography variant="body2" color="text.secondary" className="mt-1 break-words">
                            {version.comment}
                          </Typography>
                        )}
                      </Box>
                    )}
                  />
                </ListItem>
                {index < versions.length - 1 && <Divider component="li" />}
              </div>
            ))}
            {error && (
              <ListItem>
                <Alert severity="error" className="w-full">{error}</Alert>
              </ListItem>
            )}
            {nextCursor && (
              <ListItem className="justify-center">
                <Button
                  variant="outlined"
                  size="small"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  startIcon={loadingMore ? <CircularProgress size={14} /> : <RefreshCw size={14} />}
                >
                  {loadingMore ? 'Loading…' : 'Load older versions'}
                </Button>
              </ListItem>
            )}
          </List>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
