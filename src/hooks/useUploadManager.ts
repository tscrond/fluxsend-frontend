import { createContext, useContext } from 'react';
import type { StorageQuotaErrorDetails } from '@/api';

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

export const UploadManagerContext = createContext<UploadManagerContextValue | null>(null);

export function useUploadManager(): UploadManagerContextValue {
  const context = useContext(UploadManagerContext);
  if (!context) {
    throw new Error('useUploadManager must be used within UploadManagerProvider');
  }
  return context;
}
