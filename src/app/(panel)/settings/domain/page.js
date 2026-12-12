'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { Box, Button, Skeleton, Switch, Typography } from '@mui/material';
import { Globe, Image as ImageIcon, LogIn, Mail, Trash2, Upload } from 'lucide-react';
import { ErrorState, PageHeader, Panel } from '@/components/ui';
import { IconBadge, InfoNote, SaveBar } from '@/components/ui/kit';
import { Field, Grid } from '@/components/Form';
import { useConfig } from '@/hooks/useConfig';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { getErrorMessage } from '@/api/errors';
import { neutral } from '@/theme/tokens';

const MAX_LOGO = 512 * 1024;
const HEX = /^#[0-9A-Fa-f]{6}$/;
const URLRE = /^https?:\/\/\S+\.\S+$/;
const HOST = /^(?!-)[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const FACTORY = { brand_name: 'Venturing Digitally', logo: '', custom_domain: '', custom_domain_enabled: false, email_sender_name: 'Venturing Digitally', email_footer: '', login_title: 'Welcome back', login_text: 'Sign in to manage companies, subscriptions, licences and billing.' };

const Head = ({ icon, title, description }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
    <IconBadge icon={icon} size={38} />
    <Box><Typography component="div" sx={{ fontSize: 15, fontWeight: 600 }}>{title}</Typography>{description && <Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>{description}</Typography>}</Box>
  </Box>
);

/** Live preview of the top bar and the login card with the chosen brand name, logo, colour and text. */
function BrandPreview({ w, colour }) {
  const c = HEX.test(colour || '') ? colour : '#1557D6';
  return (
    <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '12px', overflow: 'hidden', bgcolor: '#F4F7FB' }}>
      <Box sx={{ bgcolor: c, color: '#fff', px: 2, py: 1.25, display: 'flex', alignItems: 'center', gap: 1.25 }}>
        {w.logo ? <Box component="img" src={w.logo} alt="" sx={{ height: 26, maxWidth: 90, objectFit: 'contain', bgcolor: '#fff', borderRadius: '6px', p: 0.25 }} /> : <Box sx={{ width: 26, height: 26, borderRadius: '6px', bgcolor: 'rgba(255,255,255,0.25)' }} />}
        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{w.brand_name || 'Brand name'}</Typography>
      </Box>
      <Box sx={{ p: 3, display: 'grid', placeItems: 'center' }}>
        <Box sx={{ bgcolor: '#fff', borderRadius: '14px', boxShadow: '0 4px 18px rgba(20,24,36,0.08)', p: 2.5, width: '100%', maxWidth: 300, textAlign: 'center' }}>
          {w.logo && <Box component="img" src={w.logo} alt="" sx={{ height: 40, maxWidth: 140, objectFit: 'contain', mb: 1 }} />}
          <Typography sx={{ fontWeight: 600, fontSize: 16 }}>{w.login_title || 'Welcome'}</Typography>
          <Typography variant="body2" sx={{ color: neutral[600], mb: 1.5 }}>{w.login_text}</Typography>
          <Box sx={{ height: 30, borderRadius: '8px', border: `1px solid ${neutral[200]}`, mb: 1 }} />
          <Box sx={{ height: 30, borderRadius: '8px', bgcolor: c, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 500 }}>Sign in</Box>
        </Box>
      </Box>
    </Box>
  );
}

export default function DomainPage() {
  const { can } = useAuth();
  const toast = useToast();
  const edit = can('settings', 'edit');
  const wl = useConfig('white-label');
  const domain = useConfig('platform-domain');
  const branding = useConfig('platform-branding');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const err = wl.error || domain.error || branding.error;
  const head = <PageHeader title="Domain & White-Label" description="Set the application address, brand name, logo, colour, e-mail sender and login-page text." />;
  if (err) return <>{head}<ErrorState message={err} onRetry={() => { wl.reload(); domain.reload(); branding.reload(); }} /></>;
  if (!wl.value || !domain.value || !branding.value) return <>{head}<Skeleton height={420} /></>;

  const w = wl.value; const colour = branding.value.primary;
  const set = (k, v) => { wl.set(k, v); setErrors((e) => ({ ...e, [k]: undefined })); };

  const pickLogo = (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(f.type)) { toast.error('Upload a PNG, JPG, SVG or WebP image.'); return; }
    if (f.size > MAX_LOGO) { toast.error('The logo must be 512 KB or smaller.'); return; }
    const r = new FileReader();
    r.onload = () => set('logo', String(r.result));
    r.onerror = () => toast.error('Could not read that file.');
    r.readAsDataURL(f);
  };

  const save = async () => {
    const e = {};
    if (!w.brand_name?.trim()) e.brand_name = 'Brand name is required.';
    if (!HEX.test(colour || '')) e.primary = 'Use a hex colour like #1557D6.';
    if (domain.value.platform_url && !URLRE.test(domain.value.platform_url)) e.platform_url = 'Enter a full URL starting with https://';
    if (w.custom_domain && !HOST.test(w.custom_domain.trim())) e.custom_domain = 'Enter a domain like app.yourcompany.com (no https://).';
    if (w.custom_domain_enabled && !w.custom_domain?.trim()) e.custom_domain = 'Enter the custom domain before turning it on.';
    setErrors(e);
    if (Object.keys(e).length) { toast.error('Please fix the highlighted fields.'); return; }
    setBusy(true);
    try {
      await Promise.all([wl.save(), branding.save(), domain.save()]);
      toast.success('Domain & white-label settings saved');
    } catch (x) { toast.error(getErrorMessage(x)); } finally { setBusy(false); }
  };

  return (
    <>
      {head}
      <fieldset disabled={!edit} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.2fr) minmax(0, 1fr)' }, alignItems: 'start' }}>
          <Box sx={{ display: 'grid', gap: 2.5 }}>
            <Panel title={<Head icon={Globe} title="Application Domain" description="Where the panel is reached." />}>
              <Grid cols={1}>
                <Field name="platform_url" label="Application URL" value={domain.value.platform_url} onChange={(_, x) => { domain.set('platform_url', x); setErrors((q) => ({ ...q, platform_url: undefined })); }} errors={errors} helper="Shared with Company & Platform > Domain & Access." />
                <Field name="custom_domain" label="Custom domain (optional)" value={w.custom_domain} onChange={set} errors={errors} placeholder="app.yourcompany.com" />
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Switch checked={Boolean(w.custom_domain_enabled)} onChange={(e) => set('custom_domain_enabled', e.target.checked)} slotProps={{ input: { 'aria-label': 'Use custom domain' } }} />
                  <Typography sx={{ fontSize: 13 }}>Use the custom domain for links in e-mails and licences</Typography>
                </Box>
              </Grid>
              <Typography variant="body2" sx={{ color: neutral[500], mt: 1 }}>Point the domain&apos;s DNS to the panel host first; this setting records the address the product should use.</Typography>
            </Panel>

            <Panel title={<Head icon={ImageIcon} title="Brand" description="Name, logo and primary colour." />}>
              <Grid cols={1}>
                <Field name="brand_name" label="Brand name" required value={w.brand_name} onChange={set} errors={errors} />
                <Box>
                  <Typography sx={{ fontWeight: 500, fontSize: 12.5, mb: 0.5 }}>Logo (PNG, JPG, SVG or WebP, up to 512 KB)</Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                    <Box sx={{ width: 120, height: 64, border: `1px dashed ${neutral[300]}`, borderRadius: '10px', display: 'grid', placeItems: 'center', bgcolor: '#fff' }}>
                      {w.logo ? <Box component="img" src={w.logo} alt="Brand logo" sx={{ maxWidth: 108, maxHeight: 54, objectFit: 'contain' }} /> : <Typography variant="body2" sx={{ color: neutral[400] }}>No logo</Typography>}
                    </Box>
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden onChange={pickLogo} />
                    <Button variant="outlined" startIcon={<Upload size={16} />} onClick={() => fileRef.current?.click()} sx={{ bgcolor: '#fff', color: neutral[900] }}>Upload logo</Button>
                    {w.logo && <Button variant="outlined" color="error" startIcon={<Trash2 size={16} />} onClick={() => set('logo', '')} sx={{ bgcolor: '#fff' }}>Remove</Button>}
                  </Box>
                </Box>
                <Field name="primary" label="Primary colour" value={colour} onChange={(_, x) => { branding.set('primary', x); setErrors((q) => ({ ...q, primary: undefined })); }} errors={errors} helper="Shared with Company & Platform > Platform Branding."
                  slotProps={{ input: { startAdornment: <Box component="input" type="color" value={HEX.test(colour || '') ? colour : '#1557D6'} onChange={(e) => branding.set('primary', e.target.value.toUpperCase())} aria-label="Pick primary colour" sx={{ width: 26, height: 26, p: 0, mr: 1, border: 0, bgcolor: 'transparent', cursor: 'pointer' }} /> } }} />
              </Grid>
            </Panel>

            <Panel title={<Head icon={Mail} title="E-mail Branding" description="Shown on e-mails sent from the panel." />}>
              <Grid cols={1}>
                <Field name="email_sender_name" label="Sender name" value={w.email_sender_name} onChange={set} />
                <Field name="email_footer" label="E-mail footer" multiline rows={3} value={w.email_footer} onChange={set} />
              </Grid>
            </Panel>

            <Panel title={<Head icon={LogIn} title="Login Page" description="Text shown above the sign-in form." />}>
              <Grid cols={1}>
                <Field name="login_title" label="Heading" value={w.login_title} onChange={set} />
                <Field name="login_text" label="Message" multiline rows={2} value={w.login_text} onChange={set} />
              </Grid>
            </Panel>
          </Box>

          <Box sx={{ display: 'grid', gap: 2.5, position: { lg: 'sticky' }, top: { lg: 16 } }}>
            <Panel title="Live preview" description="The top bar and login card with the settings on the left.">
              <BrandPreview w={w} colour={colour} />
              <Typography variant="body2" sx={{ color: neutral[500], mt: 1.5 }}>The brand name, logo, colour and login text are saved and shown here. The panel&apos;s own sidebar and top bar use fixed theme colours and are not recoloured yet.</Typography>
            </Panel>
            <InfoNote icon={Globe} title="Shared with Company & Platform">The application URL and primary colour are the same settings as on <Link href="/settings/platform">Company &amp; Platform</Link>; changing them here changes them there.</InfoNote>
          </Box>
        </Box>
      </fieldset>
      {edit && <SaveBar onReset={() => { wl.setValue((x) => ({ ...x, ...FACTORY })); setErrors({}); toast.info('Reset to default. Click Save Settings to apply.'); }} onSave={save} busy={busy} />}
    </>
  );
}
