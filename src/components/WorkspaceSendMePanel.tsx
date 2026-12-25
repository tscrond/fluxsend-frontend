import SendMeLinksPanel, { type SendMeLinksPanelCopy } from '@/components/SendMeLinksPanel';

interface Props {
  workspaceId: string;
}

const workspaceCopy: SendMeLinksPanelCopy = {
  title: 'Send-me links',
  description: 'Upload-only links that let anyone drop files into a destination folder in this workspace.',
  createLabel: 'Create link',
  dialogTitle: 'Create send-me link',
  dialogDescription: 'Anyone with the link can upload files into this workspace folder without signing in.',
  destinationHelper: 'Folder in this workspace where uploads land. Use / for the workspace root.',
  submitLabel: 'Create link',
  createdAlert: 'Send-me link created. Copy the link and share it with anyone who should upload files.',
  emptyTitle: 'No send-me links',
  emptyDescription: 'Create a link so others can upload files into this workspace without an account.',
};

export default function WorkspaceSendMePanel({ workspaceId }: Props) {
  return (
    <SendMeLinksPanel
      scope="workspace"
      workspaceId={workspaceId}
      copy={workspaceCopy}
    />
  );
}
