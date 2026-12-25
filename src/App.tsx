import { useMemo } from 'react';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { createAppTheme } from '@/theme';
import { AuthProvider } from '@/hooks/AuthProvider';
import { ToastProvider } from '@/hooks/ToastProvider';
import { ThemeModeProvider } from '@/hooks/ThemeModeProvider';
import { useThemeMode } from '@/hooks/useThemeMode';
import { UploadManagerProvider } from '@/hooks/UploadManagerProvider';
import ProtectedRoute from '@/components/ProtectedRoute';
import AppLayout from '@/components/AppLayout';
import LoginPage from '@/pages/LoginPage';
import FilesPage from '@/pages/FilesPage';
import UploadPage from '@/pages/UploadPage';
import SharedPage from '@/pages/SharedPage';
import ReceivedPage from '@/pages/ReceivedPage';
import SettingsPage from '@/pages/SettingsPage';
import LandingPage from '@/pages/LandingPage';
import PasswordVerifyPage from '@/pages/PasswordVerifyPage';
import PasswordResetVerifyPage from '@/pages/PasswordResetVerifyPage';
import PasswordAttachVerifyPage from '@/pages/PasswordAttachVerifyPage';
import SharePage from '@/pages/SharePage';
import SendMePage from '@/pages/SendMePage';
import SendMeLinksPage from '@/pages/SendMeLinksPage';
import WorkspacesPage from '@/pages/WorkspacesPage';
import WorkspaceCreatePage from '@/pages/WorkspaceCreatePage';
import WorkspaceDetailPage from '@/pages/WorkspaceDetailPage';
import AnalyticsPage from '@/pages/AnalyticsPage';
import PrivateAPIKeysPage from '@/pages/PrivateAPIKeysPage';
import VersioningPage from '@/pages/VersioningPage';

// The landing page can be served by this app or by a separate static site.
// Set VITE_LANDING_ENABLED=false to remove it from the app: "/" then goes
// straight to the app shell (/files, which redirects to /login when signed out).
const landingEnabled = import.meta.env.VITE_LANDING_ENABLED !== 'false';

const router = createBrowserRouter([
  landingEnabled
    ? {
        path: '/',
        element: <LandingPage />,
      }
    : {
        path: '/',
        element: <Navigate to="/files" replace />,
      },
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/password/new/verify/:id',
    element: <PasswordVerifyPage />,
  },
  {
    path: '/password/reset/verify/:id',
    element: <PasswordResetVerifyPage />,
  },
  {
    path: '/password/attach/verify/:id',
    element: <PasswordAttachVerifyPage />,
  },
  {
    path: '/share/:token',
    element: <SharePage />,
  },
  {
    path: '/workspace-share/:token',
    element: <SharePage workspaceShare />,
  },
  {
    path: '/send/:token',
    element: <SendMePage />,
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: 'files', element: <FilesPage /> },
          { path: 'upload', element: <UploadPage /> },
          { path: 'shared', element: <SharedPage /> },
          { path: 'received', element: <ReceivedPage /> },
          { path: 'send-me', element: <SendMeLinksPage /> },
          { path: 'settings', element: <SettingsPage /> },
          { path: 'api-keys', element: <PrivateAPIKeysPage /> },
          { path: 'workspaces', element: <WorkspacesPage /> },
          { path: 'workspaces/create', element: <WorkspaceCreatePage /> },
          { path: 'workspaces/:workspaceId', element: <WorkspaceDetailPage /> },
          { path: 'versioning', element: <VersioningPage /> },
          { path: 'analytics', element: <AnalyticsPage /> },
        ],
      },
    ],
  },
  {
    path: '*',
    element: <Navigate to="/" replace />,
  },
]);

function ThemedApp() {
  const { mode } = useThemeMode();
  const theme = useMemo(() => createAppTheme(mode), [mode]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AuthProvider>
        <ToastProvider>
          <UploadManagerProvider>
            <RouterProvider router={router} />
          </UploadManagerProvider>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default function App() {
  return (
    <ThemeModeProvider>
      <ThemedApp />
    </ThemeModeProvider>
  );
}
