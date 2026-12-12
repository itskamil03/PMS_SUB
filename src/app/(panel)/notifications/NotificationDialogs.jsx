'use client';
import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Box } from '@mui/material';
import { Field } from '@/components/Form';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/components/ui/feedback';
import { getErrorMessage } from '@/api/errors';
import { NOTIFICATION_STATUSES, NOTIFICATION_TYPES } from '@/lib/alerts';

/**
 * mode 'create': a manual notification / announcement (to one company or all).
 * mode 'send':   a message to one chosen company, saved and shown as "Sent".
 */
export default function NotificationDialog({ mode, onClose, hub }) {
  const toast = useToast();
  const companies = useApi('/companies');
  const send = mode === 'send';
  const [f, setF] = useState({ title: '', text: '', type: 'System', status: 'Informational', company: send ? '' : 'All Companies' });
  const [errors, setErrors] = useState({}); const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  const submit = async () => {
    const e = {};
    if (send && !f.company) e.company = 'Choose a company.';
    if (!send && !f.title.trim()) e.title = 'Enter a title.';
    if (!f.text.trim()) e.text = 'Enter a message.';
    setErrors(e); if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await hub.createManual(send
        ? { kind: 'sent', title: f.title.trim() || `Message to ${f.company}`, text: f.text.trim(), type: 'System', status: 'Sent', company: f.company }
        : { kind: 'manual', title: f.title.trim(), text: f.text.trim(), type: f.type, status: f.status, company: f.company });
      toast.success(send ? `Message sent to ${f.company}` : 'Notification created');
      onClose();
    } catch (err) { toast.error(getErrorMessage(err)); setBusy(false); }
  };
  const names = (companies.data || []).map((c) => c.name);

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{send ? 'Send to Company' : 'Create Notification'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'grid', gap: 2, pt: 1 }}>
          <Field label="Company" name="company" select required={send} value={f.company} onChange={set} errors={errors}>
            {!send && <MenuItem value="All Companies">All Companies</MenuItem>}
            {names.map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
          </Field>
          <Field label={send ? 'Subject (optional)' : 'Title'} name="title" required={!send} value={f.title} onChange={set} errors={errors} />
          <Field label="Message" name="text" required multiline rows={4} value={f.text} onChange={set} errors={errors} />
          {!send && (
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
              <Field label="Type" name="type" select value={f.type} onChange={set}>{NOTIFICATION_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</Field>
              <Field label="Status" name="status" select value={f.status} onChange={set}>{NOTIFICATION_STATUSES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</Field>
            </Box>
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy}>{busy ? 'Saving…' : send ? 'Send Message' : 'Create Notification'}</Button>
      </DialogActions>
    </Dialog>
  );
}
