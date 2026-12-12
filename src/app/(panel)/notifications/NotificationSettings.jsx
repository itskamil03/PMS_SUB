'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, InputAdornment, ListItemIcon, Menu, MenuItem, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { AlertTriangle, Bell, CalendarClock, CalendarDays, ChevronRight, Clock, Copy, CreditCard, Database, Eye, Globe, Info, KeyRound, Layers, LayoutGrid, Mail, MoreVertical, Monitor, Pencil, Play, Plus, Power, RotateCcw, Save, Search, Send, Settings, Share2, Trash2, TrendingUp, User, Users } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, Panel } from '@/components/ui';
import { IconBadge, InfoNote, SaveBar, TabPills, Tag, ToggleRow } from '@/components/ui/kit';
import { Field } from '@/components/Form';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { useAuth } from '@/contexts/AuthContext';
import { useConfig } from '@/hooks/useConfig';
import { useStore } from '@/hooks/useStore';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDate, fmtDateTime } from '@/lib/format';
import RichTextEditor, { isEmptyHtml, sanitizeHtml, toHtml } from './RichTextEditor';
import { NOTIFICATION_TYPES } from '@/lib/alerts';
import { NOTIFICATIONS_CHANGED } from '@/hooks/useAlertCount';
import { neutral } from '@/theme/tokens';

const TABS = [
  { key: 'general', label: 'General Settings', icon: Settings, title: 'Notification Settings', description: 'Configure notification preferences, channels and automated alerts for the platform.' },
  { key: 'alerts', label: 'Alert Configuration', icon: Bell, title: 'Alert Configuration', description: 'Choose which alerts appear on the Notifications dashboard and when expiry reminders start.' },
  { key: 'templates', label: 'Notification Templates', icon: Mail, title: 'Notification Templates', description: 'Create and manage email and in-app notification templates with dynamic placeholders.' },
  { key: 'recipients', label: 'Recipient & Channels', icon: Users, title: 'Recipient & Channels', description: 'Manage who receives notifications and through which channels (Email and In-App).' },
  { key: 'schedule', label: 'Schedule & Reminders', icon: Clock, title: 'Schedule & Reminders', description: 'Configure automatic schedules and reminder rules for subscription, licence, payment and usage notifications.' },
];
const KEYS = ['licence', 'subscription', 'payment', 'usage', 'system'];
const TYPE_ICON = { licence: KeyRound, subscription: Layers, payment: CreditCard, usage: TrendingUp, system: Settings };
const TYPE_TONE = { Licence: 'blue', Subscription: 'purple', Payment: 'green', Usage: 'amber', System: 'grey' };
const GROUPS = [['company_admin', 'Company Admin', Users], ['billing_contact', 'Billing Contact', Monitor], ['licence_admin', 'Licence Admin', KeyRound], ['usage_monitor', 'Usage Monitor', TrendingUp], ['platform_admin', 'Platform Admin', Settings]];
const PLACEHOLDERS = [['company_name', 'Company name'], ['plan_name', 'Subscription plan name'], ['expiry_date', 'Subscription expiry date'], ['days_remaining', 'Days until expiry'], ['licence_key', 'Licence key'], ['invoice_number', 'Invoice number'], ['amount', 'Invoice / payment amount'], ['usage_percent', 'Current usage percentage'], ['limit', 'Plan limit (e.g., Users, Storage)'], ['support_email', 'Support email'], ['support_phone', 'Support phone number'], ['app_url', 'Application login URL']];
const REMINDER_SCHEDULES = ['30, 15, 7, 3, 1 Days Before', '30, 15, 7, 1 Days Before', '15, 7, 3, 1 Days Before', '15, 7, 3 Days Before Expiry', '7, 3, 1 Days Before', '7 Days Before', 'When usage reaches 80%', 'When usage reaches 90%', 'Immediately (On Reaching)', 'Immediately (On Payment)', '1 Day Before & On Day'];
const nextId = (rows) => rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
const swap = (rows, id, patch) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r));
const noBorder = { border: 0, padding: 0, margin: 0, minWidth: 0 };

const sampleData = (c) => {
  const d = new Date(); d.setDate(d.getDate() + 7);
  return { company_name: 'Sample Company Pvt. Ltd.', plan_name: 'Professional', expiry_date: fmtDate(d.toISOString().slice(0, 10)), days_remaining: '7', licence_key: 'VD-PM-XXXX-XXXX-XXXX', invoice_number: 'INV-2026-0001', amount: '₹10,000', usage_percent: '90%', limit: '100 users', support_email: c.support_email, support_phone: c.support_phone, app_url: c.app_url };
};
const render = (text, data) => String(text || '').replace(/\{\{(\w+)\}\}/g, (m, k) => (k in data ? data[k] : m));
const escHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Body is stored as sanitised HTML (older templates are plain text): fill the placeholders and render it safely. */
const renderHtml = (body, data) => sanitizeHtml(render(toHtml(body), Object.fromEntries(Object.entries(data).map(([k, v]) => [k, escHtml(v)]))));

/** Branded e-mail rendering of a template. With `raw` the placeholders stay visible (in bold); otherwise they are filled with sample data. */
function TemplatePreview({ subject, body, action, data, raw }) {
  const text = toHtml(body);
  const html = raw ? sanitizeHtml(text.replace(/\{\{(\w+)\}\}/g, '<b>{{$1}}</b>')) : renderHtml(body, data);
  const signed = /regards/i.test(text) ? html : `${html}<p>Regards,<br><b>Venturing Digitally Team</b></p>`;
  return (
    <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '12px', p: 2.5, bgcolor: '#fff', backgroundImage: 'linear-gradient(135deg, rgba(21,87,214,0.07), rgba(255,255,255,0) 35%)' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1.5 }}>
        <img src="/collapsedlogo.jpeg" alt="" style={{ width: 38, height: 38, objectFit: 'contain' }} />
        <Box><Typography sx={{ fontWeight: 600, fontSize: 15.5, color: '#0A1E4F', lineHeight: 1.2 }}>Venturing Digitally<sup>®</sup></Typography>
          <Typography variant="body2" sx={{ color: neutral[600], fontSize: 12 }}>Project Management Software</Typography></Box>
      </Box>
      <Typography sx={{ fontWeight: 600, mb: 1.5, fontSize: 13.5 }}>Subject: {raw ? subject : render(subject, data)}</Typography>
      <Box sx={{ fontSize: 13, lineHeight: 1.6, '& ul, & ol': { pl: 3, my: 0.5 }, '& p': { my: 1 }, '& h3': { fontSize: 15, fontWeight: 600, my: 0.5 }, '& a': { color: '#1557D6' } }} dangerouslySetInnerHTML={{ __html: signed }} />
      {action && <Box sx={{ mt: 2, textAlign: 'center' }}><Box component="span" sx={{ display: 'inline-block', px: 5, py: 1, borderRadius: '8px', bgcolor: '#1557D6', color: '#fff', fontWeight: 500 }}>{action}</Box></Box>}
    </Box>
  );
}

const Check2 = ({ checked, onChange, label }) => <Checkbox size="small" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} slotProps={{ input: { 'aria-label': label } }} />;
const Head = ({ icon: Icon, title, description, info }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
    <Icon size={22} color="#1557D6" />
    <Box><Typography component="div" sx={{ fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 0.75 }}>{title}{info && <Tooltip title={info} arrow slotProps={{ tooltip: { sx: { fontSize: 12, maxWidth: 420 } } }}><span style={{ display: 'inline-flex', cursor: 'help' }}><Info size={15} color="#1557D6" aria-label="What runs automatically" /></span></Tooltip>}</Typography>{description && <Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>{description}</Typography>}</Box>
  </Box>
);
const twoCol = { display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' };

/* ───────────────────────────── General ───────────────────────────── */
/** Coloured percentage pill; click it to edit the value inline. */
function PercentPill({ value, bg, fg, label, onChange }) {
  const [editing, setEditing] = useState(false); const [text, setText] = useState(String(value));
  const commit = () => { const n = Math.max(1, Math.min(100, Number(text) || Number(value))); setEditing(false); onChange(n); };
  if (editing) {
    return <TextField size="small" type="number" autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }}
      sx={{ width: 100, '& input': { bgcolor: bg, color: fg, fontWeight: 600, borderRadius: 1 } }} slotProps={{ input: { endAdornment: <InputAdornment position="end">%</InputAdornment> }, htmlInput: { min: 1, max: 100, 'aria-label': `${label} percent` } }} />;
  }
  return (
    <Tooltip title="Click to edit"><Box component="button" type="button" aria-label={`${label} percent: ${value}%. Click to edit`} onClick={() => { setText(String(value)); setEditing(true); }}
      sx={{ border: 0, cursor: 'pointer', fontFamily: 'inherit', px: 1.75, py: 0.5, borderRadius: '999px', bgcolor: bg, color: fg, fontWeight: 600, fontSize: 13, minWidth: 64 }}>{value}%</Box></Tooltip>
  );
}

const TAB_KEYS = {
  general: ['system_enabled', 'email_enabled', 'inapp_enabled', 'all_companies_enabled', 'language', 'retention_days', 'daily_summary', 'include_company_admins', 'types', 'usage_thresholds'],
  alerts: ['expiry_reminder_days', 'alert_overdue_invoices', 'alert_suspended_licences', 'alert_awaiting_activation', 'alert_recent_payments', 'support_email', 'support_phone', 'app_url'],
  recipients: ['email_channel', 'inapp_channel', 'recipient_rules', 'matrix'],
  schedule: ['reminder_rules', 'schedules', 'schedule'],
};

function General({ cfg, set }) {
  const v = cfg.value;
  const setType = (k, patch) => set('types', { ...v.types, [k]: { ...v.types[k], ...patch } });
  const setTh = (k, patch) => set('usage_thresholds', { ...v.usage_thresholds, [k]: { ...v.usage_thresholds[k], ...patch } });
  const TH = [['first', 'First Alert', Clock, '#DCEAFD', '#1557D6'], ['second', 'Second Alert', AlertTriangle, '#FDE9CF', '#C2610C'], ['limit', 'Limit Reached', AlertTriangle, '#FCE0E0', '#DC2626']];
  return (
    <Box sx={twoCol}>
      <Box>
        <Panel title={<Head icon={Settings} title="General Notification Settings" />} sx={{ mb: 2.5 }}>
          <ToggleRow icon={Bell} title="Enable System Notifications" description="Turn on/off all system generated notifications." checked={v.system_enabled} onChange={(x) => set('system_enabled', x)} />
          <ToggleRow icon={Mail} title="Email Notifications" description="Send notifications to registered company email addresses." checked={v.email_enabled} onChange={(x) => set('email_enabled', x)} />
          <ToggleRow icon={Monitor} title="In-App Notifications" description="Show notifications inside the admin and company portals." checked={v.inapp_enabled} onChange={(x) => set('inapp_enabled', x)} />
          <ToggleRow icon={Users} title="Notification for All Companies" description="Send common announcements to all subscribed companies." checked={v.all_companies_enabled} onChange={(x) => set('all_companies_enabled', x)} />
        </Panel>
        <Panel title={<Head icon={LayoutGrid} title="Default Notification Preferences" />}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}><IconBadge icon={Globe} size={34} /><Typography sx={{ flex: 1, fontWeight: 500 }}>Default Notification Language</Typography>
            <TextField select size="small" value={v.language} onChange={(e) => set('language', e.target.value)} sx={{ width: 170 }}>{['English', 'Hindi'].map((l) => <MenuItem key={l} value={l}>{l}</MenuItem>)}</TextField></Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}><IconBadge icon={Database} size={34} /><Typography sx={{ flex: 1, fontWeight: 500 }}>Notification Retention (Keep for)</Typography>
            <TextField select size="small" value={v.retention_days} onChange={(e) => set('retention_days', Number(e.target.value))} sx={{ width: 170 }}>{[30, 60, 90, 180, 365].map((d) => <MenuItem key={d} value={d}>{d} Days</MenuItem>)}</TextField></Box>
          <ToggleRow compact icon={CalendarDays} title="Send Daily Summary" description="Send a summary of key notifications once per day." checked={v.daily_summary} onChange={(x) => set('daily_summary', x)} />
          <ToggleRow compact icon={User} title="Include Company Admins" description="Also send notifications to company administrators (as per company settings)." checked={v.include_company_admins} onChange={(x) => set('include_company_admins', x)} />
        </Panel>
      </Box>
      <Box>
        <Panel title={<Head icon={Bell} title="Notification Types & Automation" />} sx={{ mb: 2.5 }} padding={2}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 760 }}>
              <TableHead><TableRow><TableCell>Notification Type</TableCell><TableCell>Trigger (When to Send)</TableCell><TableCell align="center">Email</TableCell><TableCell align="center">In-App</TableCell><TableCell align="center">Enabled</TableCell></TableRow></TableHead>
              <TableBody>
                {KEYS.map((k) => { const t = v.types[k]; const Icon = TYPE_ICON[k]; return (
                  <TableRow key={k}>
                    <TableCell sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Icon size={18} color="#1557D6" />{t.label}</Box></TableCell>
                    <TableCell sx={{ fontSize: 12.5, color: neutral[700], whiteSpace: 'nowrap' }}>{t.trigger}</TableCell>
                    <TableCell align="center"><Check2 checked={t.email} onChange={(x) => setType(k, { email: x })} label={`${t.label} email`} /></TableCell>
                    <TableCell align="center"><Check2 checked={t.inapp} onChange={(x) => setType(k, { inapp: x })} label={`${t.label} in-app`} /></TableCell>
                    <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}><Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}><Switch size="small" checked={t.enabled !== false} onChange={(e) => setType(k, { enabled: e.target.checked })} slotProps={{ input: { 'aria-label': `${t.label} enabled` } }} /><Tag tone={t.enabled !== false ? 'green' : 'grey'}>{t.enabled !== false ? 'Enabled' : 'Disabled'}</Tag></Box></TableCell>
                  </TableRow>); })}
              </TableBody>
            </Table>
          </Box>
        </Panel>
        <Panel title={<Head icon={Clock} title="Alert Thresholds (Usage)" description="Configure when to send usage limit alerts to companies." />}>
          {TH.map(([k, label, Icon, bg, fg]) => (
            <Box key={k} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}>
              <Icon size={20} color={fg} /><Typography sx={{ fontWeight: 500, width: 110, whiteSpace: 'nowrap' }}>{label}</Typography>
              <PercentPill value={v.usage_thresholds[k].percent} bg={bg} fg={fg} label={label} onChange={(n) => setTh(k, { percent: n })} />
              <Typography variant="body2" sx={{ flex: 1 }}>of plan limit usage.</Typography>
              <Switch checked={v.usage_thresholds[k].enabled !== false} onChange={(e) => setTh(k, { enabled: e.target.checked })} slotProps={{ input: { 'aria-label': `${label} enabled` } }} />
            </Box>
          ))}
        </Panel>
      </Box>
    </Box>
  );
}

/* ───────────────────────────── Alert configuration ───────────────────────────── */
function Alerts({ cfg, set }) {
  const v = cfg.value; const days = v.expiry_reminder_days || [];
  const toggleDay = (d) => set('expiry_reminder_days', days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort((a, b) => b - a));
  return (
    <Box sx={twoCol}>
      <Panel title={<Head icon={Bell} title="Alerts on the dashboard" description="These alerts are worked out live from your data and shown on the Notifications dashboard." />}>
        <ToggleRow icon={CreditCard} tone="red" title="Overdue invoices" description="Show an Action Required alert when an invoice is past its due date." checked={v.alert_overdue_invoices !== false} onChange={(x) => set('alert_overdue_invoices', x)} />
        <ToggleRow icon={KeyRound} tone="red" title="Suspended licences" description="Show an Action Required alert for every suspended licence." checked={v.alert_suspended_licences !== false} onChange={(x) => set('alert_suspended_licences', x)} />
        <ToggleRow icon={KeyRound} tone="blue" title="Waiting for activation" description="Show an informational alert when a client has not entered the activation key." checked={v.alert_awaiting_activation !== false} onChange={(x) => set('alert_awaiting_activation', x)} />
        <ToggleRow icon={CreditCard} tone="green" title="Payments received" description="Show an informational alert for payments recorded in the last 30 days." checked={v.alert_recent_payments !== false} onChange={(x) => set('alert_recent_payments', x)} />
      </Panel>
      <Box>
        <Panel title={<Head icon={CalendarClock} title="Expiry reminder days" description="Start alerting this many days before a subscription expires." />} sx={{ mb: 2.5 }}>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
            {[60, 45, 30, 15, 7, 3, 1].map((d) => <Chip key={d} label={`${d} day${d === 1 ? '' : 's'}`} clickable color={days.includes(d) ? 'primary' : 'default'} variant={days.includes(d) ? 'filled' : 'outlined'} onClick={() => toggleDay(d)} />)}
          </Box>
          <Typography variant="body2" sx={{ color: neutral[600] }}>An alert appears once a subscription is within the largest selected number of days ({days.length ? Math.max(...days) : 'none selected'}). With 7 days or fewer left it becomes Action Required; before that it is a Reminder.</Typography>
        </Panel>
        <Panel title={<Head icon={Mail} title="Template defaults" description="Used for the support email, support phone and app URL placeholders in templates." />}>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Field label="Support email" name="support_email" value={v.support_email} onChange={(_, x) => set('support_email', x)} />
            <Field label="Support phone" name="support_phone" value={v.support_phone} onChange={(_, x) => set('support_phone', x)} />
            <Field label="Application login URL" name="app_url" value={v.app_url} onChange={(_, x) => set('app_url', x)} />
          </Box>
        </Panel>
      </Box>
    </Box>
  );
}

/* ───────────────────────────── Templates ───────────────────────────── */
const BLANK = { id: null, name: '', type: 'Subscription', email: true, inapp: true, enabled: true, subject: '', body: '', action: '' };

function Templates({ cfg, store, canEdit }) {
  const toast = useToast(); const confirm = useConfirm();
  const { rows, loading, error } = store;
  const [selId, setSelId] = useState(null); const [draft, setDraft] = useState(null);
  const [q, setQ] = useState(''); const [type, setType] = useState('');
  const [errors, setErrors] = useState({}); const [busy, setBusy] = useState(false); const [preview, setPreview] = useState(false);
  const [menu, setMenu] = useState(null);
  const focus = useRef('body'); const editorRef = useRef(null); const subjectRef = useRef(null);
  const current = draft || (rows.find((r) => r.id === selId) ?? rows[0] ?? null);
  const base = rows.find((r) => r.id === (current?.id ?? -1));
  const list = rows.filter((r) => (!type || r.type === type) && (!q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase())));
  const pick = (r) => { setSelId(r.id); setDraft(null); setErrors({}); };
  const edit = (patch) => setDraft({ ...current, ...patch });
  const dirty = Boolean(draft) && JSON.stringify(draft) !== JSON.stringify(base || BLANK);

  const insert = (key) => {
    const token = `{{${key}}}`;
    if (focus.current !== 'subject') { editorRef.current?.insertText(token); return; }
    const el = subjectRef.current; const text = current.subject || '';
    const a = el?.selectionStart ?? text.length; const b = el?.selectionEnd ?? text.length;
    edit({ subject: text.slice(0, a) + token + text.slice(b) });
    setTimeout(() => { el?.focus(); el?.setSelectionRange(a + token.length, a + token.length); }, 0);
  };
  const hasDefault = Boolean(base?.default_body) && base.default_body !== undefined;
  const resetToDefault = async () => {
    if (!hasDefault) { setDraft(null); setErrors({}); return; }
    if (!(await confirm({ title: 'Reset to default?', message: `"${base.name}" will go back to its original subject and message. Your edits will be lost.`, confirmLabel: 'Reset to Default' }))) return;
    setBusy(true);
    try { await store.update(base.id, { subject: base.default_subject ?? base.subject, body: base.default_body }); setDraft(null); setErrors({}); toast.success('Template reset to its default text'); } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(false); }
  };
  const validate = () => {
    const e = {};
    if (!current.name.trim()) e.name = 'Enter a template name.';
    if (!current.subject.trim()) e.subject = 'Enter a subject.';
    if (isEmptyHtml(current.body)) e.body = 'Enter the message.';
    if (!current.email && !current.inapp) e.channels = 'Choose at least one channel.';
    setErrors(e); return !Object.keys(e).length;
  };
  /** asNew: "Save Template" stores the current text as a new template (a copy); otherwise the template is updated. */
  const save = async (asNew) => {
    if (!validate()) return;
    setBusy(true);
    try {
      const { id, created_at: _c, default_subject: _ds, default_body: _db, ...rest } = current;
      const body = { ...rest, body: sanitizeHtml(toHtml(current.body)) };
      if (asNew && id) { const clash = rows.some((r) => r.name.trim().toLowerCase() === body.name.trim().toLowerCase()); if (clash) body.name = `${body.name.trim()} (copy)`; }
      const r = id && !asNew ? await store.update(id, body) : await store.create(body);
      setSelId(r.id); setDraft(null); toast.success(id && !asNew ? 'Template updated' : 'Template saved');
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(false); }
  };
  const flip = async (r) => { try { await store.update(r.id, { enabled: !r.enabled }); } catch (err) { toast.error(getErrorMessage(err)); } };
  const del = async (r) => {
    if (!(await confirm({ title: 'Delete template?', message: `"${r.name}" will be removed.`, confirmLabel: 'Delete', danger: true }))) return;
    try { await store.remove(r.id); setSelId(null); setDraft(null); toast.success('Template deleted'); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const copy = async (r) => {
    try { const { id: _id, created_at: _c, ...rest } = r; const n = await store.create({ ...rest, name: `${r.name} (copy)` }); setSelId(n.id); setDraft(null); toast.success('Template duplicated'); } catch (err) { toast.error(getErrorMessage(err)); }
  };

  if (error) return <ErrorState message={error} onRetry={store.reload} />;
  return (
    <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 6fr) minmax(0, 7fr)' }, alignItems: 'start' }}>
      <Panel padding={2} title={<Head icon={Mail} title={`Templates (${rows.length})`} />} actions={canEdit && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => { setSelId(null); setDraft({ ...BLANK }); setErrors({}); }}>Create Template</Button>}>
        <Box sx={{ display: 'flex', gap: 1, mb: 1.5 }}>
          <TextField size="small" fullWidth placeholder="Search template by name..." value={q} onChange={(e) => setQ(e.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} /></InputAdornment> } }} />
          <TextField select size="small" value={type} onChange={(e) => setType(e.target.value)} sx={{ minWidth: 130 }} slotProps={{ select: { displayEmpty: true } }}><MenuItem value="">All Types</MenuItem>{NOTIFICATION_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</TextField>
        </Box>
        {!loading && list.length === 0 ? <EmptyState title="No templates found" /> : (
          <Box sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: 520 }}>
            <TableHead><TableRow><TableCell>Template Name</TableCell><TableCell>Type</TableCell><TableCell align="center">Channel</TableCell><TableCell align="center">Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
            <TableBody>
              {list.map((r) => (
                <TableRow key={r.id} hover selected={current?.id === r.id} onClick={() => pick(r)} sx={{ cursor: 'pointer' }}>
                  <TableCell sx={{ fontWeight: 500, fontSize: 12.5, whiteSpace: 'nowrap' }}>{r.name}</TableCell>
                  <TableCell><Tag tone={TYPE_TONE[r.type]}>{r.type}</Tag></TableCell>
                  <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>{r.email && <Mail size={16} style={{ marginRight: 6 }} aria-label="Email" />}{r.inapp && <Monitor size={16} aria-label="In-app" />}</TableCell>
                  <TableCell align="center" onClick={(e) => e.stopPropagation()}><Switch size="small" checked={r.enabled !== false} disabled={!canEdit} onChange={() => flip(r)} slotProps={{ input: { 'aria-label': `${r.name} enabled` } }} /></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                    <IconButton size="small" aria-label="Edit template" onClick={() => pick(r)}><Pencil size={15} /></IconButton>
                    {canEdit && <IconButton size="small" aria-label="More actions" onClick={(e) => setMenu({ el: e.currentTarget, row: r })}><MoreVertical size={15} /></IconButton>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </Box>
        )}
        <Menu anchorEl={menu?.el} open={Boolean(menu)} onClose={() => setMenu(null)}>
          <MenuItem onClick={() => { const r = menu.row; setMenu(null); copy(r); }}><ListItemIcon><Copy size={16} /></ListItemIcon>Duplicate</MenuItem>
          <MenuItem sx={{ color: 'error.main' }} onClick={() => { const r = menu.row; setMenu(null); del(r); }}><ListItemIcon sx={{ color: 'error.main' }}><Trash2 size={16} /></ListItemIcon>Delete</MenuItem>
        </Menu>
      </Panel>
      {current && (
        <Panel padding={2.5} title={<Head icon={Pencil} title={current.id ? 'Edit Template' : 'New Template'} />} actions={<Button variant="outlined" startIcon={<Eye size={16} />} onClick={() => setPreview(true)} sx={{ bgcolor: '#fff', color: neutral[900] }}>Preview</Button>}>
          <fieldset disabled={!canEdit} style={noBorder}>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '2fr 1.4fr auto' }, alignItems: 'start', mb: 2 }}>
              <Field label="Template Name" name="name" required value={current.name} onChange={(_, x) => edit({ name: x })} errors={errors} />
              <Field label="Notification Type" name="type" required select value={current.type} onChange={(_, x) => edit({ type: x })}>{NOTIFICATION_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</Field>
              <Box><Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5 }}>Channels <Box component="span" sx={{ color: 'error.main' }}>*</Box></Typography>
                <FormControlLabel control={<Checkbox size="small" checked={Boolean(current.email)} onChange={(e) => edit({ email: e.target.checked })} />} label="Email" />
                <FormControlLabel control={<Checkbox size="small" checked={Boolean(current.inapp)} onChange={(e) => edit({ inapp: e.target.checked })} />} label="In-App" />
                {errors.channels && <Typography variant="caption" color="error" display="block">{errors.channels}</Typography>}</Box>
            </Box>
            <Box sx={{ mb: 2 }}><Field label="Subject (Email)" name="subject" required value={current.subject} onChange={(_, x) => edit({ subject: x })} errors={errors} inputRef={subjectRef} onFocus={() => { focus.current = 'subject'; }} /></Box>
            <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5 }}>Message Template (preview)</Typography>
            <Box sx={{ mb: 2 }}><TemplatePreview raw subject={current.subject} body={current.body} action={current.action} data={sampleData(cfg.value)} /></Box>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 270px' } }}>
              <Box>
                <Box onFocusCapture={() => { focus.current = 'body'; }}>
                  <RichTextEditor label="Edit message" value={current.body} onChange={(html) => { if (html !== toHtml(current.body)) edit({ body: html }); }} variables={PLACEHOLDERS.map(([k]) => k)} editorRef={editorRef} disabled={!canEdit} error={Boolean(errors.body)} minHeight={160} />
                  {errors.body && <Typography variant="caption" color="error" display="block" sx={{ mt: 0.5 }}>{errors.body}</Typography>}
                </Box>
                <Box sx={{ mt: 1.5 }}><Field label="Button label (optional)" name="action" value={current.action} onChange={(_, x) => edit({ action: x })} placeholder="e.g. Renew Subscription" /></Box>
              </Box>
              <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '12px', p: 1.5, bgcolor: '#FAFCFF' }}>
                <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 0.5 }}>{'{ }'} Available Placeholders</Typography>
                <Typography variant="caption" sx={{ color: neutral[500], display: 'block', mb: 1 }}>Click to insert at the cursor.</Typography>
                <Table size="small" sx={{ '& td': { border: 0, py: 0.4, px: 0.5 } }}>
                  <TableBody>
                    {PLACEHOLDERS.map(([k, d]) => (
                      <TableRow key={k}>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}><Box component="button" type="button" title="Click to insert" onClick={() => insert(k)} sx={{ border: 0, cursor: 'pointer', px: 0.75, py: 0.25, borderRadius: '6px', bgcolor: '#DCEAFD', color: '#1557D6', fontSize: 11, fontWeight: 500, fontFamily: 'inherit' }}>{`{{${k}}}`}</Box></TableCell>
                        <TableCell sx={{ fontSize: 11.5, color: neutral[600], lineHeight: 1.2 }}>{d}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </Box>
          </fieldset>
          {canEdit && (
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, mt: 2.5, flexWrap: 'wrap' }}>
              <Tooltip title={hasDefault ? 'Restore the original subject and message of this template' : 'Discard your unsaved changes'}><span><Button variant="outlined" startIcon={<RotateCcw size={16} />} disabled={busy || (!hasDefault && !dirty)} onClick={resetToDefault} sx={{ bgcolor: '#fff', color: neutral[900] }}>Reset to Default</Button></span></Tooltip>
              <Tooltip title="Save the current text as a new template (a copy)"><span><Button variant="outlined" startIcon={<Save size={16} />} disabled={busy} onClick={() => save(true)} sx={{ bgcolor: '#fff', color: neutral[900] }}>Save Template</Button></span></Tooltip>
              {current.id && <Button variant="contained" startIcon={<Save size={16} />} disabled={busy || !dirty} onClick={() => save(false)}>Update Template</Button>}
            </Box>
          )}
          <Dialog open={preview} onClose={() => setPreview(false)} fullWidth maxWidth="sm">
            <DialogTitle>Preview: {current.name || 'Template'}</DialogTitle>
            <DialogContent><Typography variant="caption" sx={{ color: neutral[500], display: 'block', mb: 1 }}>Placeholders are filled with sample data.</Typography><TemplatePreview subject={current.subject} body={current.body} action={current.action} data={sampleData(cfg.value)} /></DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={() => setPreview(false)}>Close</Button></DialogActions>
          </Dialog>
        </Panel>
      )}
    </Box>
  );
}

/* ───────────────────────────── Recipients & channels ───────────────────────────── */
function RecipientDialog({ rule, onClose, onSave }) {
  const [f, setF] = useState(rule); const [err, setErr] = useState({});
  const set = (k, x) => setF((s) => ({ ...s, [k]: x }));
  const ok = () => { const e = {}; ['group', 'applies_to', 'recipients'].forEach((k) => { if (!String(f[k] || '').trim()) e[k] = 'Required.'; }); setErr(e); if (!Object.keys(e).length) onSave(f); };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{rule.id ? 'Edit Recipient Rule' : 'Add Recipient Rule'}</DialogTitle>
      <DialogContent><Box sx={{ display: 'grid', gap: 2, pt: 1 }}>
        <Field label="Recipient Group" name="group" required value={f.group} onChange={set} errors={err} />
        <Field label="Applies To" name="applies_to" required value={f.applies_to} onChange={set} errors={err} helper="For example: All Notifications, or Subscription, Payment" />
        <Field label="Recipients" name="recipients" required value={f.recipients} onChange={set} errors={err} />
        <FormControlLabel control={<Switch checked={f.enabled !== false} onChange={(e) => set('enabled', e.target.checked)} />} label="Enabled" />
      </Box></DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose}>Cancel</Button><Button variant="contained" onClick={ok}>Save</Button></DialogActions>
    </Dialog>
  );
}

function Recipients({ cfg, set, canEdit }) {
  const toast = useToast(); const confirm = useConfirm(); const { user } = useAuth();
  const v = cfg.value; const em = v.email_channel; const ia = v.inapp_channel;
  const [dlg, setDlg] = useState(null); const [test, setTest] = useState(false); const [to, setTo] = useState(''); const [tested, setTested] = useState(false); const [busy, setBusy] = useState(false); const [integrated, setIntegrated] = useState(false);
  useEffect(() => { let live = true; api.get('/integrations/email').then((d) => { if (live) setIntegrated(Boolean(d?.configured && d?.enabled)); }).catch(() => {}); return () => { live = false; }; }, []);
  const connected = tested || integrated;
  const setEm = (patch) => set('email_channel', { ...em, ...patch }); const setIa = (patch) => set('inapp_channel', { ...ia, ...patch });
  const rules = v.recipient_rules || [];
  const saveRule = (r) => { set('recipient_rules', r.id ? swap(rules, r.id, r) : [...rules, { ...r, id: nextId(rules) }]); setDlg(null); };
  const delRule = async (r) => { if (await confirm({ title: 'Delete recipient rule?', message: `"${r.group}" will be removed. Save to keep the change.`, confirmLabel: 'Delete', danger: true })) set('recipient_rules', rules.filter((x) => x.id !== r.id)); };
  const cell = (k, g, ch) => v.matrix?.[k]?.[g]?.[ch];
  const setCell = (k, g, ch, x) => set('matrix', { ...v.matrix, [k]: { ...v.matrix[k], [g]: { ...v.matrix[k][g], [ch]: x } } });
  const sendTest = async () => {
    setBusy(true);
    try { await api.post('/notifications/test-email', { to }); setTested(true); setTest(false); toast.success(`Test e-mail simulated for ${to}`); } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 5fr) minmax(0, 7fr)' }, alignItems: 'start' }}>
      <Panel title={<Head icon={Share2} title="Channels Configuration" description="Configure notification delivery channels for the platform." />}>
        <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '12px', p: 2, mb: 2, bgcolor: '#F7FAFE' }}>
          <ToggleRow compact icon={Mail} title="Email Channel" description="Send notifications to company administrators via email." checked={em.enabled} onChange={(x) => setEm({ enabled: x })} />
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 1fr', mt: 1.5 }}>
            <Field label="Sender Name" name="sender_name" required value={em.sender_name} onChange={(_, x) => setEm({ sender_name: x })} />
            <Field label="Sender Email" name="sender_email" required value={em.sender_email} onChange={(_, x) => setEm({ sender_email: x })} />
          </Box>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1.4fr 1.4fr 0.7fr 0.8fr', mt: 1.5 }}>
            <Field label="SMTP Provider" name="provider" select value={em.provider} onChange={(_, x) => setEm({ provider: x })}>{['Custom SMTP', 'Gmail', 'Office 365', 'Amazon SES', 'SendGrid'].map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}</Field>
            <Field label="Host" name="host" value={em.host} onChange={(_, x) => setEm({ host: x })} />
            <Field label="Port" name="port" value={em.port} onChange={(_, x) => setEm({ port: x })} />
            <Field label="Encryption" name="encryption" select value={em.encryption} onChange={(_, x) => setEm({ encryption: x })}>{['TLS', 'SSL', 'None'].map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}</Field>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mt: 2, flexWrap: 'wrap' }}>
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, px: 1.5, py: 0.4, borderRadius: '999px', bgcolor: connected ? '#DDF3E5' : neutral[100], color: connected ? '#157347' : neutral[600], fontWeight: 600, fontSize: 12.5 }}>
              <Box component="span" sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: connected ? '#22A06B' : neutral[400] }} />{connected ? 'Connected' : 'Not connected'}
            </Box>
            <Box sx={{ textAlign: 'right' }}>
              {canEdit && <Button variant="outlined" startIcon={<Send size={15} />} onClick={() => { setTo(user?.email || ''); setTest(true); }} sx={{ bgcolor: '#fff', color: neutral[900] }}>Test Email</Button>}
              <Typography variant="caption" sx={{ display: 'block', color: neutral[500], mt: 0.5 }}>Demo: emails are not actually sent.</Typography>
            </Box>
          </Box>
        </Box>
        <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '12px', p: 2, bgcolor: '#F7FAFE' }}>
          <ToggleRow compact icon={Monitor} title="In-App Channel" description="Show notifications inside the company portal." checked={ia.enabled} onChange={(x) => setIa({ enabled: x })} />
          <Box sx={{ mt: 1.5 }}><Field label="Notification Behaviour" name="behaviour" select value={ia.behaviour} onChange={(_, x) => setIa({ behaviour: x })}>{['Show as Bell Notification (with count)', 'Show as banner at the top', 'Show in notification list only'].map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}</Field></Box>
          {[['realtime', 'Show real-time in-app notifications'], ['allow_mark_read', 'Allow users to mark notifications as read'], ['keep_history', 'Keep notifications in history (as per retention period)']].map(([k, l]) => (
            <FormControlLabel key={k} sx={{ display: 'flex' }} control={<Checkbox size="small" checked={Boolean(ia[k])} onChange={(e) => setIa({ [k]: e.target.checked })} />} label={l} />
          ))}
        </Box>
      </Panel>
      <Box>
        <Panel title={<Head icon={Users} title="Recipient Configuration" description="Define who should receive which notifications." />} actions={canEdit && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => setDlg({ group: '', applies_to: '', recipients: '', enabled: true })}>Add Recipient Rule</Button>} sx={{ mb: 2.5 }} padding={2}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 520 }}>
              <TableHead><TableRow><TableCell>#</TableCell><TableCell>Recipient Group</TableCell><TableCell>Applies To</TableCell><TableCell>Recipients</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
              <TableBody>
                {rules.map((r, i) => (
                  <TableRow key={r.id}>
                    <TableCell>{i + 1}</TableCell><TableCell sx={{ fontWeight: 500 }}>{r.group}</TableCell><TableCell sx={{ fontSize: 12.5 }}>{r.applies_to}</TableCell><TableCell sx={{ fontSize: 12.5 }}>{r.recipients}</TableCell>
                    <TableCell><Tag tone={r.enabled !== false ? 'green' : 'grey'}>{r.enabled !== false ? 'Enabled' : 'Disabled'}</Tag></TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{canEdit && <><IconButton size="small" aria-label="Edit rule" onClick={() => setDlg(r)}><Pencil size={15} /></IconButton><IconButton size="small" aria-label="Delete rule" onClick={() => delRule(r)}><Trash2 size={15} /></IconButton></>}</TableCell>
                  </TableRow>
                ))}
                {rules.length === 0 && <TableRow><TableCell colSpan={6}><EmptyState title="No recipient rules" /></TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
        </Panel>
        <Panel title={<Head icon={LayoutGrid} title="Notification Matrix" description="Control which recipient groups receive which types of notifications and through which channels." />} padding={2}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ '& th, & td': { px: 0.5, py: 0.75 } }}>
              <TableHead>
                <TableRow><TableCell rowSpan={2}>Notification Type</TableCell>{GROUPS.map(([g, l, Icon]) => <TableCell key={g} colSpan={2} align="center" sx={{ fontWeight: 600, fontSize: 11.5, lineHeight: 1.2 }}><Box sx={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 0.25 }}><Icon size={14} color="#1557D6" />{l}</Box></TableCell>)}</TableRow>
                <TableRow>{GROUPS.flatMap(([g]) => ['Email', 'In-App'].map((c) => <TableCell key={`${g}${c}`} align="center" sx={{ fontSize: 11 }}>{c}</TableCell>))}</TableRow>
              </TableHead>
              <TableBody>
                {KEYS.map((k) => { const Icon = TYPE_ICON[k]; return (
                  <TableRow key={k}>
                    <TableCell sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Icon size={17} color="#1557D6" />{v.types[k].label}</Box></TableCell>
                    {GROUPS.flatMap(([g]) => ['email', 'inapp'].map((c) => <TableCell key={`${g}${c}`} align="center" padding="checkbox"><Check2 checked={cell(k, g, c)} onChange={(x) => setCell(k, g, c, x)} label={`${v.types[k].label} ${g} ${c}`} /></TableCell>))}
                  </TableRow>); })}
              </TableBody>
            </Table>
          </Box>
        </Panel>
      </Box>
      {dlg && <RecipientDialog rule={dlg} onClose={() => setDlg(null)} onSave={saveRule} />}
      <Dialog open={test} onClose={() => setTest(false)} fullWidth maxWidth="xs">
        <DialogTitle>Send test email</DialogTitle>
        <DialogContent><Box sx={{ pt: 1 }}><Field label="Send to" name="to" value={to} onChange={(_, x) => setTo(x)} />
          <Typography variant="caption" sx={{ color: neutral[500], display: 'block', mt: 1 }}>Demo: emails are not actually sent.</Typography></Box></DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={() => setTest(false)}>Cancel</Button><Button variant="contained" disabled={busy} onClick={sendTest}>{busy ? 'Sending…' : 'Send Test'}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

/* ───────────────────────────── Schedule & reminders ───────────────────────────── */
const AUTO_INFO = 'The server creates reminders for Subscription Expiry, Licence Expiry and Payment Due / Pending (including weekly overdue reminders), at the days shown, once per threshold. Recurring schedules and the daily summary go to the platform team. Channels follow the type switches, the notification matrix and the recipient rules; e-mails are simulated. Reminders are created when the notification lists are opened, or now with Run schedules now. Usage alerts appear live on the dashboard; the other rules are saved but not scheduled yet. The server clock is used (time zone and holidays are not applied).';
const STEP = { Daily: 1, Weekly: 7, Monthly: 30 };
/** Stored next run, rolled forward by its frequency if it is already in the past. */
const nextRun = (s) => {
  const d = new Date(s.next_run); if (Number.isNaN(d.getTime())) return null;
  for (let i = 0; i < 400 && d < new Date(); i += 1) d.setDate(d.getDate() + (STEP[s.frequency] || 7));
  return d.toISOString();
};
const toLocalInput = (iso) => { const d = new Date(iso || Date.now()); const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };

function ScheduleDialog({ row, onClose, onSave }) {
  const [f, setF] = useState({ ...row, next_run: toLocalInput(row.next_run) }); const [err, setErr] = useState({});
  const set = (k, x) => setF((s) => ({ ...s, [k]: x }));
  const ok = () => { if (!f.name.trim()) { setErr({ name: 'Enter a name.' }); return; } onSave({ ...f, next_run: new Date(f.next_run).toISOString() }); };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{row.id ? 'Edit Schedule' : 'Create Schedule'}</DialogTitle>
      <DialogContent><Box sx={{ display: 'grid', gap: 2, pt: 1 }}>
        <Field label="Schedule Name" name="name" required value={f.name} onChange={set} errors={err} />
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <Field label="Type" name="type" select value={f.type} onChange={set}>{NOTIFICATION_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</Field>
          <Field label="Frequency" name="frequency" select value={f.frequency} onChange={set}>{Object.keys(STEP).map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</Field>
        </Box>
        <Field label="Next Run" name="next_run" type="datetime-local" value={f.next_run} onChange={set} />
        <FormControlLabel control={<Switch checked={f.enabled !== false} onChange={(e) => set('enabled', e.target.checked)} />} label="Enabled" />
      </Box></DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose}>Cancel</Button><Button variant="contained" onClick={ok}>Save</Button></DialogActions>
    </Dialog>
  );
}

function RuleDialog({ rule, onClose, onSave }) {
  const [f, setF] = useState(rule); const [err, setErr] = useState({});
  const set = (k, x) => setF((s) => ({ ...s, [k]: x }));
  const ok = () => { if (!f.event.trim()) { setErr({ event: 'Enter an event name.' }); return; } onSave(f); };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Edit Reminder Rule</DialogTitle>
      <DialogContent><Box sx={{ display: 'grid', gap: 2, pt: 1 }}>
        <Field label="Event / Notification" name="event" required value={f.event} onChange={set} errors={err} />
        <Field label="Reminder Schedule" name="schedule" select value={f.schedule} onChange={set}>{[...new Set([f.schedule, ...REMINDER_SCHEDULES])].map((x) => <MenuItem key={x} value={x}>{x}</MenuItem>)}</Field>
        <Field label="No. of Reminders" name="count" select value={f.count} onChange={(k, x) => set(k, Number(x))}>{[1, 2, 3, 4, 5, 6].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}</Field>
        <FormControlLabel control={<Switch checked={f.enabled !== false} onChange={(e) => set('enabled', e.target.checked)} />} label="Enabled" />
      </Box></DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose}>Cancel</Button><Button variant="contained" onClick={ok}>Save</Button></DialogActions>
    </Dialog>
  );
}

function Schedule({ cfg, set, store, canEdit }) {
  const confirm = useConfirm(); const toast = useToast(); const [running, setRunning] = useState(false);
  const runNow = async () => {
    setRunning(true);
    try { const r = await api.post('/notifications/run-schedules', {}); toast.success(r.created ? `${r.created} notification${r.created === 1 ? '' : 's'} created` : 'Nothing is due: every reminder was already created'); window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED)); } catch (e) { toast.error(getErrorMessage(e)); } finally { setRunning(false); }
  };
  const v = cfg.value; const rules = v.reminder_rules || []; const schedules = v.schedules || []; const gs = v.schedule || {};
  const [dlg, setDlg] = useState(null); const [ruleDlg, setRuleDlg] = useState(null); const [menu, setMenu] = useState(null);
  const [tplName, setTplName] = useState('');
  const tpl = store.rows.find((t) => t.name === tplName) || store.rows.find((t) => t.name === 'Subscription Expiry Reminder') || store.rows[0];
  const setGs = (patch) => set('schedule', { ...gs, ...patch });
  const saveRow = (r) => { set('schedules', r.id ? swap(schedules, r.id, r) : [...schedules, { ...r, id: nextId(schedules) }]); setDlg(null); };
  const delRuleRow = async (r) => { if (await confirm({ title: 'Delete reminder rule?', message: `"${r.event}" will be removed. Save to keep the change.`, confirmLabel: 'Delete', danger: true })) set('reminder_rules', rules.filter((x) => x.id !== r.id)); };
  const del = async (r) => { if (await confirm({ title: 'Delete schedule?', message: `"${r.name}" will be removed. Save to keep the change.`, confirmLabel: 'Delete', danger: true })) set('schedules', schedules.filter((x) => x.id !== r.id)); };
  return (
    <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) minmax(0, 1fr)' }, alignItems: 'start' }}>
      <Box>
        <Panel title={<Head icon={CalendarClock} title="Reminder Rules" description="Set when and how many reminders to send for different events." info={AUTO_INFO} />} actions={canEdit && <Button variant="outlined" startIcon={<Send size={15} />} onClick={runNow} disabled={running} sx={{ bgcolor: '#fff', color: neutral[900] }}>{running ? 'Running…' : 'Run schedules now'}</Button>} sx={{ mb: 2.5 }} padding={2}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 640 }}>
              <TableHead><TableRow><TableCell>Event / Notification</TableCell><TableCell>Reminder Schedule</TableCell><TableCell>No. of Reminders</TableCell><TableCell align="center">Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
              <TableBody>
                {rules.map((r) => { const EIcon = TYPE_ICON[String(r.type || '').toLowerCase()] || Bell; return (
                  <TableRow key={r.id}>
                    <TableCell sx={{ fontWeight: 500, fontSize: 12.5, whiteSpace: 'nowrap' }}><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><EIcon size={17} color="#1557D6" />{r.event}</Box></TableCell>
                    <TableCell><TextField select size="small" fullWidth value={r.schedule} onChange={(e) => set('reminder_rules', swap(rules, r.id, { schedule: e.target.value }))}>{[...new Set([r.schedule, ...REMINDER_SCHEDULES])].map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}</TextField></TableCell>
                    <TableCell><TextField select size="small" value={r.count} onChange={(e) => set('reminder_rules', swap(rules, r.id, { count: Number(e.target.value) }))} sx={{ width: 76 }}>{[1, 2, 3, 4, 5, 6].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}</TextField></TableCell>
                    <TableCell align="center"><Switch size="small" checked={r.enabled !== false} onChange={(e) => set('reminder_rules', swap(rules, r.id, { enabled: e.target.checked }))} slotProps={{ input: { 'aria-label': `${r.event} enabled` } }} /></TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{canEdit && <>
                      <IconButton size="small" aria-label="Edit rule" onClick={() => setRuleDlg(r)}><Pencil size={15} /></IconButton>
                      <IconButton size="small" aria-label="More actions" onClick={(e) => setMenu({ el: e.currentTarget, kind: 'rule', row: r })}><MoreVertical size={15} /></IconButton></>}</TableCell>
                  </TableRow>); })}
              </TableBody>
            </Table>
          </Box>
        </Panel>
        <Panel title={<Head icon={Settings} title="Global Schedule Settings" description="Configure common scheduling preferences for all notifications." />}>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1.6fr 1fr 1fr' }, mb: 1 }}>
            <Field label="Time Zone" name="timezone" select value={gs.timezone} onChange={(_, x) => setGs({ timezone: x })}>{['(UTC+05:30) India Standard Time', '(UTC+00:00) UTC', '(UTC+04:00) Gulf Standard Time', '(UTC-05:00) Eastern Time'].map((z) => <MenuItem key={z} value={z}>{z}</MenuItem>)}</Field>
            <Field label="Default Send Time" name="send_time" type="time" value={gs.send_time} onChange={(_, x) => setGs({ send_time: x })} />
            <Field label="Allowed Send Days" name="send_days" select value={gs.send_days} onChange={(_, x) => setGs({ send_days: x })}>{['Monday – Friday', 'Monday – Saturday', 'Every day'].map((z) => <MenuItem key={z} value={z}>{z}</MenuItem>)}</Field>
          </Box>
          <ToggleRow compact title="Skip holidays and non-working days" description="Not applied yet: there is no holiday calendar. Allowed send days are enforced." checked={gs.skip_holidays} onChange={(x) => setGs({ skip_holidays: x })} />
          <ToggleRow compact title="Combine multiple reminders into one notification" checked={gs.combine} onChange={(x) => setGs({ combine: x })} />
          <ToggleRow compact title="Pause reminders for expired or deactivated companies" checked={gs.pause_expired} onChange={(x) => setGs({ pause_expired: x })} />
        </Panel>
      </Box>
      <Box>
        <Panel title={<Head icon={Clock} title="Schedule Notification (Recurring)" description="Send periodic notifications like summaries, reports and announcements." />} actions={canEdit && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => setDlg({ name: '', type: 'Usage', frequency: 'Weekly', next_run: new Date(Date.now() + 86400e3).toISOString(), enabled: true })}>Create Schedule</Button>} sx={{ mb: 2.5 }} padding={2}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 560 }}>
              <TableHead><TableRow><TableCell>Schedule Name</TableCell><TableCell>Type</TableCell><TableCell>Frequency</TableCell><TableCell>Next Run</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
              <TableBody>
                {schedules.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell sx={{ fontWeight: 500, fontSize: 12.5, whiteSpace: 'nowrap' }}>{s.name}</TableCell><TableCell><Tag tone={TYPE_TONE[s.type]}>{s.type}</Tag></TableCell><TableCell>{s.frequency}</TableCell>
                    <TableCell sx={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>{s.enabled !== false ? fmtDateTime(nextRun(s)) : '—'}</TableCell>
                    <TableCell>{canEdit ? <Switch size="small" checked={s.enabled !== false} onChange={(e) => set('schedules', swap(schedules, s.id, { enabled: e.target.checked }))} slotProps={{ input: { 'aria-label': `${s.name} enabled` } }} /> : <Tag tone={s.enabled !== false ? 'green' : 'grey'}>{s.enabled !== false ? 'Enabled' : 'Disabled'}</Tag>}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{canEdit && <><IconButton size="small" aria-label="Edit schedule" onClick={() => setDlg(s)}><Pencil size={15} /></IconButton><IconButton size="small" aria-label="More actions" onClick={(e) => setMenu({ el: e.currentTarget, kind: 'schedule', row: s })}><MoreVertical size={15} /></IconButton></>}</TableCell>
                  </TableRow>
                ))}
                {schedules.length === 0 && <TableRow><TableCell colSpan={6}><EmptyState title="No recurring schedules" /></TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
        </Panel>
        <Panel title={<Head icon={Eye} title="Reminder Preview" description="Preview how the reminder notification will look." />} actions={store.rows.length > 0 && <TextField select size="small" label="Template" value={tpl?.name || ''} onChange={(e) => setTplName(e.target.value)} sx={{ minWidth: 230 }}>{store.rows.map((t) => <MenuItem key={t.id} value={t.name}>{t.name}</MenuItem>)}</TextField>}>
          {tpl ? <TemplatePreview subject={tpl.subject} body={tpl.body} action={tpl.action} data={sampleData(v)} /> : <EmptyState title="No templates yet" />}
        </Panel>
      </Box>
      {dlg && <ScheduleDialog row={dlg} onClose={() => setDlg(null)} onSave={saveRow} />}
      {ruleDlg && <RuleDialog rule={ruleDlg} onClose={() => setRuleDlg(null)} onSave={(r) => { set('reminder_rules', swap(rules, r.id, r)); setRuleDlg(null); }} />}
      <Menu anchorEl={menu?.el} open={Boolean(menu)} onClose={() => setMenu(null)}>
        {menu?.kind === 'rule' && [
          <MenuItem key="run" disabled={running} onClick={() => { setMenu(null); runNow(); }}><ListItemIcon><Play size={16} /></ListItemIcon>Run now</MenuItem>,
          <MenuItem key="tg" onClick={() => { const r = menu.row; setMenu(null); set('reminder_rules', swap(rules, r.id, { enabled: r.enabled === false })); }}><ListItemIcon><Power size={16} /></ListItemIcon>{menu.row.enabled === false ? 'Enable' : 'Disable'}</MenuItem>,
          <MenuItem key="del" sx={{ color: 'error.main' }} onClick={() => { const r = menu.row; setMenu(null); delRuleRow(r); }}><ListItemIcon sx={{ color: 'error.main' }}><Trash2 size={16} /></ListItemIcon>Delete</MenuItem>,
        ]}
        {menu?.kind === 'schedule' && [
          <MenuItem key="tg" onClick={() => { const r = menu.row; setMenu(null); set('schedules', swap(schedules, r.id, { enabled: r.enabled === false })); }}><ListItemIcon><Power size={16} /></ListItemIcon>{menu.row.enabled === false ? 'Enable' : 'Disable'}</MenuItem>,
          <MenuItem key="del" sx={{ color: 'error.main' }} onClick={() => { const r = menu.row; setMenu(null); del(r); }}><ListItemIcon sx={{ color: 'error.main' }}><Trash2 size={16} /></ListItemIcon>Delete</MenuItem>,
        ]}
      </Menu>
    </Box>
  );
}

/* ───────────────────────────── Page ───────────────────────────── */
export default function NotificationSettings({ initialTab = 'general' }) {
  const toast = useToast(); const confirm = useConfirm(); const { can } = useAuth();
  const canEdit = can('notifications', 'edit');
  const [tab, setTab] = useState(initialTab);
  const cfg = useConfig('notification-settings');
  const store = useStore('notification-templates');
  const meta = TABS.find((t) => t.key === tab);
  const crumb = useMemo(() => (tab === 'general' ? undefined : (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
      <Link href="/notifications/settings" style={{ color: '#1557D6', textDecoration: 'none', fontWeight: 400 }}>Notification Settings</Link><ChevronRight size={14} />{meta.title}
    </Box>)), [tab, meta]);

  const resetTab = async () => {
    if (!(await confirm({ title: 'Reset to default?', message: `All settings on the "${meta.label}" tab go back to the original defaults. Nothing is saved until you press Save.`, confirmLabel: 'Reset to Default' }))) return;
    try { const d = await api.get('/notifications/settings-defaults'); const patch = {}; (TAB_KEYS[tab] || []).forEach((k) => { if (k in d) patch[k] = d[k]; }); cfg.setValue((cur) => ({ ...cur, ...patch })); toast.success('Defaults restored. Press Save to keep them.'); } catch (e) { toast.error(getErrorMessage(e)); }
  };
  const save = async () => { try { await cfg.save(); toast.success('Notification settings saved'); } catch (e) { toast.error(getErrorMessage(e)); } };
  if (cfg.error) return <ErrorState message={cfg.error} onRetry={cfg.reload} />;

  return (
    <>
      <PageHeader title={meta.title} description={meta.description} icon={Bell} crumb={crumb} />
      <TabPills tabs={TABS} value={tab} onChange={setTab} />
      {!canEdit && <Box sx={{ mb: 2 }}><InfoNote icon={Bell} title="View only">Your role can view these settings but not change them.</InfoNote></Box>}
      {cfg.loading || !cfg.value ? <EmptyState title="Loading settings…" /> : (
        <>
          {tab !== 'templates' ? (
            <fieldset disabled={!canEdit} style={noBorder}>
              {tab === 'general' && <General cfg={cfg} set={cfg.set} />}
              {tab === 'alerts' && <Alerts cfg={cfg} set={cfg.set} />}
              {tab === 'recipients' && <Recipients cfg={cfg} set={cfg.set} canEdit={canEdit} />}
              {tab === 'schedule' && <Schedule cfg={cfg} set={cfg.set} store={store} canEdit={canEdit} />}
            </fieldset>
          ) : <Templates cfg={cfg} store={store} canEdit={canEdit} />}
          {tab !== 'templates' && canEdit && <SaveBar onReset={resetTab} resetLabel="Reset to Default" onSave={save} busy={cfg.busy} saveLabel={tab === 'recipients' || tab === 'schedule' ? 'Save Changes' : 'Save Settings'} />}
        </>
      )}
    </>
  );
}
