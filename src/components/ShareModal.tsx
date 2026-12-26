import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { shareFiles } from '@/api';
import { useToast } from '@/hooks/useToast';
import { usePersonalFileVersions } from '@/hooks/usePersonalFileVersions';
import ShareVersionField from '@/components/ShareVersionField';
import AnimatedIconSwap from '@/components/AnimatedIconSwap';
import AnimatedButtonContent from '@/components/AnimatedButtonContent';
import CopyEmbedLinkButton from '@/components/CopyEmbedLinkButton';
import { resolveEmbedLink } from '@/lib/shareLinks';
import { resolveShareVersionTarget } from '@/lib/shareVersions';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, Button, IconButton,
  MenuItem, FormControlLabel, Checkbox, Typography, CircularProgress, InputAdornment, Stack, Box,
} from '@mui/material';
import { X, Send, Copy, Check, Eye, EyeOff } from 'lucide-react';

interface ShareFile {
  id?: number;
  name: string;
}

interface ShareLink {
  fileName: string;
  url: string;
  embedUrl: string;
  copied: boolean;
}

interface Props {
  files: ShareFile[];
  onClose: () => void;
}

export default function ShareModal({ files, onClose }: Props) {
  const [email, setEmail] = useState('');
  const [duration, setDuration] = useState('24h');
  const [sendEmail, setSendEmail] = useState(true);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [creationCompleted, setCreationCompleted] = useState(false);
  const [showShareLinks, setShowShareLinks] = useState(false);
  const [shareLinks, setShareLinks] = useState<ShareLink[] | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState('');
  const [shareVersionCopy, setShareVersionCopy] = useState('');
  const { toast } = useToast();
  const reduceMotion = useReducedMotion();
  const resultTimerRef = useRef<number | null>(null);

  const isSingle = files.length === 1;
  const versionFileId = isSingle ? files[0]?.id : undefined;
  const versionData = usePersonalFileVersions(versionFileId);
  const versionTarget = resolveShareVersionTarget({
    fileId: versionFileId,
    selectedVersionId,
    versions: versionData.versions,
    loading: versionData.loading,
    loadError: versionData.error,
  });

  useEffect(() => () => {
    if (resultTimerRef.current !== null) window.clearTimeout(resultTimerRef.current);
  }, []);

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    if (!versionTarget.valid) {
      toast('error', versionTarget.message || 'The selected version is unavailable.');
      return;
    }
    setLoading(true);
    try {
      const res = await shareFiles({
        email: email.trim(),
        objects: files.map((f) => f.name),
        duration,
        send_email: sendEmail,
        password: password || undefined,
        version_id: versionTarget.pinnedVersionId,
      });
      if (res.sharing_info?.length > 0) {
        setShareVersionCopy(versionTarget.confirmation);
        setShareLinks(
          res.sharing_info.map((info, i) => ({
            fileName: info.file_name ?? files[i]?.name ?? '',
            url: `${window.location.origin}/share/${info.sharing_token}`,
            embedUrl: resolveEmbedLink(info.embed_link, info.sharing_token),
            copied: false,
          })),
        );
        setCreationCompleted(true);
        resultTimerRef.current = window.setTimeout(() => setShowShareLinks(true), 650);
        toast('success', isSingle ? 'File shared successfully' : `${res.sharing_info.length} files shared successfully`);
      }
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Failed to share file(s)');
    } finally {
      setLoading(false);
    }
  };

  const copyLink = async (index: number) => {
    if (!shareLinks) return;
    await navigator.clipboard.writeText(shareLinks[index].url);
    setShareLinks((prev) =>
      prev
        ? prev.map((l, i) => (i === index ? { ...l, copied: true } : l))
        : prev,
    );
    setTimeout(
      () =>
        setShareLinks((prev) =>
          prev
            ? prev.map((l, i) => (i === index ? { ...l, copied: false } : l))
            : prev,
        ),
      2000,
    );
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

  const title = isSingle
    ? `Share "${files[0].name.split('/').pop()}"`
    : `Share ${files.length} files`;

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle className="flex items-center justify-between">
        <span className="truncate pr-4">{title}</span>
        <IconButton size="small" aria-label="Close share dialog" onClick={onClose} edge="end"><X size={18} /></IconButton>
      </DialogTitle>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={showShareLinks ? 'result' : 'form'}
          initial={reduceMotion ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
          style={{ willChange: reduceMotion ? undefined : 'transform, opacity' }}
        >
      {showShareLinks && shareLinks ? (
        <>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              {isSingle ? 'Share link created! Copy it below:' : 'Share links created! Copy them below:'}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
              {shareVersionCopy}
            </Typography>
            <Stack spacing={1.5}>
              {shareLinks.map((link, i) => (
                <div key={link.fileName}>
                  {!isSingle && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                      {(link.fileName || '').split('/').pop() || link.fileName}
                    </Typography>
                  )}
                  <TextField
                    fullWidth
                    size="small"
                    value={link.url}
                    slotProps={{
                      input: {
                        readOnly: true,
                        endAdornment: (
                          <InputAdornment position="end">
                            <Button
                              size="small"
                              className={link.copied ? 'confirmation-pulse' : undefined}
                              onClick={() => copyLink(i)}
                            >
                              <AnimatedButtonContent
                                state={link.copied ? 'copied' : 'copy'}
                                minWidth={76}
                                icon={link.copied ? <Check size={14} /> : <Copy size={14} />}
                                label={link.copied ? 'Copied' : 'Copy'}
                              />
                            </Button>
                          </InputAdornment>
                        ),
                      },
                    }}
                    onClick={(e) => (e.target as HTMLInputElement).select?.()}
                  />
                  <Box sx={{ mt: 1 }}>
                    <CopyEmbedLinkButton
                      url={link.embedUrl}
                      label="Copy embed link"
                      ariaLabel={`Copy embed link for ${(link.fileName || '').split('/').pop() || link.fileName}`}
                      size="small"
                      variant="outlined"
                      fullWidth
                    />
                  </Box>
                </div>
              ))}
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
              Embed links open the content inline in chats and browsers.
            </Typography>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={onClose}>Close</Button>
          </DialogActions>
        </>
      ) : (
        <form onSubmit={handleShare}>
          <DialogContent className="flex flex-col gap-4">
            {!isSingle && (
              <Typography variant="body2" color="text.secondary">
                {files.length} files selected
              </Typography>
            )}
            <TextField
              type="email"
              label="Recipient email"
              placeholder="colleague@example.com"
              size="small"
              fullWidth
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              select
              label="Link expires in"
              size="small"
              fullWidth
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            >
              {durationOptions.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
              ))}
            </TextField>
            {isSingle ? (
              <ShareVersionField
                fileId={versionFileId}
                selectedVersionId={selectedVersionId}
                versions={versionData.versions}
                loading={versionData.loading}
                loadError={versionData.error}
                onSelectionChange={setSelectedVersionId}
              />
            ) : (
              <Typography variant="caption" color="text.secondary">
                These links will follow each file’s latest version. Share one file at a time to pin a saved version.
              </Typography>
            )}
            <TextField
              label="Password (optional)"
              placeholder="Leave blank for no password"
              size="small"
              fullWidth
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              slotProps={{
                input: {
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
                },
              }}
            />
            <FormControlLabel
              control={<Checkbox checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />}
              label="Send email notification"
              slotProps={{ typography: { variant: 'body2' } }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={onClose}>Cancel</Button>
            <Button
              type="submit"
              variant="contained"
              className={creationCompleted ? 'confirmation-pulse' : undefined}
              disabled={loading || creationCompleted || !email.trim() || !versionTarget.valid}
            >
              <AnimatedButtonContent
                state={loading ? 'loading' : creationCompleted ? 'completed' : 'idle'}
                minWidth={132}
                icon={loading
                  ? <CircularProgress size={14} color="inherit" />
                  : creationCompleted
                    ? <Check size={14} />
                    : <Send size={14} />}
                label={loading ? 'Sharing…' : creationCompleted ? 'Completed' : 'Share'}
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
