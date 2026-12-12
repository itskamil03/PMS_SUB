'use client';
/** Small building blocks shared by the licence and renewal screens (not a route). */
import { useEffect, useState } from 'react';
import { Box, Button, InputAdornment, MenuItem, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { Building2, RotateCcw, Search } from 'lucide-react';
import { EmptyState, ErrorState } from '@/components/ui';
import Pager from '@/components/Pager';
import { neutral } from '@/theme/tokens';

/** Search box + "Plan: All Plans" style dropdowns + Reset, as in the mockups. */
export function FilterBar({ search, onSearch, placeholder, filters = [], onReset, extra }) {
  return (
    <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
      <TextField size="small" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder} sx={{ flex: '1 1 280px', minWidth: 240, bgcolor: '#fff' }}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search' } }} />
      {filters.map((f) => (
        <TextField key={f.label} select size="small" value={f.value} onChange={(e) => f.onChange(e.target.value)} sx={{ minWidth: 170, bgcolor: '#fff' }}
          slotProps={{ select: { renderValue: (v) => `${f.label}: ${(f.options.find((o) => o[0] === v) || f.options[0])[1]}` }, htmlInput: { 'aria-label': f.label } }}>
          {f.options.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
        </TextField>
      ))}
      {extra}
      <Button variant="outlined" startIcon={<RotateCcw size={15} />} onClick={onReset} sx={{ bgcolor: '#fff', color: neutral[900], borderColor: neutral[200] }}>Reset</Button>
    </Box>
  );
}

/** Numbered table with paging ("Showing 1 - 10 of N") used by the licence screens. */
export function NumberedTable({ columns, rows, loading, error, onRetry, emptyTitle, emptyDescription, onRowClick, selectedId, noun = 'licences', filtered = false }) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const count = rows.length;
  useEffect(() => { setPage(0); }, [count]);
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (loading) return <Box>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={46} sx={{ mb: 0.5 }} />)}</Box>;
  if (!count) return <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '14px', bgcolor: '#fff' }}><EmptyState title={filtered ? 'No results' : emptyTitle} description={filtered ? 'Try a different search or reset the filters.' : emptyDescription} /></Box>;
  const from = page * size;
  const visible = rows.slice(from, from + size);
  return (
    <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '14px', bgcolor: '#fff', overflow: 'hidden', boxShadow: '0 2px 8px rgba(15,40,100,0.05)' }}>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small" sx={{ minWidth: 1000, '& td, & th': { whiteSpace: 'nowrap' } }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ width: 40 }}>#</TableCell>
              {columns.map((c) => <TableCell key={c.key} align={c.align} sx={{ whiteSpace: 'nowrap', lineHeight: 1.25 }}>{c.header}{c.sub && <Typography component="div" sx={{ fontSize: 11, fontWeight: 500, color: neutral[500] }}>{c.sub}</Typography>}</TableCell>)}
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.map((r, i) => (
              <TableRow key={r.id ?? i} hover={Boolean(onRowClick)} selected={selectedId !== undefined && selectedId === r.id} onClick={onRowClick ? () => onRowClick(r) : undefined} sx={{ cursor: onRowClick ? 'pointer' : 'default', '&:last-child td': { borderBottom: 0 } }}>
                <TableCell sx={{ color: neutral[600] }}>{from + i + 1}</TableCell>
                {columns.map((c) => <TableCell key={c.key} align={c.align}>{c.render ? c.render(r) : (r[c.key] ?? '—')}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
      <Pager count={count} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(0); }} noun={noun} />
    </Box>
  );
}

/** Company name with the small building icon used in the tables. */
export function CompanyCell({ name }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 150 }}>
      <Building2 size={16} color="#1557D6" style={{ flexShrink: 0 }} />
      <Typography sx={{ fontWeight: 500, fontSize: 12.5, lineHeight: 1.3, whiteSpace: 'nowrap' }}>{name}</Typography>
    </Box>
  );
}
