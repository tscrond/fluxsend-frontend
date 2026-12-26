import SendMeLinksPanel, { type SendMeLinksPanelCopy } from '@/components/SendMeLinksPanel';

const personalCopy: SendMeLinksPanelCopy = {
  title: 'Private storage',
  description: 'Let anyone upload files straight into your private storage. Uploads appear in My Files under the destination folder.',
  createLabel: 'Create private link',
  dialogTitle: 'Create private storage send-me link',
  dialogDescription: 'Anyone with the link can upload files into your private storage (My Files) without signing in.',
  destinationHelper: 'Folder in your private storage (My Files). Use / for the root folder.',
  submitLabel: 'Create private link',
  createdAlert: 'Private storage send-me link created. Copy the link and share it with anyone who should upload files.',
  emptyTitle: 'No private storage send-me links',
  emptyDescription: 'Create a private storage link so others can upload files into My Files without an account.',
};

export default function PersonalSendMePanel() {
  return <SendMeLinksPanel scope="personal" copy={personalCopy} />;
}
