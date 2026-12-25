import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Alert,
  Box,
  Button,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import { BookOpen } from 'lucide-react';
import { listWorkspaces, type Workspace } from '@/api';
import WorkspaceAPIKeysPanel from '@/components/WorkspaceAPIKeysPanel';
import PrivateAPIKeysPanel from '@/components/PrivateAPIKeysPanel';
import SectionSkeleton from '@/components/SectionSkeleton';
import { useToast } from '@/hooks/useToast';

type APIKeyMode = 'personal' | 'workspace';

function canManageWorkspaceAPIKeys(role: string): boolean {
  return role === 'owner' || role === 'admin';
}

export default function PrivateAPIKeysPage() {
  const { toast } = useToast();
  const [mode, setMode] = useState<APIKeyMode>('personal');
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(true);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    let cancelled = false;

    async function loadWorkspaces() {
      setLoadingWorkspaces(true);
      try {
        const response = await listWorkspaces();
        if (!cancelled) {
          setWorkspaces(response ?? []);
        }
      } catch {
        if (!cancelled) {
          toast('error', 'Failed to load workspaces');
        }
      } finally {
        if (!cancelled) {
          setLoadingWorkspaces(false);
        }
      }
    }

    loadWorkspaces();
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const manageableWorkspaces = useMemo(
    () => workspaces.filter((workspace) => canManageWorkspaceAPIKeys(workspace.role)),
    [workspaces],
  );

  useEffect(() => {
    if (manageableWorkspaces.length === 0) {
      setSelectedWorkspaceId('');
      return;
    }

    if (!manageableWorkspaces.some((workspace) => workspace.workspace_id === selectedWorkspaceId)) {
      setSelectedWorkspaceId(manageableWorkspaces[0].workspace_id);
    }
  }, [manageableWorkspaces, selectedWorkspaceId]);

  const selectedWorkspace = manageableWorkspaces.find((workspace) => workspace.workspace_id === selectedWorkspaceId) ?? null;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Typography variant="h4" component="h1">API keys</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Manage personal keys and workspace keys from one place.
          </Typography>
        </div>
        <Button
          variant="outlined"
          size="small"
          href="https://docs.fluxsend.app/sdks/go/"
          target="_blank"
          rel="noreferrer"
          startIcon={<BookOpen size={16} />}
        >
          Go SDK guide
        </Button>
      </div>

      <Tabs
        value={mode}
        onChange={(_, value) => setMode(value as APIKeyMode)}
        sx={{ mb: 3, borderBottom: 1, borderColor: 'divider', '& .MuiTabs-scrollButtons.Mui-disabled': { opacity: 0.3 } }}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
      >
        <Tab value="personal" label="Personal" />
        <Tab value="workspace" label="Workspace" />
      </Tabs>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={mode}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
          style={{ willChange: reduceMotion ? undefined : 'transform, opacity' }}
        >
          {mode === 'personal' ? (
            <PrivateAPIKeysPanel />
          ) : (
        <Box className="flex flex-col gap-4">
        <Alert severity="info">
          Plaintext API key values are only returned when the key is created. This page can reveal and copy keys created in the current browser session; older keys remain manageable, but their plaintext cannot be recovered from the current backend.
        </Alert>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
              Select workspace
            </Typography>

            {loadingWorkspaces ? (
              <SectionSkeleton label="Loading workspaces" variant="panel" rows={2} />
            ) : manageableWorkspaces.length === 0 ? (
              <Alert severity="info">
                You can manage workspace API keys only in workspaces where your role is owner or admin.
              </Alert>
            ) : (
              <Box className="flex flex-col gap-2">
                <FormControl fullWidth size="small">
                  <InputLabel id="workspace-api-keys-select-label">Workspace</InputLabel>
                  <Select
                    labelId="workspace-api-keys-select-label"
                    value={selectedWorkspaceId}
                    label="Workspace"
                    onChange={(event) => setSelectedWorkspaceId(event.target.value)}
                  >
                    {manageableWorkspaces.map((workspace) => (
                      <MenuItem key={workspace.workspace_id} value={workspace.workspace_id}>
                        {workspace.name} ({workspace.role})
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <Typography variant="caption" color="text.secondary">
                  Only workspaces where you are an owner or admin are available here. Workspace-level management inside each workspace remains unchanged.
                </Typography>
              </Box>
            )}
          </Paper>

          {selectedWorkspace && <WorkspaceAPIKeysPanel workspaceId={selectedWorkspace.workspace_id} />}
        </Box>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
