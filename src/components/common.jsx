'use client';
import { useState } from 'react';
import { Box, IconButton, LinearProgress, Tooltip, Typography } from '@mui/material';
import { Check, Copy } from 'lucide-react';
import { brand, fontMono, neutral } from '@/theme/tokens';
import { pct } from '@/lib/format';

export function CopyKey({ value, size = 'md' }) {
  const [done, setDone] = useState(false);
  if (!value) return <Typography component="span" sx={{ color: neutral[400] }}>—</Typography>;
  const copy = async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ } };
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
      <Box component="span" sx={{ fontFamily: fontMono, fontSize: size === 'lg' ? 16 : 12.5, fontWeight: 500, color: brand[800], letterSpacing: '0.02em' }}>{value}</Box>
      <Tooltip title={done ? 'Copied' : 'Copy key'}>
        <IconButton size="small" onClick={(e) => { e.stopPropagation(); copy(); }} aria-label="Copy activation key">{done ? <Check size={14} /> : <Copy size={14} />}</IconButton>
      </Tooltip>
    </Box>
  );
}

const PLAN_COLORS = { Basic: ['#1557D6', '#DCEAFD'], Professional: ['#6D3FD6', '#EAE0FB'], Enterprise: ['#C2610C', '#FDE9CF'] };
export function PlanChip({ name }) {
  if (!name) return <Typography component="span" sx={{ color: neutral[400] }}>—</Typography>;
  const [fg, bg] = PLAN_COLORS[name] || [neutral[600], neutral[50]];
  return <Box component="span" sx={{ px: 1, py: 0.25, borderRadius: '8px', fontSize: 12.5, fontWeight: 500, color: fg, bgcolor: bg }}>{name}</Box>;
}

/** Used / limit with a bar that turns amber at 80% and red at 100%. */
export function UsageBar({ label, used, limit, unit = '' }) {
  const p = pct(used, limit);
  const color = p >= 100 ? 'error' : p >= 80 ? 'warning' : 'primary';
  return (
    <Box sx={{ minWidth: 120 }}>
      {label && <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}><Typography variant="body2" sx={{ fontWeight: 500 }}>{label}</Typography><Typography variant="body2" sx={{ color: neutral[500] }}>{used}{unit} / {limit}{unit}</Typography></Box>}
      <LinearProgress variant="determinate" value={p} color={color} sx={{ height: 6, borderRadius: 3, bgcolor: neutral[50] }} />
      {!label && <Typography variant="caption" sx={{ color: neutral[500] }}>{used}{unit} / {limit}{unit} ({p}%)</Typography>}
    </Box>
  );
}

export function InfoRow({ label, children }) {
  return (
    <Box sx={{ display: 'flex', gap: 2, py: 0.75 }}>
      <Typography variant="body2" sx={{ width: 150, flexShrink: 0, color: neutral[500] }}>{label}</Typography>
      <Box sx={{ fontSize: 13, minWidth: 0, wordBreak: 'break-word' }}>{children || '—'}</Box>
    </Box>
  );
}

/** Plan colours used on plan cards and chips (mockup: Basic blue, Professional purple, Enterprise orange). */
export const PLAN_THEME = {
  Basic: { fg: '#1557D6', soft: '#DCEAFD', band: 'linear-gradient(135deg,#E3EEFE,#F1F7FF)' },
  Professional: { fg: '#6D3FD6', soft: '#EAE0FB', band: 'linear-gradient(135deg,#EDE4FC,#F6F1FF)' },
  Enterprise: { fg: '#C2610C', soft: '#FDE9CF', band: 'linear-gradient(135deg,#FDEBD3,#FFF6E8)' },
};
export const planTheme = (name) => PLAN_THEME[name] || { fg: '#1557D6', soft: '#DCEAFD', band: 'linear-gradient(135deg,#E3EEFE,#F1F7FF)' };

/** Blue numbered circle + title, used for the steps on the Assign Subscription form. */
export function StepTitle({ n, children }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
      <Box sx={{ width: 28, height: 28, borderRadius: '50%', bgcolor: '#1557D6', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 600 }}>{n}</Box>
      {children}
    </Box>
  );
}
