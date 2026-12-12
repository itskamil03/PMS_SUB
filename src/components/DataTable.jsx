'use client';
import { useMemo, useState } from 'react';
import { Box, InputAdornment, MenuItem, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, TextField } from '@mui/material';
import Pager from '@/components/Pager';
import { Search } from 'lucide-react';
import { EmptyState, ErrorState } from '@/components/ui';
import { neutral } from '@/theme/tokens';

/**
 * One table for every list: search, optional dropdown filters, paging,
 * loading skeleton, empty and error states.
 *  columns: [{ key, header, render?(row), align?, width? }]
 *  filters: [{ key, label, options:[...] }]  (exact match on row[key])
 */
export default function DataTable({ columns, rows, loading, error, onRetry, searchKeys = [], searchPlaceholder = 'Search…', filters = [], emptyTitle = 'Nothing here yet', emptyDescription, onRowClick, toolbarExtra, initialSearch = '', pageSize = 10, noun = 'records' }) {
  const [q, setQ] = useState(initialSearch);
  const [fv, setFv] = useState({});
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(pageSize);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows || []).filter((r) => (
      (!needle || searchKeys.some((k) => String(r[k] ?? '').toLowerCase().includes(needle)))
      && filters.every((f) => !fv[f.key] || String(r[f.key]) === fv[f.key])
    ));
  }, [rows, q, fv, searchKeys, filters]);

  const visible = filtered.slice(page * size, page * size + size);
  const reset = () => setPage(0);

  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 2, alignItems: 'center' }}>
        {searchKeys.length > 0 && (
          <TextField size="small" value={q} onChange={(e) => { setQ(e.target.value); reset(); }} placeholder={searchPlaceholder} sx={{ minWidth: 260, flex: '1 1 260px', maxWidth: 380 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search' } }} />
        )}
        {filters.map((f) => (
          <TextField key={f.key} select size="small" label={f.label} value={fv[f.key] || ''} onChange={(e) => { setFv((s) => ({ ...s, [f.key]: e.target.value })); reset(); }} sx={{ minWidth: 150 }}>
            <MenuItem value="">All</MenuItem>
            {f.options.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
          </TextField>
        ))}
        {toolbarExtra}
      </Box>
      {loading ? (
        <Box>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={46} sx={{ mb: 0.5 }} />)}</Box>
      ) : filtered.length === 0 ? (
        <EmptyState title={(rows || []).length ? 'No results' : emptyTitle} description={(rows || []).length ? 'Try a different search or clear the filters.' : emptyDescription} />
      ) : (
        <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: 2, bgcolor: '#fff', overflow: 'hidden' }}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 720 }}>
              <TableHead>
                <TableRow>{columns.map((c) => <TableCell key={c.key} align={c.align} sx={{ width: c.width, whiteSpace: 'nowrap' }}>{c.header}</TableCell>)}</TableRow>
              </TableHead>
              <TableBody>
                {visible.map((r, i) => (
                  <TableRow key={r.id ?? i} hover={Boolean(onRowClick)} onClick={onRowClick ? () => onRowClick(r) : undefined} sx={{ cursor: onRowClick ? 'pointer' : 'default', '&:last-child td': { borderBottom: 0 } }}>
                    {columns.map((c) => <TableCell key={c.key} align={c.align}>{c.render ? c.render(r) : (r[c.key] ?? '—')}</TableCell>)}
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
