'use client';
/** Shared bits for the Admin users / Roles screens: module list, permission matrix, role tags, templates. */
import { useState } from 'react';
import { Box, Checkbox, IconButton, Typography } from '@mui/material';
import { ChevronDown, ChevronRight, Building2, Layers, KeyRound, CreditCard, Gauge, Bell, Users, Settings, Eye, Plus, Pencil, Trash2 } from 'lucide-react';
import { Tag } from '@/components/ui/kit';
import { neutral } from '@/theme/tokens';

export const MODULES = [
  { key: 'companies', label: 'Companies', icon: Building2 },
  { key: 'subscriptions', label: 'Subscriptions', icon: Layers },
  { key: 'licences', label: 'Licences & Activation', icon: KeyRound },
  { key: 'billing', label: 'Billing & Payments', icon: CreditCard },
  { key: 'usage', label: 'Usage & Limits', icon: Gauge },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'admin', label: 'Admin & Access', icon: Users },
  { key: 'settings', label: 'Settings', icon: Settings },
];
export const FLAGS = [
  { key: 'view', label: 'View', icon: Eye },
  { key: 'add', label: 'Create', icon: Plus },
  { key: 'edit', label: 'Edit', icon: Pencil },
  { key: 'delete', label: 'Delete', icon: Trash2 },
  { key: 'manage', label: 'Manage', icon: Settings },
];

export const makePerms = (fn) => Object.fromEntries(MODULES.map((m) => [m.key, Object.fromEntries(FLAGS.map((f) => [f.key, Boolean(fn(m.key, f.key))]))]));
export const blankPerms = () => makePerms(() => false);
export const fullPerms = () => makePerms(() => true);
/** Fill every module/flag so the matrix always has booleans. */
export const normalizePerms = (p) => makePerms((m, f) => p?.[m]?.[f]);
export const countFlags = (p) => MODULES.reduce((n, m) => n + FLAGS.filter((f) => p?.[m.key]?.[f.key]).length, 0);
export const isFull = (p) => countFlags(p) === MODULES.length * FLAGS.length;

export const TEMPLATES = [
  { key: 'full', label: 'Full access', build: fullPerms },
  { key: 'billing', label: 'Billing only', build: () => makePerms((m, f) => (m === 'billing' && f !== 'delete') || (m === 'companies' && f === 'view')) },
  { key: 'read', label: 'Read only', build: () => makePerms((m, f) => f === 'view') },
  { key: 'support', label: 'Support', build: () => makePerms((m, f) => (['companies', 'subscriptions', 'licences'].includes(m) && ['view', 'add', 'edit'].includes(f)) || (['usage', 'notifications'].includes(m) && f === 'view')) },
];

const ROLE_TONES = { 'super admin': 'blue', admin: 'green', manager: 'purple', support: 'amber', viewer: 'blue', auditor: 'grey', 'billing manager': 'pink' };
const FALLBACK = ['pink', 'green', 'purple', 'amber', 'blue'];
export const roleTone = (name) => {
  const k = String(name || '').trim().toLowerCase();
  if (ROLE_TONES[k]) return ROLE_TONES[k];
  return FALLBACK[[...k].reduce((a, c) => a + c.charCodeAt(0), 0) % FALLBACK.length];
};
export const RoleTag = ({ name }) => (name ? <Tag tone={roleTone(name)}>{name}</Tag> : <Typography component="span" sx={{ color: neutral[400] }}>—</Typography>);

/** Plain-language lines describing what a role can do, one per module that it can see. */
export function describePerms(p) {
  if (isFull(p)) return ['Full platform access'];
  return MODULES.filter((m) => p?.[m.key]?.view).map((m) => {
    const acts = FLAGS.filter((f) => p[m.key][f.key]).map((f) => f.label.toLowerCase());
    return `${m.label}: ${acts.join(', ')}`;
  });
}

/** Turning on Create/Edit/Delete/Manage also turns on View; turning View off clears the row. */
export function setFlag(perms, mod, flag, on) {
  const row = { ...perms[mod], [flag]: on };
  if (on && flag !== 'view') row.view = true;
  if (flag === 'view' && !on) FLAGS.forEach((f) => { row[f.key] = false; });
  return { ...perms, [mod]: row };
}

/** Matrix of modules x View / Create / Edit / Delete / Manage with row and column select-all. */
const FLAG_DESC = { view: 'See records and details', add: 'Create new records', edit: 'Change existing records', delete: 'Remove records', manage: 'Manage settings and special actions' };

export function PermissionMatrix({ perms, onChange, readOnly, dense }) {
  const [open, setOpen] = useState({});
  const rowAll = (m) => FLAGS.every((f) => perms[m][f.key]);
  const rowSome = (m) => FLAGS.some((f) => perms[m][f.key]);
  const colAll = (f) => MODULES.every((m) => perms[m.key][f]);
  const colSome = (f) => MODULES.some((m) => perms[m.key][f]);
  const everything = isFull(perms); const anything = countFlags(perms) > 0;
  const setRow = (m, on) => onChange(makePerms((mk, f) => (mk === m ? on : perms[mk][f])));
  const setCol = (f, on) => onChange(MODULES.reduce((acc, m) => setFlag(acc, m.key, f, on), perms));
  const setAll = (on) => onChange(on ? fullPerms() : blankPerms());
  const cell = { px: 1, py: dense ? 0.25 : 0.5, textAlign: 'center' };
  const head = { ...cell, fontSize: 12.5, fontWeight: 600, color: neutral[800], bgcolor: '#F1F5FB' };
  return (
    <Box sx={{ overflowX: 'auto', border: `1px solid ${neutral[100]}`, borderRadius: '12px' }}>
      <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
        <thead>
          <tr>
            <Box component="th" sx={{ ...head, width: 44 }}><Checkbox size="small" disabled={readOnly} checked={everything} indeterminate={anything && !everything} onChange={(e) => setAll(e.target.checked)} slotProps={{ input: { 'aria-label': 'Select all permissions' } }} /></Box>
            <Box component="th" sx={{ ...head, textAlign: 'left' }}>Module / Feature</Box>
            <Box component="th" sx={{ ...head, width: 36 }} aria-label="Expand" />
            {FLAGS.map((f) => { const Icon = f.icon; return (
              <Box component="th" key={f.key} sx={head}>
                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}><Icon size={14} />{f.label}</Box>
                <Box><Checkbox size="small" disabled={readOnly} checked={colAll(f.key)} indeterminate={colSome(f.key) && !colAll(f.key)} onChange={(e) => setCol(f.key, e.target.checked)} slotProps={{ input: { 'aria-label': `Select all ${f.label}` } }} /></Box>
              </Box>
            ); })}
          </tr>
        </thead>
        <tbody>
          {MODULES.map((m) => { const Icon = m.icon; const isOpen = Boolean(open[m.key]); return ([
            <Box component="tr" key={m.key} sx={{ borderTop: `1px solid ${neutral[100]}` }}>
              <Box component="td" sx={cell}><Checkbox size="small" disabled={readOnly} checked={rowAll(m.key)} indeterminate={rowSome(m.key) && !rowAll(m.key)} onChange={(e) => setRow(m.key, e.target.checked)} slotProps={{ input: { 'aria-label': `All ${m.label} permissions` } }} /></Box>
              <Box component="td" sx={{ ...cell, textAlign: 'left' }}><Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, fontWeight: 500, fontSize: 13 }}><Icon size={18} color="#1557D6" />{m.label}</Box></Box>
              <Box component="td" sx={cell}><IconButton size="small" aria-expanded={isOpen} aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${m.label}`} onClick={() => setOpen((o) => ({ ...o, [m.key]: !o[m.key] }))}>{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</IconButton></Box>
              {FLAGS.map((f) => (
                <Box component="td" key={f.key} sx={cell}><Checkbox size="small" disabled={readOnly} checked={perms[m.key][f.key]} onChange={(e) => onChange(setFlag(perms, m.key, f.key, e.target.checked))} slotProps={{ input: { 'aria-label': `${m.label} ${f.label}` } }} /></Box>
              ))}
            </Box>,
            isOpen && (
              <Box component="tr" key={`${m.key}-x`} sx={{ bgcolor: '#FAFCFF' }}>
                <td />
                <Box component="td" colSpan={FLAGS.length + 2} sx={{ px: 1, py: 1 }}>
                  <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' } }}>
                    {FLAGS.map((f) => (
                      <Box key={f.key} sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 12.5, color: perms[m.key][f.key] ? neutral[800] : neutral[400] }}>
                        <Checkbox size="small" checked={perms[m.key][f.key]} disabled sx={{ p: 0 }} slotProps={{ input: { 'aria-label': `${m.label} ${f.label} status` } }} /><b>{f.label}</b> - {FLAG_DESC[f.key]}
                      </Box>
                    ))}
                  </Box>
                </Box>
              </Box>
            ),
          ]); })}
        </tbody>
      </Box>
    </Box>
  );
}

/** "View (9), Create (6) ..." counts of selected modules per action. */
export function PermissionSummary({ perms }) {
  const parts = FLAGS.map((f) => `${f.label} (${MODULES.filter((m) => perms[m.key][f.key]).length})`);
  return <>{parts.join(', ')} modules</>;
}
