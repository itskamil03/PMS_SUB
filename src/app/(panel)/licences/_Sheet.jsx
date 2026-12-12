'use client';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, GlobalStyles, Typography } from '@mui/material';
import { Printer } from 'lucide-react';
import { fmtDate } from '@/lib/format';
import { fontMono, neutral } from '@/theme/tokens';

/**
 * Printable licence sheet in a dialog. "Print" uses the browser print dialog (choose "Save as PDF" to download a PDF);
 * the print styles hide everything except the sheet.
 */
export default function LicenceSheet({ open, onClose, data, autoPrint = false }) {
  if (!data) return null;
  const rows = [
    ['Company', data.company], ['Company ID', data.code], ['Plan', data.plan], ['Validity', `${fmtDate(data.start)} – ${fmtDate(data.end)}`],
    ['Users / Projects / Storage', `${data.users} users · ${data.projects} projects · ${data.storage} GB`], ['Key type', data.key_type], ['Activation limit', `${data.limit} device${Number(data.limit) === 1 ? '' : 's'}`],
    ['Environment', data.environment], ['Deployment', data.deployment], ['Bound to company ID', data.bind_company ? 'Yes' : 'No'], ['Offline grace period', data.grace ? `${data.grace} days` : 'Off'],
    ['Re-activation allowed', data.allow_reactivation ? 'Yes' : 'No'], ['IP restriction', data.ip_restriction ? 'Yes' : 'No'],
    ['Activation mode', data.mode === 'offline' ? 'Offline (grace period)' : 'Online (periodic validation)'], ['Key validity', data.validity && data.validity !== 'subscription' ? `${data.validity} month${Number(data.validity) === 1 ? '' : 's'} (or subscription end if sooner)` : 'Same as subscription'],
  ];
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" slotProps={{ transition: { onEntered: () => { if (autoPrint) window.print(); } } }}>
      <GlobalStyles styles={{ '@media print': { 'body *': { visibility: 'hidden' }, '#licence-sheet, #licence-sheet *': { visibility: 'visible' }, '#licence-sheet': { position: 'fixed', left: 0, top: 0, width: '100%', padding: '24px' } } }} />
      <DialogTitle>{data.preview ? 'Licence preview' : 'Licence details'}</DialogTitle>
      <DialogContent>
        <Box id="licence-sheet" sx={{ p: 2, border: `1px solid ${neutral[100]}`, borderRadius: '12px', bgcolor: '#fff' }}>
          <Typography sx={{ fontWeight: 600, fontSize: 16.5 }}>Venturing Digitally: Project Management Software</Typography>
          <Typography variant="body2" sx={{ color: neutral[600], mb: 2 }}>Licence certificate{data.preview ? ' (preview, the key is issued when you generate it)' : ''}</Typography>
          <Box sx={{ p: 1.5, mb: 2, borderRadius: '10px', bgcolor: '#EAF1FE', textAlign: 'center' }}>
            <Typography variant="caption" sx={{ color: neutral[600] }}>Activation key</Typography>
            <Typography sx={{ fontFamily: fontMono, fontSize: 18, fontWeight: 600, letterSpacing: '0.04em' }}>{data.key || 'Issued on generation'}</Typography>
          </Box>
          {rows.map(([l, x]) => <Box key={l} sx={{ display: 'flex', gap: 2, py: 0.6, borderBottom: `1px solid ${neutral[50]}` }}><Typography variant="body2" sx={{ width: 190, flexShrink: 0, color: neutral[500] }}>{l}</Typography><Typography variant="body2" sx={{ fontWeight: 500 }}>{x || '—'}</Typography></Box>)}
          {data.notes && <Typography variant="body2" sx={{ mt: 1.5, color: neutral[700] }}>Notes: {data.notes}</Typography>}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose}>Close</Button><Button variant="contained" startIcon={<Printer size={16} />} onClick={() => window.print()}>Print / Save as PDF</Button></DialogActions>
    </Dialog>
  );
}
