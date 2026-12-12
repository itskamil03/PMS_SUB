'use client';
import { useEffect, useRef, useState } from 'react';
import { Box, IconButton, MenuItem, Skeleton, Tooltip, Typography } from '@mui/material';
import { Building2, Calendar, Globe, Image as ImageIcon, Info, Layers, Pencil, Phone, Scale, Server, Settings, SlidersHorizontal, Trash2 } from 'lucide-react';
import { ErrorState, PageHeader, Panel } from '@/components/ui';
import { IconBadge, SaveBar, TabPills, ToggleRow } from '@/components/ui/kit';
import { Field, Grid } from '@/components/Form';
import { useApi } from '@/hooks/useApi';
import { useConfig } from '@/hooks/useConfig';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDateTime } from '@/lib/format';
import { neutral } from '@/theme/tokens';

const TYPES = ['Private Limited Company', 'Public Limited Company', 'LLP', 'Partnership', 'Proprietorship'];
const DEFAULTS = {
  branding: { primary: '#1557D6', secondary: '#0EA5FF', accent: '#7C3AED', background: '#F8FAFF', logo: '', favicon: '' },
  prefs: { show_logo: true, announcements: true, system_notifications: true, powered_by: true, multi_company: true, self_registration: false },
  domain: { platform_url: '', support_url: '', help_url: '' },
  legal: { terms_url: '', privacy_url: '', invoice_footer: '' },
};
const HEX = /^#[0-9A-Fa-f]{6}$/;
const URLRE = /^(https?:\/\/)\S+\.\S+$/;
const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: 60 }, (_, i) => String(thisYear - i));

function Swatch({ label, name, value, onChange, disabled, error }) {
  return (
    <Field name={name} label={label} value={value} onChange={onChange} disabled={disabled} errors={error ? { [name]: error } : undefined}
      slotProps={{ input: { startAdornment: <Box sx={{ width: 18, height: 18, borderRadius: '5px', mr: 1, border: `1px solid ${neutral[200]}`, bgcolor: HEX.test(value || '') ? value : '#fff' }} /> } }} />
  );
}

function PlatformSettings() {
  const { can } = useAuth();
  const toast = useToast();
  const edit = can('settings', 'edit');
  const settings = useApi('/settings');
  const branding = useConfig('platform-branding');
  const prefs = useConfig('platform-preferences');
  const domain = useConfig('platform-domain');
  const legal = useConfig('platform-legal');
  const [tab, setTab] = useState('company');
  const [p, setP] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const pickKey = useRef('logo');
  useEffect(() => { if (settings.data) setP(structuredClone(settings.data.platform)); }, [settings.data]);

  const err = settings.error || branding.error || prefs.error || domain.error || legal.error;
  if (err) return <ErrorState message={err} onRetry={() => { settings.reload(); branding.reload(); prefs.reload(); domain.reload(); legal.reload(); }} />;
  if (!p || settings.loading || !branding.value || !prefs.value || !domain.value || !legal.value) return <Skeleton height={400} />;

  const setField = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const onFile = (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) { toast.error('Choose an image file (PNG, JPG, SVG, ICO or WebP).'); return; }
    if (f.size > 512 * 1024) { toast.error('Image is larger than 512 KB. Choose a smaller file.'); return; }
    const r = new FileReader();
    r.onload = () => { branding.set(pickKey.current, String(r.result)); toast.info('Image added. Click Save Changes to apply.'); };
    r.onerror = () => toast.error('Could not read that file.');
    r.readAsDataURL(f);
  };
  const cancel = () => {
    setP(structuredClone(settings.data.platform)); branding.reset(); prefs.reset(); domain.reset(); legal.reset(); setErrors({});
    toast.info('Changes discarded.');
  };
  const B = (k, v) => branding.set(k, v); const D = (k, v) => domain.set(k, v); const L = (k, v) => legal.set(k, v);

  const validate = () => {
    const e = {};
    if (!p.name?.trim()) e.name = 'Company name is required.';
    if (!p.code?.trim()) e.code = 'Company code is required.';
    if (!/^\S+@\S+\.\S+$/.test(p.email || '')) e.email = 'Enter a valid primary email.';
    if (!p.phone?.trim()) e.phone = 'Phone number is required.';
    if (!p.address?.trim()) e.address = 'Registered address is required.';
    for (const k of ['primary', 'secondary', 'accent', 'background']) if (!HEX.test(branding.value[k] || '')) e[`b_${k}`] = 'Use a hex colour like #1557D6.';
    for (const k of ['platform_url', 'support_url', 'help_url']) if (domain.value[k] && !URLRE.test(domain.value[k])) e[k] = 'Enter a full URL starting with https://';
    for (const k of ['terms_url', 'privacy_url']) if (legal.value[k] && !URLRE.test(legal.value[k])) e[k] = 'Enter a full URL starting with https://';
    return e;
  };

  const save = async () => {
    const e = validate(); setErrors(e);
    if (Object.keys(e).length) {
      toast.error('Please fix the highlighted fields.');
      setTab(['name', 'code', 'email', 'phone', 'address'].some((k) => e[k]) ? 'company' : Object.keys(e).some((k) => k.startsWith('b_')) ? 'branding' : ['platform_url', 'support_url', 'help_url'].some((k) => e[k]) ? 'domain' : 'legal');
      return;
    }
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await api.put('/settings', { platform: p });
      await Promise.all([branding.save(), prefs.save(), legal.save()]);
      await api.put('/config/platform-domain', { ...domain.value, updated_at: now });
      toast.success('Settings saved');
      settings.reload(); domain.reload();
    } catch (x) { toast.error(getErrorMessage(x)); } finally { setBusy(false); }
  };

  const resetDefaults = () => {
    if (tab === 'company') { setP(structuredClone(settings.data.platform)); branding.setValue({ ...DEFAULTS.branding }); prefs.setValue({ ...DEFAULTS.prefs }); }
    if (tab === 'branding') branding.setValue({ ...DEFAULTS.branding });
    if (tab === 'prefs') prefs.setValue({ ...DEFAULTS.prefs });
    if (tab === 'domain') domain.setValue((d) => ({ ...d, ...DEFAULTS.domain }));
    if (tab === 'legal') legal.setValue({ ...DEFAULTS.legal });
    setErrors({});
    toast.info(tab === 'company' ? 'Company details reset to the last saved version; branding and preferences reset to defaults. Click Save Changes to apply.' : 'Reset to default. Click Save Changes to apply.');
  };

  const tabs = [
    { key: 'company', label: 'Company Information', icon: Settings }, { key: 'branding', label: 'Platform Branding', icon: ImageIcon },
    { key: 'domain', label: 'Domain & Access', icon: Globe }, { key: 'prefs', label: 'Platform Preferences', icon: SlidersHorizontal }, { key: 'legal', label: 'Legal & Compliance', icon: Scale },
  ];
  const dis = !edit;
  const pf = (k, label, extra = {}) => <Field name={k} label={label} value={p[k]} onChange={setField} errors={errors} disabled={dis} {...extra} />;
  const toggles = [
    ['show_logo', 'Show company logo in platform'], ['announcements', 'Allow platform announcements'], ['system_notifications', 'Enable system notifications'],
    ['powered_by', 'Show "Powered by VD" in footer'], ['multi_company', 'Enable multi-company (if applicable)'], ['self_registration', 'Allow company self-registration'],
  ];

  const details = (
    <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Info size={18} color="#1557D6" />Current Platform Details</Box>} sx={{ mt: 2.5 }}>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
        <Box><Typography variant="body2" sx={{ color: neutral[500], display: 'flex', alignItems: 'center', gap: 0.75 }}><Globe size={14} />Platform Name</Typography><Typography sx={{ fontWeight: 500 }}>{p.name || '—'}</Typography></Box>
        <Box><Typography variant="body2" sx={{ color: neutral[500], display: 'flex', alignItems: 'center', gap: 0.75 }}><Layers size={14} />Version</Typography><Typography sx={{ fontWeight: 500 }}>{domain.value.platform_version ? `v${String(domain.value.platform_version).replace(/^v/, '')}` : '—'}</Typography></Box>
        <Box><Typography variant="body2" sx={{ color: neutral[500], display: 'flex', alignItems: 'center', gap: 0.75 }}><Calendar size={14} />Last Updated</Typography><Typography sx={{ fontWeight: 500 }}>{domain.value.updated_at ? fmtDateTime(domain.value.updated_at) : 'Not saved yet'}</Typography></Box>
        <Box><Typography variant="body2" sx={{ color: neutral[500], display: 'flex', alignItems: 'center', gap: 0.75 }}><Server size={14} />Environment</Typography><Typography sx={{ fontWeight: 500 }}>{domain.value.environment || '—'}</Typography></Box>
      </Box>
    </Panel>
  );

  const cardTitle = (icon, text) => <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}><IconBadge icon={icon} size={34} />{text}</Box>;
  const infoCard = (
    <Panel title={cardTitle(Building2, 'Company Information')} description="Primary details of your organization (Service Provider). Used on invoices and emails.">
      <Grid cols={2}>
        {pf('name', 'Company Name', { required: true })}
        {pf('registered_name', 'Registered Name')}
        {pf('code', 'Company Code', { required: true })}
        <Field name="company_type" label="Company Type" select value={p.company_type || ''} onChange={setField} disabled={dis}>{TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</Field>
        {pf('gstin', 'GSTIN')}{pf('pan', 'PAN')}{pf('cin', 'CIN')}
        <Field name="established" label="Establishment Year" select value={p.established || ''} onChange={setField} disabled={dis}>{YEARS.map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}</Field>
        <Box sx={{ gridColumn: { md: '1 / -1' } }}>{pf('address', 'Registered Address', { required: true, multiline: true, rows: 2 })}</Box>
      </Grid>
    </Panel>
  );
  const contactCard = (
    <Panel title={cardTitle(Phone, 'Contact Details')} sx={{ mt: 2.5 }}>
      <Grid cols={2}>
        {pf('email', 'Primary Email', { required: true })}{pf('support_email', 'Support Email')}
        {pf('sales_email', 'Sales Email')}{pf('phone', 'Phone Number', { required: true })}
        <Box sx={{ gridColumn: { md: '1 / -1' } }}>{pf('website', 'Website URL')}</Box>
      </Grid>
    </Panel>
  );
  const asset = (key, label, hint, fallback, extra) => {
    const src = branding.value[key] || fallback;
    return (
      <Box>
        <Typography sx={{ fontWeight: 500, fontSize: 12.5, mb: 0.5 }}>{label} <Box component="span" sx={{ color: neutral[500], fontWeight: 400, fontSize: 11.5 }}>({hint})</Box></Typography>
        <Box sx={{ position: 'relative', border: `1px dashed ${neutral[300]}`, borderRadius: '12px', p: 2, display: 'grid', placeItems: 'center', minHeight: 100 }}>
          <img src={src} alt={label} style={{ maxHeight: 64, maxWidth: '100%', objectFit: 'contain', ...extra }} />
          {edit && (
            <Box sx={{ position: 'absolute', top: 6, right: 6, display: 'flex', gap: 0.25 }}>
              <Tooltip title={`Upload ${label.toLowerCase()}`}><IconButton size="small" aria-label={`Upload ${label}`} onClick={() => { pickKey.current = key; fileRef.current?.click(); }}><Pencil size={15} color="#1557D6" /></IconButton></Tooltip>
              <Tooltip title="Delete (use default)"><span><IconButton size="small" aria-label={`Delete ${label}`} disabled={!branding.value[key]} onClick={() => B(key, '')}><Trash2 size={15} color="#DC2626" /></IconButton></span></Tooltip>
            </Box>
          )}
        </Box>
      </Box>
    );
  };
  const brandingCard = (
    <Panel title={cardTitle(ImageIcon, 'Platform Branding')} description="Configure platform logo, favicon, and branding assets.">
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/svg+xml,image/x-icon,image/webp" hidden onChange={onFile} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '3fr 2fr' }, mb: 2 }}>
        {asset('logo', 'Platform Logo', 'Recommended: 300 x 80 px, PNG/SVG', '/expandedlogo.png')}
        {asset('favicon', 'Favicon', 'Recommended: 32 x 32 px', '/collapsedlogo.jpeg', { height: 64, width: 64, borderRadius: 12 })}
      </Box>
      <Grid cols={4}>
        <Swatch label="Brand Primary Color" name="primary" value={branding.value.primary} onChange={B} disabled={dis} error={errors.b_primary} />
        <Swatch label="Secondary Color" name="secondary" value={branding.value.secondary} onChange={B} disabled={dis} error={errors.b_secondary} />
        <Swatch label="Accent Color" name="accent" value={branding.value.accent} onChange={B} disabled={dis} error={errors.b_accent} />
        <Swatch label="Background Color" name="background" value={branding.value.background} onChange={B} disabled={dis} error={errors.b_background} />
      </Grid>
    </Panel>
  );
  const prefsCard = (
    <Panel title={cardTitle(SlidersHorizontal, 'Platform Preferences')} description="General platform behaviour and default settings." sx={{ mt: 2.5 }}>
      <Box sx={{ display: 'grid', columnGap: 3, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } }}>
        {toggles.map(([k, label]) => <ToggleRow key={k} title={label} checked={prefs.value[k]} onChange={(v) => prefs.set(k, v)} disabled={dis} compact />)}
      </Box>
    </Panel>
  );
  const company = (
    <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, alignItems: 'start' }}>
      <Box>{infoCard}{contactCard}</Box>
      <Box>{brandingCard}{prefsCard}{details}</Box>
    </Box>
  );
  const brandingPanel = <>{brandingCard}{details}</>;
  const prefsPanel = prefsCard;
  const domainPanel = (
    <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}><IconBadge icon={Globe} size={38} />Domain & Access</Box>} description="Where the platform lives and where clients can get help.">
      <Grid cols={2}>
        <Field name="platform_url" label="Platform URL" value={domain.value.platform_url} onChange={D} errors={errors} disabled={dis} />
        <Field name="support_url" label="Support URL" value={domain.value.support_url} onChange={D} errors={errors} disabled={dis} />
        <Field name="help_url" label="Help / Documentation URL" value={domain.value.help_url} onChange={D} errors={errors} disabled={dis} />
      </Grid>
    </Panel>
  );
  const legalPanel = (
    <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}><IconBadge icon={Scale} size={38} />Legal & Compliance</Box>} description="Links shown to clients and the footer text for invoices.">
      <Grid cols={2}>
        <Field name="terms_url" label="Terms & Conditions URL" value={legal.value.terms_url} onChange={L} errors={errors} disabled={dis} />
        <Field name="privacy_url" label="Privacy Policy URL" value={legal.value.privacy_url} onChange={L} errors={errors} disabled={dis} />
        <Box sx={{ gridColumn: { md: '1 / -1' } }}><Field name="invoice_footer" label="Invoice footer text" multiline rows={2} value={legal.value.invoice_footer} onChange={L} disabled={dis} /></Box>
      </Grid>
    </Panel>
  );
  return (
    <>
      <PageHeader title="Company & Platform Settings" description="Manage your company details, platform branding, domain and general platform preferences." icon={Building2} crumb="Company & Platform" />
      <TabPills tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'company' && company}
      {tab === 'branding' && brandingPanel}
      {tab === 'prefs' && prefsPanel}
      {tab === 'domain' && domainPanel}
      {tab === 'legal' && legalPanel}
      {(tab === 'domain') && details}
      {edit && <SaveBar onReset={resetDefaults} onCancel={cancel} onSave={save} busy={busy} saveLabel="Save Changes" />}
    </>
  );
}

export default function PlatformSettingsPage() { return <PlatformSettings />; }
