'use client';
/**
 * Local list pieces for the Billing screens: a status badge with an icon, and a table with the
 * mockup's one-row filter bar (search, "All …" selects, date range, Reset), a horizontally
 * scrollable body whose cells never wrap, and the numbered Pager.
 */
import { useMemo, useState } from 'react';
import { Box, Button, InputAdornment, MenuItem, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, TextField } from '@mui/material';
import { CheckCircle2, CircleAlert, CircleDashed, Clock, Hourglass, Search, RotateCcw, XCircle } from 'lucide-react';
import Pager from '@/components/Pager';
import DateRangeField from '@/components/DateRangeField';
import { EmptyState, ErrorState } from '@/components/ui';
import { statusTone, toneColors, neutral } from '@/theme/tokens';

const ICONS = { paid: CheckCircle2, received: CheckCircle2, partial: Hourglass, pending: Clock, overdue: CircleAlert, draft: CircleDashed, cancelled: XCircle, failed: XCircle };

/** Status chip with a leading icon (green for Paid / Received, amber for Pending, red for Overdue). */
export function StatusBadge({ status }) {
  if (!status) return <Box component="span" sx={{ color: neutral[400] }}>—</Box>;
  const key = String(status).trim().toLowerCase();
  const tone = key === 'paid' || key === 'received' ? 'success' : key === 'overdue' ? 'danger' : (statusTone[key] || 'neutral');
  const c = toneColors[tone];
  const I = ICONS[key] || Clock;
  return <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap', px: 1.25, py: 0.35, borderRadius: '8px', fontSize: 12, fontWeight: 500, color: c.fg, bgcolor: c.bg }}><I size={14} />{status}</Box>;
}

const nowrap = { whiteSpace: 'nowrap' };

export function ListTable({ columns, rows, loading, error, onRetry, searchKeys = [], searchPlaceholder = 'Search…', filters = [], dateKey, dateLabel = 'Select Date Range', noun = 'records', onRowClick, selectedId, emptyTitle = 'Nothing here yet', minWidth = 900, pageSize = 10 }) {
  const [q, setQ] = useState('');
  const [fv, setFv] = useState({});
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(pageSize);
  const dirty = Boolean(q || from || to || Object.values(fv).some(Boolean));

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows || []).filter((r) => (
      (!needle || searchKeys.some((k) => String(r[k] ?? '').toLowerCase().includes(needle)))
      && filters.every((f) => !fv[f.key] || String(r[f.key]) === fv[f.key])
      && (!dateKey || ((!from || String(r[dateKey]) >= from) && (!to || String(r[dateKey]) <= to)))
    ));
  }, [rows, q, fv, from, to, searchKeys, filters, dateKey]);
  const visible = filtered.slice(page * size, page * size + size);
  const reset = () => { setQ(''); setFv({}); setFrom(''); setTo(''); setPage(0); };

  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'nowrap', overflowX: 'auto', pb: 0.5, mb: 1.5, alignItems: 'center' }}>
        {searchKeys.length > 0 && (
          <TextField size="small" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder={searchPlaceholder} sx={{ minWidth: 220, flex: '1 1 220px' }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search' } }} />
        )}
        {filters.map((f) => (
          <TextField key={f.key} select size="small" value={fv[f.key] || ''} onChange={(e) => { setFv((s) => ({ ...s, [f.key]: e.target.value })); setPage(0); }} sx={{ minWidth: 150, flex: '0 0 auto', bgcolor: '#fff' }}
            slotProps={{ select: { displayEmpty: true, renderValue: (v) => `${f.label}: ${v || f.all}` } }}>
            <MenuItem value="">{f.all}</MenuItem>
            {f.options.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
          </TextField>
        ))}
        {dateKey && <Box sx={{ flex: '0 0 auto' }}><DateRangeField from={from} to={to} label={dateLabel} width={210} onChange={(a, b) => { setFrom(a); setTo(b); setPage(0); }} /></Box>}
        <Button variant="outlined" startIcon={<RotateCcw size={15} />} onClick={reset} disabled={!dirty} sx={{ flex: '0 0 auto', color: neutral[800], bgcolor: '#fff' }}>Reset</Button>
      </Box>
      {loading ? (
        <Box>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={46} sx={{ mb: 0.5 }} />)}</Box>
      ) : filtered.length === 0 ? (
        <EmptyState title={(rows || []).length ? 'No results' : emptyTitle} description={(rows || []).length ? 'Try a different search or clear the filters.' : undefined} />
      ) : (
        <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: 2, bgcolor: '#fff', overflow: 'hidden' }}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth }}>
              <TableHead><TableRow>{columns.map((c) => <TableCell key={c.key} align={c.align} sx={{ ...nowrap, width: c.width }}>{c.header}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {visible.map((r, i) => (
                  <TableRow key={r.id ?? i} hover={Boolean(onRowClick)} selected={selectedId != null && r.id === selectedId} onClick={onRowClick ? () => onRowClick(r) : undefined}
                    sx={{ cursor: onRowClick ? 'pointer' : 'default', '&:last-child td': { borderBottom: 0 }, '&.Mui-selected, &.Mui-selected:hover': { bgcolor: '#EEF4FE' } }}>
                    {columns.map((c) => <TableCell key={c.key} align={c.align} sx={nowrap}>{c.render ? c.render(r, page * size + i) : (r[c.key] ?? '—')}</TableCell>)}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
          <Pager count={filtered.length} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(0); }} noun={noun} />
        </Box>
      )}
    </Box>
  );
}
