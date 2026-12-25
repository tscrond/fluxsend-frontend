import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { RefreshCw, Share2, Trash2 } from 'lucide-react';
import { listWorkspaceShares, revokeWorkspaceShare, type WorkspaceShare } from '@/api';
import { useToast } from '@/hooks/useToast';
import { formatDateFull } from '@/lib/utils';

interface Props {
  workspaceId: string;
}

export default function WorkspaceSharesPanel({ workspaceId }: Props) {
  const [shares, setShares] = useState<WorkspaceShare[]>([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState<string | null>(null);
  const { toast } = useToast();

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
        <Button
          variant="outlined"
          size="small"
          startIcon={<RefreshCw size={14} />}
          onClick={() => void loadShares()}
          disabled={loading}
        >
          Refresh
        </Button>
      </Box>

      {loading ? (
        <Box className="flex justify-center py-16" role="status" aria-label="Loading workspace shares"><CircularProgress /></Box>
      ) : shares.length === 0 ? (
        <Paper variant="outlined" className="flex flex-col items-center py-16 text-center">
          <Share2 size={44} className="text-slate-400 mb-3" />
          <Typography variant="subtitle1" fontWeight={600}>No active workspace shares</Typography>
          <Typography variant="body2" color="text.secondary">
            Create a share from a file’s Actions menu.
          </Typography>
        </Paper>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" sx={{ minWidth: 820 }}>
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
                    <Button
                      size="small"
                      color="error"
                      variant="outlined"
                      disabled={revoking === share.id}
                      onClick={() => void handleRevoke(share)}
                      startIcon={revoking === share.id
                        ? <CircularProgress size={12} color="inherit" />
                        : <Trash2 size={14} />}
                      aria-label={`Revoke share for ${share.file_name}`}
                    >
                      {revoking === share.id ? 'Revoking…' : 'Revoke'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}
