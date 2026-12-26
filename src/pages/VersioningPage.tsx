import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Alert,
  Box,
  Breadcrumbs,
  Button,
  FormControl,
  InputAdornment,
  InputLabel,
  Link,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  ChevronRight,
  FileQuestion,
  Folder,
  FolderOpen,
  History,
  Search,
} from 'lucide-react';
import {
  deletePersonalFileVersion,
  deleteWorkspaceFileVersion,
  getFilesTree,
  getPersonalFileRetention,
  getPersonalFileVersionDownloadUrl,
  getPersonalFileVersionOperations,
  getPersonalFileVersions,
  getWorkspaceFileRetention,
  getWorkspaceFileVersionDownloadUrl,
  getWorkspaceFileVersionOperations,
  getWorkspaceFileVersions,
  getWorkspaceFilesTree,
  listWorkspaces,
  restorePersonalFileVersion,
  restoreWorkspaceFileVersion,
  updatePersonalFileRetention,
  updatePersonalFileVersionComment,
  updateWorkspaceFileRetention,
  updateWorkspaceFileVersionComment,
  type FileVersion,
  type VersionDeletionCandidate,
  type Workspace,
} from '@/api';
import FadeInContent from '@/components/FadeInContent';
import FileVersionHistoryDialog from '@/components/FileVersionHistoryDialog';
import LoadingTransition from '@/components/LoadingTransition';
import RefreshButton from '@/components/RefreshButton';
import SectionSkeleton from '@/components/SectionSkeleton';
import VersionActivityPanel from '@/components/VersionActivityPanel';
import VersionRetentionPanel from '@/components/VersionRetentionPanel';
import { emitDataRefresh, onDataRefresh } from '@/lib/dataRefresh';
import { formatBytes, getFileIcon } from '@/lib/utils';

type Scope = 'personal' | 'workspace';

interface VersioningFile {
  id: string;
  name: string;
  file_type: string;
  size: number;
}

function canManageWorkspaceRetention(role: string | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

function rootPathFor(scope: Scope): string {
  return scope === 'workspace' ? '/' : '';
}

function childPath(scope: Scope, currentPath: string, folderName: string): string {
  if (scope === 'workspace') {
    return currentPath === '/' ? `/${folderName}` : `${currentPath}/${folderName}`;
  }
  return currentPath ? `${currentPath}/${folderName}` : folderName;
}

function pathSegments(path: string): string[] {
  return path.replace(/^\//, '').split('/').filter(Boolean);
}

export default function VersioningPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const scope: Scope = searchParams.get('scope') === 'workspace' ? 'workspace' : 'personal';
  const requestedWorkspaceId = searchParams.get('workspace') ?? '';
  const requestedFileId = searchParams.get('file') ?? '';
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspacesLoading, setWorkspacesLoading] = useState(true);
  const [workspacesError, setWorkspacesError] = useState<string | null>(null);
  const [folders, setFolders] = useState<string[]>([]);
  const [files, setFiles] = useState<VersioningFile[]>([]);
  const [treeOwnerKey, setTreeOwnerKey] = useState('');
  const [treeLoading, setTreeLoading] = useState(true);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0);
  const [treeRefreshKey, setTreeRefreshKey] = useState(0);
  const [panelRefreshKey, setPanelRefreshKey] = useState(0);
  const [historyFor, setHistoryFor] = useState<string | null>(null);

  const activeWorkspace = workspaces.find((workspace) => workspace.workspace_id === requestedWorkspaceId)
    ?? workspaces[0]
    ?? null;
  const activeWorkspaceId = activeWorkspace?.workspace_id ?? '';
  const folderPath = scope === 'workspace'
    ? searchParams.get('folder') || '/'
    : searchParams.get('folder') || '';
  const treeKey = `${scope}:${activeWorkspaceId}:${folderPath}`;
  const treeMatchesSelection = treeOwnerKey === treeKey;
  const visibleFolders = useMemo(
    () => (treeMatchesSelection ? folders : []),
    [folders, treeMatchesSelection],
  );
  const visibleFiles = useMemo(
    () => (treeMatchesSelection ? files : []),
    [files, treeMatchesSelection],
  );
  const selectedFile = visibleFiles.find((file) => file.id === requestedFileId) ?? null;
  const retentionAllowed = scope === 'personal'
    || canManageWorkspaceRetention(activeWorkspace?.role);
  const canBrowse = scope === 'personal'
    || Boolean(activeWorkspaceId && !workspacesLoading && !workspacesError);
  const selectionKey = `${scope}:${activeWorkspaceId}:${folderPath}:${requestedFileId}`;
  const historyOpen = historyFor === selectionKey;

  useEffect(() => {
    let cancelled = false;

    async function loadWorkspaces() {
      setWorkspacesLoading(true);
      setWorkspacesError(null);
      try {
        const response = await listWorkspaces();
        if (!cancelled) setWorkspaces(response ?? []);
      } catch (error) {
        if (!cancelled) {
          setWorkspacesError(
            error instanceof Error && error.message ? error.message : 'Failed to load workspaces',
          );
        }
      } finally {
        if (!cancelled) setWorkspacesLoading(false);
      }
    }

    void loadWorkspaces();
    return () => {
      cancelled = true;
    };
  }, [workspaceRefreshKey]);

  useEffect(() => {
    if (
      scope !== 'workspace'
      || workspacesLoading
      || !activeWorkspaceId
      || activeWorkspaceId === requestedWorkspaceId
    ) {
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.set('workspace', activeWorkspaceId);
    setSearchParams(next, { replace: true });
  }, [activeWorkspaceId, requestedWorkspaceId, scope, searchParams, setSearchParams, workspacesLoading]);

  useEffect(() => {
    if (scope === 'workspace' && (!activeWorkspaceId || workspacesLoading)) {
      return;
    }

    let cancelled = false;

    async function loadTree() {
      setTreeLoading(true);
      setTreeError(null);
      setSearch('');
      try {
        const tree = scope === 'personal'
          ? await getFilesTree(folderPath || undefined).then((response) => ({
              folders: response.folders ?? [],
              files: (response.files ?? []).flatMap((file) => (
                file.id == null
                  ? []
                  : [{
                      id: String(file.id),
                      name: file.name,
                      file_type: file.file_type,
                      size: file.size,
                    }]
              )),
            }))
          : await getWorkspaceFilesTree(activeWorkspaceId, folderPath).then((response) => ({
              folders: (response.folders ?? []).map((folder) => folder.name),
              files: (response.files ?? []).map((file) => ({
                id: file.id,
                name: file.name,
                file_type: file.file_type,
                size: file.size,
              })),
            }));
        if (cancelled) return;
        setFolders(tree.folders);
        setFiles(tree.files);
        setTreeOwnerKey(treeKey);
      } catch (error) {
        if (cancelled) return;
        setFolders([]);
        setFiles([]);
        setTreeOwnerKey(treeKey);
        setTreeError(
          error instanceof Error && error.message ? error.message : 'Failed to load files',
        );
      } finally {
        if (!cancelled) setTreeLoading(false);
      }
    }

    void loadTree();
    return () => {
      cancelled = true;
    };
  }, [activeWorkspaceId, folderPath, scope, treeKey, treeRefreshKey, workspacesLoading]);

  useEffect(() => {
    return onDataRefresh((detail) => {
      const personalChanged = scope === 'personal' && detail.personalFiles;
      const workspaceChanged =
        scope === 'workspace'
        && detail.workspaceId === activeWorkspaceId
        && (detail.workspaceFiles || detail.workspaceQuota);
      if (!personalChanged && !workspaceChanged) return;
      setTreeRefreshKey((current) => current + 1);
      setPanelRefreshKey((current) => current + 1);
    });
  }, [activeWorkspaceId, scope]);

  const updateParams = (update: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(searchParams);
    update(next);
    setSearchParams(next, { replace: true });
  };

  const selectScope = (nextScope: Scope) => {
    const next = new URLSearchParams();
    next.set('scope', nextScope);
    if (nextScope === 'workspace' && activeWorkspaceId) {
      next.set('workspace', activeWorkspaceId);
    }
    setSearch('');
    setSearchParams(next, { replace: true });
  };

  const selectWorkspace = (workspaceId: string) => {
    updateParams((next) => {
      next.set('scope', 'workspace');
      next.set('workspace', workspaceId);
      next.delete('folder');
      next.delete('file');
    });
  };

  const navigateToFolder = (path: string) => {
    updateParams((next) => {
      if (path === rootPathFor(scope)) next.delete('folder');
      else next.set('folder', path);
      next.delete('file');
    });
  };

  const selectFile = (fileId: string) => {
    updateParams((next) => next.set('file', fileId));
  };

  const refreshAll = () => {
    setWorkspaceRefreshKey((current) => current + 1);
    setTreeRefreshKey((current) => current + 1);
    setPanelRefreshKey((current) => current + 1);
  };

  const loadPage = useCallback(
    (cursor?: string) => scope === 'personal'
      ? getPersonalFileVersions(Number(requestedFileId), cursor)
      : getWorkspaceFileVersions(activeWorkspaceId, requestedFileId, cursor),
    [activeWorkspaceId, requestedFileId, scope],
  );
  const downloadUrl = useCallback(
    (versionId: string, mode: 'inline' | 'download') => scope === 'personal'
      ? getPersonalFileVersionDownloadUrl(Number(requestedFileId), versionId, mode)
      : getWorkspaceFileVersionDownloadUrl(activeWorkspaceId, requestedFileId, versionId, mode),
    [activeWorkspaceId, requestedFileId, scope],
  );
  const restoreVersion = useCallback(
    (version: FileVersion, expectedCurrentVersionId?: string) => scope === 'personal'
      ? restorePersonalFileVersion(
          Number(requestedFileId),
          version.id,
          expectedCurrentVersionId,
        ).then(() => undefined)
      : restoreWorkspaceFileVersion(
          activeWorkspaceId,
          requestedFileId,
          version.id,
          expectedCurrentVersionId,
        ).then(() => undefined),
    [activeWorkspaceId, requestedFileId, scope],
  );
  const deleteVersion = useCallback(
    (version: FileVersion) => scope === 'personal'
      ? deletePersonalFileVersion(Number(requestedFileId), version.id)
        .then(() => {
          emitDataRefresh({ personalFiles: true, analytics: true });
        })
      : deleteWorkspaceFileVersion(activeWorkspaceId, requestedFileId, version.id)
        .then(() => {
          emitDataRefresh({
            analytics: true,
            workspaceId: activeWorkspaceId,
            workspaceFiles: true,
            workspaceQuota: true,
          });
        }),
    [activeWorkspaceId, requestedFileId, scope],
  );
  const deleteQuotaCandidate = useCallback(
    (candidate: VersionDeletionCandidate) => scope === 'personal'
      ? deletePersonalFileVersion(Number(candidate.file_id), candidate.version_id)
        .then(() => {
          emitDataRefresh({ personalFiles: true, analytics: true });
        })
      : deleteWorkspaceFileVersion(activeWorkspaceId, candidate.file_id, candidate.version_id)
        .then(() => {
          emitDataRefresh({
            analytics: true,
            workspaceId: activeWorkspaceId,
            workspaceFiles: true,
            workspaceQuota: true,
          });
        }),
    [activeWorkspaceId, scope],
  );
  const updateVersionComment = useCallback(
    (version: FileVersion, comment: string, expectedCurrentVersionId?: string) => scope === 'personal'
      ? updatePersonalFileVersionComment(
          Number(requestedFileId),
          version.id,
          comment,
          expectedCurrentVersionId,
        ).then(() => {
          emitDataRefresh({ personalFiles: true, analytics: true });
        })
      : updateWorkspaceFileVersionComment(
          activeWorkspaceId,
          requestedFileId,
          version.id,
          comment,
          expectedCurrentVersionId,
        ).then(() => {
          emitDataRefresh({
            analytics: true,
            workspaceId: activeWorkspaceId,
            workspaceFiles: true,
            workspaceQuota: true,
          });
        }),
    [activeWorkspaceId, requestedFileId, scope],
  );
  const loadOperations = useCallback(
    (cursor?: string) => scope === 'personal'
      ? getPersonalFileVersionOperations(Number(requestedFileId), cursor)
      : getWorkspaceFileVersionOperations(activeWorkspaceId, requestedFileId, cursor),
    [activeWorkspaceId, requestedFileId, scope],
  );
  const loadRetention = useCallback(
    () => scope === 'personal'
      ? getPersonalFileRetention(Number(requestedFileId))
      : getWorkspaceFileRetention(activeWorkspaceId, requestedFileId),
    [activeWorkspaceId, requestedFileId, scope],
  );
  const updateRetention = useCallback(
    (seconds: number | null) => scope === 'personal'
      ? updatePersonalFileRetention(Number(requestedFileId), seconds)
      : updateWorkspaceFileRetention(activeWorkspaceId, requestedFileId, seconds),
    [activeWorkspaceId, requestedFileId, scope],
  );

  const filteredFolders = useMemo(
    () => visibleFolders.filter((folder) => folder.toLowerCase().includes(search.trim().toLowerCase())),
    [search, visibleFolders],
  );
  const filteredFiles = useMemo(
    () => visibleFiles.filter((file) => file.name.toLowerCase().includes(search.trim().toLowerCase())),
    [search, visibleFiles],
  );
  const segments = pathSegments(folderPath);
  const selectorLoading = workspacesLoading || (canBrowse && treeLoading);
  const selectedPath = scope === 'personal'
    ? folderPath || 'My files'
    : `${activeWorkspace?.name ?? 'Workspace'}${folderPath === '/' ? '' : folderPath}`;

  return (
    <div>
      <Box className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Typography variant="h4" component="h1">Versioning</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Review file activity and manage retention across your files and workspaces.
          </Typography>
        </div>
        <RefreshButton
          label="Refresh versioning"
          onClick={refreshAll}
          busy={selectorLoading}
        />
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(280px, 340px) minmax(0, 1fr)' },
          gap: 3,
          alignItems: 'start',
        }}
      >
        <Paper
          component="aside"
          variant="outlined"
          aria-label="Choose a file"
          sx={{ overflow: 'hidden', position: { lg: 'sticky' }, top: { lg: 88 } }}
        >
          <Tabs
            value={scope}
            onChange={(_, value) => selectScope(value as Scope)}
            variant="fullWidth"
            aria-label="File location"
            sx={{ borderBottom: 1, borderColor: 'divider' }}
          >
            <Tab value="personal" label="My files" />
            <Tab value="workspace" label="Workspaces" />
          </Tabs>

          <Box sx={{ p: 2 }}>
            {scope === 'workspace' && (
              <Box sx={{ mb: 2 }}>
                {workspacesError ? (
                  <Alert
                    severity="error"
                    action={(
                      <Button color="inherit" size="small" onClick={() => setWorkspaceRefreshKey((key) => key + 1)}>
                        Retry
                      </Button>
                    )}
                  >
                    {workspacesError}
                  </Alert>
                ) : (
                  <LoadingTransition
                    loading={workspacesLoading}
                    fallback={<SectionSkeleton label="Loading workspaces" variant="panel" rows={1} showHeading={false} />}
                  >
                    {workspaces.length === 0 ? (
                      <Alert severity="info">No workspaces are available yet.</Alert>
                    ) : (
                      <FormControl fullWidth size="small">
                        <InputLabel id="versioning-workspace-label">Workspace</InputLabel>
                        <Select
                          labelId="versioning-workspace-label"
                          value={activeWorkspaceId}
                          label="Workspace"
                          onChange={(event) => selectWorkspace(event.target.value)}
                        >
                          {workspaces.map((workspace) => (
                            <MenuItem key={workspace.workspace_id} value={workspace.workspace_id}>
                              {workspace.name} · {workspace.role}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    )}
                  </LoadingTransition>
                )}
              </Box>
            )}

            {canBrowse && (
              <>
            <Breadcrumbs
              aria-label="Current folder"
              maxItems={3}
              itemsAfterCollapse={2}
              sx={{ mb: 1.5, minHeight: 24 }}
            >
              <Link
                component="button"
                color={folderPath === rootPathFor(scope) ? 'text.primary' : 'inherit'}
                underline="hover"
                onClick={() => navigateToFolder(rootPathFor(scope))}
                sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, fontWeight: 600 }}
              >
                <FolderOpen size={15} />
                Root
              </Link>
              {segments.map((segment, index) => {
                const path = scope === 'workspace'
                  ? `/${segments.slice(0, index + 1).join('/')}`
                  : segments.slice(0, index + 1).join('/');
                const last = index === segments.length - 1;
                return last ? (
                  <Typography key={path} variant="body2" color="text.primary" sx={{ fontWeight: 600 }}>
                    {segment}
                  </Typography>
                ) : (
                  <Link
                    key={path}
                    component="button"
                    color="inherit"
                    underline="hover"
                    onClick={() => navigateToFolder(path)}
                    sx={{ fontWeight: 600 }}
                  >
                    {segment}
                  </Link>
                );
              })}
            </Breadcrumbs>

            <TextField
              fullWidth
              size="small"
              label="Filter files"
              value={search}
              disabled={selectorLoading}
              onChange={(event) => setSearch(event.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search size={16} aria-hidden="true" />
                    </InputAdornment>
                  ),
                },
              }}
            />

            <Box sx={{ mt: 1.5, minHeight: 240, maxHeight: { xs: 420, lg: 'calc(100vh - 340px)' }, overflowY: 'auto' }}>
              {treeError ? (
                <Alert
                  severity="error"
                  action={(
                    <Button color="inherit" size="small" onClick={() => setTreeRefreshKey((key) => key + 1)}>
                      Retry
                    </Button>
                  )}
                >
                  {treeError}
                </Alert>
              ) : (
                <LoadingTransition
                  loading={selectorLoading}
                  fallback={<SectionSkeleton label="Loading files" variant="panel" rows={5} showHeading={false} />}
                >
                  {filteredFolders.length === 0 && filteredFiles.length === 0 ? (
                    <Box sx={{ px: 2, py: 5, textAlign: 'center' }}>
                      {search ? <FileQuestion size={28} /> : <FolderOpen size={28} />}
                      <Typography variant="subtitle2" sx={{ mt: 1 }}>
                        {search ? 'No matching files' : 'This folder is empty'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {search ? 'Try a different file name.' : 'Choose another folder or location.'}
                      </Typography>
                    </Box>
                  ) : (
                    <List disablePadding aria-label={`Files in ${selectedPath}`}>
                      {filteredFolders.map((folder) => (
                        <ListItem key={`folder-${folder}`} disablePadding>
                          <ListItemButton
                            onClick={() => navigateToFolder(childPath(scope, folderPath, folder))}
                            sx={{ minHeight: 48, borderRadius: 1.5 }}
                          >
                            <ListItemIcon sx={{ minWidth: 34 }}>
                              <Folder size={18} />
                            </ListItemIcon>
                            <ListItemText
                              primary={folder}
                              slotProps={{ primary: { noWrap: true, sx: { fontWeight: 600 } } }}
                            />
                            <ChevronRight size={16} aria-hidden="true" />
                          </ListItemButton>
                        </ListItem>
                      ))}
                      {filteredFiles.map((file) => {
                        const selected = file.id === requestedFileId;
                        return (
                          <ListItem key={file.id} disablePadding>
                            <ListItemButton
                              selected={selected}
                              aria-pressed={selected}
                              onClick={() => selectFile(file.id)}
                              sx={{ minHeight: 56, borderRadius: 1.5 }}
                            >
                              <ListItemIcon sx={{ minWidth: 34, color: selected ? 'primary.main' : 'text.secondary' }}>
                                {getFileIcon(file.file_type)}
                              </ListItemIcon>
                              <ListItemText
                                primary={file.name}
                                secondary={formatBytes(file.size)}
                                slotProps={{
                                  primary: { noWrap: true, sx: { fontWeight: 600 } },
                                  secondary: { noWrap: true },
                                }}
                              />
                            </ListItemButton>
                          </ListItem>
                        );
                      })}
                    </List>
                  )}
                </LoadingTransition>
              )}
            </Box>
              </>
            )}
          </Box>
        </Paper>

        <Box sx={{ minWidth: 0 }}>
          {selectedFile ? (
            <FadeInContent key={selectedFile.id}>
              <Paper
                component="section"
                variant="outlined"
                aria-labelledby="selected-file-title"
                sx={{ p: { xs: 2.5, sm: 3 }, mb: 3 }}
              >
                <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
                  <Box
                    sx={{
                      width: 48,
                      height: 48,
                      borderRadius: 2,
                      display: 'grid',
                      placeItems: 'center',
                      bgcolor: 'action.selected',
                      color: 'primary.main',
                      flexShrink: 0,
                    }}
                  >
                    {getFileIcon(selectedFile.file_type)}
                  </Box>
                  <Box sx={{ flex: '1 1 220px', minWidth: 0 }}>
                    <Typography id="selected-file-title" variant="h6" component="h2" noWrap>
                      {selectedFile.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" noWrap sx={{ mt: 0.25 }}>
                      {selectedPath} · {formatBytes(selectedFile.size)}
                    </Typography>
                  </Box>
                  <Button
                    variant="outlined"
                    startIcon={<History size={16} />}
                    onClick={() => setHistoryFor(selectionKey)}
                  >
                    Version history
                  </Button>
                </Box>
              </Paper>

              <Box sx={{ display: 'grid', gap: 3 }}>
                {retentionAllowed ? (
                  <VersionRetentionPanel
                    key={`retention-${scope}-${activeWorkspaceId}-${selectedFile.id}`}
                    loadRetention={loadRetention}
                    updateRetention={updateRetention}
                    refreshKey={panelRefreshKey}
                  />
                ) : (
                  <Alert severity="info">
                    Version retention is managed by workspace owners and admins. You can still review version
                    activity and open file history.
                  </Alert>
                )}
                <VersionActivityPanel
                  key={`activity-${scope}-${activeWorkspaceId}-${selectedFile.id}`}
                  fileName={selectedFile.name}
                  loadOperations={loadOperations}
                  refreshKey={panelRefreshKey}
                />
              </Box>

              {historyOpen && (
                <FileVersionHistoryDialog
                  open
                  fileName={selectedFile.name}
                  loadPage={loadPage}
                  downloadUrl={downloadUrl}
                  restoreVersion={restoreVersion}
                  deleteQuotaCandidate={deleteQuotaCandidate}
                  deleteVersion={deleteVersion}
                  updateVersionComment={updateVersionComment}
                  onRestored={() => {
                    setTreeRefreshKey((key) => key + 1);
                    setPanelRefreshKey((key) => key + 1);
                  }}
                  onClose={() => setHistoryFor(null)}
                />
              )}
            </FadeInContent>
          ) : (
            <Paper
              component="section"
              variant="outlined"
              aria-labelledby="versioning-empty-title"
              sx={{
                minHeight: { xs: 320, md: 440 },
                display: 'grid',
                placeItems: 'center',
                p: 4,
                textAlign: 'center',
              }}
            >
              <Box sx={{ maxWidth: 420 }}>
                <Box
                  sx={{
                    width: 56,
                    height: 56,
                    mx: 'auto',
                    mb: 2,
                    borderRadius: 3,
                    display: 'grid',
                    placeItems: 'center',
                    bgcolor: 'action.selected',
                    color: 'primary.main',
                  }}
                >
                  <History size={26} />
                </Box>
                <Typography id="versioning-empty-title" variant="h6" component="h2">
                  Choose a file
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Select a file from your personal storage or a workspace. Its retention policy and version
                  activity will appear here.
                </Typography>
              </Box>
            </Paper>
          )}
        </Box>
      </Box>
    </div>
  );
}
