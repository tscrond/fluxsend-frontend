import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Typography,
} from '@mui/material';
import { listWorkspaces, type Workspace } from '@/api';
import PersonalSendMePanel from '@/components/PersonalSendMePanel';
import FadeInContent from '@/components/FadeInContent';
import SectionSkeleton from '@/components/SectionSkeleton';
import SectionTransition from '@/components/SectionTransition';
import WorkspaceSendMePanel from '@/components/WorkspaceSendMePanel';
import { useToast } from '@/hooks/useToast';

function requestErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() !== '' ? error.message : fallback;
}

export default function SendMeLinksPage() {
  const { toast } = useToast();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(true);
  const [workspacesError, setWorkspacesError] = useState<string | null>(null);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');

  useEffect(() => {
    let cancelled = false;
    listWorkspaces()
      .then((items) => {
        if (!cancelled) setWorkspaces(items ?? []);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setWorkspacesError(requestErrorMessage(error, 'Failed to load workspaces'));
          toast('error', 'Failed to load workspaces');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingWorkspaces(false);
      });
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const selectedWorkspace = workspaces.find(
    (workspace) => workspace.workspace_id === selectedWorkspaceId,
  ) ?? workspaces[0] ?? null;
  const activeWorkspaceId = selectedWorkspace?.workspace_id ?? '';

  return (
    <div>
      <div className="mb-6">
        <Typography variant="h4" component="h1">Send-me links</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Create upload-only links that let anyone send files straight into your private storage
          or a workspace folder without an account.
        </Typography>
      </div>

      <Stack spacing={{ xs: 2.5, sm: 4 }}>
        <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2.5, md: 3 } }}>
          <PersonalSendMePanel />
        </Paper>

        <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2.5, md: 3 } }}>
          <Box className="mb-4">
            <Typography variant="h6" component="h2" fontWeight={700}>Workspace</Typography>
            <Typography variant="body2" color="text.secondary">
              Manage upload-only links for a workspace you belong to.
            </Typography>
          </Box>

          {loadingWorkspaces ? (
            <SectionSkeleton label="Loading workspaces" variant="panel" rows={2} />
          ) : (
            <FadeInContent>
              {workspacesError ? (
                <Alert severity="error">
                  Could not load workspaces: {workspacesError}. You can still manage private storage links above.
                </Alert>
              ) : workspaces.length === 0 ? (
                <Alert severity="info">
                  No workspaces available. Create or join a workspace to manage workspace send-me links.
                </Alert>
              ) : (
                <Box className="flex flex-col gap-4">
                  <FormControl fullWidth size="small" sx={{ maxWidth: { xs: '100%', sm: 420 } }}>
                    <InputLabel id="send-me-workspace-select-label">Workspace</InputLabel>
                    <Select
                      labelId="send-me-workspace-select-label"
                      value={activeWorkspaceId}
                      label="Workspace"
                      onChange={(event) => setSelectedWorkspaceId(event.target.value)}
                    >
                      {workspaces.map((workspace) => (
                        <MenuItem key={workspace.workspace_id} value={workspace.workspace_id}>
                          {workspace.name} ({workspace.role})
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  {selectedWorkspace && (
                    <SectionTransition transitionKey={selectedWorkspace.workspace_id}>
                      <WorkspaceSendMePanel
                        key={selectedWorkspace.workspace_id}
                        workspaceId={selectedWorkspace.workspace_id}
                      />
                    </SectionTransition>
                  )}
                </Box>
              )}
            </FadeInContent>
          )}
        </Paper>
      </Stack>
    </div>
  );
}
