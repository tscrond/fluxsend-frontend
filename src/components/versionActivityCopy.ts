import type { VersionOperation } from '@/api';

export interface VersionActivityCopy {
  title: string;
  subtitle: string;
  loading: string;
  empty: string;
  error: string;
  retry: string;
  loadMore: string;
  loadingMore: string;
  actorKinds: Record<string, string>;
  actions: Record<string, string>;
  outcomes: Record<string, string>;
  reasons: Record<string, string>;
  sourceVersion: string;
  resultVersion: string;
  versionRange: string;
}

export const VERSION_ACTIVITY_COPY: VersionActivityCopy = {
  title: 'Activity',
  subtitle: 'Immutable record of version changes and attempts.',
  loading: 'Loading activity…',
  empty: 'No recorded activity yet.',
  error: 'Failed to load version activity.',
  retry: 'Retry activity',
  loadMore: 'Load older activity',
  loadingMore: 'Loading…',
  actorKinds: {
    session: 'Signed-in user',
    api_key: 'API key',
    worker: 'Automatic worker',
  },
  actions: {
    upload_complete: 'Uploaded a new version',
    restore: 'Restored a version',
    delete: 'Deleted a version',
    comment_update: 'Updated a comment',
    retention: 'Applied retention policy',
  },
  outcomes: {
    succeeded: 'Succeeded',
    failed: 'Failed',
    denied: 'Denied',
    conflict: 'Conflict',
    invalid: 'Invalid request',
  },
  reasons: {
    upload_published: 'Upload published',
    version_restored: 'Version restored',
    version_deleted: 'Version deleted',
    comment_updated: 'Comment metadata changed',
    storage_released: 'Stored data released',
    storage_delete_failed: 'Storage deletion will be retried',
    current_version_changed: 'Current version changed',
    current_version: 'Current versions cannot be deleted',
    invalid_comment: 'Comment validation failed',
    upload_incomplete: 'Upload was incomplete',
    upload_closed: 'Upload was already closed',
    forbidden: 'Permission denied',
    operation_failed: 'Operation failed safely',
  },
  sourceVersion: 'source',
  resultVersion: 'result',
  versionRange: 'v{source} → v{result}',
};

export function activityActorLabel(
  operation: VersionOperation,
  copy: VersionActivityCopy,
): string {
  if (operation.actor_display?.trim()) return operation.actor_display.trim();
  if (operation.actor_kind === 'api_key') {
    const prefix = operation.actor_id.slice(0, 8);
    return `${copy.actorKinds.api_key} ${prefix}`;
  }
  return copy.actorKinds[operation.actor_kind] ?? 'Actor';
}

export function activityActionLabel(operation: VersionOperation, copy: VersionActivityCopy): string {
  return copy.actions[operation.action] ?? humanizeToken(operation.action, 'Activity');
}

export function activityOutcomeLabel(operation: VersionOperation, copy: VersionActivityCopy): string {
  return copy.outcomes[operation.outcome] ?? humanizeToken(operation.outcome, 'Recorded');
}

export function activityReasonLabel(operation: VersionOperation, copy: VersionActivityCopy): string {
  if (!operation.reason?.trim()) return '';
  return copy.reasons[operation.reason] ?? humanizeToken(operation.reason, '');
}

export function activityVersionLabel(operation: VersionOperation, copy: VersionActivityCopy): string {
  const { source_version_number: source, result_version_number: result } = operation;
  if (source !== undefined && result !== undefined && source !== result) {
    return copy.versionRange.replace('{source}', String(source)).replace('{result}', String(result));
  }
  if (result !== undefined) return `${copy.resultVersion} v${result}`;
  if (source !== undefined) return `${copy.sourceVersion} v${source}`;
  return '';
}

function humanizeToken(value: string, fallback: string): string {
  const normalized = value.trim().replaceAll('_', ' ').replaceAll('-', ' ');
  if (!normalized) return fallback;
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}
