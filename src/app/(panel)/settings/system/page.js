'use client';
import { useEffect, useMemo, useState } from 'react';
import { Box, MenuItem, Skeleton, Typography } from '@mui/material';
import { Banknote, CalendarDays, Clock, Globe2, ListOrdered } from 'lucide-react';
import { ErrorState, PageHeader, Panel } from '@/components/ui';
import { IconBadge, InfoNote, SaveBar } from '@/components/ui/kit';
import { Field, Grid } from '@/components/Form';
import { useConfig } from '@/hooks/useConfig';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { CURRENCY_CODES, SYSTEM_DEFAULTS, financialYear, fmtDate, fmtDateTime, inr, setSystemFormat, withSystemFormat } from '@/lib/format';
import { neutral } from '@/theme/tokens';

const FACTORY = { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kolkata', default_page_size: 10, export_row_limit: 5000 };
const DATE_FORMATS = ['DD MMM YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'];
const LANGUAGES = [['en-IN', 'English (India)'], ['en-GB', 'English (United Kingdom)'], ['en-US', 'English (United States)']];
const CURRENCY_NAMES = { INR: 'Indian Rupee (₹)', USD: 'US Dollar ($)', EUR: 'Euro (€)', GBP: 'British Pound (£)', AED: 'UAE Dirham (AED)' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const FALLBACK_ZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney', 'UTC'];

const Head = ({ icon, title, description }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
    <IconBadge icon={icon} size={38} />
    <Box><Typography component="div" sx={{ fontSize: 15, fontWeight: 600 }}>{title}</Typography>{description && <Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>{description}</Typography>}</Box>
  </Box>
);

export default function SystemConfigPage() {
  const { can } = useAuth();
  const toast = useToast();
  const edit = can('settings', 'edit');
  const cfg = useConfig('system-config');
  const [errors, setErrors] = useState({});
  const zones = useMemo(() => { try { return Intl.supportedValuesOf('timeZone'); } catch { return FALLBACK_ZONES; } }, []);
  const v = cfg.value;
  // keep the app's formatting in step with what is stored (also refreshes the local cache)
  useEffect(() => { if (cfg.value && !cfg.dirty) setSystemFormat(cfg.value); }, [cfg.value, cfg.dirty]);

  if (cfg.error) return <ErrorState message={cfg.error} onRetry={cfg.reload} />;
  if (!v) return <><PageHeader title="System Configuration" description="Configure system parameters, date & time, timezone, default limits and general settings." /><Skeleton height={420} /></>;

  const set = (k, val) => { cfg.set(k, val); setErrors((e) => ({ ...e, [k]: undefined })); };
  const num = (k) => (_, x) => set(k, x === '' ? '' : Number(x));
  const sample = new Date();
  const preview = withSystemFormat(v, () => ({ date: fmtDate(sample.toISOString().slice(0, 10)), dt: fmtDateTime(sample.toISOString()), money: inr(1234567.5), fy: financialYear(sample, v.fy_start_month) }));

  const save = async () => {
    const e = {};
    if (![10, 25, 50].includes(Number(v.default_page_size))) e.default_page_size = 'Choose 10, 25 or 50.';
    if (!(Number(v.export_row_limit) >= 100 && Number(v.export_row_limit) <= 100000)) e.export_row_limit = 'Enter a number between 100 and 100,000.';
    setErrors(e);
    if (Object.keys(e).length) { toast.error('Please fix the highlighted fields.'); return; }
    try {
      await api.put('/config/system-config', { ...v, updated_at: new Date().toISOString() });
      setSystemFormat(v);
      toast.success('System configuration saved. Dates, times and amounts now use these settings.');
      cfg.reload();
    } catch (x) { toast.error(getErrorMessage(x)); }
  };

  return (
    <>
      <PageHeader title="System Configuration" description="Configure system parameters, date & time, timezone, default limits and general settings." />
      <fieldset disabled={!edit} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
          <Panel title={<Head icon={CalendarDays} title="Date & Time" description="How dates and times are shown across the panel." />}>
            <Grid cols={2}>
              <Field name="date_format" label="Date format" select value={v.date_format} onChange={set}>{DATE_FORMATS.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}</Field>
              <Field name="time_format" label="Time format" select value={v.time_format} onChange={set}><MenuItem value="12h">12-hour (09:30 am)</MenuItem><MenuItem value="24h">24-hour (09:30)</MenuItem></Field>
              <Field name="timezone" label="Timezone" select value={v.timezone} onChange={set} helper="Applied to dates that carry a time (activity logs, sent-at times)." slotProps={{ select: { displayEmpty: true, MenuProps: { slotProps: { paper: { sx: { maxHeight: 320 } } } } } }}>
                <MenuItem value="">Use the browser timezone</MenuItem>
                {zones.map((z) => <MenuItem key={z} value={z}>{z}</MenuItem>)}
              </Field>
              <Field name="language" label="Default language" select value={v.language} onChange={set} helper="Also sets the month names and number grouping.">{LANGUAGES.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</Field>
            </Grid>
            <Box sx={{ mt: 2, p: 1.5, borderRadius: '10px', bgcolor: '#F7FAFE', border: `1px solid ${neutral[100]}`, display: 'grid', gap: 0.5 }}>
              <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>Preview (current time)</Typography>
              <Typography variant="body2">Date: <b>{preview.date}</b></Typography>
              <Typography variant="body2">Date and time: <b>{preview.dt}</b></Typography>
            </Box>
          </Panel>

          <Panel title={<Head icon={Banknote} title="Currency & Financial Year" description="Used for amounts on invoices, payments and reports." />}>
            <Grid cols={2}>
              <Field name="currency" label="Default currency" select value={v.currency} onChange={set} helper="Changes how amounts are written; stored amounts are not converted.">{CURRENCY_CODES.map((c) => <MenuItem key={c} value={c}>{CURRENCY_NAMES[c] || c}</MenuItem>)}</Field>
              <Field name="fy_start_month" label="Financial year starts in" select value={v.fy_start_month} onChange={(_, x) => set('fy_start_month', Number(x))}>{MONTHS.map((m, i) => <MenuItem key={m} value={i + 1}>{m}</MenuItem>)}</Field>
            </Grid>
            <Box sx={{ mt: 2, p: 1.5, borderRadius: '10px', bgcolor: '#F7FAFE', border: `1px solid ${neutral[100]}`, display: 'grid', gap: 0.5 }}>
              <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>Preview</Typography>
              <Typography variant="body2">Amount: <b>{preview.money}</b></Typography>
              <Typography variant="body2">Current financial year: <b>{preview.fy}</b></Typography>
            </Box>
          </Panel>

          <Panel title={<Head icon={ListOrdered} title="Default Limits" description="Starting values for lists and exports." />}>
            <Grid cols={2}>
              <Field name="default_page_size" label="Rows per page in lists" select value={v.default_page_size} onChange={(_, x) => set('default_page_size', Number(x))} errors={errors}>{[10, 25, 50].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}</Field>
              <Field name="export_row_limit" label="Maximum rows per CSV export" type="number" value={v.export_row_limit} onChange={num('export_row_limit')} errors={errors} />
            </Grid>
            <Typography variant="body2" sx={{ color: neutral[500], mt: 1.5 }}>These two values are saved with the system configuration for the list screens and exports to read; the date, time, timezone, language and currency settings above are applied by the panel straight away.</Typography>
          </Panel>

          <Panel title={<Head icon={Globe2} title="Where other settings live" />}>
            <Box sx={{ display: 'grid', gap: 1 }}>
              <InfoNote icon={Clock} title="Sessions and inactivity">Idle time-outs, password rules and lockouts are managed under Admin &amp; Access &gt; Access Control (Login &amp; Session Policy), not here.</InfoNote>
              <InfoNote icon={Globe2} title="Company, branding and domain">Company details are under Company &amp; Platform; brand name, logo and login text are under Domain &amp; White-Label.</InfoNote>
            </Box>
          </Panel>
        </Box>
      </fieldset>
      {edit && <SaveBar onReset={() => { cfg.setValue({ ...FACTORY }); setErrors({}); toast.info('Reset to default. Click Save Settings to apply.'); }} onSave={save} busy={cfg.busy} />}
    </>
  );
}
