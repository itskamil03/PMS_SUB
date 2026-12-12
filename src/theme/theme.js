import { createTheme, alpha } from '@mui/material/styles';
import { brand, neutral, semantic, fontSans, radius, shadow, cssVariables } from './tokens';

/**
 * App-wide MUI theme (light). Every MUI component in every page picks this up,
 * so buttons, inputs, dialogs, tables and chips look the same everywhere.
 */
const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: brand[700], light: brand[500], dark: brand[800], contrastText: '#fff' },
    secondary: { main: brand[500], contrastText: '#fff' },
    success: { main: semantic.success.main },
    warning: { main: semantic.warning.main },
    error: { main: semantic.danger.main },
    info: { main: semantic.info.main },
    text: { primary: neutral[900], secondary: neutral[500], disabled: neutral[400] },
    divider: neutral[100],
    background: { default: neutral[25], paper: neutral[0] },
    grey: neutral,
    action: { hover: alpha(brand[700], 0.04), selected: alpha(brand[700], 0.08) },
  },
  shape: { borderRadius: radius.md },
  typography: {
    fontFamily: fontSans,
    fontSize: 13,
    h1: { fontSize: '1.5rem', lineHeight: 1.3, fontWeight: 500, letterSpacing: '-0.01em' },
    h2: { fontSize: '1.25rem', lineHeight: 1.35, fontWeight: 500, letterSpacing: '-0.01em' },
    h3: { fontSize: '1rem', lineHeight: 1.4, fontWeight: 500 },
    h4: { fontSize: '0.9375rem', lineHeight: 1.45, fontWeight: 500 },
    h5: { fontSize: '0.875rem', lineHeight: 1.45, fontWeight: 500 },
    h6: { fontSize: '0.8125rem', lineHeight: 1.45, fontWeight: 500 },
    body1: { fontSize: '0.8125rem', lineHeight: 1.45 },
    body2: { fontSize: '0.78rem', lineHeight: 1.4 },
    caption: { fontSize: '0.75rem', lineHeight: 1.35, fontWeight: 500 },
    overline: { fontSize: '0.6875rem', fontWeight: 500, letterSpacing: '0.06em' },
    button: { textTransform: 'none', fontWeight: 500, fontSize: '0.8125rem' },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        ':root': cssVariables,
        body: {
          backgroundColor: neutral[25],
          color: neutral[900],
          fontFeatureSettings: '"cv11", "ss01"',
          WebkitFontSmoothing: 'antialiased',
        },
        '.tabular-nums': { fontVariantNumeric: 'tabular-nums' },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 8, minHeight: 38, paddingInline: 16 },
        sizeSmall: { minHeight: 32, paddingInline: 10, fontSize: '0.78rem' },
        sizeLarge: { minHeight: 40, paddingInline: 18 },
        containedPrimary: { '&:hover': { backgroundColor: brand[800] } },
        outlined: { borderColor: neutral[200], color: neutral[800], '&:hover': { borderColor: neutral[300], backgroundColor: neutral[50] } },
      },
    },
    MuiIconButton: {
      styleOverrides: { root: { borderRadius: radius.md } },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundImage: 'none' },
        outlined: { borderColor: neutral[100] },
      },
    },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderRadius: radius.lg, borderColor: neutral[100] } },
    },
    MuiMenu: {
      styleOverrides: {
        paper: { borderRadius: radius.md, boxShadow: shadow.menu, border: `1px solid ${neutral[100]}` },
      },
    },
    MuiPopover: {
      styleOverrides: { paper: { borderRadius: radius.md, boxShadow: shadow.menu, border: `1px solid ${neutral[100]}` } },
    },
    MuiMenuItem: {
      styleOverrides: { root: { fontSize: '0.8125rem', minHeight: 36, borderRadius: radius.sm, marginInline: 4 } },
    },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: radius.lg, boxShadow: shadow.dialog } },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { fontSize: '1rem', fontWeight: 500, padding: '20px 24px 8px' } },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: radius.md,
          backgroundColor: neutral[0],
          '& .MuiOutlinedInput-notchedOutline': { borderColor: neutral[200] },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: neutral[300] },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: brand[500], borderWidth: 1.5 },
        },
        input: { fontSize: '0.8125rem' },
      },
    },
    MuiInputLabel: { styleOverrides: { root: { fontSize: '0.8125rem' } } },
    MuiChip: {
      styleOverrides: { root: { borderRadius: 999, fontWeight: 500, fontSize: '0.75rem' } },
    },
    MuiTooltip: {
      defaultProps: { arrow: true },
      styleOverrides: { tooltip: { backgroundColor: neutral[900], fontSize: '0.75rem', fontWeight: 500, borderRadius: radius.sm } },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderColor: neutral[100], fontSize: '0.8125rem', paddingBlock: 10 },
        head: { fontSize: '0.75rem', fontWeight: 600, color: neutral[800], backgroundColor: '#F1F5FB' },
      },
    },
    MuiTab: {
      styleOverrides: { root: { textTransform: 'none', fontWeight: 500, minHeight: 44, fontSize: '0.8125rem' } },
    },
    MuiTabs: { styleOverrides: { indicator: { height: 2, borderRadius: 2 } } },
    MuiSnackbarContent: { styleOverrides: { root: { borderRadius: radius.md } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: radius.md } } },
    MuiBadge: { styleOverrides: { badge: { fontWeight: 500, fontSize: '0.6875rem' } } },
    MuiAvatar: { styleOverrides: { root: { fontWeight: 500, fontSize: '0.78rem' } } },
  },
});

export default theme;
