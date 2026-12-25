import { alpha, createTheme } from '@mui/material/styles';
import DialogMotionTransition from '@/components/DialogMotionTransition';
import { cssEasing, motionCurves, motionDurations } from '@/motion';

export type ThemeMode = 'light' | 'dark';

export { motionCurves, motionDurations } from '@/motion';

export const motionTokens = {
  duration: {
    fast: `${motionDurations.fast * 1000}ms`,
    normal: `${motionDurations.normal * 1000}ms`,
    moderate: `${motionDurations.moderate * 1000}ms`,
    slow: `${motionDurations.slow * 1000}ms`,
  },
  easing: {
    standard: cssEasing(motionCurves.standard),
    exit: cssEasing(motionCurves.exit),
  },
} as const;

const tokens = {
  light: {
    background: '#f6f8fa',
    surface: '#ffffff',
    surface2: '#f6f8fa',
    border: '#d0d7de',
    borderMuted: '#e6eaf0',
    text: '#1f2328',
    text2: '#57606a',
    text3: '#656d76',
    primary: '#4f46e5',
    primaryHover: '#4338ca',
    accent: '#6366f1',
    accentText: '#4f46e5',
    accentSoft: '#6366f114',
    hover: '#1f23280d',
    success: '#1a7f37',
    warning: '#9a6700',
    error: '#cf222e',
    info: '#0969da',
  },
  dark: {
    background: '#0d1117',
    surface: '#10161e',
    surface2: '#0b1017',
    border: '#30363d',
    borderMuted: '#1c2129',
    text: '#e6edf3',
    text2: '#8b949e',
    text3: '#7d8590',
    primary: '#4f46e5',
    primaryHover: '#4338ca',
    accent: '#6366f1',
    accentText: '#818cf8',
    accentSoft: '#6366f11f',
    hover: '#b1bac414',
    success: '#3fb950',
    warning: '#d29922',
    error: '#f85149',
    info: '#22d3ee',
  },
} as const;

export function createAppTheme(mode: ThemeMode) {
  const palette = tokens[mode];

  return createTheme({
    palette: {
      mode,
      primary: {
        main: palette.primary,
        light: '#818cf8',
        dark: palette.primaryHover,
        contrastText: '#ffffff',
      },
      secondary: {
        main: palette.accent,
        light: '#818cf8',
        dark: '#4f46e5',
      },
      success: { main: palette.success },
      warning: { main: palette.warning },
      error: { main: palette.error },
      info: { main: palette.info },
      divider: palette.border,
      text: {
        primary: palette.text,
        secondary: palette.text2,
        disabled: palette.text3,
      },
      background: {
        default: palette.background,
        paper: palette.surface,
      },
      action: {
        hover: palette.hover,
        selected: palette.accentSoft,
        focus: alpha(palette.accentText, 0.24),
      },
    },
    typography: {
      fontFamily: 'var(--font-brand)',
      h1: { fontSize: '2.25rem', lineHeight: 1.15, fontWeight: 700, letterSpacing: '-0.04em' },
      h2: { fontSize: '1.875rem', lineHeight: 1.2, fontWeight: 700, letterSpacing: '-0.035em' },
      h3: { fontSize: '1.5rem', lineHeight: 1.3, fontWeight: 700, letterSpacing: '-0.03em' },
      h4: { fontSize: '1.5rem', lineHeight: 1.25, fontWeight: 700, letterSpacing: '-0.03em' },
      h5: { fontSize: '1.25rem', lineHeight: 1.35, fontWeight: 700, letterSpacing: '-0.02em' },
      h6: { fontSize: '1rem', lineHeight: 1.4, fontWeight: 600, letterSpacing: '-0.01em' },
      subtitle1: { fontSize: '1rem', lineHeight: 1.5, fontWeight: 600 },
      subtitle2: { fontSize: '0.875rem', lineHeight: 1.5, fontWeight: 600 },
      body1: { fontSize: '1rem', lineHeight: 1.6, fontWeight: 500 },
      body2: { fontSize: '0.875rem', lineHeight: 1.55, fontWeight: 500 },
      button: { fontSize: '0.875rem', lineHeight: 1.2, fontWeight: 600, textTransform: 'none' },
      caption: { fontSize: '0.75rem', lineHeight: 1.45, fontWeight: 500 },
      overline: { fontSize: '0.75rem', lineHeight: 1.4, fontWeight: 600, letterSpacing: '0.08em' },
    },
    shape: { borderRadius: 8 },
    transitions: {
      duration: {
        enteringScreen: motionDurations.normal * 1000,
        leavingScreen: motionDurations.fast * 1000,
      },
      easing: {
        easeInOut: motionTokens.easing.standard,
        easeOut: motionTokens.easing.standard,
        easeIn: motionTokens.easing.exit,
        sharp: motionTokens.easing.standard,
      },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            minHeight: 44,
            borderRadius: 8,
            paddingInline: 16,
            fontWeight: 600,
            letterSpacing: 0,
            transition: `background-color ${motionTokens.duration.normal} ${motionTokens.easing.standard}, border-color ${motionTokens.duration.normal} ${motionTokens.easing.standard}, color ${motionTokens.duration.normal} ${motionTokens.easing.standard}, transform ${motionTokens.duration.fast} ${motionTokens.easing.standard}`,
            '&:not(.Mui-disabled):hover': { transform: 'translateY(-1px)' },
            '&:active': { transform: 'translateY(1px) scale(0.98)' },
          },
          sizeSmall: { minHeight: 36, paddingInline: 12 },
          sizeLarge: { minHeight: 48, paddingInline: 24, fontSize: '1rem' },
          outlined: {
            borderColor: palette.border,
            backgroundColor: palette.surface,
            '&:hover': { borderColor: palette.accent },
          },
          text: {
            '&:hover': { backgroundColor: palette.hover },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            width: 40,
            height: 40,
            borderRadius: 999,
            transition: `background-color ${motionTokens.duration.fast} ${motionTokens.easing.standard}, color ${motionTokens.duration.fast} ${motionTokens.easing.standard}, transform ${motionTokens.duration.fast} ${motionTokens.easing.standard}`,
            '&:hover': { backgroundColor: palette.hover },
            '&:active': { transform: 'scale(0.96)' },
          },
          sizeSmall: { width: 36, height: 36 },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: { backgroundImage: 'none', borderRadius: 16 },
          outlined: { borderColor: palette.border },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: { backgroundImage: 'none', borderRadius: 16, borderColor: palette.border },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundColor: palette.background,
            backgroundImage: 'none',
            borderColor: palette.border,
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            backgroundColor: palette.surface,
            backgroundImage: 'none',
            borderColor: palette.border,
          },
        },
      },
      MuiDialog: {
        defaultProps: {
          slots: { transition: DialogMotionTransition },
        },
        styleOverrides: {
          paper: {
            borderRadius: 16,
            border: `1px solid ${palette.border}`,
            backgroundImage: 'none',
            animation: `dialog-surface-enter ${motionTokens.duration.normal} ${motionTokens.easing.standard} both`,
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: { borderRadius: 12, border: `1px solid ${palette.border}`, backgroundImage: 'none' },
        },
      },
      MuiPopover: {
        styleOverrides: {
          paper: { borderRadius: 12, border: `1px solid ${palette.border}`, backgroundImage: 'none' },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            borderRadius: 8,
            border: `1px solid ${palette.border}`,
            backgroundColor: palette.surface,
            color: palette.text,
            boxShadow: '0 12px 32px -20px rgba(2, 6, 23, 0.7)',
          },
          arrow: { color: palette.surface },
        },
      },
      MuiTableContainer: {
        styleOverrides: {
          root: { borderRadius: 16, overflowX: 'auto' },
        },
      },
      MuiTableHead: {
        styleOverrides: {
          root: { backgroundColor: palette.surface2 },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            transition: `background-color ${motionTokens.duration.fast} ${motionTokens.easing.standard}`,
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderColor: palette.borderMuted,
            padding: '12px 16px',
            fontSize: '0.875rem',
            fontWeight: 500,
            lineHeight: 1.5,
          },
          head: {
            color: palette.text2,
            fontSize: '0.75rem',
            fontWeight: 600,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { borderRadius: 999, fontWeight: 600, fontSize: '0.75rem' },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            backgroundColor: palette.surface2,
            '& .MuiOutlinedInput-notchedOutline': { borderColor: palette.border },
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: palette.accent },
          },
          notchedOutline: { borderColor: palette.border },
        },
      },
      MuiInputLabel: {
        styleOverrides: { root: { fontWeight: 500 } },
      },
      MuiFormHelperText: {
        styleOverrides: { root: { marginLeft: 2 } },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: { minHeight: 44, borderRadius: 8, fontSize: '0.875rem', fontWeight: 500 },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            transition: `background-color ${motionTokens.duration.fast} ${motionTokens.easing.standard}, color ${motionTokens.duration.fast} ${motionTokens.easing.standard}`,
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: { minHeight: 44, fontWeight: 600, textTransform: 'none' },
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: { minHeight: 44 },
        },
      },
      MuiDialogTitle: {
        styleOverrides: {
          root: { padding: 24, fontWeight: 700 },
        },
      },
      MuiDialogContent: {
        styleOverrides: {
          root: { paddingInline: 24 },
        },
      },
      MuiDialogActions: {
        styleOverrides: {
          root: { padding: '16px 24px 24px' },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: { borderRadius: 12, alignItems: 'center' },
        },
      },
      MuiCircularProgress: {
        defaultProps: { color: 'primary' },
      },
      MuiSkeleton: {
        styleOverrides: {
          root: { backgroundColor: palette.hover, borderRadius: 8 },
        },
      },
    },
  });
}
