import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import {
  MAX_VERSION_RETENTION_SECONDS,
  MIN_VERSION_RETENTION_SECONDS,
  type FileVersionRetention,
} from '@/api';
import LoadingTransition from '@/components/LoadingTransition';
import SectionSkeleton from '@/components/SectionSkeleton';

type RetentionUnit = 'days' | 'hours' | 'minutes' | 'seconds';
type RetentionAction = 'save' | 'clear';

const RETENTION_UNITS: Record<RetentionUnit, { label: string; seconds: number }> = {
  days: { label: 'Days', seconds: 86400 },
  hours: { label: 'Hours', seconds: 3600 },
  minutes: { label: 'Minutes', seconds: 60 },
  seconds: { label: 'Seconds', seconds: 1 },
};

interface Props {
  loadRetention: () => Promise<FileVersionRetention>;
  updateRetention: (versionRetentionSeconds: number | null) => Promise<FileVersionRetention>;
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

function formatRetentionDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return `${seconds} seconds`;
  let remaining = Math.trunc(seconds);
  const parts: string[] = [];
  for (const [label, unitSeconds] of [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
    ['second', 1],
  ] as const) {
    const amount = Math.floor(remaining / unitSeconds);
    if (amount > 0) {
      parts.push(`${amount} ${label}${amount === 1 ? '' : 's'}`);
      remaining %= unitSeconds;
    }
  }
  return parts.join(' ') || '0 seconds';
}

function retentionSourceLabel(source: string): string {
  if (source === 'file') return 'File override';
  if (source === 'workspace') return 'Workspace default';
  if (source === 'plan') return 'Plan default';
  if (source === 'unlimited') return 'Unlimited default';
  return 'Policy default';
}

function inheritedRetention(
  retention: FileVersionRetention,
): { seconds: number; source: 'workspace' | 'plan' } {
  if (
    'workspace_version_retention_seconds' in retention
    && typeof retention.workspace_version_retention_seconds === 'number'
  ) {
    const hasWorkspaceOverride =
      retention.workspace_version_retention_seconds !== retention.plan_version_retention_seconds;
    return {
      seconds: retention.workspace_version_retention_seconds,
      source: hasWorkspaceOverride ? 'workspace' : 'plan',
    };
  }
  return { seconds: retention.plan_version_retention_seconds, source: 'plan' };
}

function retentionInput(seconds: number): { draft: string; unit: RetentionUnit } {
  if (seconds > 0) {
    for (const unit of ['days', 'hours', 'minutes'] as const) {
      if (seconds % RETENTION_UNITS[unit].seconds === 0) {
        return { draft: String(seconds / RETENTION_UNITS[unit].seconds), unit };
      }
    }
  }
  return { draft: String(seconds), unit: 'seconds' };
}

function parseRetentionDraft(draft: string, unit: RetentionUnit): number | null {
  const trimmed = draft.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const seconds = Number(trimmed) * RETENTION_UNITS[unit].seconds;
  if (
    !Number.isSafeInteger(seconds)
    || seconds < MIN_VERSION_RETENTION_SECONDS
    || seconds > MAX_VERSION_RETENTION_SECONDS
  ) {
    return null;
  }
  return seconds;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function VersionRetentionPanel({
  loadRetention,
  updateRetention,
  refreshKey = 0,
}: Props) {
  const [retention, setRetention] = useState<FileVersionRetention | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [unit, setUnit] = useState<RetentionUnit>('days');
  const [action, setAction] = useState<RetentionAction | null>(null);
  const inFlightRef = useRef(false);
  const requestIdRef = useRef(0);

  const fetchRetention = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setLoadError(null);
    setSaveError(null);
    try {
      const policy = await loadRetention();
      if (requestId !== requestIdRef.current) return;
      const input = retentionInput(policy.version_retention_seconds);
      setRetention(policy);
      setDraft(input.draft);
      setUnit(input.unit);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      setRetention(null);
      setLoadError(getErrorMessage(error, 'Failed to load version retention'));
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [loadRetention]);

  useEffect(() => {
    setRetention(null);
    setLoadError(null);
    setSaveError(null);
    setSuccessMessage(null);
    setAction(null);
    void fetchRetention();
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchRetention, refreshKey]);

  const desiredSeconds = parseRetentionDraft(draft, unit);
  const baseline = retention
    ? retention.version_retention_seconds_override ?? retention.version_retention_seconds
    : null;
  const unchanged = desiredSeconds === null || desiredSeconds === baseline;
  const inherited = retention ? inheritedRetention(retention) : null;

  const applyPolicy = (policy: FileVersionRetention) => {
    const input = retentionInput(policy.version_retention_seconds);
    setRetention(policy);
    setDraft(input.draft);
    setUnit(input.unit);
  };

  const save = async () => {
    if (
      !retention
      || desiredSeconds === null
      || unchanged
      || inFlightRef.current
    ) {
      return;
    }
    inFlightRef.current = true;
    setAction('save');
    setSaveError(null);
    setSuccessMessage(null);
    try {
      const policy = await updateRetention(desiredSeconds);
      applyPolicy(policy);
      setSuccessMessage(
        `File retention override saved for ${formatRetentionDuration(desiredSeconds)}. Future retention runs will use this policy; existing versions are not deleted immediately.`,
      );
    } catch (error) {
      setSaveError(getErrorMessage(error, 'Failed to save version retention. Please try again.'));
    } finally {
      inFlightRef.current = false;
      setAction(null);
    }
  };

  const clear = async () => {
    if (
      !retention
      || retention.version_retention_seconds_override === null
      || inFlightRef.current
    ) {
      return;
    }
    inFlightRef.current = true;
    setAction('clear');
    setSaveError(null);
    setSuccessMessage(null);
    try {
      const policy = await updateRetention(null);
      applyPolicy(policy);
      setSuccessMessage(
        `File retention override cleared. This file now inherits the ${retentionSourceLabel(policy.version_retention_seconds_source)}; existing versions are not deleted immediately.`,
      );
    } catch (error) {
      setSaveError(getErrorMessage(error, 'Failed to clear version retention. Please try again.'));
    } finally {
      inFlightRef.current = false;
      setAction(null);
    }
  };

  return (
    <Paper
      component="section"
      variant="outlined"
      aria-labelledby="version-retention-title"
      sx={{ p: { xs: 2.5, sm: 3 } }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
        <div>
          <Typography id="version-retention-title" variant="h6" component="h2">
            Version retention
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Control how long older versions remain available before cleanup.
          </Typography>
        </div>
      </Box>

      <LoadingTransition
        loading={loading}
        fallback={(
          <Box sx={{ py: 3 }}>
            <SectionSkeleton label="Loading retention policy…" variant="panel" rows={3} showHeading={false} />
          </Box>
        )}
      >
        {loadError ? (
        <Alert
          severity="error"
          sx={{ mt: 2.5 }}
          action={(
            <Button color="inherit" size="small" onClick={() => void fetchRetention()}>
              Retry retention
            </Button>
          )}
        >
          {loadError}
        </Alert>
      ) : retention && inherited ? (
        <Box sx={{ mt: 2.5 }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) auto' },
              gap: 1.5,
              alignItems: { xs: 'start', sm: 'center' },
              p: 2,
              borderRadius: 2,
              bgcolor: 'action.hover',
            }}
          >
            <Box>
              <Typography variant="body2" color="text.secondary">Effective retention</Typography>
              <Typography variant="body2" sx={{ mt: 0.25 }}>
                {retention.version_retention_seconds_override !== null
                  ? `Clear the override to inherit the ${retentionSourceLabel(inherited.source)} (${formatRetentionDuration(inherited.seconds)}).`
                  : `This file currently inherits the ${retentionSourceLabel(retention.version_retention_seconds_source)}.`}
              </Typography>
            </Box>
            <Box sx={{ textAlign: { xs: 'left', sm: 'right' } }}>
              <Typography variant="subtitle1">{formatRetentionDuration(retention.version_retention_seconds)}</Typography>
              <Typography variant="caption" color="text.secondary">
                Source: {retentionSourceLabel(retention.version_retention_seconds_source)}
              </Typography>
            </Box>
          </Box>

          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
            Age-based retention only. Changes take effect on a later retention run and do not delete versions
            immediately or change version-count limits.
          </Typography>

          <Box
            component="form"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
            sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25, flexWrap: 'wrap', mt: 2 }}
          >
            <TextField
              label="Explicit duration"
              type="number"
              size="small"
              value={draft}
              disabled={action !== null}
              error={desiredSeconds === null}
              helperText={desiredSeconds === null
                ? 'Enter a whole number between 1 hour and 365 days.'
                : 'Whole unit, from 1 hour to 365 days.'}
              inputProps={{
                min: Math.ceil(MIN_VERSION_RETENTION_SECONDS / RETENTION_UNITS[unit].seconds),
                max: Math.floor(MAX_VERSION_RETENTION_SECONDS / RETENTION_UNITS[unit].seconds),
                step: 1,
              }}
              onChange={(event) => {
                setDraft(event.target.value);
                setSaveError(null);
                setSuccessMessage(null);
              }}
              sx={{ flex: '1 1 160px', maxWidth: { sm: 220 } }}
            />
            <TextField
              select
              label="Unit"
              size="small"
              value={unit}
              disabled={action !== null}
              onChange={(event) => {
                setUnit(event.target.value as RetentionUnit);
                setSaveError(null);
                setSuccessMessage(null);
              }}
              sx={{ minWidth: 120 }}
            >
              {(Object.entries(RETENTION_UNITS) as [RetentionUnit, { label: string }][]).map(
                ([value, config]) => (
                  <MenuItem key={value} value={value}>{config.label}</MenuItem>
                ),
              )}
            </TextField>
            <Button
              type="submit"
              variant="contained"
              disabled={action !== null || unchanged}
              startIcon={action === 'save' ? <CircularProgress size={14} color="inherit" /> : undefined}
            >
              {action === 'save' ? 'Saving…' : 'Save override'}
            </Button>
            {retention.version_retention_seconds_override !== null && (
              <Button
                color="inherit"
                disabled={action !== null}
                onClick={() => void clear()}
                startIcon={action === 'clear' ? <CircularProgress size={14} color="inherit" /> : undefined}
              >
                {action === 'clear' ? 'Saving…' : 'Clear override'}
              </Button>
            )}
          </Box>

          {saveError && <Alert severity="error" sx={{ mt: 2 }}>{saveError}</Alert>}
          {successMessage && (
            <Alert severity="success" sx={{ mt: 2 }} onClose={() => setSuccessMessage(null)}>
              {successMessage}
            </Alert>
          )}

          {retention.updated_at ? (
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2, overflowWrap: 'anywhere' }}>
              Updated <time dateTime={retention.updated_at}>{formatVersionDate(retention.updated_at)}</time>
              {retention.updated_by ? ` by ${retention.updated_by}` : ''}
            </Typography>
          ) : (
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>
              No file override updates recorded.
            </Typography>
          )}
        </Box>
        ) : null}
      </LoadingTransition>
    </Paper>
  );
}
