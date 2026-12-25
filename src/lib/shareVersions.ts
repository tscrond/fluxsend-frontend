import type { FileVersion } from '@/api';

export const FOLLOW_CURRENT_VERSION = '';

export interface ShareVersionOption {
  value: string;
  label: string;
}

export interface ShareVersionResolution {
  options: ShareVersionOption[];
  pinnedVersionId?: string;
  disabled: boolean;
  valid: boolean;
  message: string;
  confirmation: string;
}

export function buildShareVersionOptions(versions: FileVersion[] | null): ShareVersionOption[] {
  return [
    {
      value: FOLLOW_CURRENT_VERSION,
      label: 'Latest version (follows future uploads)',
    },
    ...(versions ?? []).map((version) => ({
      value: version.id,
      label: `Version ${version.version_number}${version.is_current ? ' (current)' : ''} — pin this saved copy`,
    })),
  ];
}

export function resolveShareVersionTarget({
  fileId,
  selectedVersionId,
  versions,
  loading,
  loadError,
}: {
  fileId?: number | string;
  selectedVersionId: string;
  versions: FileVersion[] | null;
  loading: boolean;
  loadError: boolean;
}): ShareVersionResolution {
  const options = buildShareVersionOptions(versions);
  const selectedVersion = selectedVersionId
    ? (versions ?? []).find((version) => version.id === selectedVersionId)
    : undefined;

  if (selectedVersionId) {
    if (loading) {
      return {
        options,
        pinnedVersionId: selectedVersionId,
        disabled: true,
        valid: false,
        message: 'Checking that the pinned version is still available…',
        confirmation: 'Checking the pinned version.',
      };
    }
    if (!selectedVersion) {
      return {
        options,
        pinnedVersionId: selectedVersionId,
        disabled: loadError || fileId == null,
        valid: false,
        message: loadError
          ? 'Saved versions could not be loaded. This pin cannot be verified, so it cannot be shared.'
          : 'That version is no longer available. Choose another saved version or use the latest version.',
        confirmation: 'This link cannot be created because its pinned version is unavailable.',
      };
    }
    return {
      options,
      pinnedVersionId: selectedVersionId,
      disabled: false,
      valid: true,
      message: '',
      confirmation: `Pinned to Version ${selectedVersion.version_number}. New uploads will not change this link, and it stops working if that version is deleted.`,
    };
  }

  let message = '';
  let disabled = false;
  if (fileId == null) {
    message = 'Saved versions are unavailable for this file. The link will follow its latest version.';
    disabled = true;
  } else if (loading) {
    message = 'Loading saved versions…';
    disabled = true;
  } else if (loadError) {
    message = 'Saved versions could not be loaded. This link will still follow the latest version.';
    disabled = true;
  } else if ((versions ?? []).length === 0) {
    message = 'No earlier versions are available yet. The link will follow the latest version.';
    disabled = true;
  }

  return {
    options,
    disabled,
    valid: true,
    message,
    confirmation: 'Follows the latest version. New uploads will appear automatically through this link.',
  };
}
