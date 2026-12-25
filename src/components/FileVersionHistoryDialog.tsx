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
  TextField,
  Typography,
} from '@mui/material';
import { Download, History, RefreshCw, RotateCcw, Trash2, X } from 'lucide-react';
import {
  ApiError,
  getStorageQuotaError,
  type FileVersion,
  type FileVersionPage,
  type StorageQuotaErrorDetails,
  type VersionDeletionCandidate,
  type VersionOperation,
  type VersionOperationPage,
} from '@/api';
import { formatBytes } from '@/lib/utils';
import {
  VERSION_ACTIVITY_COPY,
  activityActionLabel,
  activityActorLabel,
  activityOutcomeLabel,
  activityReasonLabel,
  activityVersionLabel,
  type VersionActivityCopy,
} from '@/components/versionActivityCopy';

const MAX_COMMENT_LENGTH = 280;

interface Props {
  open: boolean;
  fileName: string;
  loadPage: (cursor?: string) => Promise<FileVersionPage>;
  loadOperations?: (cursor?: string) => Promise<VersionOperationPage>;
  downloadUrl: (versionId: string, mode: 'inline' | 'download') => string;
  restoreVersion?: (version: FileVersion, expectedCurrentVersionId?: string) => Promise<void>;
  deleteQuotaCandidate?: (candidate: VersionDeletionCandidate) => Promise<void>;
  deleteVersion?: (version: FileVersion) => Promise<void>;
  updateVersionComment?: (
    version: FileVersion,
    comment: string,
    expectedCurrentVersionId?: string,
  ) => Promise<void>;
  onRestored?: () => void;
  onClose: () => void;
  activityCopy?: VersionActivityCopy;
}

interface Notice {
  severity: 'success' | 'warning';
  message: string;
}

function formatVersionDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function outcomeColor(outcome: string): 'success' | 'error' | 'warning' | 'default' {
  if (outcome === 'succeeded') return 'success';
  if (outcome === 'failed' || outcome === 'invalid') return 'error';
  if (outcome === 'denied' || outcome === 'conflict') return 'warning';
  return 'default';
}

export default function FileVersionHistoryDialog({
  open,
  fileName,
  loadPage,
  loadOperations,
  downloadUrl,
  restoreVersion,
  deleteQuotaCandidate,
  deleteVersion,
  updateVersionComment,
  onRestored,
  onClose,
  activityCopy = VERSION_ACTIVITY_COPY,
}: Props) {
  const [versions, setVersions] = useState<FileVersion[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [operations, setOperations] = useState<VersionOperation[]>([]);
  const [operationsNextCursor, setOperationsNextCursor] = useState<string | undefined>();
  const [operationsLoading, setOperationsLoading] = useState(false);
  const [operationsLoadingMore, setOperationsLoadingMore] = useState(false);
  const [operationsError, setOperationsError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<FileVersion | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreQuota, setRestoreQuota] = useState<StorageQuotaErrorDetails | null>(null);
  const [quotaBusy, setQuotaBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FileVersion | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [commentTarget, setCommentTarget] = useState<FileVersion | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentSaving, setCommentSaving] = useState(false);
  const [commentSaveError, setCommentSaveError] = useState<string | null>(null);
  const loadPageRef = useRef(loadPage);
  const loadOperationsRef = useRef(loadOperations);
  const deleteInFlightRef = useRef(false);
  const commentInFlightRef = useRef(false);

  useEffect(() => {
    loadPageRef.current = loadPage;
  }, [loadPage]);

  useEffect(() => {
    loadOperationsRef.current = loadOperations;
  }, [loadOperations]);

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
      setError(getErrorMessage(err, 'Failed to load version history'));
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchFirstOperationsPage = useCallback(async () => {
    if (!loadOperationsRef.current) return;
    setOperationsLoading(true);
    setOperationsError(null);
    try {
      const page = await loadOperationsRef.current();
      setOperations(page.operations ?? []);
      setOperationsNextCursor(page.next_cursor);
    } catch (err) {
      setOperations([]);
      setOperationsNextCursor(undefined);
      setOperationsError(getErrorMessage(err, activityCopy.error));
    } finally {
      setOperationsLoading(false);
    }
  }, [activityCopy.error]);

  useEffect(() => {
    if (!open) return;
    setVersions([]);
    setNextCursor(undefined);
    setOperations([]);
    setOperationsNextCursor(undefined);
    setOperationsError(null);
    setNotice(null);
    setDeleteTarget(null);
    setDeleteError(null);
    setCommentTarget(null);
    setCommentSaveError(null);
    void fetchFirstPage();
    void fetchFirstOperationsPage();
  }, [fileName, open, fetchFirstPage, fetchFirstOperationsPage]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await loadPageRef.current(nextCursor);
      setVersions((current) => [...current, ...(page.versions ?? [])]);
      setNextCursor(page.next_cursor);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load more versions'));
    } finally {
      setLoadingMore(false);
    }
  };

  const loadMoreOperations = async () => {
    if (!operationsNextCursor || operationsLoadingMore || !loadOperationsRef.current) return;
    setOperationsLoadingMore(true);
    setOperationsError(null);
    try {
      const page = await loadOperationsRef.current(operationsNextCursor);
      setOperations((current) => [...current, ...(page.operations ?? [])]);
      setOperationsNextCursor(page.next_cursor);
    } catch (err) {
      setOperationsError(getErrorMessage(err, activityCopy.error));
    } finally {
      setOperationsLoadingMore(false);
    }
  };

  const refreshHistory = async () => {
    await Promise.all([
      fetchFirstPage(),
      loadOperationsRef.current ? fetchFirstOperationsPage() : Promise.resolve(),
    ]);
  };

  const confirmRestore = async () => {
    if (!restoreTarget || !restoreVersion) return;
    const currentVersion = versions.find((version) => version.is_current);
    const retryRestore = async () => {
      await restoreVersion(restoreTarget, currentVersion?.id);
      setRestoreTarget(null);
      setRestoreQuota(null);
      await refreshHistory();
      onRestored?.();
    };
    setRestoring(true);
    setRestoreError(null);
    try {
      if (restoreQuota?.candidate) {
        if (!deleteQuotaCandidate) {
          throw new Error('Delete the oldest version from file history, then retry this restore.');
        }
        setQuotaBusy(true);
        try {
          await deleteQuotaCandidate(restoreQuota.candidate);
        } catch (deleteError) {
          if (deleteError instanceof ApiError && (deleteError.status === 404 || deleteError.status === 409)) {
            await retryRestore();
            return;
          }
          throw deleteError;
        } finally {
          setQuotaBusy(false);
        }
      }
      await retryRestore();
    } catch (err) {
      const quota = getStorageQuotaError(err);
      if (quota) {
        setRestoreQuota(quota);
        setRestoreError(null);
      } else {
        setRestoreError(getErrorMessage(err, 'Failed to restore this version'));
      }
    } finally {
      setRestoring(false);
      setQuotaBusy(false);
    }
  };

  const openDelete = (version: FileVersion) => {
    setDeleteError(null);
    setDeleteTarget(version);
  };

  const closeDelete = () => {
    if (!deleting) setDeleteTarget(null);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !deleteVersion || deleteInFlightRef.current) return;
    const target = deleteTarget;
    deleteInFlightRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    setNotice(null);
    try {
      await deleteVersion(target);
      setDeleteTarget(null);
      await refreshHistory();
      setNotice({
        severity: 'success',
        message: `Version v${target.version_number} was permanently deleted and its retained storage was released.`,
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 409)) {
        setDeleteTarget(null);
        await refreshHistory();
        setNotice({
          severity: 'warning',
          message: 'This version changed or cannot be deleted. Version history has been refreshed.',
        });
      } else {
        setDeleteError(getErrorMessage(err, 'Failed to delete this version. Please try again.'));
      }
    } finally {
      deleteInFlightRef.current = false;
      setDeleting(false);
    }
  };

  const openComment = (version: FileVersion) => {
    setCommentDraft(version.comment ?? '');
    setCommentSaveError(null);
    setCommentTarget(version);
  };

  const closeComment = () => {
    if (!commentSaving) setCommentTarget(null);
  };

  const commentTooLong = commentDraft.trim().length > MAX_COMMENT_LENGTH;
  const commentUnchanged = commentDraft.trim() === (commentTarget?.comment ?? '').trim();

  const saveComment = async (replacement?: string) => {
    if (!commentTarget || !updateVersionComment || commentInFlightRef.current) return;
    const target = commentTarget;
    const comment = (replacement ?? commentDraft).trim();
    if (comment.length > MAX_COMMENT_LENGTH) return;
    if (replacement === undefined && comment === (target.comment ?? '').trim()) return;

    const currentVersion = versions.find((version) => version.is_current);
    commentInFlightRef.current = true;
    setCommentSaving(true);
    setCommentSaveError(null);
    setNotice(null);
    try {
      await updateVersionComment(target, comment, currentVersion?.id);
      setCommentTarget(null);
      await refreshHistory();
      setNotice({
        severity: 'success',
        message: comment
          ? `Comment saved for version v${target.version_number}.`
          : `Comment cleared for version v${target.version_number}.`,
      });
    } catch (err) {
      setCommentSaveError(getErrorMessage(err, 'Failed to save this comment. Please try again.'));
    } finally {
      commentInFlightRef.current = false;
      setCommentSaving(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth="sm"
        fullWidth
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
          {notice && (
            <Alert
              severity={notice.severity}
              className="mb-3"
              onClose={() => setNotice(null)}
            >
              {notice.message}
            </Alert>
          )}
          {loadOperations && (
            <Box
              component="section"
              aria-labelledby="version-activity-title"
              sx={{
                mb: 3,
                px: 2,
                py: 1.75,
                border: 1,
                borderColor: 'divider',
                borderRadius: 2,
                backgroundImage: 'linear-gradient(135deg, rgba(15, 118, 110, 0.06), transparent 55%)',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2 }}>
                <Typography id="version-activity-title" variant="subtitle2" component="h3">
                  {activityCopy.title}
                </Typography>
                {!operationsLoading && operations.length > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    {activityCopy.subtitle}
                  </Typography>
                )}
              </Box>
              {operationsLoading ? (
                <Box
                  sx={{ display: 'flex', alignItems: 'center', gap: 1.25, py: 1.5 }}
                  role="status"
                  aria-live="polite"
                >
                  <CircularProgress size={16} />
                  <Typography variant="body2" color="text.secondary">{activityCopy.loading}</Typography>
                </Box>
              ) : operationsError && operations.length === 0 ? (
                <Alert
                  severity="error"
                  sx={{ mt: 1.25, py: 0.5 }}
                  action={(
                    <Button color="inherit" size="small" onClick={() => void fetchFirstOperationsPage()}>
                      {activityCopy.retry}
                    </Button>
                  )}
                >
                  {operationsError}
                </Alert>
              ) : operations.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  {activityCopy.empty}
                </Typography>
              ) : (
                <Box
                  component="ul"
                  aria-label={`Version activity for ${fileName}`}
                  sx={{
                    listStyle: 'none',
                    p: 0,
                    m: 0,
                    mt: 1.25,
                    display: 'grid',
                    gap: 1.25,
                  }}
                >
                  {operations.map((operation) => {
                    const reason = activityReasonLabel(operation, activityCopy);
                    const versions = activityVersionLabel(operation, activityCopy);
                    return (
                      <Box component="li" key={operation.id} sx={{ display: 'grid', gridTemplateColumns: '10px 1fr', gap: 1.25 }}>
                        <Box
                          aria-hidden="true"
                          sx={{
                            width: 8,
                            height: 8,
                            mt: 0.65,
                            borderRadius: '50%',
                            bgcolor: outcomeColor(operation.outcome) === 'success'
                              ? 'success.main'
                              : outcomeColor(operation.outcome) === 'error'
                                ? 'error.main'
                                : outcomeColor(operation.outcome) === 'warning'
                                  ? 'warning.main'
                                  : 'text.disabled',
                            boxShadow: '0 0 0 3px rgba(15, 118, 110, 0.08)',
                          }}
                        />
                        <Box sx={{ minWidth: 0 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {activityActorLabel(operation, activityCopy)}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {activityActionLabel(operation, activityCopy)}
                            </Typography>
                            <Chip
                              label={activityOutcomeLabel(operation, activityCopy)}
                              color={outcomeColor(operation.outcome)}
                              size="small"
                              variant="outlined"
                              sx={{ height: 21, '& .MuiChip-label': { px: 0.75, fontSize: '0.7rem' } }}
                            />
                          </Box>
                          {reason && (
                            <Typography variant="body2" sx={{ mt: 0.25 }}>
                              {reason}
                            </Typography>
                          )}
                          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.25 }}>
                            <time dateTime={operation.created_at}>{formatVersionDate(operation.created_at)}</time>
                            {versions ? ` · ${versions}` : ''}
                          </Typography>
                        </Box>
                      </Box>
                    );
                  })}
                  {operationsError && (
                    <Box component="li">
                      <Alert severity="error">{operationsError}</Alert>
                    </Box>
                  )}
                  {operationsNextCursor && (
                    <Box component="li">
                      <Button
                        variant="text"
                        size="small"
                        onClick={() => void loadMoreOperations()}
                        disabled={operationsLoadingMore}
                        startIcon={operationsLoadingMore ? <CircularProgress size={13} /> : <RefreshCw size={13} />}
                      >
                        {operationsLoadingMore ? activityCopy.loadingMore : activityCopy.loadMore}
                      </Button>
                    </Box>
                  )}
                </Box>
              )}
            </Box>
          )}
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
              {versions.map((version, index) => {
                const hasAnotherVersion = versions.some((candidate) => candidate.id !== version.id)
                  || Boolean(nextCursor);
                const canDelete = Boolean(deleteVersion)
                  && !version.is_current
                  && version.can_delete !== false
                  && hasAnotherVersion;
                return (
                  <div key={version.id}>
                    <ListItem sx={{ px: 0, alignItems: 'flex-start' }}>
                      <Box sx={{ width: '100%', minWidth: 0 }}>
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            justifyContent: 'space-between',
                            gap: 1,
                            flexWrap: 'wrap',
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                            <Typography variant="subtitle2">v{version.version_number}</Typography>
                            {version.is_current && <Chip label="Current" size="small" color="success" />}
                            {version.source_version_id && (
                              <Chip label="Restored" size="small" variant="outlined" />
                            )}
                          </Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, ml: 'auto' }}>
                            {restoreVersion && !version.is_current && (
                              <IconButton
                                aria-label={`Restore version ${version.version_number}`}
                                title={`Restore v${version.version_number}`}
                                disabled={deleting || commentSaving}
                                onClick={() => {
                                  setRestoreError(null);
                                  setRestoreQuota(null);
                                  setRestoreTarget(version);
                                }}
                              >
                                <RotateCcw size={17} />
                              </IconButton>
                            )}
                            <IconButton
                              component="a"
                              href={downloadUrl(version.id, 'download')}
                              aria-label={`Download version ${version.version_number}`}
                              title={`Download v${version.version_number}`}
                            >
                              <Download size={18} />
                            </IconButton>
                            {canDelete && (
                              <IconButton
                                color="error"
                                aria-label={`Delete version ${version.version_number}`}
                                title={`Delete v${version.version_number}`}
                                disabled={deleting || commentSaving}
                                onClick={() => openDelete(version)}
                              >
                                <Trash2 size={17} />
                              </IconButton>
                            )}
                          </Box>
                        </Box>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                          {formatBytes(version.size)}
                          {' · '}
                          {formatVersionDate(version.created_at)}
                          {version.created_by_email ? ` · ${version.created_by_email}` : ''}
                        </Typography>
                        <Box sx={{ mt: 1 }}>
                          <Typography variant="caption" color="text.secondary" component="div">
                            Comment
                          </Typography>
                          {version.comment ? (
                            <Typography
                              variant="body2"
                              component="p"
                              sx={{ mt: 0.25, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                            >
                              {version.comment}
                            </Typography>
                          ) : (
                            <Typography variant="body2" color="text.secondary" component="p">
                              No comment
                            </Typography>
                          )}
                          {updateVersionComment && (
                            <Button
                              size="small"
                              sx={{ mt: 0.5 }}
                              aria-label={`${version.comment ? 'Edit' : 'Add'} comment for version ${version.version_number}`}
                              disabled={deleting || commentSaving}
                              onClick={() => openComment(version)}
                            >
                              {version.comment ? 'Edit comment' : 'Add comment'}
                            </Button>
                          )}
                        </Box>
                      </Box>
                    </ListItem>
                    {index < versions.length - 1 && <Divider component="li" />}
                  </div>
                );
              })}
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

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={closeDelete}
        maxWidth="xs"
        fullWidth
        aria-labelledby="delete-version-title"
        aria-describedby="delete-version-description"
      >
        {deleteTarget && (
          <>
            <DialogTitle id="delete-version-title">
              Delete version v{deleteTarget.version_number}?
            </DialogTitle>
            <DialogContent>
              <Alert severity="warning" className="mb-3">
                Deletion is permanent and releases retained storage. The current file and download links are not
                changed.
              </Alert>
              <Typography id="delete-version-description" variant="body2">
                Permanently delete <strong>{fileName}</strong>, version v{deleteTarget.version_number}?
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                {formatBytes(deleteTarget.size)} · {formatVersionDate(deleteTarget.created_at)}
              </Typography>
              {deleteError && (
                <Alert severity="error" className="mt-3">
                  {deleteError}
                </Alert>
              )}
            </DialogContent>
            <DialogActions>
              <Button autoFocus onClick={closeDelete} disabled={deleting}>Cancel</Button>
              <Button
                color="error"
                variant="contained"
                onClick={() => void confirmDelete()}
                disabled={deleting}
                startIcon={deleting ? <CircularProgress size={14} color="inherit" /> : <Trash2 size={14} />}
              >
                {deleting ? 'Deleting…' : 'Delete version permanently'}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <Dialog
        open={Boolean(commentTarget)}
        onClose={closeComment}
        maxWidth="xs"
        fullWidth
        aria-labelledby="edit-version-comment-title"
      >
        {commentTarget && (
          <>
            <DialogTitle id="edit-version-comment-title">
              {commentTarget.comment ? 'Edit' : 'Add'} comment for version v{commentTarget.version_number}
            </DialogTitle>
            <DialogContent>
              <TextField
                autoFocus
                fullWidth
                multiline
                minRows={3}
                label="Comment"
                value={commentDraft}
                disabled={commentSaving}
                error={commentTooLong || Boolean(commentSaveError)}
                helperText={commentTooLong
                  ? `Comments can be at most ${MAX_COMMENT_LENGTH} characters.`
                  : `${commentDraft.trim().length}/${MAX_COMMENT_LENGTH} characters. Leave blank to clear.`}
                onChange={(event) => {
                  setCommentDraft(event.target.value);
                  setCommentSaveError(null);
                }}
              />
              {commentSaveError && (
                <Alert severity="error" className="mt-3">{commentSaveError}</Alert>
              )}
              <Typography variant="body2" color="text.secondary" className="mt-3">
                Editing a comment does not create a new file version.
              </Typography>
            </DialogContent>
            <DialogActions>
              {commentTarget.comment && (
                <Button
                  color="inherit"
                  onClick={() => void saveComment('')}
                  disabled={commentSaving}
                >
                  Clear comment
                </Button>
              )}
              <Box sx={{ flexGrow: 1 }} />
              <Button onClick={closeComment} disabled={commentSaving}>Cancel</Button>
              <Button
                variant="contained"
                onClick={() => void saveComment()}
                disabled={commentSaving || commentTooLong || commentUnchanged}
                startIcon={commentSaving ? <CircularProgress size={14} color="inherit" /> : undefined}
              >
                {commentSaving ? 'Saving…' : 'Save comment'}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <Dialog
        open={Boolean(restoreTarget)}
        onClose={() => !restoring && setRestoreTarget(null)}
        maxWidth="xs"
        fullWidth
        aria-labelledby="restore-version-title"
      >
        <DialogTitle id="restore-version-title">Restore version v{restoreTarget?.version_number}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Restore creates a new current version and keeps all existing versions. It does not remove or renumber
            history.
          </Typography>
          {restoreError && (
            <Alert severity="error" className="mt-3">{restoreError}</Alert>
          )}
          {restoreQuota && (
            <Alert severity={restoreQuota.candidate ? 'warning' : 'info'} className="mt-3">
              {restoreQuota.candidate ? (
                <>
                  Storage is full: current files use {formatBytes(restoreQuota.current_bytes)}, history uses{' '}
                  {formatBytes(restoreQuota.history_bytes)}, and the total is{' '}
                  {formatBytes(restoreQuota.total_bytes)} of {formatBytes(restoreQuota.max_bytes)}. This restore needs{' '}
                  {formatBytes(restoreQuota.incoming_bytes)} with {formatBytes(restoreQuota.remaining_bytes)} remaining.
                  Delete version v
                  {restoreQuota.candidate.version_number} of{' '}
                  <strong>{restoreQuota.candidate.file_name}</strong>{' '}
                  ({formatBytes(restoreQuota.candidate.size)}) and retry this restore. The deletion is permanent.
                </>
              ) : (
                <>
                  Storage is full ({formatBytes(restoreQuota.total_bytes)} of{' '}
                  {formatBytes(restoreQuota.max_bytes)}), and no non-current version is available to remove. Free space
                  elsewhere and retry this {formatBytes(restoreQuota.incoming_bytes)} restore.
                </>
              )}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button autoFocus onClick={() => setRestoreTarget(null)} disabled={restoring}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => void confirmRestore()}
            disabled={restoring || !restoreVersion || (Boolean(restoreQuota) && !restoreQuota?.candidate)}
            startIcon={(restoring || quotaBusy) ? <CircularProgress size={14} color="inherit" /> : <RotateCcw size={14} />}
          >
            {restoring || quotaBusy
              ? 'Deleting and restoring…'
              : restoreQuota?.candidate
                ? 'Delete oldest version and restore'
                : 'Restore as new version'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
