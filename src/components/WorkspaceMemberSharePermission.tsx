import { useState } from 'react';
import { Box, Chip, MenuItem, TextField, Typography } from '@mui/material';
import { changeMemberSharePermission, type WorkspaceMember } from '@/api';
import { useToast } from '@/hooks/useToast';

interface Props {
  workspaceId: string;
  member: WorkspaceMember;
  onUpdated: (member: WorkspaceMember) => void;
}

type ShareChoice = 'default' | 'allow' | 'block';

function defaultMemberSharePermission(role: WorkspaceMember['role']): boolean {
  return role === 'owner' || role === 'admin' || role === 'editor';
}

export default function WorkspaceMemberSharePermission({ workspaceId, member, onUpdated }: Props) {
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const roleDefault = defaultMemberSharePermission(member.role);
  const override = member.share_permission_override ?? null;
  const canShare = override ?? roleDefault;

  if (member.role === 'owner') {
    return (
      <Box>
        <Chip label="Always allowed" size="small" color="primary" />
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          Owner capability cannot be changed.
        </Typography>
      </Box>
    );
  }

  const choice: ShareChoice = override === null
    ? 'default'
    : override ? 'allow' : 'block';

  const handleChange = async (next: ShareChoice) => {
    const override = next === 'default' ? null : next === 'allow';
    setSaving(true);
    try {
      const updated = await changeMemberSharePermission(workspaceId, member.user_id, override);
      onUpdated({
        ...member,
        can_share: updated.can_share,
        share_permission_override: updated.share_permission_override,
      });
      toast('success', `Sharing permission updated for ${member.email}`);
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Failed to update sharing permission');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ minWidth: { xs: 0, sm: 210 }, width: '100%' }}>
      <TextField
        select
        size="small"
        fullWidth
        label={`Share files for ${member.email}`}
        value={choice}
        disabled={saving}
        onChange={(event) => void handleChange(event.target.value as ShareChoice)}
        slotProps={{ select: { MenuProps: { disableScrollLock: true } } }}
      >
        <MenuItem value="default">
          Role default ({roleDefault ? 'allowed' : 'not allowed'})
        </MenuItem>
        <MenuItem value="allow">Allow sharing (explicit)</MenuItem>
        <MenuItem value="block">Block sharing (explicit)</MenuItem>
      </TextField>
      <Typography variant="caption" color={canShare ? 'success.main' : 'error.main'}>
        {override === null
          ? `${member.role} role default: sharing ${roleDefault ? 'allowed' : 'not allowed'}`
          : `Explicit override: sharing ${canShare ? 'allowed' : 'blocked'}`}
      </Typography>
    </Box>
  );
}
