'use client';
import { Box, Button, Drawer, GlobalStyles, IconButton, Typography } from '@mui/material';
import { Activity, ArrowLeft, Building2, CheckCircle2, Download, FileText, Info, Monitor, RefreshCw, ShieldAlert, User, X, XCircle } from 'lucide-react';
import { Tag } from '@/components/ui/kit';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { downloadCsv, MODULE_TONE } from './logUtils';

const BANNER = { Success: ['#E3F7EA', '#15803D', CheckCircle2], Info: ['#E6F0FE', '#1557D6', Info], Warning: ['#FEF1DC', '#C2610C', ShieldAlert], Error: ['#FDE8E8', '#DC2626', XCircle], Critical: ['#FDE8E8', '#DC2626', ShieldAlert] };
const PILL = { Success: ['#DDF3E5', '#15803D'], Info: ['#DCEAFD', '#1557D6'], Warning: ['#FDE9CF', '#C2610C'], Error: ['#FCE0E0', '#DC2626'], Critical: ['#FCE0E0', '#DC2626'] };
function SeverityPill({ severity }) {
  const [bg, fg] = PILL[severity] || PILL.Info; const Ico = severity === 'Success' ? CheckCircle2 : severity === 'Info' ? Info : severity === 'Warning' ? ShieldAlert : XCircle;
  return <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: 1.25, py: 0.35, borderRadius: '999px', bgcolor: bg, color: fg, fontSize: 12.5, fontWeight: 500, whiteSpace: 'nowrap' }}><Ico size={13} />{severity}</Box>;
}
const isLocal = (ip) => !ip || ip === '::1' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const show = (v) => (v === '' || v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function Card({ icon: Icon, title, children, sx }) {
  return (
    <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '12px', p: 2, bgcolor: '#fff', ...sx }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, color: '#1557D6' }}><Icon size={20} /><Typography sx={{ fontWeight: 600, fontSize: 14.5, color: neutral[900] }}>{title}</Typography></Box>
      <Box sx={{ display: 'grid', gap: 1 }}>{children}</Box>
    </Box>
  );
}
const Row = ({ label, children }) => (
  <Box sx={{ display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr)', gap: 1, fontSize: 13 }}>
    <Typography sx={{ fontWeight: 500, fontSize: 13, color: neutral[800] }}>{label}</Typography><Box sx={{ minWidth: 0, wordBreak: 'break-word' }}>{children}</Box>
  </Box>
);

export default function LogDrawer({ log, onClose }) {
  const open = Boolean(log);
  const l = log || {};
  const [bg, fg, Icon] = BANNER[l.severity] || BANNER.Info;
  const changes = l.changes || [];
  const exportExcel = () => {
    const lines = [['Field', 'Value'], ['Activity ID', l.code], ['Date & Time', fmtDateTime(l.at)], ['Action', l.action], ['Action Type', l.action_type], ['Module', l.module], ['Severity', l.severity], ['Details', l.details], ['User', l.user], ['Role', l.role], ['Email', l.user_email], ['Mobile', l.user_mobile], ['IP Address', l.ip], ['Browser', l.browser], ['OS', l.os], ['Company', l.company], ['Company Code', l.company_code], ['Plan', l.plan_name], ['Licence Key', l.licence_key]];
    if (changes.length) { lines.push([], ['Change', 'Previous value', 'Updated value'], ...changes.map((c) => [c.field, show(c.from), show(c.to)])); }
    downloadCsv(`${l.code || 'activity'}.csv`, lines);
  };

  return (
    <Drawer anchor="right" open={open} onClose={onClose} ModalProps={{ className: 'log-drawer-root' }} slotProps={{ paper: { className: 'log-drawer-paper', sx: { width: { xs: '100%', md: 760 }, bgcolor: '#F4F7FB', display: 'flex', flexDirection: 'column' } } }}>
      <GlobalStyles styles={{ '@media print': { 'body > *:not(.log-drawer-root)': { display: 'none !important' }, '.log-drawer-root': { position: 'static !important' }, '.MuiBackdrop-root': { display: 'none !important' }, '.log-drawer-paper': { position: 'static !important', width: '100% !important', height: 'auto !important', boxShadow: 'none !important' }, '.no-print': { display: 'none !important' } } }} />
      {open && (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 2.5, pb: 1.5 }}>
            <Box sx={{ width: 46, height: 46, borderRadius: '12px', bgcolor: '#1557D6', color: '#fff', display: 'grid', placeItems: 'center' }}><FileText size={22} /></Box>
            <Box sx={{ flex: 1 }}><Typography component="h2" sx={{ fontSize: 18, fontWeight: 600 }}>Activity Log Details</Typography><Typography variant="body2" sx={{ color: neutral[600] }}>Complete information about the selected activity.</Typography></Box>
            <IconButton className="no-print" aria-label="Close" onClick={onClose}><X size={20} /></IconButton>
          </Box>
          <Box sx={{ flex: 1, overflowY: 'auto', px: 2.5, pb: 2, display: 'grid', gap: 2, alignContent: 'start' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 2, borderRadius: '12px', bgcolor: bg, border: `1px solid ${neutral[100]}` }}>
              <Box sx={{ color: fg, display: 'grid' }}><Icon size={34} /></Box>
              <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontWeight: 600, fontSize: 16.5 }}>{l.action}</Typography><Typography variant="body2" sx={{ color: neutral[700] }}>{l.details || 'No further details were recorded.'}</Typography></Box>
              <Box sx={{ textAlign: 'right' }}><SeverityPill severity={l.severity} /><Typography variant="body2" sx={{ mt: 0.5, fontWeight: 500 }}>{fmtDateTime(l.at)}</Typography></Box>
            </Box>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
              <Card icon={Info} title="Activity Information">
                <Row label="Activity ID">{l.code}</Row>
                <Row label="Module"><Tag tone={MODULE_TONE[l.module] || 'blue'}>{l.module}</Tag></Row>
                <Row label="Action Type">{l.action_type}</Row>
                <Row label="Severity"><SeverityPill severity={l.severity} /></Row>
                <Row label="Date & Time">{fmtDateTime(l.at)}</Row>
              </Card>
              <Card icon={User} title="User Information">
                <Row label="User Name"><b>{l.user}</b></Row>
                <Row label="Role">{l.role ? <Tag tone="purple">{l.role}</Tag> : '—'}</Row>
                <Row label="Email">{show(l.user_email)}</Row>
                <Row label="Mobile">{show(l.user_mobile)}</Row>
                <Row label="IP Address">{show(l.ip)}</Row>
              </Card>
              {l.company_id && (
                <Card icon={Building2} title="Company & Subscription">
                  <Row label="Company"><b>{l.company}</b></Row>
                  <Row label="Company Code">{show(l.company_code)}</Row>
                  <Row label="Subscription Plan">{l.plan_name ? <Tag tone="blue">{l.plan_name}</Tag> : '—'}</Row>
                  <Row label="Subscription ID">{show(l.subscription_ref)}</Row>
                  <Row label="Licence Key">{show(l.licence_key)}</Row>
                  <Row label="Validity">{l.valid_from ? `${fmtDate(l.valid_from)} – ${fmtDate(l.valid_to)}` : '—'}</Row>
                </Card>
              )}
              <Card icon={Monitor} title="Device & Location">
                <Row label="Device">{l.device ? `${l.device}${l.os ? ` (${l.os})` : ''}` : 'Not recorded'}</Row>
                <Row label="Browser">{show(l.browser)}</Row>
                <Row label="IP Address">{show(l.ip)}</Row>
                <Row label="Location">{l.location || (l.ip ? (isLocal(l.ip) ? 'Local / private network' : 'Not recorded') : '—')}</Row>
                <Row label="Status">{l.action_type === 'Failed Login' ? <Tag tone="red">Failed Login</Tag> : l.user_id ? <Tag tone="green">Authenticated Login</Tag> : '—'}</Row>
              </Card>
            </Box>
            {changes.length > 0 && (
              <Card icon={RefreshCw} title="Change Details">
                <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 1fr) 1.4fr 24px 1.4fr', gap: 1, fontSize: 13, alignItems: 'center' }}>
                  {['Field', 'Previous Value', '', 'Updated Value'].map((h, i) => <Typography key={i} sx={{ fontWeight: 600, fontSize: 12.5, bgcolor: '#F4F7FB', p: 0.75, borderRadius: '6px' }}>{h}</Typography>)}
                  {changes.map((c, i) => (
                    <Box key={i} sx={{ display: 'contents' }}>
                      <Typography sx={{ fontWeight: 500, fontSize: 13 }}>{c.field}</Typography><Box sx={{ wordBreak: 'break-word' }}>{show(c.from)}</Box><Typography sx={{ color: neutral[500] }}>→</Typography><Box sx={{ wordBreak: 'break-word' }}>{show(c.to)}</Box>
                    </Box>
                  ))}
                </Box>
              </Card>
            )}
          </Box>
          <Box className="no-print" sx={{ display: 'flex', gap: 1.5, p: 2, borderTop: `1px solid ${neutral[100]}`, bgcolor: '#fff' }}>
            <Button variant="outlined" startIcon={<ArrowLeft size={16} />} onClick={onClose}>Back to Activity Logs</Button>
            <Box sx={{ flex: 1 }} />
            <Button variant="outlined" startIcon={<Download size={16} />} onClick={() => window.print()}>Export PDF</Button>
            <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportExcel}>Export Excel</Button>
          </Box>
        </>
      )}
    </Drawer>
  );
}
