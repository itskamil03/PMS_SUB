'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Box, Button, Checkbox, CircularProgress, FormControlLabel, IconButton, InputAdornment, TextField, Typography } from '@mui/material';
import { ArrowRight, Building2, Eye, EyeOff, KeyRound, ReceiptText } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getErrorMessage } from '@/api/errors';
import PasswordChangeForm from '@/components/security/PasswordChangeForm';

const label = { display: 'block', fontSize: 13, fontWeight: 500, mb: 0.75, color: '#3A4152' };
const pill = { '& .MuiOutlinedInput-root': { borderRadius: 999, height: 48, bgcolor: '#fff' } };
const REMEMBER_KEY = 'vd_panel_email';
const FEATURES = [
  { icon: Building2, title: 'Client companies & plans', text: 'Register clients and assign subscription plans.' },
  { icon: KeyRound, title: 'Activation keys & licences', text: 'Generate, email and control licence keys.' },
  { icon: ReceiptText, title: 'Billing & payments', text: 'Invoices, payments and renewals in one place.' },
];

export default function LoginPage() {
  const { user, ready, login, logout } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState(false);

  // an expired or forced password shows the 'Set a new password' screen instead of the sign-in form
  const changing = Boolean(user?.must_change_password);
  useEffect(() => { if (ready && user && !user.must_change_password) router.replace('/'); }, [ready, user, router]);
  useEffect(() => { const saved = localStorage.getItem(REMEMBER_KEY); if (saved) { setEmail(saved); setRemember(true); } }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) { setError('Enter your email and password.'); return; }
    setBusy(true); setError('');
    try {
      const me = await login(email.trim(), password);
      if (remember) localStorage.setItem(REMEMBER_KEY, email.trim()); else localStorage.removeItem(REMEMBER_KEY);
      if (me.must_change_password) { setPassword(''); setBusy(false); return; }
      router.replace('/');
    } catch (err) { setError(getErrorMessage(err, 'Sign-in failed. Please try again.')); setBusy(false); }
  };

  return (
    <Box sx={{
      minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2, position: 'relative', overflow: 'hidden', color: '#fff',
      background: 'radial-gradient(900px 500px at 15% 10%, rgba(21,87,214,0.55), transparent 60%), radial-gradient(800px 500px at 90% 95%, rgba(56,132,255,0.35), transparent 60%), linear-gradient(160deg, #061232 0%, #0A1B4D 50%, #0B2A66 100%)',
      '&::before': { content: '""', position: 'absolute', inset: 0, pointerEvents: 'none', backgroundImage: 'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)', backgroundSize: '48px 48px', maskImage: 'radial-gradient(ellipse at center, #000 30%, transparent 75%)', WebkitMaskImage: 'radial-gradient(ellipse at center, #000 30%, transparent 75%)' },
    }}>
      <Box sx={{ position: 'absolute', top: -140, right: -120, width: 420, height: 420, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.08)', pointerEvents: 'none' }} />
      <Box sx={{ position: 'absolute', bottom: -180, left: -140, width: 520, height: 520, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.08)', pointerEvents: 'none' }} />
      <Typography sx={{ position: 'absolute', bottom: 16, left: 0, right: 0, textAlign: 'center', fontSize: 12, color: 'rgba(255,255,255,0.55)' }}>© {new Date().getFullYear()} Venturing Digitally · Subscription &amp; Licence Management</Typography>
      <Box sx={{ position: 'relative', width: '100%', maxWidth: 940, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '5fr 6fr' }, bgcolor: '#fff', color: 'text.primary', borderRadius: '24px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.25)', boxShadow: '0 40px 100px rgba(0,0,0,0.5)' }}>
        <Box sx={{ position: 'relative', overflow: 'hidden', color: '#fff', p: { xs: 3, md: 5 }, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 4, background: 'linear-gradient(165deg, #1557D6 0%, #0B2A66 60%, #0A1B4D 100%)' }}>
          <Box sx={{ position: 'absolute', top: -90, right: -90, width: 260, height: 260, borderRadius: '50%', bgcolor: 'rgba(255,255,255,0.07)' }} />
          <Box sx={{ position: 'absolute', bottom: -70, left: -50, width: 200, height: 200, borderRadius: '50%', bgcolor: 'rgba(255,255,255,0.05)' }} />
          <Box sx={{ position: 'relative' }}>
            <Box sx={{ width: 60, height: 60, mb: 2, borderRadius: '16px', bgcolor: '#fff', display: 'grid', placeItems: 'center', boxShadow: '0 8px 24px rgba(0,0,0,0.25)' }}>
              <Box component="img" src="/collapsedlogo.jpeg" alt="VD" sx={{ width: 48, height: 48, objectFit: 'contain' }} />
            </Box>
            <Typography component="h1" sx={{ fontSize: 19, fontWeight: 600, letterSpacing: '0.04em', lineHeight: 1.25 }}>VENTURING DIGITALLY</Typography>
            <Typography sx={{ fontSize: 12.5, letterSpacing: '0.08em', opacity: 0.8, mt: 0.75 }}>SUBSCRIPTION &amp; LICENCE MANAGEMENT</Typography>
          </Box>
          <Box sx={{ position: 'relative', display: { xs: 'none', md: 'flex' }, flexDirection: 'column', gap: 2 }}>
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <Box key={title} sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
                <Box sx={{ width: 36, height: 36, flex: 'none', borderRadius: '10px', bgcolor: 'rgba(255,255,255,0.14)', display: 'grid', placeItems: 'center' }}><Icon size={18} /></Box>
                <Box><Typography sx={{ fontSize: 13, fontWeight: 500 }}>{title}</Typography><Typography sx={{ fontSize: 12.5, opacity: 0.75 }}>{text}</Typography></Box>
              </Box>
            ))}
          </Box>
        </Box>
        {changing ? (
          <Box sx={{ p: { xs: 3, sm: 5 }, alignSelf: 'center' }}>
            <Typography component="h2" sx={{ fontSize: 18, fontWeight: 600 }}>Set a new password</Typography>
            <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>{user.password_change_reason === 'expired' ? 'Your password has expired. Choose a new one to continue.' : 'For security, choose a new password before you continue.'}</Typography>
            <PasswordChangeForm pill submitLabel="Set new password" onDone={() => router.replace('/')} />
            <Button size="small" onClick={logout} sx={{ mt: 2, textTransform: 'none', fontWeight: 500 }}>Sign out</Button>
          </Box>
        ) : (
        <Box component="form" onSubmit={submit} noValidate sx={{ p: { xs: 3, sm: 5 }, alignSelf: 'center' }}>
          <Typography component="h2" sx={{ fontSize: 18, fontWeight: 600 }}>Welcome Back</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>Sign in to access your subscription administration panel.</Typography>
          {error && <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2.5 }}>{error}</Alert>}
          {info && <Alert severity="info" onClose={() => setInfo(false)} sx={{ mb: 2.5 }}>Passwords are reset by a Super Admin. Ask them to set a new password for you under Admin &amp; Access.</Alert>}
          <Typography component="label" htmlFor="email" sx={label}>Admin Email</Typography>
          <TextField id="email" type="email" autoComplete="email" autoFocus fullWidth placeholder="Enter admin email" value={email} onChange={(e) => setEmail(e.target.value)} sx={{ ...pill, mb: 2.5 }} />
          <Typography component="label" htmlFor="password" sx={label}>Password</Typography>
          <TextField id="password" type={show ? 'text' : 'password'} autoComplete="current-password" fullWidth placeholder="Enter password" value={password} onChange={(e) => setPassword(e.target.value)} sx={pill}
            slotProps={{ input: { endAdornment: <InputAdornment position="end"><IconButton edge="end" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</IconButton></InputAdornment> } }} />
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1.5, mb: 2.5 }}>
            <FormControlLabel control={<Checkbox size="small" checked={remember} onChange={(e) => setRemember(e.target.checked)} />} label={<Typography variant="body2">Remember me</Typography>} />
            <Button size="small" onClick={() => setInfo(true)} sx={{ textTransform: 'none', fontWeight: 500 }}>Forgot password?</Button>
          </Box>
          <Button type="submit" variant="contained" size="large" fullWidth disabled={busy} endIcon={busy ? undefined : <ArrowRight size={18} />} sx={{ py: 1.4, borderRadius: 999, bgcolor: '#0D0D0D', '&:hover': { bgcolor: '#222' } }}>
            {busy ? <CircularProgress size={22} color="inherit" /> : 'Sign In'}
          </Button>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2.5, textAlign: 'center' }}>Protected administrative access</Typography>
        </Box>
        )}
      </Box>
    </Box>
  );
}
