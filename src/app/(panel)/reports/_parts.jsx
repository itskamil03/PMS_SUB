'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Box, Button, MenuItem, Table, TableBody, TableCell, TableHead, TablePagination, TableRow, TextField, Typography } from '@mui/material';
import { ArrowRight, Download, Lock, RotateCcw } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, Panel } from '@/components/ui';
import { neutral } from '@/theme/tokens';
import { COLORS, downloadCsv } from './_lib';

export function NoAccess({ what }) {
  return (
    <Panel><Box sx={{ textAlign: 'center', py: 5 }}>
      <Lock size={32} color={neutral[400]} />
      <Typography sx={{ fontWeight: 600, mt: 1 }}>You do not have access to {what}</Typography>
      <Typography variant="body2" sx={{ color: neutral[500] }}>Your role cannot view this data. Ask an administrator to update your permissions.</Typography>
    </Box></Panel>
  );
}

/** Small notice shown inside a report when one data source is hidden from the role. */
export function PartialNote({ children }) {
  return <Box sx={{ mb: 2, px: 2, py: 1, borderRadius: 2, bgcolor: '#FFF7E6', color: '#8A5A00', fontSize: 13 }}>{children}</Box>;
}

export const dateField = (label, value, onChange) => (
  <TextField size="small" type="date" label={label} value={value} onChange={(e) => onChange(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={{ bgcolor: '#fff', minWidth: 160 }} />
);
export const selectField = (label, value, onChange, options, all = 'All') => (
  <TextField select size="small" label={label} value={value} onChange={(e) => onChange(e.target.value)} sx={{ bgcolor: '#fff', minWidth: 160 }}>
    <MenuItem value="">{all}</MenuItem>{options.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
  </TextField>
);
export function FilterBar({ children, onReset }) {
  return (
    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', mb: 2.5 }}>
      {children}
      {onReset && <Button variant="outlined" startIcon={<RotateCcw size={15} />} onClick={onReset} sx={{ bgcolor: '#fff', color: neutral[900], minHeight: 40 }}>Reset</Button>}
    </Box>
  );
}

/** Table panel with a CSV export of exactly the rows (and columns) shown. columns: {key,label,align,render?(row),csv?(row)} */
export function ReportTable({ title, description, columns, rows, filename, pageSize = 8, emptyText = 'Nothing matches the selected filters.', footer }) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(pageSize);
  useEffect(() => { setPage(0); }, [rows]);
  const shown = rows.slice(page * size, page * size + size);
  const exp = () => downloadCsv(filename, columns.map((c) => c.label), rows.map((r) => columns.map((c) => (c.csv ? c.csv(r) : r[c.key]))));
  return (
    <Panel title={title} description={description} sx={{ mb: 3 }}
      actions={<Button size="small" startIcon={<Download size={14} />} onClick={exp} disabled={!rows.length}>Export CSV</Button>}>
      {rows.length === 0 ? <EmptyState title="No data" description={emptyText} /> : (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead><TableRow>{columns.map((c) => <TableCell key={c.key} align={c.align}>{c.label}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {shown.map((r, i) => <TableRow key={r.id ?? `${page}-${i}`} hover>{columns.map((c) => <TableCell key={c.key} align={c.align}>{c.render ? c.render(r) : r[c.key]}</TableCell>)}</TableRow>)}
              {footer && <TableRow>{columns.map((c, i) => <TableCell key={c.key} align={c.align} sx={{ fontWeight: 600 }}>{footer[c.key] ?? (i === 0 ? 'Total' : '')}</TableCell>)}</TableRow>}
            </TableBody>
          </Table>
          <TablePagination component="div" count={rows.length} page={page} onPageChange={(_, p) => setPage(p)} rowsPerPage={size} onRowsPerPageChange={(e) => { setSize(Number(e.target.value)); setPage(0); }} rowsPerPageOptions={[5, 8, 15, 30]} />
        </Box>
      )}
    </Panel>
  );
}

const compact = (n) => (Math.abs(n) >= 100000 ? `${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L` : Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : String(n));
const ChartEmpty = () => <Box sx={{ height: 240, display: 'grid', placeItems: 'center', color: neutral[500], fontSize: 13 }}>No data for the selected filters</Box>;

/** series: [{key,label,color?}]; data rows carry `label` for the x axis. */
export function BarsChart({ data, series, stacked, money, height = 260 }) {
  if (!data.length || data.every((d) => series.every((s) => !d[s.key]))) return <ChartEmpty />;
  const fmt = money ? (v) => `₹${Number(v).toLocaleString('en-IN')}` : (v) => v;
  return (
    <Box sx={{ height }}><ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={neutral[100]} />
        <XAxis dataKey="label" tick={{ fontSize: 12 }} tickLine={false} />
        <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={money ? compact : undefined} />
        <Tooltip formatter={fmt} />
        {series.length > 1 && <Legend />}
        {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} stackId={stacked ? 'a' : undefined} fill={s.color || COLORS[i % COLORS.length]} radius={stacked ? 0 : [4, 4, 0, 0]} maxBarSize={36} />)}
      </BarChart>
    </ResponsiveContainer></Box>
  );
}

export function LineSeries({ data, series, height = 260 }) {
  if (!data.length || data.every((d) => series.every((s) => !d[s.key]))) return <ChartEmpty />;
  return (
    <Box sx={{ height }}><ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={neutral[100]} />
        <XAxis dataKey="label" tick={{ fontSize: 12 }} tickLine={false} />
        <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip />
        {series.length > 1 && <Legend />}
        {series.map((s, i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color || COLORS[i % COLORS.length]} strokeWidth={2.5} dot={{ r: 3 }} />)}
      </LineChart>
    </ResponsiveContainer></Box>
  );
}

export function Donut({ data, money, height = 240 }) {
  const rows = data.filter((d) => d.value > 0);
  if (!rows.length) return <ChartEmpty />;
  return (
    <Box sx={{ height }}><ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={rows} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2}>{rows.map((r, i) => <Cell key={r.name} fill={r.color || COLORS[i % COLORS.length]} />)}</Pie>
        <Tooltip formatter={money ? (v) => `₹${Number(v).toLocaleString('en-IN')}` : undefined} />
        <Legend />
      </PieChart>
    </ResponsiveContainer></Box>
  );
}

export function ReportLink({ href, title, text }) {
  return (
    <Link href={href} style={{ textDecoration: 'none' }}>
      <Box sx={{ p: 2, bgcolor: '#fff', border: `1px solid ${neutral[100]}`, borderRadius: '14px', display: 'flex', alignItems: 'center', gap: 1.5, '&:hover': { borderColor: '#1557D6' } }}>
        <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 600, color: neutral[900] }}>{title}</Typography><Typography variant="body2" sx={{ color: neutral[500] }}>{text}</Typography></Box>
        <ArrowRight size={18} color="#1557D6" />
      </Box>
    </Link>
  );
}
