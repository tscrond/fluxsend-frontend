import { useState, useEffect, useCallback } from 'react';
import { getReceivedFiles, getSharedDownloadUrl, markReceivedSeen, type SharedFile } from '@/api';
import { useToast } from '@/hooks/useToast';
import { formatBytes, formatDateFull, isExpired, getFileIcon } from '@/lib/utils';
import ReceivedFilePreviewDrawer from '@/components/ReceivedFilePreviewDrawer';
import PageLoadingState from '@/components/PageLoadingState';
import LoadingTransition from '@/components/LoadingTransition';
import { Paper, Typography, Chip, Button, Box } from '@mui/material';
import { Inbox, Download, Clock, Eye, Lock } from 'lucide-react';

export default function ReceivedPage() {
  const [files, setFiles] = useState<SharedFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewFile, setPreviewFile] = useState<SharedFile | null>(null);
  const { toast } = useToast();

  const markSeen = useCallback((token: string) => {
    setFiles(prev =>
      prev.map(f => f.sharing_token === token ? { ...f, seen: true } : f)
    );
    markReceivedSeen(token).catch(() => {});
  }, []);

  useEffect(() => {
    async function load() {
      try {
        const data = await getReceivedFiles();
        setFiles(data.files ?? []);
      } catch {
        toast('error', 'Failed to load received files');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [toast]);

  return (
    <LoadingTransition
      loading={loading}
      fallback={<PageLoadingState label="Loading received files" variant="cards" />}
    >
      <div>
      <div className="mb-6">
        <Typography variant="h4" component="h1">Received files</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Files others have shared with you
        </Typography>
      </div>

      {files.length === 0 ? (
        <Paper variant="outlined" className="flex flex-col items-center py-16 text-center">
          <Box component="span" sx={{ display: 'inline-flex', color: 'text.secondary', mb: 2 }}><Inbox size={48} /></Box>
          <Typography variant="subtitle1" fontWeight={600}>No files received</Typography>
          <Typography variant="body2" color="text.secondary">Files shared with you will appear here</Typography>
        </Paper>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {files.map((file, idx) => {
            const expired = isExpired(file.expires_at);
            const unseen = !file.seen && !expired;
            return (
              <Paper
                key={`${file.sharing_token}-${idx}`}
                variant="outlined"
                className="surface-card p-5"
                sx={unseen ? { borderColor: 'primary.main', borderWidth: 2, '&:hover': { borderColor: 'primary.main' } } : undefined}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-2xl">{getFileIcon(file.file_type)}</span>
                  <div className="flex items-center gap-1.5">
                    {unseen && (
                      <Chip label="New" size="small" color="primary" />
                    )}
                    <Chip
                      label={expired ? 'Expired' : 'Active'}
                      size="small"
                      color={expired ? 'error' : 'success'}
                    />
                  </div>
                </div>
                <Typography variant="subtitle2" className="truncate" sx={{ mb: 1 }}>
                  {file.file_name}
                </Typography>
                <Box className="flex items-center gap-1.5 text-xs mb-1" sx={{ color: 'text.secondary' }}>
                  <span>{formatBytes(file.size)}</span>
                  <span>·</span>
                  <span>From: {file.shared_by}</span>
                </Box>
                <Box className="flex items-center gap-1.5 text-xs" sx={{ color: 'text.secondary' }}>
                  <Clock size={12} />
                  <span>Expires: {formatDateFull(file.expires_at)}</span>
                </Box>
                {!expired && (
                  <div className="flex items-center gap-2 mt-2">
                    {file.password_protected ? (
                      <Button
                        size="small"
                        variant="outlined"
                        color="warning"
                        onClick={() => {
                          setPreviewFile(file);
                          markSeen(file.sharing_token);
                        }}
                        startIcon={<Lock size={14} />}
                      >
                        Unlock
                      </Button>
                    ) : (
                      <>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => {
                            setPreviewFile(file);
                            markSeen(file.sharing_token);
                          }}
                          startIcon={<Eye size={14} />}
                        >
                          Preview
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          href={getSharedDownloadUrl(file.sharing_token)}
                          target="_blank"
                          onClick={() => markSeen(file.sharing_token)}
                          startIcon={<Download size={14} />}
                        >
                          Download
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </Paper>
            );
          })}
        </div>
      )}

      <ReceivedFilePreviewDrawer
        open={Boolean(previewFile)}
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />
      </div>
    </LoadingTransition>
  );
}
