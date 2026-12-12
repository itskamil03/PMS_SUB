'use client';
import { useState } from 'react';
import { Alert, Box, Button, CircularProgress, IconButton, InputAdornment, TextField, Typography } from '@mui/material';
import { Check, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getErrorMessage } from '@/api/errors';

const label = { display: 'block', fontSize: 13, fontWeight: 500, mb: 0.75, color: '#3A4152' };
const pillField = { '& .MuiOutlinedInput-root': { borderRadius: 999, height: 48, bgcolor: '#fff' } };

/**
 * Current password + new password + confirmation. Shows the password rules the server sent (user.password_hints).
 * Used by the full-page "Set a new password" screen (pill = true) and by the Change password dialog.
 */
export default function PasswordChangeForm({ onDone, submitLabel = 'Update password', pill = false, children }) {
  const { user, changePassword } = useAuth();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [show, setShow] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const set = (k) => (e) => { setF((s) => ({ ...s, [k]: e.target.value })); setError(''); };
  const hints = user?.password_hints || [];

  const submit = async (e) => {
    e.preventDefault();
    if (!f.current || !f.next) { setError('Enter your current password and a new password.'); return; }
    if (f.next !== f.confirm) { setError('The new password and its confirmation do not match.'); return; }
    setBusy(true); setError('');
    try { await changePassword(f.current, f.next); onDone?.(); } catch (err) { setError(getErrorMessage(err, 'Could not change the password.')); setBusy(false); }
  };
  const field = (id, text, key, auto) => (
    <Box sx={{ mb: 2 }}>
      {pill ? <Typography component="label" htmlFor={id} sx={label}>{text}</Typography> : null}
      <TextField id={id} type={show ? 'text' : 'password'} autoComplete={auto} fullWidth size={pill ? 'medium' : 'small'} label={pill ? undefined : text} placeholder={pill ? text : undefined} value={f[key]} onChange={set(key)} sx={pill ? pillField : undefined}
        slotProps={key === 'current' ? { input: { endAdornment: <InputAdornment position="end"><IconButton edge="end" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide passwords' : 'Show passwords'}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</IconButton></InputAdornment> } } : undefined} />
    </Box>
  );
  return (
    <Box component="form" onSubmit={submit} noValidate>
      {children}
      {error && <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>{error}</Alert>}
      {field('pw-current', 'Current password', 'current', 'current-password')}
      {field('pw-new', 'New password', 'next', 'new-password')}
      {field('pw-confirm', 'Confirm new password', 'confirm', 'new-password')}
      {hints.length > 0 && (
        <Box sx={{ mb: 2, p: 1.5, borderRadius: '12px', bgcolor: '#F4F7FB' }}>
          <Typography sx={{ fontSize: 12.5, fontWeight: 600, mb: 0.5 }}>Your new password needs</Typography>
          {hints.map((h) => <Box key={h} sx={{ display: 'flex', gap: 0.75, alignItems: 'center', fontSize: 12.5, color: '#3A4152' }}><Check size={13} color="#1557D6" />{h}</Box>)}
        </Box>
      )}
      <Button type="submit" variant="contained" size="large" fullWidth disabled={busy} sx={pill ? { py: 1.4, borderRadius: 999, bgcolor: '#0D0D0D', '&:hover': { bgcolor: '#222' } } : undefined}>
        {busy ? <CircularProgress size={22} color="inherit" /> : submitLabel}
      </Button>
    </Box>
  );
}
