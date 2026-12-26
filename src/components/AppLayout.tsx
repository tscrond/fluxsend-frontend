import { useState, useEffect, useCallback } from 'react';
import { NavLink, useLocation, useNavigate, useOutlet } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import UploadsPanel from '@/components/UploadsPanel';
import { useThemeMode } from '@/hooks/useThemeMode';
import { useUploadManager } from '@/hooks/useUploadManager';
import { getUnseenReceivedCount, getMyInvites } from '@/api';
import {
  Drawer,
  AppBar,
  Toolbar,
  Button,
  IconButton,
  Avatar,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Divider,
  Typography,
  Box,
  List,
  ListSubheader,
  ListItemButton,
  Badge,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  Upload,
  FolderOpen,
  Share2,
  Inbox,
  Settings,
  LogOut,
  Menu as MenuIcon,
  Sun,
  Moon,
  LayoutGrid,
  BarChart2,
  KeyRound,
  History,
  Link2,
  X,
} from 'lucide-react';
import GlobalDragUpload from '@/components/GlobalDragUpload';
import AnimatedIconSwap from '@/components/AnimatedIconSwap';
import SectionTransition from '@/components/SectionTransition';

const DRAWER_WIDTH = 248;

const personalNavItems = [
  { to: '/files', label: 'My Files', icon: FolderOpen },
  { to: '/upload', label: 'Uploads', icon: Upload },
  { to: '/shared', label: 'Shared by Me', icon: Share2 },
  { to: '/received', label: 'Received', icon: Inbox },
  { to: '/send-me', label: 'Send-me links', icon: Link2 },
];

const workspaceNavItems = [
  { to: '/workspaces', label: 'Workspaces', icon: LayoutGrid },
  { to: '/versioning', label: 'Versioning', icon: History },
];

const otherNavItems = [
  { to: '/api-keys', label: 'API Keys', icon: KeyRound },
  { to: '/analytics', label: 'Analytics', icon: BarChart2 },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { mode, toggleMode } = useThemeMode();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [previousPathname, setPreviousPathname] = useState(location.pathname);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [unseenCount, setUnseenCount] = useState(0);
  const [pendingInviteCount, setPendingInviteCount] = useState(0);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const outlet = useOutlet();
  const { drawerOpen, openDrawer, closeDrawer, pendingCount, activeCount, failedCount } = useUploadManager();

  if (previousPathname !== location.pathname) {
    setPreviousPathname(location.pathname);
    setMobileOpen(false);
  }

  const fetchUnseenCount = useCallback(() => {
    void getUnseenReceivedCount()
      .then(({ count }) => setUnseenCount(count))
      .catch(() => {
        // silently ignore
      });
  }, []);

  const fetchPendingInviteCount = useCallback(() => {
    void getMyInvites()
      .then((invites) => setPendingInviteCount(invites.length))
      .catch(() => {
        // silently ignore
      });
  }, []);

  // Fetch counts on mount, window focus, and invite-changed events
  useEffect(() => {
    fetchUnseenCount();
    fetchPendingInviteCount();
    const onFocus = () => { fetchUnseenCount(); fetchPendingInviteCount(); };
    const onInvitesChanged = () => fetchPendingInviteCount();
    window.addEventListener('focus', onFocus);
    window.addEventListener('invites-changed', onInvitesChanged);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('invites-changed', onInvitesChanged);
    };
  }, [fetchUnseenCount, fetchPendingInviteCount]);

  // Re-fetch when navigating away from received/workspaces pages
  useEffect(() => {
    if (location.pathname !== '/received') {
      fetchUnseenCount();
    }
    if (location.pathname !== '/workspaces') {
      fetchPendingInviteCount();
    }
  }, [location.pathname, fetchUnseenCount, fetchPendingInviteCount]);

  const renderNavItem = (item: { to: string; label: string; icon: typeof FolderOpen }) => (
    <NavLink key={item.to} to={item.to} className="no-underline">
      {({ isActive }) => (
        <ListItemButton
          selected={isActive}
          sx={{
            mb: 0.5,
            px: 1.5,
            '&.Mui-selected': {
              bgcolor: 'action.selected',
              color: mode === 'dark' ? 'primary.light' : 'primary.main',
              '&:hover': { bgcolor: 'action.selected' },
            },
          }}
        >
          <ListItemIcon sx={{ minWidth: 36, color: 'inherit' }}>
            {item.to === '/upload' && pendingCount > 0 ? (
              <Badge badgeContent={pendingCount} color={failedCount > 0 ? 'error' : 'primary'} max={99}>
                <item.icon size={18} />
              </Badge>
            ) : item.to === '/received' && unseenCount > 0 ? (
              <Badge badgeContent={unseenCount} color="error" max={99}>
                <item.icon size={18} />
              </Badge>
            ) : item.to === '/workspaces' && pendingInviteCount > 0 ? (
              <Badge badgeContent={pendingInviteCount} color="warning" max={99}>
                <item.icon size={18} />
              </Badge>
            ) : (
              <item.icon size={18} />
            )}
          </ListItemIcon>
          <ListItemText
            primary={item.label}
            primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: 600 }}
          />
        </ListItemButton>
      )}
    </NavLink>
  );

  const drawerContent = (
    <nav aria-label="Application navigation" className="flex flex-col h-full">
      <div className="flex flex-row items-center px-4 pt-4 pb-3 gap-2">
        <img src="/fs.png" alt="" width="32" height="32" className="h-8 w-8" />
        <Typography
          component="div"
          variant="h6"
          sx={{ fontWeight: 700, letterSpacing: '-0.035em' }}
        >
          FLUX<Box component="span" sx={{ color: 'secondary.main' }}>SEND</Box>
        </Typography>
      </div>
      <Box className="flex-1 overflow-y-auto pb-2">
        <List
          className="px-2"
          subheader={(
            <ListSubheader
              disableSticky
              sx={{ bgcolor: 'transparent', color: 'text.secondary', lineHeight: 2.5, px: 2, typography: 'overline' }}
            >
              Personal
            </ListSubheader>
          )}
        >
          {personalNavItems.map(renderNavItem)}
        </List>
        <List
          className="px-2"
          subheader={(
            <ListSubheader
              disableSticky
              sx={{ bgcolor: 'transparent', color: 'text.secondary', lineHeight: 2.5, px: 2, typography: 'overline' }}
            >
              Workspace
            </ListSubheader>
          )}
        >
          {workspaceNavItems.map(renderNavItem)}
        </List>
        <List
          className="px-2"
          subheader={(
            <ListSubheader
              disableSticky
              sx={{ bgcolor: 'transparent', color: 'text.secondary', lineHeight: 2.5, px: 2, typography: 'overline' }}
            >
              Other
            </ListSubheader>
          )}
        >
          {otherNavItems.map(renderNavItem)}
        </List>
      </Box>
      <Divider />
      <List className="px-2 pb-2">
        <NavLink to="/settings" className="no-underline">
          {({ isActive }) => (
            <ListItemButton
              selected={isActive}
              sx={{
                px: 1.5,
                '&.Mui-selected': {
                  bgcolor: 'action.selected',
                  color: mode === 'dark' ? 'primary.light' : 'primary.main',
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: 36, color: 'inherit' }}>
                <Settings size={18} />
              </ListItemIcon>
              <ListItemText
                primary="Settings"
                primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: 600 }}
              />
            </ListItemButton>
          )}
        </NavLink>
      </List>
    </nav>
  );

  return (
    <>
      <a
        href="#main-content"
        className="skip-link fixed left-3 top-3 z-[1400] inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold transition-transform"
        style={{
          backgroundColor: 'var(--app-surface, #10161e)',
          borderColor: 'var(--app-border, #30363d)',
          color: 'var(--app-text, #e6edf3)',
        }}
      >
        Skip to main content
      </a>
      <div className="flex min-h-screen">
      {/* Sidebar */}
      {isMobile ? (
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' } }}
        >
          {drawerContent}
        </Drawer>
      ) : (
        <Drawer
          variant="permanent"
          sx={{
            width: DRAWER_WIDTH,
            flexShrink: 0,
            '& .MuiDrawer-paper': { width: DRAWER_WIDTH, borderRight: '1px solid', borderColor: 'divider' },
          }}
        >
          {drawerContent}
        </Drawer>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col min-h-screen">
        <AppBar
          position="sticky"
          color="inherit"
          elevation={0}
          sx={{ borderBottom: 1, borderColor: 'divider', backdropFilter: 'blur(18px)' }}
        >
          <Toolbar sx={{ minHeight: 64 }}>
            {isMobile && (
              <IconButton edge="start" aria-label="Open navigation" onClick={() => setMobileOpen(true)} sx={{ mr: 1 }}>
                <MenuIcon size={20} />
              </IconButton>
            )}
            <div className="flex-1" />
            <IconButton aria-label="Open uploads" onClick={openDrawer} size="small" sx={{ mr: 0.5 }}>
              <Badge badgeContent={pendingCount} color={failedCount > 0 ? 'error' : 'primary'} max={99} invisible={pendingCount === 0}>
                <Upload size={18} />
              </Badge>
            </IconButton>
            <IconButton
              aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleMode}
              size="small"
              sx={{ mr: 0.5 }}
            >
              <AnimatedIconSwap state={mode} size={20}>
                {mode === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
              </AnimatedIconSwap>
            </IconButton>
            <IconButton aria-label="Open account menu" onClick={(e) => setAnchorEl(e.currentTarget)} size="small">
              <Avatar
                src={user?.picture}
                alt=""
                imgProps={{ referrerPolicy: 'no-referrer' }}
                sx={{ width: 30, height: 30, fontSize: 13 }}
              >
                {user?.given_name?.[0] ?? '?'}
              </Avatar>
            </IconButton>
            <Menu
              anchorEl={anchorEl}
              open={Boolean(anchorEl)}
              onClose={() => setAnchorEl(null)}
              transformOrigin={{ horizontal: 'right', vertical: 'top' }}
              anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
              slotProps={{ paper: { sx: { width: 240, mt: 1 } } }}
            >
              <Box className="px-4 py-3">
                <Typography variant="subtitle2" noWrap>{user?.name}</Typography>
                <Typography variant="caption" color="text.secondary" noWrap>{user?.email}</Typography>
              </Box>
              <Divider />
              <MenuItem onClick={() => { setAnchorEl(null); logout(); }}>
                <ListItemIcon><LogOut size={16} /></ListItemIcon>
                <ListItemText>Sign out</ListItemText>
              </MenuItem>
            </Menu>
          </Toolbar>
        </AppBar>

        <Drawer
          anchor="right"
          open={drawerOpen}
          onClose={closeDrawer}
          sx={{ '& .MuiDrawer-paper': { width: { xs: '100%', sm: 440 }, boxSizing: 'border-box' } }}
        >
            <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <Box sx={{ p: 3, borderBottom: 1, borderColor: 'divider' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Box>
                  <Typography component="h2" variant="h5">Uploads</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {activeCount > 0
                      ? `${activeCount} upload${activeCount !== 1 ? 's' : ''} running in the background`
                      : pendingCount > 0
                        ? `${pendingCount} upload${pendingCount !== 1 ? 's' : ''} need attention`
                        : 'No active background uploads'}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      closeDrawer();
                      navigate('/upload');
                    }}
                  >
                    Open page
                  </Button>
                  <IconButton size="small" aria-label="Close uploads" onClick={closeDrawer}>
                    <X size={16} />
                  </IconButton>
                </Box>
              </Box>
            </Box>
            <Box sx={{ p: 2, overflowY: 'auto', flex: 1 }}>
              <UploadsPanel compact />
            </Box>
          </Box>
        </Drawer>

        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1440px] min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <GlobalDragUpload />
          <SectionTransition transitionKey={location.pathname}>
            {outlet}
          </SectionTransition>
        </main>
      </div>
      </div>
    </>
  );
}
