'use client';
import { useState } from 'react';
import { Box, Button, InputAdornment, MenuItem, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { Building2, UserRound, MapPin, FileText, ArrowRight, Mail, Globe, Info } from 'lucide-react';
import { Panel } from '@/components/ui';
import { Field } from '@/components/Form';
import { getErrorMessage } from '@/api/errors';
import { useToast } from '@/components/ui/feedback';
import { neutral } from '@/theme/tokens';

export const REG_TYPES = ['Private Limited', 'Public Limited', 'LLP', 'Partnership', 'Proprietorship', 'Trust / Society', 'Educational Institution', 'Other'];
export const INDIA_STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
export const COUNTRIES = ['India', 'United States', 'United Kingdom', 'United Arab Emirates', 'Singapore', 'Australia', 'Canada', 'Germany', 'Nepal', 'Bangladesh', 'Sri Lanka', 'Other'];
const INDUSTRIES = ['Manufacturing', 'IT Services', 'Energy', 'Construction', 'Education', 'Healthcare', 'Retail', 'Finance', 'Logistics', 'Real Estate', 'Other'];
const DIAL = ['+91', '+1', '+44', '+971', '+65', '+61', '+49', '+977', '+880', '+94'];
const EMPTY = { name: '', registration_type: 'Private Limited', gstin: '', pan: '', cin: '', alternate_email: '', contact_name: '', designation: '', phone: '', email: '', address: '', city: '', state: '', pin: '', country: 'India', industry: '', website: '', remarks: '' };

/** "+91 98765 43210" -> ['+91', '98765 43210'] */
const splitPhone = (p) => { const m = String(p || '').match(/^(\+\d{1,3})\s*(.*)$/); return m ? [m[1], m[2]] : ['+91', String(p || '')]; };

const T = (Icon, text, note) => <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 15, fontWeight: 600 }}><Icon size={19} color="#1557D6" />{text}{note && <Box component="span" sx={{ fontWeight: 400, fontSize: 12.5, color: '#6B7385' }}>{note}</Box>}</Box>;
const Row = ({ cols, children }) => <Box sx={{ display: 'grid', gap: 1.75, gridTemplateColumns: { xs: '1fr', md: cols } }}>{children}</Box>;
const Section = ({ children, first }) => <Box sx={{ pt: first ? 0 : 2, mt: first ? 0 : 2, borderTop: first ? 'none' : `1px solid ${neutral[100]}`, display: 'grid', gap: 1.75 }}>{children}</Box>;
const adorn = (Icon) => ({ input: { startAdornment: <InputAdornment position="start"><Icon size={16} color={neutral[500]} /></InputAdornment> } });

/** Used for both "Add company" and "Edit company". */
export default function CompanyForm({ initial, onSubmit, submitLabel = 'Save company', onCancel, aside }) {
  const toast = useToast();
  const editing = Boolean(initial?.id);
  const [cc0, num0] = splitPhone(initial?.phone);
  const [v, setV] = useState({ ...EMPTY, ...(initial || {}), phone: num0 });
  const [cc, setCc] = useState(cc0);
  const [idMode, setIdMode] = useState('auto');
  const [customId, setCustomId] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!v.name.trim()) er.name = 'Company name is required';
    if (!v.contact_name.trim()) er.contact_name = 'Contact person is required';
    if (!v.email.trim() || !/^\S+@\S+\.\S+$/.test(v.email)) er.email = 'Enter a valid email address';
    if (String(v.phone).replace(/\D/g, '').length < 10) er.phone = 'Enter a valid mobile number';
    if (v.gstin && !/^[0-9A-Z]{15}$/i.test(v.gstin.trim())) er.gstin = 'GSTIN has 15 letters and digits';
    if (!editing && idMode === 'custom' && !/^[A-Za-z0-9][A-Za-z0-9-]{2,23}$/.test(customId.trim())) er.code = 'Use 3-24 letters, digits or hyphens';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const body = { ...v, name: v.name.trim(), email: v.email.trim(), phone: `${cc} ${String(v.phone).trim()}`, gstin: v.gstin.trim().toUpperCase(), pan: v.pan.trim().toUpperCase() };
      if (!editing && idMode === 'custom') body.code = customId.trim().toUpperCase(); else delete body.code;
      await onSubmit(body);
    } catch (err) { setErrors(err.fieldErrors || {}); toast.error(getErrorMessage(err)); setBusy(false); }
  };
  const F = (name, label, extra = {}) => <Field name={name} label={label} onChange={set} errors={errors} value={v[name]} {...extra} />;
  const sel = (name, label, list, extra = {}) => <Field name={name} label={label} select onChange={set} errors={errors} value={v[name]} {...extra}>{[...new Set([...(v[name] && !list.includes(v[name]) ? [v[name]] : []), ...list])].map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</Field>;

  const idField = (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5, fontSize: 12.5, fontWeight: 500, color: neutral[800] }}>
        Company ID <Box component="span" sx={{ fontWeight: 400, fontSize: 11.5, color: neutral[600] }}>(Auto / Custom)</Box>
        <Tooltip title="Auto creates the next VD- number. Choose Custom to type your own unique ID."><Box sx={{ display: 'flex' }}><Info size={14} color={neutral[500]} /></Box></Tooltip>
        {!editing && (
          <ToggleButtonGroup exclusive size="small" value={idMode} onChange={(_, m) => m && setIdMode(m)} sx={{ ml: 'auto', '& .MuiToggleButton-root': { py: 0, px: 1, fontSize: 11.5, textTransform: 'none' } }}>
            <ToggleButton value="auto">Auto</ToggleButton><ToggleButton value="custom">Custom</ToggleButton>
          </ToggleButtonGroup>
        )}
      </Box>
      {editing ? <TextField size="small" fullWidth value={initial.code || ''} disabled />
        : idMode === 'auto' ? <TextField size="small" fullWidth value="" placeholder="Auto-generated on save" disabled />
          : <TextField size="small" fullWidth autoFocus value={customId} onChange={(e) => { setCustomId(e.target.value); setErrors((x) => ({ ...x, code: undefined })); }} placeholder="e.g. KHETAN-001" error={Boolean(errors.code)} helperText={(Array.isArray(errors.code) ? errors.code[0] : errors.code) || 'Must be unique'} />}
    </Box>
  );
  const phone = (
    <Box>
      <Typography component="label" sx={{ display: 'block', fontSize: 12.5, fontWeight: 500, mb: 0.5, color: neutral[800] }}>Mobile Number<Box component="span" sx={{ color: 'error.main' }}> *</Box></Typography>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <TextField select size="small" value={cc} onChange={(e) => setCc(e.target.value)} sx={{ width: 96, flexShrink: 0 }}>{DIAL.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}</TextField>
        <TextField id="f-phone" size="small" fullWidth value={v.phone} onChange={(e) => set('phone', e.target.value)} placeholder="98765 43210" error={Boolean(errors.phone)} helperText={Array.isArray(errors.phone) ? errors.phone[0] : errors.phone} />
      </Box>
    </Box>
  );

  return (
    <Box component="form" onSubmit={submit} noValidate sx={{ display: 'grid', gap: 2, gridTemplateColumns: aside ? { xs: '1fr', lg: 'minmax(0,1fr) 380px' } : 'minmax(0,1000px)', alignItems: 'start' }}>
      <Panel>
        <Section first>
          {T(Building2, 'Company Information')}
          <Row cols="1fr 1fr">{F('name', 'Company Name', { required: true })}{idField}</Row>
          <Row cols="1.1fr 1fr 1fr 1.1fr">
            {sel('registration_type', 'Registration Type', REG_TYPES, { required: true })}
            {F('gstin', 'GSTIN', { placeholder: '15-character GSTIN' })}
            {F('pan', 'PAN', { placeholder: '10-character PAN' })}
            {F('cin', 'CIN (Optional)')}
          </Row>
        </Section>
        <Section>
          {T(UserRound, 'Contact Information')}
          <Row cols="1fr 1fr 1.2fr">{F('contact_name', 'Contact Person', { required: true })}{F('designation', 'Designation')}{phone}</Row>
          <Row cols="1fr 1fr">
            {F('email', 'Email Address', { required: true, type: 'email', slotProps: adorn(Mail) })}
            {F('alternate_email', 'Alternate Email (Optional)', { type: 'email', slotProps: adorn(Mail) })}
          </Row>
        </Section>
        <Section>
          {T(MapPin, 'Company Address')}
          {F('address', 'Address', { required: true })}
          <Row cols="1fr 1fr 0.8fr 1fr">
            {F('city', 'City', { required: true })}
            {v.country === 'India' ? sel('state', 'State', INDIA_STATES, { required: true }) : F('state', 'State / Province', { required: true })}
            {F('pin', 'PIN Code', { required: true })}
            {sel('country', 'Country', COUNTRIES, { required: true })}
          </Row>
        </Section>
        <Section>
          {T(FileText, 'Additional Details', ' (Optional)')}
          <Row cols="1.2fr 1fr 1.4fr">
            {F('website', 'Company Website', { placeholder: 'https://', slotProps: adorn(Globe) })}
            {sel('industry', 'Industry / Sector', INDUSTRIES)}
            {F('remarks', 'Remarks', { multiline: true, rows: 2 })}
          </Row>
        </Section>
        <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'space-between', mt: 2.5, pt: 2, borderTop: `1px solid ${neutral[100]}` }}>
          {onCancel ? <Button variant="outlined" onClick={onCancel} disabled={busy} sx={{ color: neutral[900], borderColor: neutral[200] }}>Cancel</Button> : <span />}
          <Button type="submit" variant="contained" disabled={busy}>{busy ? 'Saving…' : submitLabel}{!busy && submitLabel.includes('Continue') && <ArrowRight size={16} style={{ marginLeft: 8 }} />}</Button>
        </Box>
      </Panel>
      {aside}
    </Box>
  );
}
