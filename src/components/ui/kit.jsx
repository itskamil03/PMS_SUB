'use client';
/**
 * Small building blocks shared by the settings-style screens (design mockups):
 * pill tabs, toggle rows, tags, avatar initials, and the Reset / Save bar.
 */
import { Box, Button, Switch, Typography } from '@mui/material';
import { RotateCcw, Save } from 'lucide-react';
import { neutral, tints } from '@/theme/tokens';

/** Row of big pill tabs with icons; the active one is solid blue. */
export function TabPills({ tabs, value, onChange, sx }) {
  return (
    <Box role="tablist" sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', mb: 2.5, ...sx }}>
      {tabs.map((t) => {
        const on = t.key === value; const Icon = t.icon;
        return (
          <Box key={t.key} role="tab" aria-selected={on} tabIndex={0} onClick={() => onChange(t.key)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onChange(t.key)}
            sx={{ flex: '1 1 150px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, px: 2, minHeight: 46, borderRadius: '12px', cursor: 'pointer', fontSize: 13.5, fontWeight: 500, userSelect: 'none',
              color: on ? '#fff' : neutral[800], bgcolor: on ? '#1557D6' : '#fff', border: `1px solid ${on ? '#1557D6' : neutral[100]}`, boxShadow: on ? '0 4px 10px rgba(21,87,214,0.3)' : '0 1px 3px rgba(15,40,100,0.05)',
              '&:hover': { bgcolor: on ? '#1557D6' : '#F3F7FE' } }}>
            {Icon && <Icon size={18} />}{t.label}
          </Box>
        );
      })}
    </Box>
  );
}

/** Soft round icon badge, tinted like the KPI cards. */
export function IconBadge({ icon: Icon, tone = 'blue', size = 40 }) {
  const t = tints[tone] || tints.blue;
  return <Box sx={{ width: size, height: size, borderRadius: '50%', bgcolor: t.icon, color: t.fg, display: 'grid', placeItems: 'center', flexShrink: 0 }}><Icon size={Math.round(size * 0.5)} /></Box>;
}

/** Settings row: icon, title, description and a switch on the right. */
export function ToggleRow({ icon, tone = 'blue', title, description, checked, onChange, disabled, compact }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: compact ? 0.75 : 1.25, px: compact ? 0 : 1.5, borderRadius: '10px', ...(compact ? {} : { bgcolor: '#F7FAFE', border: `1px solid ${neutral[100]}`, mb: 1 }) }}>
      {icon && <IconBadge icon={icon} tone={tone} size={compact ? 32 : 40} />}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 500, fontSize: 13.5, lineHeight: 1.3 }}>{title}</Typography>
        {description && <Typography variant="body2" sx={{ color: neutral[600] }}>{description}</Typography>}
      </Box>
      <Switch checked={Boolean(checked)} onChange={(e) => onChange?.(e.target.checked)} disabled={disabled} slotProps={{ input: { 'aria-label': title } }} />
    </Box>
  );
}

/** Coloured rounded tag (roles, policy types, severities). `tone` is a key of tints or a custom {fg,bg}. */
const TAG_TONES = {
  blue: { fg: '#1557D6', bg: '#DCEAFD' }, purple: { fg: '#6D3FD6', bg: '#EAE0FB' }, green: { fg: '#15803D', bg: '#DDF3E5' },
  amber: { fg: '#C2610C', bg: '#FDE9CF' }, red: { fg: '#DC2626', bg: '#FCE0E0' }, pink: { fg: '#BE185D', bg: '#FCE3EF' }, grey: { fg: '#4F5668', bg: '#EDF0F5' },
};
export function Tag({ children, tone = 'blue' }) {
  const t = TAG_TONES[tone] || TAG_TONES.blue;
  return <Box component="span" sx={{ display: 'inline-block', px: 1.25, py: 0.3, borderRadius: '8px', fontSize: 12.5, fontWeight: 500, color: t.fg, bgcolor: t.bg, whiteSpace: 'nowrap' }}>{children}</Box>;
}

const AVATAR = ['#DCEAFD', '#EAE0FB', '#DDF3E5', '#FDE9CF', '#FCE0E0', '#FCE3EF'];
export function InitialsAvatar({ name, size = 34 }) {
  const parts = String(name || '?').split(/\s+/).filter(Boolean);
  const text = (parts[0]?.[0] || '?') + (parts[1]?.[0] || '');
  const i = [...String(name || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR.length;
  return <Box sx={{ width: size, height: size, borderRadius: '50%', bgcolor: AVATAR[i], color: '#2B3A67', display: 'grid', placeItems: 'center', fontSize: size * 0.36, fontWeight: 600, flexShrink: 0 }}>{text.toUpperCase()}</Box>;
}

/** Bottom bar used by every settings screen: Reset to default (left of Save) and Save. */
export function SaveBar({ onReset, onSave, busy, saveLabel = 'Save Settings', resetLabel = 'Reset to Default', onCancel, sx }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, mt: 3, ...sx }}>
      {onCancel && <Button variant="outlined" onClick={onCancel} sx={{ bgcolor: '#fff', color: neutral[900] }}>Cancel</Button>}
      {onReset && <Button variant="outlined" startIcon={<RotateCcw size={16} />} onClick={onReset} sx={{ bgcolor: '#fff', color: neutral[900] }}>{resetLabel}</Button>}
      <Button variant="contained" startIcon={<Save size={16} />} onClick={onSave} disabled={busy}>{busy ? 'Saving…' : saveLabel}</Button>
    </Box>
  );
}

/** Blue info strip ("About Activity Logs", "Policy Notes" …). */
export function InfoNote({ icon: Icon, title, children }) {
  return (
    <Box sx={{ display: 'flex', gap: 1.5, p: 2, borderRadius: '12px', bgcolor: '#EAF1FE', border: '1px solid #D5E3FC' }}>
      {Icon && <Icon size={22} color="#1557D6" style={{ flexShrink: 0, marginTop: 2 }} />}
      <Box><Typography sx={{ fontWeight: 600, fontSize: 13.5 }}>{title}</Typography><Typography variant="body2" sx={{ color: neutral[700] }} component="div">{children}</Typography></Box>
    </Box>
  );
}
