'use client';
import { useState } from 'react';
import { Box, Button, Popover, TextField, Typography } from '@mui/material';
import { Calendar } from 'lucide-react';
import { neutral } from '@/theme/tokens';

const show = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * One control for a date range, as in the mockups ("Select Date Range" → "01 Oct 2026 – 31 Dec 2026").
 * `from` / `to` are 'YYYY-MM-DD' strings ('' = open). `onChange(from, to)` fires when Apply or Clear is pressed.
 */
export default function DateRangeField({ from, to, onChange, label = 'Select Date Range', width = 250 }) {
  const [anchor, setAnchor] = useState(null);
  const [a, setA] = useState(from || '');
  const [b, setB] = useState(to || '');
  const text = from || to ? `${from ? show(from) : 'Any'} – ${to ? show(to) : 'Any'}` : label;
  const preset = (days) => { const end = new Date(); const start = new Date(); start.setDate(end.getDate() - days); setA(iso(start)); setB(iso(end)); };
  return (
    <>
      <Button variant="outlined" onClick={(e) => { setA(from || ''); setB(to || ''); setAnchor(e.currentTarget); }} startIcon={<Calendar size={16} />}
        sx={{ justifyContent: 'flex-start', minWidth: width, bgcolor: '#fff', color: from || to ? neutral[900] : neutral[500], fontWeight: 400 }}>{text}</Button>
      <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}>
        <Box sx={{ p: 2, width: 300, display: 'grid', gap: 1.5 }}>
          <Typography sx={{ fontWeight: 600 }}>{label}</Typography>
          <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
            {[['Last 7 days', 7], ['Last 30 days', 30], ['Last 90 days', 90]].map(([t, d]) => <Button key={t} size="small" variant="outlined" onClick={() => preset(d)}>{t}</Button>)}
          </Box>
          <TextField size="small" type="date" label="From" value={a} onChange={(e) => setA(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="date" label="To" value={b} onChange={(e) => setB(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
            <Button onClick={() => { onChange('', ''); setAnchor(null); }}>Clear</Button>
            <Button variant="contained" disabled={Boolean(a && b && a > b)} onClick={() => { onChange(a, b); setAnchor(null); }}>Apply</Button>
          </Box>
        </Box>
      </Popover>
    </>
  );
}
