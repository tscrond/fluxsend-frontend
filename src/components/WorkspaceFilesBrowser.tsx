import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getWorkspaceFilesTree,
  mkdirWorkspace,
  deleteWorkspaceFile,
  deleteWorkspaceFolder,
  moveWorkspaceFile,
  moveWorkspaceFolder,
  getWorkspaceFileDownloadUrl,
  getWorkspaceFileVersions,
  getWorkspaceFileVersionDownloadUrl,
  deleteWorkspaceFileVersion, updateWorkspaceFileVersionComment, restoreWorkspaceFileVersion,
  type WorkspaceFileEntry,
  type WorkspaceFolderEntry,
  type WorkspaceFilesTree,
} from '@/api';
import WorkspaceFilePreviewDrawer from '@/components/WorkspaceFilePreviewDrawer';
import PageLoadingState from '@/components/PageLoadingState';
import LoadingTransition from '@/components/LoadingTransition';
import RefreshButton from '@/components/RefreshButton';
import SectionSkeleton from '@/components/SectionSkeleton';
import FileVersionHistoryDialog from '@/components/FileVersionHistoryDialog';
import WorkspaceShareModal from '@/components/WorkspaceShareModal';
import { useDelayedLoading } from '@/hooks/useDelayedLoading';
import { useUploadManager } from '@/hooks/useUploadManager';
import { emitDataRefresh, onDataRefresh } from '@/lib/dataRefresh';
import { useToast } from '@/hooks/useToast';
import { formatBytes, getFileIcon } from '@/lib/utils';
import {
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Paper, Typography, TextField, InputAdornment, IconButton, Menu, MenuItem,
  ListItemIcon, ListItemText, Chip, CircularProgress, Box,
  Breadcrumbs, Link, Dialog, DialogTitle, DialogContent, DialogActions, Button,
  Checkbox, Toolbar, Tooltip,
} from '@mui/material';
import {
  Download, Trash2, Search, FileQuestion, MoreVertical,
  Folder, FolderOpen, MoveRight, AlertTriangle, X, Eye,
  Upload, FolderPlus, History,
  Share2, ChevronRight, Check,
} from 'lucide-react';
import type { } from 'react'; // keep React in scope
import AnimatedButtonContent from '@/components/AnimatedButtonContent';
import HoldToConfirmButton from '@/components/HoldToConfirmButton';
import CurrentVersionChip from '@/components/CurrentVersionChip';

interface Props {
  workspaceId: string;
  workspaceName: string;
  role: string;
  canShare: boolean;
}

type PendingDeleteAction =
  | { kind: 'file'; file: WorkspaceFileEntry }
  | { kind: 'folder'; folderPath: string };

function canWrite(role: string) {
  return role === 'owner' || role === 'admin' || role === 'editor';
}

function workspaceVersioningHref(workspaceId: string, fileId: string, folderPath: string): string {
  const params = new URLSearchParams({
    scope: 'workspace',
    workspace: workspaceId,
    file: fileId,
  });
  if (folderPath !== '/') params.set('folder', folderPath);
  return `/versioning?${params.toString()}`;
}

export default function WorkspaceFilesBrowser({ workspaceId, workspaceName, role, canShare }: Props) {
  const [currentPath, setCurrentPath] = useState<string>('/');
  const [treeData, setTreeData] = useState<WorkspaceFilesTree | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Context menu
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [menuFile, setMenuFile] = useState<WorkspaceFileEntry | null>(null);
  const [menuFolder, setMenuFolder] = useState<string | null>(null);

  // Selection
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());

  // Delete
  const [deleting, setDeleting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteAction | null>(null);
  const [batchDeleting, setBatchDeleting] = useState(false);

  // Move
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [moveSource, setMoveSource] = useState<{ path: string; isFolder: boolean; fileId?: string } | null>(null);
  const [moveDestination, setMoveDestination] = useState('');
  const [moveInProgress, setMoveInProgress] = useState(false);
  const [moveCompleted, setMoveCompleted] = useState(false);
  const moveTimerRef = useRef<number | null>(null);

  // Upload
  const uploadRef = useRef<HTMLInputElement>(null);

  // Mkdir
  const [mkdirDialogOpen, setMkdirDialogOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [mkdirLoading, setMkdirLoading] = useState(false);

  // Preview drawer
  const [previewFile, setPreviewFile] = useState<WorkspaceFileEntry | null>(null);
  const [previewDrawerOpen, setPreviewDrawerOpen] = useState(false);
  const [historyFile, setHistoryFile] = useState<WorkspaceFileEntry | null>(null);
  const [shareFile, setShareFile] = useState<WorkspaceFileEntry | null>(null);

  const { toast } = useToast();
  const { enqueueUploads, openDrawer } = useUploadManager();
  const writeAllowed = canWrite(role);

  const fetchTree = useCallback(async (path: string) => {
    setLoading(true);
    try {
      const data = await getWorkspaceFilesTree(workspaceId, path);
      setTreeData(data);
    } catch {
      toast('error', 'Failed to load workspace files');
    } finally {
      setLoading(false);
    }
  }, [workspaceId, toast]);

  useEffect(() => {
    fetchTree(currentPath);
    setSelectedFiles(new Set());
  }, [fetchTree, currentPath]);

  useEffect(() => {
    return onDataRefresh((detail) => {
      if (!detail.workspaceFiles || detail.workspaceId !== workspaceId) return;
      fetchTree(currentPath);
    });
  }, [workspaceId, fetchTree, currentPath]);

  useEffect(() => () => {
    if (moveTimerRef.current !== null) window.clearTimeout(moveTimerRef.current);
  }, []);

  const navigateTo = (path: string) => {
    setCurrentPath(path);
    setSearch('');
  };

  // Build breadcrumb segments from path like "/docs/sub"
  const pathSegments = currentPath === '/' ? [] : currentPath.replace(/^\//, '').split('/');

  const toggleFileSelection = (id: string) => {
    setSelectedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (ids: string[]) => {
    setSelectedFiles((prev) => (prev.size === ids.length ? new Set() : new Set(ids)));
  };

  const handleDownload = (file: WorkspaceFileEntry) => {
    window.open(getWorkspaceFileDownloadUrl(workspaceId, file.id, 'download'), '_blank');
  };

  // ── Delete ──────────────────────────────────────────────────────────────────

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === 'file') {
        await deleteWorkspaceFile(workspaceId, pendingDelete.file.id);
        toast('success', `"${pendingDelete.file.name}" deleted`);
        setSelectedFiles((prev) => {
          const next = new Set(prev);
          next.delete(pendingDelete.file.id);
          return next;
        });
      } else {
        await deleteWorkspaceFolder(workspaceId, pendingDelete.folderPath);
        const name = pendingDelete.folderPath.split('/').pop() || pendingDelete.folderPath;
        toast('success', `Folder "${name}" deleted`);
      }
      setPendingDelete(null);
      fetchTree(currentPath);
    } catch {
      toast('error', 'Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  const confirmBatchDelete = async () => {
    if (batchDeleting || selectedFiles.size === 0) return;
    setBatchDeleting(true);
    try {
      const ids = Array.from(selectedFiles);
      let succeeded = 0;
      let failed = 0;
      for (const id of ids) {
        try {
          await deleteWorkspaceFile(workspaceId, id);
          succeeded += 1;
        } catch {
          failed += 1;
        }
      }
      if (succeeded > 0) {
        toast('success', `${succeeded} file${succeeded !== 1 ? 's' : ''} deleted`);
      }
      if (failed > 0) {
        toast('error', `${failed} file${failed !== 1 ? 's' : ''} could not be deleted`);
      }
      setSelectedFiles(new Set());
      fetchTree(currentPath);
    } finally {
      setBatchDeleting(false);
    }
  };

  // ── Move ────────────────────────────────────────────────────────────────────

  const openMoveDialog = (source: { path: string; isFolder: boolean; fileId?: string }) => {
    setMoveSource(source);
    setMoveDestination(source.path);
    setMoveCompleted(false);
    setMoveDialogOpen(true);
    setMenuAnchor(null);
    setMenuFile(null);
    setMenuFolder(null);
  };

  const handleMove = async () => {
    if (moveInProgress || moveCompleted) return;
    if (!moveSource || !moveDestination || moveDestination === moveSource.path) {
      setMoveDialogOpen(false);
      return;
    }
    setMoveInProgress(true);
    setMoveCompleted(false);
    try {
      if (moveSource.isFolder) {
        await moveWorkspaceFolder(workspaceId, moveSource.path, moveDestination);
        toast('success', `Folder moved to "${moveDestination}"`);
      } else if (moveSource.fileId) {
        await moveWorkspaceFile(workspaceId, moveSource.fileId, moveDestination);
        toast('success', `File moved to "${moveDestination}"`);
      }
      setMoveCompleted(true);
      fetchTree(currentPath);
      moveTimerRef.current = window.setTimeout(() => {
        setMoveDialogOpen(false);
        setMoveCompleted(false);
      }, 650);
    } catch {
      toast('error', 'Move failed');
    } finally {
      setMoveInProgress(false);
    }
  };

  // ── Upload ──────────────────────────────────────────────────────────────────

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    enqueueUploads({
      files,
      source: 'workspace-browser',
      target: {
        kind: 'workspace',
        workspaceId,
        workspaceName,
        folder: currentPath === '/' ? undefined : currentPath,
      },
    });
    openDrawer();
    if (uploadRef.current) uploadRef.current.value = '';
  };

  // ── Mkdir ───────────────────────────────────────────────────────────────────

  const handleMkdir = async () => {
    if (!newFolderName.trim()) return;
    setMkdirLoading(true);
    try {
      await mkdirWorkspace(workspaceId, newFolderName.trim(), currentPath);
      toast('success', `Folder "${newFolderName.trim()}" created`);
      setMkdirDialogOpen(false);
      setNewFolderName('');
      fetchTree(currentPath);
    } catch (err) {
      toast('error', err instanceof Error && err.message ? err.message : 'Failed to create folder');
    } finally {
      setMkdirLoading(false);
    }
  };

  const openPreview = (file: WorkspaceFileEntry) => {
    setPreviewFile(file);
    setPreviewDrawerOpen(true);
  };

  const folders: WorkspaceFolderEntry[] = treeData?.folders ?? [];
  const files = treeData?.files ?? [];
  const lowerSearch = search.toLowerCase();
  const filteredFolders = folders.filter((f) => f.name.toLowerCase().includes(lowerSearch));
  const filteredFiles = files.filter((f) => f.name.toLowerCase().includes(lowerSearch));
  const totalItems = folders.length + files.length;
  const deleteDialogBusy = deleting;

  const deleteDialogData = (() => {
    if (!pendingDelete) return null;
    if (pendingDelete.kind === 'file') {
      return {
        title: `Delete ${pendingDelete.file.name}?`,
        body: 'This file will be permanently removed from the workspace.',
        highlight: pendingDelete.file.name,
      };
    }
    const name = pendingDelete.folderPath.split('/').pop() || pendingDelete.folderPath;
    return {
      title: `Delete folder ${name}?`,
      body: 'All files inside this folder will be permanently removed.',
      highlight: pendingDelete.folderPath,
    };
  })();

  const showRefreshSkeleton = useDelayedLoading(loading && Boolean(treeData));

  return (
    <LoadingTransition
      loading={loading && !treeData}
      fallback={<PageLoadingState label="Loading workspace files" />}
    >
      <div>
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            width: { xs: '100%', sm: 'auto' },
            flexWrap: 'wrap',
          }}
        >
          <RefreshButton label="Refresh folder" onClick={() => void fetchTree(currentPath)} busy={loading} />
          {writeAllowed && (
            <>
              <input
                ref={uploadRef}
                type="file"
                multiple
                style={{ display: 'none' }}
                onChange={handleUpload}
              />
              <Button
                variant="contained"
                size="small"
                startIcon={<Upload size={15} />}
                onClick={() => uploadRef.current?.click()}
                sx={{ flex: { xs: 1, sm: 'initial' }, minWidth: 0, px: { xs: 1.25, sm: 1.5 } }}
              >
                Upload
              </Button>
              <Button
                variant="outlined"
                size="small"
                startIcon={<FolderPlus size={15} />}
                onClick={() => { setNewFolderName(''); setMkdirDialogOpen(true); }}
                sx={{ flex: { xs: 1, sm: 'initial' }, minWidth: 0, px: { xs: 1.25, sm: 1.5 } }}
              >
                New Folder
              </Button>
            </>
          )}
        </Box>

        {totalItems > 0 && (
          <TextField
            size="small"
            placeholder="Search in this folder…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ width: { xs: '100%', sm: 300 }, maxWidth: { sm: 300 }, flexShrink: 0 }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Search size={16} />
                  </InputAdornment>
                ),
              },
            }}
          />
        )}
      </div>

      {/* Breadcrumbs */}
      <Breadcrumbs sx={{ mb: 2 }}>
        <Link
          component="button"
          underline="hover"
          color={currentPath === '/' ? 'text.primary' : 'inherit'}
          onClick={() => navigateTo('/')}
          sx={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 0.5 }}
        >
          <FolderOpen size={14} /> Root
        </Link>
        {pathSegments.map((seg, i) => {
          const segPath = '/' + pathSegments.slice(0, i + 1).join('/');
          const isLast = i === pathSegments.length - 1;
          return isLast ? (
            <Typography key={segPath} color="text.primary" fontSize="0.875rem">{seg}</Typography>
          ) : (
            <Link
              key={segPath}
              component="button"
              underline="hover"
              onClick={() => navigateTo(segPath)}
              sx={{ cursor: 'pointer', fontSize: '0.875rem' }}
            >
              {seg}
            </Link>
          );
        })}
      </Breadcrumbs>

      {showRefreshSkeleton ? (
        <SectionSkeleton label="Refreshing workspace files" variant="table" rows={4} />
      ) : totalItems === 0 ? (
        <Paper variant="outlined" className="flex flex-col items-center py-16 text-center">
          <FileQuestion size={48} className="text-slate-400 mb-4" />
          <Typography variant="subtitle1" fontWeight={600}>No files yet</Typography>
          {writeAllowed && (
            <Typography variant="body2" color="text.secondary">Upload files or create a folder to get started</Typography>
          )}
        </Paper>
      ) : filteredFolders.length === 0 && filteredFiles.length === 0 ? (
        <Paper variant="outlined" className="flex flex-col items-center py-16 text-center">
          <Search size={48} className="text-slate-400 mb-4" />
          <Typography variant="subtitle1" fontWeight={600}>No matches</Typography>
          <Typography variant="body2" color="text.secondary">No items match "{search}"</Typography>
        </Paper>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">
                  <Checkbox
                    size="small"
                    inputProps={{ 'aria-label': 'Select all files in this folder' }}
                    indeterminate={selectedFiles.size > 0 && selectedFiles.size < filteredFiles.length}
                    checked={filteredFiles.length > 0 && selectedFiles.size === filteredFiles.length}
                    onChange={() => toggleSelectAll(filteredFiles.map((f) => f.id))}
                    disabled={filteredFiles.length === 0}
                  />
                </TableCell>
                <TableCell>Name</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Size</TableCell>
                <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>Uploaded by</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Uploaded</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {/* Folders */}
              {filteredFolders.map((folder) => {
                const folderPath = currentPath === '/' ? `/${folder.name}` : `${currentPath}/${folder.name}`;
                return (
                  <TableRow
                    key={`folder:${folder.name}`}
                    hover
                    onClick={() => navigateTo(folderPath)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell padding="checkbox" />
                    <TableCell>
                      <Button
                        variant="text"
                        aria-label={`Open folder ${folder.name}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          navigateTo(folderPath);
                        }}
                        sx={{
                          width: '100%',
                          minHeight: 44,
                          px: 1,
                          justifyContent: 'flex-start',
                          color: 'text.primary',
                          fontWeight: 600,
                          transform: 'none',
                          '&:hover': { transform: 'none', bgcolor: 'action.hover' },
                          '& .folder-entry-chevron': {
                            ml: 'auto',
                            flexShrink: 0,
                            opacity: 0.55,
                            transition: 'transform var(--motion-fast) var(--motion-ease), opacity var(--motion-fast) var(--motion-ease)',
                          },
                          '&:hover .folder-entry-chevron, &:focus-visible .folder-entry-chevron': {
                            opacity: 1,
                            transform: 'translateX(3px)',
                          },
                        }}
                      >
                        <Box component="span" sx={{ display: 'inline-flex', color: 'secondary.main', mr: 1 }}>
                          <Folder size={18} aria-hidden="true" />
                        </Box>
                        <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {folder.name}
                        </Box>
                        <ChevronRight size={18} className="folder-entry-chevron" aria-hidden="true" />
                      </Button>
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' }, color: 'text.secondary' }}>
                      {folder.size != null ? formatBytes(folder.size) : '—'}
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' }, color: 'text.secondary' }}>
                      {folder.created_by_email || '—'}
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' }, color: 'text.secondary' }}>
                      {folder.created_at ? new Date(folder.created_at).toLocaleDateString() : '—'}
                    </TableCell>
                    <TableCell align="right">
                      {writeAllowed && (
                        <IconButton
                          size="small"
                          aria-label={`Actions for folder ${folder.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuAnchor(e.currentTarget);
                            setMenuFolder(folderPath);
                            setMenuFile(null);
                          }}
                        >
                          <MoreVertical size={16} />
                        </IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}

              {/* Files */}
              {filteredFiles.map((file) => (
                <TableRow
                  key={file.id}
                  hover
                  selected={selectedFiles.has(file.id)}
                >
                  <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      size="small"
                      inputProps={{ 'aria-label': `Select ${file.name}` }}
                      checked={selectedFiles.has(file.id)}
                      onChange={() => toggleFileSelection(file.id)}
                    />
                  </TableCell>
                  <TableCell sx={{ maxWidth: { xs: '45vw', sm: 'none' } }}>
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      {getFileIcon(file.file_type)}
                      <span className="font-medium text-sm" style={{ wordBreak: 'break-word' }}>{file.name}</span>
                      <CurrentVersionChip versionNumber={file.current_version_number} />
                      <Chip
                        label={file.file_type?.split('/')[1]?.toUpperCase() ?? file.file_type ?? 'FILE'}
                        size="small"
                        color="primary"
                        variant="outlined"
                        className="shrink-0"
                        sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
                      />
                    </div>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' }, color: 'text.secondary', fontSize: '0.8125rem' }}>
                    {formatBytes(file.size)}
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' }, color: 'text.secondary', fontSize: '0.8125rem' }}>
                    {file.uploaded_by_email || file.uploaded_by || '—'}
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' }, color: 'text.secondary', fontSize: '0.8125rem' }}>
                    {file.created_at ? new Date(file.created_at).toLocaleDateString() : '—'}
                  </TableCell>
                  <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-0.5">
                      <Tooltip title="Preview">
                        <IconButton size="small" aria-label={`Preview ${file.name}`} onClick={() => openPreview(file)} sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>
                          <Eye size={16} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Download">
                        <IconButton size="small" aria-label={`Download ${file.name}`} onClick={() => handleDownload(file)} sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>
                          <Download size={16} />
                        </IconButton>
                      </Tooltip>
                      <IconButton
                        size="small"
                        onClick={(e) => { setMenuAnchor(e.currentTarget); setMenuFile(file); setMenuFolder(null); }}
                        aria-label={`Actions for ${file.name}`}
                      >
                        <MoreVertical size={16} />
                      </IconButton>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Context menu — file */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor) && menuFile !== null}
        onClose={() => { setMenuAnchor(null); setMenuFile(null); }}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
      >
        <MenuItem onClick={() => { setMenuAnchor(null); if (menuFile) openPreview(menuFile); setMenuFile(null); }}>
          <ListItemIcon><Eye size={16} /></ListItemIcon>
          <ListItemText>Preview</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { setMenuAnchor(null); if (menuFile) handleDownload(menuFile); setMenuFile(null); }}>
          <ListItemIcon><Download size={16} /></ListItemIcon>
          <ListItemText>Download</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { setMenuAnchor(null); if (menuFile) setHistoryFile(menuFile); setMenuFile(null); }}>
          <ListItemIcon><History size={16} /></ListItemIcon>
          <ListItemText>Version history</ListItemText>
        </MenuItem>
        {canShare && (
          <MenuItem
            onClick={() => {
              setMenuAnchor(null);
              if (menuFile) setShareFile(menuFile);
              setMenuFile(null);
            }}
          >
            <ListItemIcon><Share2 size={16} /></ListItemIcon>
            <ListItemText>Share</ListItemText>
          </MenuItem>
        )}
        {writeAllowed && (
          <MenuItem onClick={() => { if (menuFile) openMoveDialog({ path: currentPath, isFolder: false, fileId: menuFile.id }); }}>
            <ListItemIcon><MoveRight size={16} /></ListItemIcon>
            <ListItemText>Move to Folder</ListItemText>
          </MenuItem>
        )}
        {writeAllowed && (
          <MenuItem
            onClick={() => { setMenuAnchor(null); if (menuFile) setPendingDelete({ kind: 'file', file: menuFile }); setMenuFile(null); }}
            sx={{ color: 'error.main' }}
          >
            <ListItemIcon sx={{ color: 'error.main' }}><Trash2 size={16} /></ListItemIcon>
            <ListItemText>Delete</ListItemText>
          </MenuItem>
        )}
      </Menu>

      {/* Context menu — folder */}
      {writeAllowed && (
        <Menu
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor) && menuFolder !== null}
          onClose={() => { setMenuAnchor(null); setMenuFolder(null); }}
          transformOrigin={{ horizontal: 'right', vertical: 'top' }}
          anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
        >
          <MenuItem onClick={() => { if (menuFolder) openMoveDialog({ path: menuFolder, isFolder: true }); }}>
            <ListItemIcon><MoveRight size={16} /></ListItemIcon>
            <ListItemText>Move / Rename</ListItemText>
          </MenuItem>
          <MenuItem
            onClick={() => { setMenuAnchor(null); if (menuFolder) setPendingDelete({ kind: 'folder', folderPath: menuFolder }); setMenuFolder(null); }}
            sx={{ color: 'error.main' }}
          >
            <ListItemIcon sx={{ color: 'error.main' }}><Trash2 size={16} /></ListItemIcon>
            <ListItemText>Delete Folder</ListItemText>
          </MenuItem>
        </Menu>
      )}

      {/* Move dialog */}
      <Dialog
        open={moveDialogOpen}
        onClose={() => !moveInProgress && !moveCompleted && setMoveDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Move {moveSource?.isFolder ? 'Folder' : 'File'}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Enter the destination path (e.g. <code>/docs/reports</code>)
          </Typography>
          <TextField
            label="Destination path"
            value={moveDestination}
            onChange={(e) => setMoveDestination(e.target.value)}
            fullWidth
            autoFocus
            size="small"
            disabled={moveInProgress || moveCompleted}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMoveDialogOpen(false)} disabled={moveInProgress || moveCompleted}>Cancel</Button>
          <Button
            variant="contained"
            className={moveCompleted ? 'confirmation-pulse' : undefined}
            onClick={handleMove}
            disabled={moveInProgress || moveCompleted || !moveDestination || moveDestination === moveSource?.path}
          >
            <AnimatedButtonContent
              state={moveInProgress ? 'loading' : moveCompleted ? 'completed' : 'idle'}
              minWidth={104}
              icon={moveInProgress
                ? <CircularProgress size={14} color="inherit" />
                : moveCompleted
                  ? <Check size={14} />
                  : <MoveRight size={14} />}
              label={moveInProgress ? 'Moving…' : moveCompleted ? 'Completed' : 'Move'}
            />
          </Button>
        </DialogActions>
      </Dialog>

      {/* New folder dialog */}
      <Dialog open={mkdirDialogOpen} onClose={() => !mkdirLoading && setMkdirDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>New Folder</DialogTitle>
        <DialogContent>
          <TextField
            label="Folder name"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && newFolderName.trim() && !mkdirLoading) handleMkdir(); }}
            fullWidth
            autoFocus
            size="small"
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMkdirDialogOpen(false)} disabled={mkdirLoading}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleMkdir}
            disabled={mkdirLoading || !newFolderName.trim()}
            startIcon={mkdirLoading ? <CircularProgress size={14} color="inherit" /> : <FolderPlus size={14} />}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog open={Boolean(pendingDelete)} onClose={() => !deleteDialogBusy && setPendingDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ pb: 1.25 }}>
          <Box className="flex items-center gap-3">
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'rgba(239, 68, 68, 0.16)',
                color: 'error.main',
              }}
            >
              <AlertTriangle size={18} />
            </Box>
            <Box>
              <Typography variant="h6" fontWeight={700} lineHeight={1.2}>
                {deleteDialogData?.title}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                This action cannot be undone.
              </Typography>
            </Box>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ pt: '6px !important' }}>
          <Paper
            variant="outlined"
            sx={{ p: 1.5, borderColor: 'rgba(239,68,68,0.4)', bgcolor: 'rgba(239,68,68,0.04)' }}
          >
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              {deleteDialogData?.body}
            </Typography>
            <Typography variant="body2" fontWeight={600} sx={{ wordBreak: 'break-word' }}>
              {deleteDialogData?.highlight}
            </Typography>
          </Paper>
          <Typography id="delete-workspace-files-hold-help" variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
            Press and hold the delete button until the fill completes.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.25 }}>
          <Button onClick={() => setPendingDelete(null)} disabled={deleteDialogBusy}>Cancel</Button>
          <HoldToConfirmButton
            label="Hold to delete"
            holdingLabel="Keep holding…"
            confirmingLabel="Deleting…"
            busy={deleteDialogBusy}
            describedBy="delete-workspace-files-hold-help"
            idleIcon={<Trash2 size={14} />}
            onConfirm={() => void confirmDelete()}
          />
        </DialogActions>
      </Dialog>

      {/* File preview drawer */}
      <WorkspaceFilePreviewDrawer
        open={previewDrawerOpen}
        file={previewFile}
        workspaceId={workspaceId}
        onClose={() => { setPreviewDrawerOpen(false); setPreviewFile(null); }}
      />
      {historyFile && (
        <FileVersionHistoryDialog
          open
          fileName={historyFile.name}
          loadPage={(cursor) => getWorkspaceFileVersions(workspaceId, historyFile.id, cursor)}
          manageVersioningHref={workspaceVersioningHref(workspaceId, historyFile.id, currentPath)}
          downloadUrl={(versionId, mode) => getWorkspaceFileVersionDownloadUrl(workspaceId, historyFile.id, versionId, mode)}
          restoreVersion={writeAllowed
            ? (version, expectedCurrentVersionId) => (
                restoreWorkspaceFileVersion(workspaceId, historyFile.id, version.id, expectedCurrentVersionId)
                  .then(() => undefined)
              )
            : undefined}
          deleteQuotaCandidate={writeAllowed
            ? (candidate) => deleteWorkspaceFileVersion(
                workspaceId,
                candidate.file_id,
                candidate.version_id,
              ).then(() => {
                emitDataRefresh({
                  analytics: true,
                  workspaceId,
                  workspaceFiles: true,
                  workspaceQuota: true,
                });
              })
            : undefined}
          deleteVersion={writeAllowed
            ? (version) => deleteWorkspaceFileVersion(
                workspaceId,
                historyFile.id,
                version.id,
              ).then(() => {
                emitDataRefresh({
                  analytics: true,
                  workspaceId,
                  workspaceFiles: true,
                  workspaceQuota: true,
                });
              })
            : undefined}
          updateVersionComment={writeAllowed
            ? (version, comment, expectedCurrentVersionId) => (
                updateWorkspaceFileVersionComment(
                  workspaceId,
                  historyFile.id,
                  version.id,
                  comment,
                  expectedCurrentVersionId,
                ).then(() => {
                  emitDataRefresh({
                    analytics: true,
                    workspaceId,
                    workspaceFiles: true,
                    workspaceQuota: true,
                  });
                })
              )
            : undefined}
          onRestored={() => void fetchTree(currentPath)}
          onClose={() => setHistoryFile(null)}
        />
      )}
      {shareFile && canShare && (
        <WorkspaceShareModal
          workspaceId={workspaceId}
          file={shareFile}
          onClose={() => setShareFile(null)}
        />
      )}

      {/* Batch selection floating toolbar */}
      {selectedFiles.size > 0 && writeAllowed && (
        <Toolbar
          sx={{
            position: 'fixed',
            bottom: { xs: 16, sm: 24 },
            left: '50%',
            transform: 'translateX(-50%)',
            bgcolor: 'background.paper',
            boxShadow: 4,
            borderRadius: 2,
            gap: { xs: 0.75, sm: 2 },
            px: { xs: 1.5, sm: 3 },
            minHeight: { xs: 44, sm: 56 },
            zIndex: 1200,
            border: 1,
            borderColor: 'divider',
            width: { xs: 'auto', sm: 'auto' },
          }}
        >
          <Typography variant="body2" fontWeight={600} sx={{ whiteSpace: 'nowrap' }}>
            {selectedFiles.size} selected
          </Typography>
          <HoldToConfirmButton
            size="small"
            idleIcon={<Trash2 size={14} />}
            label="Hold to delete"
            holdingLabel="Keep holding…"
            confirmingLabel="Deleting…"
            busy={batchDeleting}
            ariaLabel={`Hold to delete ${selectedFiles.size} selected file${selectedFiles.size === 1 ? '' : 's'}`}
            onConfirm={() => void confirmBatchDelete()}
          />
          <IconButton
            size="small"
            color="error"
            aria-label="Clear selected files"
            onClick={() => setSelectedFiles(new Set())}
            sx={{ display: { xs: 'inline-flex', sm: 'none' } }}
            title="Clear selection"
          >
            <X size={16} />
          </IconButton>
        </Toolbar>
      )}
      </div>
    </LoadingTransition>
  );
}
