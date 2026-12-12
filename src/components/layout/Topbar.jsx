'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Avatar, Badge, Box, ButtonBase, Divider, IconButton, InputAdornment, ListItemIcon, Menu, MenuItem, TextField, Tooltip, Typography } from '@mui/material';
import { Bell, ChevronDown, KeyRound, LogOut, Menu as MenuIcon, Search } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import ChangePasswordDialog from '@/components/security/ChangePasswordDialog';
import { neutral, layout } from '@/theme/tokens';

const initials = (name) => String(name || 'U').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'U';

function AlertBell({ count }) {
  const router = useRouter();
  return (
    <Tooltip title="Notifications">
      <IconButton onClick={() => router.push('/notifications')} aria-label={count ? `Notifications, ${count} need attention` : 'Notifications'} sx={{ width: 40, height: 40, color: neutral[700] }}>
        <Badge variant="dot" color="error" invisible={!count}><Bell size={21} strokeWidth={1.75} /></Badge>
      </IconButton>
    </Tooltip>
  );
}

export default function Topbar({ onToggleNav, alertCount = 0 }) {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [anchor, setAnchor] = useState(null);
  const [q, setQ] = useState('');
  const [pwOpen, setPwOpen] = useState(false);

  const search = (e) => { e.preventDefault(); if (q.trim()) router.push(`/companies?q=${encodeURIComponent(q.trim())}`); };

  return (
    <Box component="header" sx={{
      height: layout.topbarHeight, flexShrink: 0, display: 'flex', alignItems: 'center', gap: { xs: 1, md: 2 }, px: { xs: 1.5, md: 3 },
      bgcolor: '#FFFFFF', borderBottom: `1px solid ${neutral[100]}`, position: 'relative', zIndex: 1100,
    }}>
      <Tooltip title="Show / hide menu"><IconButton onClick={onToggleNav} aria-label="Toggle navigation menu" sx={{ color: neutral[800], flexShrink: 0 }}><MenuIcon size={22} /></IconButton></Tooltip>
      <Box sx={{ minWidth: 0, display: { xs: 'none', sm: 'block' }, flexShrink: 0 }}>
        <Typography component="div" sx={{ fontSize: 16.5, fontWeight: 600, letterSpacing: '-0.01em', color: neutral[900], lineHeight: 1.25 }} noWrap>Project Management Software</Typography>
        <Typography component="div" sx={{ fontSize: 12.5, color: neutral[600], lineHeight: 1.3 }} noWrap>Subscription &amp; Licence Management Panel</Typography>
      </Box>
      <Box component="form" onSubmit={search} sx={{ flex: 1, display: 'flex', justifyContent: 'flex-end', minWidth: 0 }}>
        <TextField size="small" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company, licence key, invoice…" sx={{ width: '100%', maxWidth: 680, '& .MuiOutlinedInput-root': { bgcolor: '#fff', borderRadius: '10px', height: 42, '& fieldset': { borderColor: neutral[200] } } }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={17} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search' } }} />
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.5, md: 1 }, flexShrink: 0 }}>
        <AlertBell count={alertCount} />
        <Box sx={{ width: '1px', height: 24, bgcolor: neutral[100], mx: 0.5, display: { xs: 'none', md: 'block' } }} />
        <ButtonBase onClick={(e) => setAnchor(e.currentTarget)} aria-label="Account menu" sx={{ display: 'flex', alignItems: 'center', gap: 1, pl: 0.5, pr: { xs: 0.5, md: 1 }, py: 0.5, borderRadius: '10px', '&:hover': { bgcolor: neutral[50] } }}>
          <Avatar src="/collapsedlogo.jpeg" alt="" sx={{ width: 40, height: 40, bgcolor: '#0A1E4F' }}>{initials(user?.name)}</Avatar>
          <Box sx={{ display: { xs: 'none', md: 'block' }, textAlign: 'left', maxWidth: 160 }}>
            <Typography variant="body2" sx={{ fontWeight: 500, color: neutral[900], lineHeight: 1.2 }} noWrap>{user?.name}</Typography>
            <Typography variant="caption" sx={{ color: neutral[600], fontWeight: 400 }} noWrap component="div">Venturing Digitally</Typography>
          </Box>
          <ChevronDown size={16} color={neutral[400]} />
        </ButtonBase>
        <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { mt: 1, minWidth: 230 } } }}>
          <Box sx={{ px: 2, py: 1.25 }}>
            <Typography variant="body1" sx={{ fontWeight: 500 }} noWrap>{user?.name}</Typography>
            <Typography variant="body2" sx={{ color: neutral[500] }} noWrap>{user?.email}</Typography>
            {user?.role_name && <Typography variant="caption" sx={{ color: neutral[600], display: 'block' }} noWrap>{user.role_name}</Typography>}
            {user?.password_expiry_warning && <Typography variant="caption" sx={{ color: 'warning.dark', display: 'block', mt: 0.5 }}>Password expires in {user.password_expires_in_days} day{user.password_expires_in_days === 1 ? '' : 's'}</Typography>}
          </Box>
          <Divider sx={{ my: 0.5 }} />
          <MenuItem onClick={() => { setAnchor(null); setPwOpen(true); }}><ListItemIcon><KeyRound size={17} /></ListItemIcon>Change password</MenuItem>
          <MenuItem onClick={() => { setAnchor(null); logout(); }} sx={{ color: 'error.main' }}><ListItemIcon sx={{ color: 'error.main' }}><LogOut size={17} /></ListItemIcon>Sign out</MenuItem>
        </Menu>
        <ChangePasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} />
      </Box>
    </Box>
  );
}
