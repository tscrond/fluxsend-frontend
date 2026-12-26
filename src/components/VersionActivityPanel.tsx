import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Typography,
} from '@mui/material';
import { RefreshCw } from 'lucide-react';
import type { VersionOperation, VersionOperationPage } from '@/api';
import LoadingTransition from '@/components/LoadingTransition';
import SectionSkeleton from '@/components/SectionSkeleton';
import {
  VERSION_ACTIVITY_COPY,
  activityActionLabel,
  activityActorLabel,
  activityOutcomeLabel,
  activityReasonLabel,
  activityVersionLabel,
  type VersionActivityCopy,
} from '@/components/versionActivityCopy';

interface Props {
  fileName: string;
  loadOperations: (cursor?: string) => Promise<VersionOperationPage>;
  copy?: VersionActivityCopy;
  refreshKey?: number;
}

function formatVersionDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function outcomeColor(outcome: string): 'success' | 'error' | 'warning' | 'default' {
  if (outcome === 'succeeded') return 'success';
  if (outcome === 'failed' || outcome === 'invalid') return 'error';
  if (outcome === 'denied' || outcome === 'conflict') return 'warning';
  return 'default';
}

export default function VersionActivityPanel({
  fileName,
  loadOperations,
  copy = VERSION_ACTIVITY_COPY,
  refreshKey = 0,
}: Props) {
  const [operations, setOperations] = useState<VersionOperation[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const fetchFirstPage = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const page = await loadOperations();
      if (requestId !== requestIdRef.current) return;
      setOperations(page.operations ?? []);
      setNextCursor(page.next_cursor);
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return;
      setOperations([]);
      setNextCursor(undefined);
      setError(getErrorMessage(loadError, copy.error));
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [copy.error, loadOperations]);

  useEffect(() => {
    setOperations([]);
    setNextCursor(undefined);
    setError(null);
    void fetchFirstPage();
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchFirstPage, refreshKey]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await loadOperations(nextCursor);
      setOperations((current) => [...current, ...(page.operations ?? [])]);
      setNextCursor(page.next_cursor);
    } catch (loadError) {
      setError(getErrorMessage(loadError, copy.error));
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <Paper
      component="section"
      variant="outlined"
      aria-labelledby="version-activity-title"
      sx={{ p: { xs: 2.5, sm: 3 } }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
        <div>
          <Typography id="version-activity-title" variant="h6" component="h2">
            {copy.title}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {copy.subtitle}
          </Typography>
        </div>
      </Box>

      <LoadingTransition
        loading={loading}
        fallback={(
          <Box sx={{ py: 3 }}>
            <SectionSkeleton label={copy.loading} variant="panel" rows={4} showHeading={false} />
          </Box>
        )}
      >
        {error && operations.length === 0 ? (
        <Alert
          severity="error"
          sx={{ mt: 2.5 }}
          action={(
            <Button color="inherit" size="small" onClick={() => void fetchFirstPage()}>
              {copy.retry}
            </Button>
          )}
        >
          {error}
        </Alert>
      ) : operations.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2.5 }}>
          {copy.empty}
        </Typography>
      ) : (
        <Box
          component="ul"
          aria-label={`Version activity for ${fileName}`}
          sx={{ listStyle: 'none', p: 0, m: 0, mt: 2.5, display: 'grid', gap: 2 }}
        >
          {operations.map((operation) => {
            const reason = activityReasonLabel(operation, copy);
            const versions = activityVersionLabel(operation, copy);
            return (
              <Box
                component="li"
                key={operation.id}
                sx={{ display: 'grid', gridTemplateColumns: '10px minmax(0, 1fr)', gap: 1.5 }}
              >
                <Box
                  aria-hidden="true"
                  sx={{
                    width: 8,
                    height: 8,
                    mt: 0.8,
                    borderRadius: '50%',
                    bgcolor: outcomeColor(operation.outcome) === 'success'
                      ? 'success.main'
                      : outcomeColor(operation.outcome) === 'error'
                        ? 'error.main'
                        : outcomeColor(operation.outcome) === 'warning'
                          ? 'warning.main'
                          : 'text.disabled',
                    boxShadow: '0 0 0 3px rgba(99, 102, 241, 0.1)',
                  }}
                />
                <Box sx={{ minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {activityActorLabel(operation, copy)}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {activityActionLabel(operation, copy)}
                    </Typography>
                    <Chip
                      label={activityOutcomeLabel(operation, copy)}
                      color={outcomeColor(operation.outcome)}
                      size="small"
                      variant="outlined"
                      sx={{ height: 22 }}
                    />
                  </Box>
                  {reason && (
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      {reason}
                    </Typography>
                  )}
                  <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
                    <time dateTime={operation.created_at}>{formatVersionDate(operation.created_at)}</time>
                    {versions ? ` · ${versions}` : ''}
                  </Typography>
                </Box>
              </Box>
            );
          })}
          {error && (
            <Box component="li">
              <Alert severity="error">{error}</Alert>
            </Box>
          )}
          {nextCursor && (
            <Box component="li">
              <Button
                variant="text"
                size="small"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                startIcon={loadingMore ? <CircularProgress size={13} /> : <RefreshCw size={13} />}
              >
                {loadingMore ? copy.loadingMore : copy.loadMore}
              </Button>
            </Box>
          )}
        </Box>
        )}
      </LoadingTransition>
    </Paper>
  );
}
