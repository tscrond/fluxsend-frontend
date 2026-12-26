import { useEffect, useState } from 'react';
import {
  Box,
  Chip,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { Share2, Trash2 } from 'lucide-react';
import { listWorkspaceShares, revokeWorkspaceShare, type WorkspaceShare } from '@/api';
import RefreshButton from '@/components/RefreshButton';
import LoadingTransition from '@/components/LoadingTransition';
import SectionSkeleton from '@/components/SectionSkeleton';
import HoldToConfirmButton from '@/components/HoldToConfirmButton';
import CopyEmbedLinkButton from '@/components/CopyEmbedLinkButton';
import { useToast } from '@/hooks/useToast';
import { resolveEmbedLink } from '@/lib/shareLinks';
import { formatDateFull } from '@/lib/utils';

interface Props {
  workspaceId: string;
}

export default function WorkspaceSharesPanel({ workspaceId }: Props) {
  const [shares, setShares] = useState<WorkspaceShare[]>([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState<string | null>(null);
  const { toast } = useToast();
  const theme = useTheme();
  const compactLayout = useMediaQuery(theme.breakpoints.down('md'));

  const loadShares = async () => {
    setLoading(true);
    try {
      setShares(await listWorkspaceShares(workspaceId));
    } catch {
      toast('error', 'Failed to load workspace shares');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    listWorkspaceShares(workspaceId)
      .then((items) => {
        if (active) setShares(items);
      })
      .catch(() => {
        if (active) toast('error', 'Failed to load workspace shares');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast, workspaceId]);

  const handleRevoke = async (share: WorkspaceShare) => {
    setRevoking(share.id);
    try {
      await revokeWorkspaceShare(workspaceId, share.id);
      setShares((current) => current.filter((item) => item.id !== share.id));
      toast('success', `Share for “${share.file_name}” revoked`);
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Failed to revoke workspace share');
    } finally {
      setRevoking(null);
    }
  };

  return (
    <Box>
      <Box className="flex items-start justify-between gap-3 mb-4">
        <Box>
          <Typography variant="h6" fontWeight={700}>Workspace shares</Typography>
          <Typography variant="body2" color="text.secondary">
            Active links created by members with sharing permission.
          </Typography>
        </Box>
        <RefreshButton label="Refresh workspace shares" onClick={() => void loadShares()} busy={loading} />
      </Box>

      <LoadingTransition
        loading={loading}
        fallback={<SectionSkeleton label="Loading workspace shares" variant="table" rows={4} />}
      >
        {shares.length === 0 ? (
          <Paper variant="outlined" className="flex flex-col items-center py-16 text-center">
            <Share2 size={44} className="text-slate-400 mb-3" />
            <Typography variant="subtitle1" fontWeight={600}>No active workspace shares</Typography>
            <Typography variant="body2" color="text.secondary">
              Create a share from a file’s Actions menu.
            </Typography>
          </Paper>
        ) : compactLayout ? (
        <Stack spacing={1.5}>
          {shares.map((share) => (
            <Paper key={share.id} variant="outlined" sx={{ p: 1.5, minWidth: 0 }}>
              <Box className="flex flex-col items-start gap-1" sx={{ minWidth: 0 }}>
                <Box sx={{ minWidth: 0, maxWidth: '100%' }}>
                  <Typography variant="body2" fontWeight={600} sx={{ wordBreak: 'break-word' }}>
                    {share.file_name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
                    {share.path}
                  </Typography>
                </Box>
                <Chip
                  size="small"
                  label={share.recipient_email ? `Member: ${share.recipient_email}` : 'Public link'}
                  color={share.recipient_email ? 'secondary' : 'default'}
                  variant="outlined"
                  sx={{ maxWidth: '100%' }}
                />
              </Box>

              <Box
                sx={{
                  mt: 1.25,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 1,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary">Version</Typography>
                  <Typography variant="body2">
                    {share.target === 'pinned'
                      ? `Pinned · v${share.pinned_version_number}`
                      : 'Follows current'}
                  </Typography>
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary">Security</Typography>
                  <Typography variant="body2">
                    {share.password_protected ? 'Password protected' : 'No password'}
                  </Typography>
                </Box>
                <Box sx={{ minWidth: 0, gridColumn: '1 / -1' }}>
                  <Typography variant="caption" color="text.secondary">Expires</Typography>
                  <Typography variant="body2">{formatDateFull(share.expires_at)}</Typography>
                </Box>
              </Box>

              <Stack spacing={1} sx={{ mt: 1.5 }}>
                {!share.recipient_email && (
                  <CopyEmbedLinkButton
                    url={resolveEmbedLink(share.embed_link, share.sharing_token)}
                    label="Copy embed link"
                    ariaLabel={`Copy embed link for ${share.file_name}`}
                    size="small"
                    variant="outlined"
                    fullWidth
                  />
                )}
                <Box sx={{ display: 'flex', '& > button': { width: '100%' } }}>
                  <HoldToConfirmButton
                    size="small"
                    idleVariant="outlined"
                    idleIcon={<Trash2 size={14} />}
                    label="Revoke"
                    holdingLabel="Hold to revoke"
                    confirmingLabel="Revoking…"
                    busy={revoking === share.id}
                    ariaLabel={`Revoke share for ${share.file_name}`}
                    onConfirm={() => void handleRevoke(share)}
                  />
                </Box>
              </Stack>
            </Paper>
          ))}
        </Stack>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" sx={{ minWidth: 980 }}>
            <TableHead>
              <TableRow>
                <TableCell>File</TableCell>
                <TableCell>Access</TableCell>
                <TableCell>Version</TableCell>
                <TableCell>Security</TableCell>
                <TableCell>Expires</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {shares.map((share) => (
                <TableRow key={share.id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>{share.file_name}</Typography>
                    <Typography variant="caption" color="text.secondary">{share.path}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={share.recipient_email ? `Member: ${share.recipient_email}` : 'Public link'}
                      color={share.recipient_email ? 'secondary' : 'default'}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell>
                    {share.target === 'pinned'
                      ? `Pinned · v${share.pinned_version_number}`
                      : 'Follows current'}
                  </TableCell>
                  <TableCell>
                    {share.password_protected ? 'Password protected' : 'No password'}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {formatDateFull(share.expires_at)}
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={1} justifyContent="flex-end" alignItems="center" flexWrap="wrap" useFlexGap>
                      {!share.recipient_email && (
                        <CopyEmbedLinkButton
                          url={resolveEmbedLink(share.embed_link, share.sharing_token)}
                          label="Copy embed link"
                          ariaLabel={`Copy embed link for ${share.file_name}`}
                          size="small"
                          variant="outlined"
                        />
                      )}
                      <HoldToConfirmButton
                        size="small"
                        idleVariant="outlined"
                        idleIcon={<Trash2 size={14} />}
                        label="Revoke"
                        holdingLabel="Hold to revoke"
                        confirmingLabel="Revoking…"
                        busy={revoking === share.id}
                        ariaLabel={`Revoke share for ${share.file_name}`}
                        onConfirm={() => void handleRevoke(share)}
                      />
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      </LoadingTransition>
    </Box>
  );
}
