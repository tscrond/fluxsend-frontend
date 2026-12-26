import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getNote, getPrivateDownloadToken, getPrivateDownloadUrl, quickShare, saveNote, type TreeEntry } from '@/api';
import { useToast } from '@/hooks/useToast';
import { usePersonalFileVersions } from '@/hooks/usePersonalFileVersions';
import ShareVersionField from '@/components/ShareVersionField';
import CopyEmbedLinkButton from '@/components/CopyEmbedLinkButton';
import { resolveEmbedLink } from '@/lib/shareLinks';
import { resolveShareVersionTarget } from '@/lib/shareVersions';
import {
  Drawer,
  Box,
  Typography,
  IconButton,
  Divider,
  Paper,
  Chip,
  Button,
  CircularProgress,
  TextField,
  MenuItem,
  InputAdornment,
} from '@mui/material';
import { X, Eye, EyeOff, Image as ImageIcon, Music2, Video, FileText, ExternalLink, Save, Lock, Link2, Copy, Check } from 'lucide-react';
import AnimatedIconSwap from '@/components/AnimatedIconSwap';
import AnimatedButtonContent from '@/components/AnimatedButtonContent';
import FadeInContent from '@/components/FadeInContent';
import SectionSkeleton from '@/components/SectionSkeleton';
import { useDelayedLoading } from '@/hooks/useDelayedLoading';

interface Props {
  open: boolean;
  file: TreeEntry | null;
  onClose: () => void;
}

type MediaKind = 'image' | 'audio' | 'video' | 'pdf' | 'unsupported';

const MAX_NOTE_LENGTH = 500;

function getMediaKind(file: TreeEntry | null): MediaKind {
  if (!file) return 'unsupported';

  const mime = (file.file_type || '').toLowerCase();
  const lowerName = file.name.toLowerCase();

  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  if (mime === 'application/pdf' || lowerName.endsWith('.pdf')) return 'pdf';

  return 'unsupported';
}

function mediaKindLabel(kind: MediaKind): string {
  switch (kind) {
    case 'image':
      return 'Image';
    case 'audio':
      return 'Audio';
    case 'video':
      return 'Video';
    case 'pdf':
      return 'PDF';
    default:
      return 'Unsupported';
  }
}

function mediaKindIcon(kind: MediaKind) {
  switch (kind) {
    case 'image':
      return <ImageIcon size={16} />;
    case 'audio':
      return <Music2 size={16} />;
    case 'video':
      return <Video size={16} />;
    case 'pdf':
      return <FileText size={16} />;
    default:
      return <Eye size={16} />;
  }
}

export default function FilePreviewDrawer({ open, file, onClose }: Props) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [note, setNote] = useState('');
  const [noteLoading, setNoteLoading] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const showPreviewSkeleton = useDelayedLoading(previewLoading);
  const showNoteSkeleton = useDelayedLoading(noteLoading);

  const [quickShareDuration, setQuickShareDuration] = useState('24h');
  const [quickSharePassword, setQuickSharePassword] = useState('');
  const [quickShareShowPassword, setQuickShareShowPassword] = useState(false);
  const [quickShareLoading, setQuickShareLoading] = useState(false);
  const [quickShareCompleted, setQuickShareCompleted] = useState(false);
  const [showQuickShareUrl, setShowQuickShareUrl] = useState(false);
  const [quickShareUrl, setQuickShareUrl] = useState<string | null>(null);
  const [quickShareEmbedUrl, setQuickShareEmbedUrl] = useState<string | null>(null);
  const [quickShareCopied, setQuickShareCopied] = useState(false);
  const [quickShareSelectedVersionId, setQuickShareSelectedVersionId] = useState('');
  const [quickShareVersionCopy, setQuickShareVersionCopy] = useState('');

  const { toast } = useToast();
  const reduceMotion = useReducedMotion();
  const quickShareResultTimerRef = useRef<number | null>(null);
  const noteSaveTimerRef = useRef<number | null>(null);
  const versionFileId = open ? file?.id : undefined;
  const versionData = usePersonalFileVersions(versionFileId);
  const versionTarget = resolveShareVersionTarget({
    fileId: versionFileId,
    selectedVersionId: quickShareSelectedVersionId,
    versions: versionData.versions,
    loading: versionData.loading,
    loadError: versionData.error,
  });

  const kind = useMemo(() => getMediaKind(file), [file]);
  const fileName = file?.name.split('/').pop() || file?.name || '';

  useEffect(() => {
    let active = true;

    if (!open || !file) {
      setPreviewUrl(null);
      setPreviewError(null);
      setPreviewLoading(false);
      setNote('');
      setNoteLoading(false);
      setNoteSaving(false);
      setNoteSaved(false);
      setQuickShareUrl(null);
      setQuickShareEmbedUrl(null);
      setQuickShareCompleted(false);
      setShowQuickShareUrl(false);
      setQuickShareCopied(false);
      setQuickShareLoading(false);
      setQuickSharePassword('');
      setQuickShareSelectedVersionId('');
      setQuickShareVersionCopy('');
      return;
    }

    const currentFile = file;

    async function loadData() {
      setPreviewLoading(true);
      setPreviewError(null);
      setNoteLoading(true);

      const [previewResult, noteResult] = await Promise.allSettled([
        getPrivateDownloadToken(currentFile.name),
        getNote(currentFile.md5_checksum, currentFile.name),
      ]);

      if (!active) return;

      if (previewResult.status === 'fulfilled') {
        setPreviewUrl(getPrivateDownloadUrl(previewResult.value.private_download_token, 'inline'));
      } else {
        setPreviewUrl(null);
        setPreviewError('Unable to load preview URL for this file.');
      }

      if (noteResult.status === 'fulfilled') {
        setNote(noteResult.value.content ?? '');
      } else {
        setNote('');
      }

      setPreviewLoading(false);
      setNoteLoading(false);
    }

    loadData();

    return () => {
      active = false;
      if (quickShareResultTimerRef.current !== null) {
        window.clearTimeout(quickShareResultTimerRef.current);
      }
      if (noteSaveTimerRef.current !== null) {
        window.clearTimeout(noteSaveTimerRef.current);
      }
    };
  }, [open, file]);

  const handleSaveNote = async () => {
    if (!file || noteSaving || noteSaved) return;

    setNoteSaving(true);
    setNoteSaved(false);
    try {
      await saveNote(file.md5_checksum, file.name, note.slice(0, MAX_NOTE_LENGTH));
      setNoteSaved(true);
      noteSaveTimerRef.current = window.setTimeout(() => setNoteSaved(false), 1600);
      toast('success', 'Note saved');
    } catch {
      toast('error', 'Failed to save note');
    } finally {
      setNoteSaving(false);
    }
  };

  const durationOptions = [
    { value: '30m', label: '30 minutes' },
    { value: '1h', label: '1 hour' },
    { value: '6h', label: '6 hours' },
    { value: '24h', label: '24 hours' },
    { value: '72h', label: '3 days' },
    { value: '168h', label: '7 days' },
    { value: '720h', label: '30 days' },
  ];

  const handleQuickShare = async () => {
    if (!file) return;
    if (!versionTarget.valid) {
      toast('error', versionTarget.message || 'The selected version is unavailable.');
      return;
    }

    setQuickShareLoading(true);
    try {
      const res = await quickShare(
        file.name,
        quickShareDuration,
        quickSharePassword || undefined,
        versionTarget.pinnedVersionId,
      );
      const url = `${window.location.origin}/share/${res.sharing_token}`;
      setQuickShareUrl(url);
      setQuickShareEmbedUrl(resolveEmbedLink(res.embed_link, res.sharing_token));
      setQuickShareCompleted(true);
      quickShareResultTimerRef.current = window.setTimeout(() => setShowQuickShareUrl(true), 650);
      setQuickShareVersionCopy(versionTarget.confirmation);
      const pinnedNumber = versionData.versions.find(
        (version) => version.id === versionTarget.pinnedVersionId,
      )?.version_number;
      toast('success', pinnedNumber
        ? `Version ${pinnedNumber} pinned successfully`
        : quickSharePassword ? 'Password-protected link created' : 'Public link created');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Failed to create quick share link');
    } finally {
      setQuickShareLoading(false);
    }
  };

  const handleCopyQuickShare = async () => {
    if (!quickShareUrl) return;
    await navigator.clipboard.writeText(quickShareUrl);
    setQuickShareCopied(true);
    setTimeout(() => setQuickShareCopied(false), 2000);
  };

  const renderPreview = () => {
    if (previewLoading) {
      return showPreviewSkeleton
        ? (
          <FadeInContent>
            <SectionSkeleton label="Loading file preview" variant="preview" />
          </FadeInContent>
        )
        : <Box sx={{ minHeight: 220 }} aria-hidden="true" />;
    }

    if (previewError) {
      return (
        <Box className="flex flex-col items-center justify-center text-center" sx={{ minHeight: 220, gap: 1 }}>
          <Typography variant="body2" color="text.secondary">{previewError}</Typography>
        </Box>
      );
    }

    if (!previewUrl) {
      return (
        <Box className="flex flex-col items-center justify-center text-center" sx={{ minHeight: 220, gap: 1 }}>
          <Typography variant="body2" color="text.secondary">Preview is not available.</Typography>
        </Box>
      );
    }

    if (kind === 'image') {
      return (
        <Box className="flex items-center justify-center" sx={{ minHeight: 220 }}>
          <img
            src={previewUrl}
            alt={fileName}
            style={{ maxWidth: '100%', maxHeight: 520, borderRadius: 12, objectFit: 'contain' }}
          />
        </Box>
      );
    }

    if (kind === 'audio') {
      return (
        <Box className="flex items-center justify-center" sx={{ minHeight: 160 }}>
          <audio controls src={previewUrl} style={{ width: '100%' }} />
        </Box>
      );
    }

    if (kind === 'video') {
      return (
        <Box className="flex items-center justify-center" sx={{ minHeight: 240 }}>
          <video controls src={previewUrl} style={{ width: '100%', maxHeight: 520, borderRadius: 12 }} />
        </Box>
      );
    }

    if (kind === 'pdf') {
      return (
        <iframe
          title={`Preview ${fileName}`}
          src={previewUrl}
          style={{ width: '100%', minHeight: 520, border: 'none', borderRadius: 12, background: '#fff' }}
        />
      );
    }

    return (
      <Box className="flex flex-col items-center justify-center text-center" sx={{ minHeight: 220, gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          This file type cannot be embedded as a preview.
        </Typography>
      </Box>
    );
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: '100%', md: 820 },
          maxWidth: '100%',
        },
      }}
    >
      <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        <Box sx={{ px: 2.5, py: 1.8 }} className="flex items-start justify-between gap-3">
          <Box className="min-w-0">
            <Typography variant="h6" fontWeight={700} className="truncate">
              {fileName || 'File Preview'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }} className="truncate">
              {file?.name || ''}
            </Typography>
          </Box>
          <IconButton onClick={onClose} aria-label="Close preview">
            <X size={18} />
          </IconButton>
        </Box>

        <Divider />

        <Box sx={{ p: 2.5, display: 'grid', gap: 2, overflow: 'auto' }}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Box className="flex items-center justify-between" sx={{ mb: 1.25 }}>
              <Typography variant="subtitle2" fontWeight={700}>Preview</Typography>
              <Box className="flex items-center gap-1">
                <Chip
                  size="small"
                  icon={mediaKindIcon(kind)}
                  label={mediaKindLabel(kind)}
                  variant="outlined"
                />
                <Button
                  size="small"
                  variant="text"
                  startIcon={<ExternalLink size={14} />}
                  disabled={!previewUrl}
                  onClick={() => previewUrl && window.open(previewUrl, '_blank', 'noopener,noreferrer')}
                >
                  Open
                </Button>
              </Box>
            </Box>
            {renderPreview()}
          </Paper>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.25 }}>
              File Metadata
            </Typography>
            <Box className="grid gap-2" sx={{ gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <Box>
                <Typography variant="caption" color="text.secondary">Name</Typography>
                <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>{fileName || '-'}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">Full Path</Typography>
                <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>{file?.name || '-'}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">MIME Type</Typography>
                <Typography variant="body2">{file?.file_type || '-'}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">Size (bytes)</Typography>
                <Typography variant="body2">{typeof file?.size === 'number' ? file.size.toLocaleString() : '-'}</Typography>
              </Box>
              <Box sx={{ gridColumn: { xs: '1', sm: '1 / span 2' } }}>
                <Typography variant="caption" color="text.secondary">Checksum (MD5)</Typography>
                <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>{file?.md5_checksum || '-'}</Typography>
              </Box>
            </Box>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Box className="flex items-center justify-between" sx={{ mb: 1.25 }}>
              <Typography variant="subtitle2" fontWeight={700}>Quick Share Link</Typography>
            </Box>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={showQuickShareUrl ? 'result' : 'form'}
                initial={reduceMotion ? false : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
                style={{ willChange: reduceMotion ? undefined : 'transform, opacity' }}
              >
            {showQuickShareUrl && quickShareUrl ? (
              <Box className="flex flex-col gap-1.5">
                <Typography variant="caption" color="text.secondary">
                  {quickShareVersionCopy}
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  value={quickShareUrl}
                  slotProps={{
                    input: {
                      readOnly: true,
                      endAdornment: (
                        <InputAdornment position="end">
                          <Button
                            size="small"
                            className={quickShareCopied ? 'confirmation-pulse' : undefined}
                            onClick={handleCopyQuickShare}
                          >
                            <AnimatedButtonContent
                              state={quickShareCopied ? 'copied' : 'copy'}
                              minWidth={76}
                              icon={quickShareCopied ? <Check size={14} /> : <Copy size={14} />}
                              label={quickShareCopied ? 'Copied' : 'Copy'}
                            />
                          </Button>
                        </InputAdornment>
                      ),
                    },
                  }}
                  onClick={(e) => (e.target as HTMLInputElement).select?.()}
                />
                {quickShareEmbedUrl && (
                  <>
                    <Typography variant="caption" color="text.secondary">
                      Embed link opens the content inline in chats and browsers.
                    </Typography>
                    <TextField
                      fullWidth
                      size="small"
                      label="Embed link"
                      value={quickShareEmbedUrl}
                      slotProps={{
                        input: {
                          readOnly: true,
                          endAdornment: (
                            <InputAdornment position="end">
                              <CopyEmbedLinkButton
                                url={quickShareEmbedUrl}
                                label="Copy embed"
                                copiedLabel="Copied"
                                ariaLabel="Copy embed link"
                                variant="text"
                                size="small"
                                minWidth={112}
                              />
                            </InputAdornment>
                          ),
                        },
                      }}
                      onClick={(e) => (e.target as HTMLInputElement).select?.()}
                    />
                  </>
                )}
              </Box>
            ) : (
              <Box className="flex flex-col gap-2">
                <ShareVersionField
                  fileId={versionFileId}
                  selectedVersionId={quickShareSelectedVersionId}
                  versions={versionData.versions}
                  loading={versionData.loading}
                  loadError={versionData.error}
                  onSelectionChange={setQuickShareSelectedVersionId}
                />
                <Box className="flex items-center gap-2">
                  <TextField
                    select
                    size="small"
                    label="Expires in"
                    value={quickShareDuration}
                    onChange={(e) => setQuickShareDuration(e.target.value)}
                    sx={{ minWidth: 150 }}
                  >
                    {durationOptions.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    size="small"
                    label="Password (optional)"
                    type={quickShareShowPassword ? 'text' : 'password'}
                    value={quickSharePassword}
                    onChange={(e) => setQuickSharePassword(e.target.value)}
                    sx={{ flex: 1 }}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <InputAdornment position="start"><Lock size={14} /></InputAdornment>
                        ),
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              size="small"
                              aria-label={quickShareShowPassword ? 'Hide password' : 'Show password'}
                              onClick={() => setQuickShareShowPassword((v) => !v)}
                              edge="end"
                            >
                              <AnimatedIconSwap state={quickShareShowPassword ? 'hidden' : 'visible'} size={14}>
                                {quickShareShowPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                              </AnimatedIconSwap>
                            </IconButton>
                          </InputAdornment>
                        ),
                      },
                    }}
                  />
                </Box>
                <Button
                  variant="contained"
                  size="small"
                  className={quickShareCompleted ? 'confirmation-pulse' : undefined}
                  onClick={handleQuickShare}
                  disabled={quickShareLoading || quickShareCompleted || !file || !versionTarget.valid}
                >
                  <AnimatedButtonContent
                    state={quickShareLoading ? 'loading' : quickShareCompleted ? 'completed' : 'idle'}
                    minWidth={152}
                    icon={quickShareLoading
                      ? <CircularProgress size={14} color="inherit" />
                      : quickShareCompleted
                        ? <Check size={14} />
                        : <Link2 size={14} />}
                    label={quickShareLoading ? 'Creating…' : quickShareCompleted ? 'Completed' : 'Generate link'}
                  />
                </Button>
              </Box>
            )}
              </motion.div>
            </AnimatePresence>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Box className="flex items-center justify-between" sx={{ mb: 1.25 }}>
              <Typography variant="subtitle2" fontWeight={700}>Note</Typography>
              <Button
                variant="contained"
                size="small"
                className={noteSaved ? 'confirmation-pulse' : undefined}
                onClick={handleSaveNote}
                disabled={noteLoading || noteSaving || noteSaved || !file}
              >
                <AnimatedButtonContent
                  state={noteSaving ? 'loading' : noteSaved ? 'saved' : 'idle'}
                  minWidth={112}
                  icon={noteSaving
                    ? <CircularProgress size={14} color="inherit" />
                    : noteSaved
                      ? <Check size={14} />
                      : <Save size={14} />}
                  label={noteSaving ? 'Saving…' : noteSaved ? 'Saved' : 'Save note'}
                />
              </Button>
            </Box>

            {noteLoading ? (
              showNoteSkeleton && (
                <FadeInContent>
                  <SectionSkeleton label="Loading note" variant="panel" rows={4} />
                </FadeInContent>
              )
            ) : (
              <>
                <TextField
                  multiline
                  minRows={4}
                  maxRows={10}
                  fullWidth
                  placeholder="Add a note about this file (max 500 characters)..."
                  value={note}
                  onChange={(e) => setNote(e.target.value.slice(0, MAX_NOTE_LENGTH))}
                />
                <Typography variant="caption" color="text.secondary" className="text-right block mt-1">
                  {note.length}/{MAX_NOTE_LENGTH}
                </Typography>
              </>
            )}
          </Paper>
        </Box>
      </Box>
    </Drawer>
  );
}
