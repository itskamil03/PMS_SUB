'use client';
/**
 * Shared UI building blocks (DESIGN_AND_LAYOUT_SPEC.md §6).
 * Pages should compose these instead of hand-styling headers, chips,
 * empty states and KPI tiles.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Box, Button, Skeleton, Typography } from '@mui/material';
import { Inbox, AlertTriangle, Home, ChevronRight, Layers } from 'lucide-react';
import { brand, neutral, statusTone, tints, toneColors } from '../../theme/tokens';
import { findNav } from '../../config/nav';

/** Page title row: breadcrumb, round icon, title, description and actions (as in the design mockups). */
export function PageHeader({ title, description, count, actions, children, icon, crumb }) {
  const pathname = usePathname();
  const found = findNav(pathname);
  const Icon = icon || found?.top?.icon || Layers;
  const crumbs = [];
  if (found?.group) crumbs.push({ label: found.group.label, href: found.group.children[0].path });
  if (found?.item && pathname !== found.item.path) crumbs.push({ label: found.item.label, href: found.item.path });
  const last = crumb || (found && pathname === found.item.path ? found.item.label : title);
  return (
    <Box sx={{ mb: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.25, fontSize: 12.5, color: neutral[500] }}>
        <Link href="/" aria-label="Dashboard" style={{ display: 'inline-flex', color: neutral[500] }}><Home size={15} /></Link>
        {crumbs.map((c, i) => (<Box key={`${c.href}-${i}`} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}><ChevronRight size={14} /><Link href={c.href} style={{ color: brand[700], textDecoration: 'none' }}>{c.label}</Link></Box>))}
        <ChevronRight size={14} /><Box component="span" sx={{ color: neutral[800], fontWeight: 500 }}>{last}</Box>
      </Box>
      <Box sx={{ display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', gap: 2, flexDirection: { xs: 'column', sm: 'row' } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.75, minWidth: 0 }}>
          <Box sx={{ width: 48, height: 48, borderRadius: '50%', bgcolor: brand[700], color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0, boxShadow: '0 4px 10px rgba(21,87,214,0.25)' }}><Icon size={22} /></Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h2" sx={{ fontSize: 19, fontWeight: 600, letterSpacing: '-0.01em', color: neutral[900], lineHeight: 1.25, display: 'flex', alignItems: 'center', gap: 1 }}>
              {title}
              {count !== undefined && count !== null && <Box component="span" sx={{ fontSize: 12.5, fontWeight: 500, color: neutral[500], bgcolor: '#EAF0F8', px: 1, py: 0.25, borderRadius: 999 }}>{count}</Box>}
            </Typography>
            {description && <Typography sx={{ color: neutral[600], fontSize: 13, mt: 0.25 }}>{description}</Typography>}
          </Box>
        </Box>
        {actions && <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', flexShrink: 0 }}>{actions}</Box>}
      </Box>
      {children}
    </Box>
  );
}

/** Coloured status label driven by the shared status vocabulary. */
export function StatusChip({ status, tone, size = 'md' }) {
  if (!status) return <Typography component="span" sx={{ color: neutral[400] }}>—</Typography>;
  const key = String(status).trim().toLowerCase();
  const c = toneColors[tone || statusTone[key] || 'neutral'];
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex', alignItems: 'center', gap: 0.75, whiteSpace: 'nowrap',
        px: size === 'sm' ? 1 : 1.5, py: size === 'sm' ? 0.125 : 0.375, borderRadius: '8px',
        fontSize: size === 'sm' ? 11.5 : 12, fontWeight: 500, lineHeight: 1.6,
        color: c.fg, bgcolor: c.bg,
      }}
    >
      {status}
    </Box>
  );
}

/** Empty state with an optional call to action. */
export function EmptyState({ icon: Icon = Inbox, title, description, actionLabel, onAction }) {
  return (
    <Box sx={{ textAlign: 'center', py: 6, px: 2 }}>
      <Box sx={{ width: 48, height: 48, mx: 'auto', mb: 2, borderRadius: '12px', bgcolor: neutral[50], display: 'grid', placeItems: 'center', color: neutral[400] }}>
        <Icon size={22} />
      </Box>
      <Typography variant="h4" sx={{ mb: 0.5 }}>{title}</Typography>
      {description && <Typography variant="body1" sx={{ color: neutral[500], maxWidth: 420, mx: 'auto' }}>{description}</Typography>}
      {actionLabel && onAction && (
        <Button variant="contained" onClick={onAction} sx={{ mt: 2.5 }}>{actionLabel}</Button>
      )}
    </Box>
  );
}

/** Error state with retry. */
export function ErrorState({ message = 'Something went wrong while loading this data.', onRetry }) {
  return (
    <Box role="alert" sx={{ textAlign: 'center', py: 6, px: 2 }}>
      <Box sx={{ width: 48, height: 48, mx: 'auto', mb: 2, borderRadius: '12px', bgcolor: '#FDECEC', display: 'grid', placeItems: 'center', color: '#B91C1C' }}>
        <AlertTriangle size={22} />
      </Box>
      <Typography variant="h4" sx={{ mb: 0.5 }}>Couldn't load data</Typography>
      <Typography variant="body1" sx={{ color: neutral[500], maxWidth: 420, mx: 'auto' }}>{message}</Typography>
      {onRetry && <Button variant="outlined" onClick={onRetry} sx={{ mt: 2.5 }}>Try again</Button>}
    </Box>
  );
}

const ICON_TONE = { CheckCircle2: 'green', Clock: 'amber', Ban: 'red', Banknote: 'purple', Wallet: 'amber', CircleAlert: 'red', ReceiptText: 'blue', Users: 'green', FolderKanban: 'amber', Database: 'purple' };

/** KPI tile: pastel card with a round icon, label, value and an optional hint (as in the mockups). */
export function StatCard({ label, value, hint, hintTone = 'neutral', icon: Icon, tone, loading = false, onClick }) {
  const t = tints[tone || ICON_TONE[Icon?.displayName] || 'blue'];
  const hintColor = { neutral: neutral[600], success: '#15803D', danger: '#DC2626', warning: '#C2610C' }[hintTone] || neutral[600];
  return (
    <Box
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter') onClick(); } : undefined}
      sx={{
        background: t.bg, border: '1px solid rgba(255,255,255,0.9)', borderRadius: '14px', p: 2.25, minHeight: 104,
        display: 'flex', alignItems: 'center', gap: 2, boxShadow: '0 2px 8px rgba(15,40,100,0.07)',
        cursor: onClick ? 'pointer' : 'default', transition: 'box-shadow 120ms ease, transform 120ms ease',
        '&:hover': onClick ? { boxShadow: '0 6px 16px rgba(15,40,100,0.12)', transform: 'translateY(-1px)' } : undefined,
      }}
    >
      {Icon && <Box sx={{ width: 52, height: 52, borderRadius: '50%', bgcolor: t.icon, color: t.fg, display: 'grid', placeItems: 'center', flexShrink: 0 }}><Icon size={24} /></Box>}
      <Box sx={{ minWidth: 0 }}>
        {loading ? <Skeleton width={80} height={36} /> : <Typography className="tabular-nums" sx={{ fontSize: 19, fontWeight: 600, lineHeight: 1.2, color: neutral[900] }}>{value}</Typography>}
        <Typography sx={{ color: neutral[700], fontSize: 13, fontWeight: 500 }}>{label}</Typography>
        {hint && !loading && <Typography sx={{ color: hintColor, fontSize: 12.5, fontWeight: 500, mt: 0.25 }}>{hint}</Typography>}
      </Box>
    </Box>
  );
}

/** White bordered panel with an optional header row. */
export function Panel({ title, description, actions, children, padding = 2.5, sx }) {
  return (
    <Box sx={{ bgcolor: '#fff', border: `1px solid ${neutral[100]}`, borderRadius: '14px', boxShadow: '0 2px 8px rgba(15,40,100,0.05)', ...sx }}>
      {(title || actions) && (
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, px: padding, pt: padding, pb: 1.5 }}>
          <Box sx={{ minWidth: 0 }}>
            {title && <Typography component="div" sx={{ fontSize: 15, fontWeight: 600, color: neutral[900] }}>{title}</Typography>}
            {description && <Typography variant="body2" sx={{ color: neutral[500], mt: 0.25 }}>{description}</Typography>}
          </Box>
          {actions}
        </Box>
      )}
      <Box sx={{ px: padding, pb: padding, pt: title || actions ? 0 : padding }}>{children}</Box>
    </Box>
  );
}
