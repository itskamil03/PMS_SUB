'use client';
import { useMemo, useState } from 'react';
import { Box, IconButton, InputAdornment, MenuItem, TextField, Tooltip } from '@mui/material';
import { RefreshCw, Search } from 'lucide-react';
import { neutral } from '@/theme/tokens';

/**
 * Search + dropdown filters + refresh icon for a list's title row (as in the mockups).
 *  filters: [{ key, label, options:[...] }]   (exact match on row[key])
 * Returns { shown, tools, key }: filtered rows, the controls to pass as Panel `actions`, and a key for the table so paging resets.
 */
export function useListTools({ rows, searchKeys, placeholder, filters = [], onRefresh }) {
  const [q, setQ] = useState('');
  const [fv, setFv] = useState({});
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows.filter((r) => (!n || searchKeys.some((k) => String(r[k] ?? '').toLowerCase().includes(n))) && filters.every((f) => !fv[f.key] || String(r[f.key]) === fv[f.key]));
  }, [rows, q, fv, searchKeys, filters]);
  const tools = (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
      <TextField size="small" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} sx={{ width: 230 }}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search' } }} />
      {filters.map((f) => (
        <TextField key={f.key} select size="small" value={fv[f.key] || ''} onChange={(e) => setFv((s) => ({ ...s, [f.key]: e.target.value }))} sx={{ minWidth: 130 }} slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': f.label } }}>
          <MenuItem value="">{f.label}</MenuItem>
          {f.options.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
        </TextField>
      ))}
      {onRefresh && <Tooltip title="Refresh"><IconButton aria-label="Refresh" onClick={onRefresh}><RefreshCw size={18} color="#1557D6" /></IconButton></Tooltip>}
    </Box>
  );
  return { shown, tools, key: `${q}|${JSON.stringify(fv)}` };
}
