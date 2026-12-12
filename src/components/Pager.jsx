'use client';
import { Box, MenuItem, Pagination, TextField, Typography } from '@mui/material';
import { neutral } from '@/theme/tokens';

/**
 * Table footer as in the design mockups: "Showing 1–10 of 36 invoices" on the left,
 * numbered pages (« ‹ 1 2 3 › ») on the right, and an optional rows-per-page select.
 * `page` is zero-based. Drop-in replacement for MUI TablePagination.
 */
export default function Pager({ count, page, size, onPage, onSize, noun = 'records', sizes = [10, 25, 50], sx }) {
  const pages = Math.max(1, Math.ceil(count / size));
  const from = count === 0 ? 0 : page * size + 1;
  const to = Math.min(count, (page + 1) * size);
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, px: 2, py: 1.25, borderTop: `1px solid ${neutral[100]}`, ...sx }}>
      <Typography variant="body2" sx={{ color: neutral[600] }}>Showing {from}–{to} of {count} {noun}</Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        {onSize && (
          <TextField select size="small" value={size} onChange={(e) => onSize(Number(e.target.value))} aria-label="Rows per page" sx={{ minWidth: 84 }}>
            {sizes.map((s) => <MenuItem key={s} value={s}>{s} / page</MenuItem>)}
          </TextField>
        )}
        {pages > 1 && <Pagination count={pages} page={page + 1} onChange={(_, p) => onPage(p - 1)} color="primary" shape="rounded" size="small" showFirstButton showLastButton />}
      </Box>
    </Box>
  );
}
