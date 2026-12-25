import { useEffect, useState } from 'react';
import { getPersonalFileVersions, type FileVersion } from '@/api';

export interface PersonalFileVersionsState {
  versions: FileVersion[];
  loading: boolean;
  error: boolean;
}

interface StoredPersonalFileVersionsState extends PersonalFileVersionsState {
  fileId?: number;
}

export function usePersonalFileVersions(fileId?: number): PersonalFileVersionsState {
  const [state, setState] = useState<StoredPersonalFileVersionsState>({
    fileId,
    versions: [],
    loading: fileId != null,
    error: false,
  });

  useEffect(() => {
    let active = true;

    if (fileId == null) return;

    void (async () => {
      try {
        const versions: FileVersion[] = [];
        let cursor: string | undefined;
        do {
          const page = await getPersonalFileVersions(fileId, cursor);
          versions.push(...(page.versions ?? []));
          const nextCursor = page.next_cursor;
          if (!nextCursor || nextCursor === cursor) break;
          cursor = nextCursor;
        } while (active);
        if (active) setState({ fileId, versions, loading: false, error: false });
      } catch {
        if (active) setState({ fileId, versions: [], loading: false, error: true });
      }
    })();

    return () => {
      active = false;
    };
  }, [fileId]);

  if (state.fileId !== fileId) {
    return { versions: [], loading: fileId != null, error: false };
  }
  return { versions: state.versions, loading: state.loading, error: state.error };
}
