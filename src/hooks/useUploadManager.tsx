import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ApiError,
  UploadCancelledError,
  deletePersonalFileVersion,
  deleteWorkspaceFileVersion,
  uploadFile,
  uploadWorkspaceFile,
  type StorageQuotaErrorDetails,
  type UploadFileOptions,
} from '@/api';
import { useToast } from '@/hooks/useToast';
import { emitDataRefresh } from '@/lib/dataRefresh';

const MAX_CONCURRENT_UPLOADS = 3;

export type UploadSource = 'upload-page' | 'global-drag' | 'workspace-browser';
export type UploadStatus = 'queued' | 'uploading' | 'success' | 'error' | 'cancelled';

export interface PersonalUploadTarget {
  kind: 'personal';
  folder?: string;
}

export interface WorkspaceUploadTarget {
  kind: 'workspace';
  workspaceId: string;
  workspaceName: string;
  folder?: string;
}

export type UploadTarget = PersonalUploadTarget | WorkspaceUploadTarget;

export interface UploadItem {
  id: number;
  file: File;
  fileName: string;
  size: number;
  source: UploadSource;
  target: UploadTarget;
  status: UploadStatus;
  progress: number;
  error?: string;
  quotaRecovery?: StorageQuotaErrorDetails;
  createdAt: number;
  updatedAt: number;
}

interface EnqueueUploadsParams {
  files: File[];
  source: UploadSource;
  target: UploadTarget;
}

interface UploadManagerContextValue {
  uploads: UploadItem[];
  activeCount: number;
  pendingCount: number;
  failedCount: number;
  completedCount: number;
  drawerOpen: boolean;
  enqueueUploads: (params: EnqueueUploadsParams) => UploadItem[];
  cancelUpload: (id: number) => void;
  cancelAllUploads: () => void;
  retryUpload: (id: number) => void;
  retryFailedUploads: () => void;
  deleteOldestVersionAndRetry: (id: number) => Promise<boolean>;
  removeUpload: (id: number) => void;
  clearCompleted: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
}

const UploadManagerContext = createContext<UploadManagerContextValue | null>(null);

let nextUploadId = 0;

function normalizeUploadError(error: unknown): string {
  if (error instanceof Error && error.message.trim() !== '') return error.message;
  return 'Upload failed';
}

function parseStorageQuotaError(error: unknown): StorageQuotaErrorDetails | null {
  if (!(error instanceof ApiError) || error.status !== 429) return null;
  try {
    const body = JSON.parse(error.body) as {
      msg?: string;
      response?: StorageQuotaErrorDetails;
    };
    if (body.msg !== 'storage_quota_exceeded' || !body.response) return null;
    return body.response;
  } catch {
    return null;
  }
}

export function UploadManagerProvider({ children }: { children: ReactNode }) {
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const uploadsRef = useRef<UploadItem[]>([]);
  const controllersRef = useRef(new Map<number, AbortController>());
  const activeTaskIdsRef = useRef(new Set<number>());
  const { toast } = useToast();

  useEffect(() => {
    uploadsRef.current = uploads;
  }, [uploads]);

  useEffect(() => () => {
    controllersRef.current.forEach((controller) => controller.abort());
    controllersRef.current.clear();
    activeTaskIdsRef.current.clear();
  }, []);

  useEffect(() => {
    const hasActiveUploads = uploads.some((item) => item.status === 'queued' || item.status === 'uploading');
    if (!hasActiveUploads) return undefined;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [uploads]);

  const updateUpload = useCallback((id: number, updater: (item: UploadItem) => Partial<UploadItem>) => {
    setUploads((prev) => prev.map((item) => {
      if (item.id !== id) return item;
      return {
        ...item,
        ...updater(item),
        updatedAt: Date.now(),
      };
    }));
  }, []);

  const emitSuccessRefresh = useCallback((target: UploadTarget) => {
    if (target.kind === 'personal') {
      emitDataRefresh({ personalFiles: true, analytics: true });
      return;
    }

    emitDataRefresh({
      analytics: true,
      workspaceId: target.workspaceId,
      workspaceFiles: true,
      workspaceQuota: true,
    });
  }, []);

  const startUpload = useCallback(async (id: number) => {
    const current = uploadsRef.current.find((item) => item.id === id);
    if (!current || current.status !== 'queued' || activeTaskIdsRef.current.has(id)) return;

    activeTaskIdsRef.current.add(id);

    const controller = new AbortController();
    controllersRef.current.set(id, controller);
    updateUpload(id, () => ({ status: 'uploading', progress: 0, error: undefined }));

    const options: UploadFileOptions = {
      signal: controller.signal,
      onProgress: (progress) => {
        updateUpload(id, () => ({ progress: Math.round(progress.fraction * 100) }));
      },
    };

    try {
      if (current.target.kind === 'personal') {
        await uploadFile(current.file, current.target.folder, options);
      } else {
        await uploadWorkspaceFile(current.target.workspaceId, current.file, current.target.folder, options);
      }

      updateUpload(id, () => ({ status: 'success', progress: 100, error: undefined, quotaRecovery: undefined }));
      emitSuccessRefresh(current.target);
    } catch (error) {
      if (error instanceof UploadCancelledError) {
        updateUpload(id, (item) => ({
          status: item.status === 'success' ? 'success' : 'cancelled',
          error: undefined,
        }));
      } else {
        const quotaRecovery = parseStorageQuotaError(error);
        updateUpload(id, () => ({
          status: 'error',
          error: quotaRecovery
            ? 'Storage limit reached. Review the oldest version before retrying.'
            : normalizeUploadError(error),
          quotaRecovery: quotaRecovery ?? undefined,
        }));
      }
    } finally {
      controllersRef.current.delete(id);
      activeTaskIdsRef.current.delete(id);
    }
  }, [emitSuccessRefresh, updateUpload]);

  useEffect(() => {
    const runningCount = uploads.filter((item) => item.status === 'uploading').length;
    if (runningCount >= MAX_CONCURRENT_UPLOADS) return;

    const nextQueued = uploads
      .filter((item) => item.status === 'queued')
      .slice(0, MAX_CONCURRENT_UPLOADS - runningCount);

    nextQueued.forEach((item) => {
      void startUpload(item.id);
    });
  }, [startUpload, uploads]);

  const enqueueUploads = useCallback(({ files, source, target }: EnqueueUploadsParams): UploadItem[] => {
    const now = Date.now();
    const created = files.map((file) => ({
      id: ++nextUploadId,
      file,
      fileName: file.name,
      size: file.size,
      source,
      target,
      status: 'queued' as const,
      progress: 0,
      createdAt: now,
      updatedAt: now,
    }));

    if (created.length > 0) {
      setUploads((prev) => [...created, ...prev]);
      toast('info', `Queued ${created.length} upload${created.length !== 1 ? 's' : ''}`);
    }

    return created;
  }, [toast]);

  const cancelUpload = useCallback((id: number) => {
    const item = uploadsRef.current.find((entry) => entry.id === id);
    if (!item) return;
    if (item.status === 'success') return;

    if (item.status === 'uploading') {
      updateUpload(id, () => ({ status: 'cancelled', error: undefined }));
      controllersRef.current.get(id)?.abort();
      return;
    }

    if (item.status === 'queued' || item.status === 'error') {
      updateUpload(id, () => ({ status: 'cancelled', error: undefined }));
    }
  }, [updateUpload]);

  const cancelAllUploads = useCallback(() => {
    const idsToAbort: number[] = [];
    setUploads((prev) => prev.map((item) => {
      if (item.status === 'uploading') {
        idsToAbort.push(item.id);
        return { ...item, status: 'cancelled', error: undefined, updatedAt: Date.now() };
      }
      if (item.status === 'queued') {
        return { ...item, status: 'cancelled', error: undefined, updatedAt: Date.now() };
      }
      return item;
    }));

    idsToAbort.forEach((id) => {
      controllersRef.current.get(id)?.abort();
    });
  }, []);

  const retryUpload = useCallback((id: number) => {
    updateUpload(id, (item) => {
      if (item.status !== 'error' && item.status !== 'cancelled') {
        return {};
      }
      return {
        status: 'queued',
        progress: 0,
        error: undefined,
        quotaRecovery: undefined,
      };
    });
  }, [updateUpload]);

  const retryFailedUploads = useCallback(() => {
    setUploads((prev) => prev.map((item) => {
      if (item.status !== 'error' && item.status !== 'cancelled') return item;
      return {
        ...item,
        status: 'queued',
        progress: 0,
        error: undefined,
        quotaRecovery: undefined,
        updatedAt: Date.now(),
      };
    }));
  }, []);

  const deleteOldestVersionAndRetry = useCallback(async (id: number) => {
    const item = uploadsRef.current.find((entry) => entry.id === id);
    const candidate = item?.quotaRecovery?.candidate;
    if (!item || !candidate) return false;

    try {
      if (item.target.kind === 'personal') {
        const fileId = Number(candidate.file_id);
        if (!Number.isSafeInteger(fileId) || fileId <= 0) {
          throw new Error('Invalid candidate file ID');
        }
        await deletePersonalFileVersion(fileId, candidate.version_id);
        emitDataRefresh({ personalFiles: true, analytics: true });
      } else {
        await deleteWorkspaceFileVersion(item.target.workspaceId, candidate.file_id, candidate.version_id);
        emitDataRefresh({
          analytics: true,
          workspaceId: item.target.workspaceId,
          workspaceFiles: true,
          workspaceQuota: true,
        });
      }
      updateUpload(id, () => ({
        status: 'queued',
        progress: 0,
        error: undefined,
        quotaRecovery: undefined,
      }));
      toast('info', `Deleted v${candidate.version_number}; retrying ${item.fileName}`);
      return true;
    } catch (error) {
      updateUpload(id, () => ({
        status: 'error',
        error: normalizeUploadError(error),
      }));
      toast('error', 'The old version could not be deleted');
      return false;
    }
  }, [toast, updateUpload]);

  const removeUpload = useCallback((id: number) => {
    const item = uploadsRef.current.find((entry) => entry.id === id);
    if (!item || item.status === 'uploading') return;
    setUploads((prev) => prev.filter((entry) => entry.id !== id));
  }, []);

  const clearCompleted = useCallback(() => {
    setUploads((prev) => prev.filter((item) => item.status !== 'success'));
  }, []);

  const value = useMemo<UploadManagerContextValue>(() => {
    const activeCount = uploads.filter((item) => item.status === 'queued' || item.status === 'uploading').length;
    const failedCount = uploads.filter((item) => item.status === 'error' || item.status === 'cancelled').length;
    const completedCount = uploads.filter((item) => item.status === 'success').length;
    const pendingCount = activeCount + failedCount;

    return {
      uploads,
      activeCount,
      pendingCount,
      failedCount,
      completedCount,
      drawerOpen,
      enqueueUploads,
      cancelUpload,
      cancelAllUploads,
      retryUpload,
      retryFailedUploads,
      deleteOldestVersionAndRetry,
      removeUpload,
      clearCompleted,
      openDrawer: () => setDrawerOpen(true),
      closeDrawer: () => setDrawerOpen(false),
    };
  }, [uploads, drawerOpen, enqueueUploads, cancelUpload, cancelAllUploads, retryUpload, retryFailedUploads, deleteOldestVersionAndRetry, removeUpload, clearCompleted]);

  return (
    <UploadManagerContext value={value}>
      {children}
    </UploadManagerContext>
  );
}

export function useUploadManager(): UploadManagerContextValue {
  const context = useContext(UploadManagerContext);
  if (!context) {
    throw new Error('useUploadManager must be used within UploadManagerProvider');
  }
  return context;
}
