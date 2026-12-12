/**
 * Design tokens: the single source of truth for colour, type, spacing and
 * shape. See DESIGN_AND_LAYOUT_SPEC.md §3. Do not hard-code these values in
 * pages; use the MUI theme (`theme.palette.*`) or the CSS variables below.
 */

export const brand = {
  50: '#EAF1FE',
  100: '#D5E3FC',
  200: '#AFC9F8',
  300: '#82A9F2',
  400: '#5A8BEA',
  500: '#2F6BE0',
  600: '#1F5FD9',
  700: '#1557D6', // primary action blue (mockup buttons, active pills)
  800: '#0F3F9E',
  900: '#0A1E4F', // sidebar navy
};

export const sidebar = { from: '#0A1B4D', to: '#0B2A66', text: '#DCE6FA', muted: '#8FA3CF', hover: 'rgba(255,255,255,0.07)' };

/** Pastel tints used by KPI cards and plan cards (mockup). */
export const tints = {
  blue: { bg: 'linear-gradient(135deg,#E6F0FE,#F3F8FF)', icon: '#DCEAFD', fg: '#1557D6' },
  green: { bg: 'linear-gradient(135deg,#E3F7EA,#F2FBF5)', icon: '#D3F1DE', fg: '#15803D' },
  amber: { bg: 'linear-gradient(135deg,#FEF1DC,#FFF9EE)', icon: '#FDE6C2', fg: '#C2610C' },
  red: { bg: 'linear-gradient(135deg,#FDE8E8,#FFF4F4)', icon: '#FBD5D5', fg: '#DC2626' },
  purple: { bg: 'linear-gradient(135deg,#EFE8FD,#F8F4FF)', icon: '#E4D8FB', fg: '#6D3FD6' },
};

export const neutral = {
  0: '#FFFFFF',
  25: '#F4F7FB', // app background
  50: '#F4F5F8',
  100: '#E3E9F3', // borders
  200: '#D5D9E2',
  300: '#B9BFCC',
  400: '#98A0B3', // placeholder
  500: '#6B7385', // secondary text
  600: '#4F5668',
  700: '#3A4152',
  800: '#252A37',
  900: '#141824', // primary text
};

export const semantic = {
  success: { main: '#15803D', bg: '#E8F6EE' },
  warning: { main: '#B45309', bg: '#FDF3E3' },
  danger: { main: '#B91C1C', bg: '#FDECEC' },
  info: { main: '#0369A1', bg: '#E6F3FA' },
  purple: { main: '#6D28D9', bg: '#F1EBFD' },
};

export const fontSans =
  "'Inter Variable', Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
export const fontMono = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

export const radius = { sm: 6, md: 8, lg: 12 };

export const shadow = {
  menu: '0 4px 16px rgba(20, 24, 36, 0.08)',
  dialog: '0 12px 40px rgba(20, 24, 36, 0.16)',
};

export const layout = {
  sidebarWidth: 248,
  sidebarCollapsedWidth: 68,
  topbarHeight: 60,
};

/**
 * Status vocabulary → colour, shared by every StatusChip. Keys are lower-case.
 * Lead/proposal/contract statuses follow BUSINESS_WORKFLOW_ALIGNMENT.md §4.
 */
export const statusTone = {
  // neutral
  new: 'info', draft: 'neutral', planned: 'neutral', planning: 'neutral', 'to do': 'neutral', todo: 'neutral',
  pending: 'warning', expired: 'danger', superseded: 'neutral', void: 'neutral', closed: 'neutral',
  cancelled: 'neutral', lost: 'neutral', disqualified: 'neutral',
  // info / in flight
  contacted: 'purple', sent: 'info', viewed: 'purple', open: 'info', active: 'success',
  'in progress': 'info', 'in-progress': 'info', in_progress: 'info', inprogress: 'info',
  'in review': 'purple', review: 'purple', testing: 'purple', approved: 'brand', qualified: 'brand',
  // warning
  interested: 'warning', proposal: 'warning', 'on hold': 'warning', hold: 'warning', waiting: 'warning',
  'partially paid': 'warning', medium: 'warning',
  // success
  converted: 'success', accepted: 'success', accept: 'success', signed: 'success', won: 'success',
  completed: 'success', complete: 'success', done: 'success', paid: 'success', resolved: 'success',
  published: 'success',
  // danger
  rejected: 'danger', declined: 'danger', overdue: 'danger', blocked: 'danger', urgent: 'danger',
  high: 'danger', critical: 'danger',
  low: 'neutral',
  // subscription panel
  expiring: 'warning', suspended: 'danger', 'awaiting activation': 'warning', activated: 'success', partial: 'warning',
  received: 'success', generated: 'info', emailed: 'info', reactivated: 'success', renewed: 'success',
  'key regenerated': 'warning', 'plan changed': 'purple', 'no subscription': 'neutral', success: 'success', warning: 'warning',
  error: 'danger', info: 'info', inactive: 'neutral',
};

export const toneColors = {
  neutral: { fg: neutral[600], bg: neutral[50], dot: neutral[400] },
  info: { fg: semantic.info.main, bg: semantic.info.bg, dot: '#0EA5E9' },
  purple: { fg: semantic.purple.main, bg: semantic.purple.bg, dot: '#8B5CF6' },
  brand: { fg: brand[600], bg: brand[50], dot: brand[500] },
  warning: { fg: semantic.warning.main, bg: semantic.warning.bg, dot: '#F59E0B' },
  success: { fg: semantic.success.main, bg: semantic.success.bg, dot: '#22C55E' },
  danger: { fg: semantic.danger.main, bg: semantic.danger.bg, dot: '#EF4444' },
};

/** CSS custom properties so plain CSS / Tailwind arbitrary values can use the tokens. */
export const cssVariables = {
  '--font-sans': fontSans,
  '--font-mono': fontMono,
  '--color-brand': brand[700],
  '--color-brand-hover': brand[600],
  '--color-brand-subtle': brand[50],
  '--color-bg': neutral[25],
  '--color-surface': neutral[0],
  '--color-border': neutral[100],
  '--color-text': neutral[900],
  '--color-text-secondary': neutral[500],
  '--radius-sm': `${radius.sm}px`,
  '--radius-md': `${radius.md}px`,
  '--radius-lg': `${radius.lg}px`,
};
