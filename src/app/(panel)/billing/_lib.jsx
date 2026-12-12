'use client';
/**
 * Helpers shared by the Billing & Payments screens: Indian "amount in words", the mini tax invoice,
 * print / PDF and CSV helpers, payment-mode icons and the settings every billing page reads.
 */
import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { Banknote, CircleDollarSign, CreditCard, Landmark, Smartphone } from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { api } from '@/api/client';
import { fmtDate, inr, localDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';

// ── amount in words (Indian numbering: thousand, lakh, crore) ────────────────
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const below100 = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const below1000 = (n) => `${n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ' ' : ''}` : ''}${n % 100 ? below100(n % 100) : ''}`;
export function numberToWords(n) {
  let x = Math.floor(Math.abs(Number(n) || 0));
  if (x === 0) return 'Zero';
  const parts = [];
  for (const [size, label] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']]) {
    if (x >= size) { const q = Math.floor(x / size); parts.push(`${numberToWords(q)} ${label}`); x %= size; }
  }
  if (x > 0) parts.push(below1000(x));
  return parts.join(' ');
}
export function amountInWords(amount) {
  const total = Number(amount) || 0;
  const rupees = Math.floor(total);
  const paise = Math.round((total - rupees) * 100);
  return `Rupees ${numberToWords(rupees)}${paise ? ` and ${numberToWords(paise)} Paise` : ''} Only`;
}

// ── dates ────────────────────────────────────────────────────────────────────
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTH_NAMES = MONTHS;
/** Financial year containing today (offset 0) or an earlier one (offset -1 …). Returns { from, to, label } as ISO dates. */
export function fiscalYear(startMonth = 'April', offset = 0) {
  const sm = Math.max(0, MONTHS.indexOf(startMonth));
  const now = new Date();
  const startYear = (now.getMonth() >= sm ? now.getFullYear() : now.getFullYear() - 1) + offset;
  const from = new Date(startYear, sm, 1);
  const to = new Date(startYear, sm + 12, 0);
  const label = sm === 0 ? `${startYear}` : `${MONTHS[sm].slice(0, 3)} ${startYear} – ${MONTHS[(sm + 11) % 12].slice(0, 3)} ${to.getFullYear()}`;
  return { from: localDate(from), to: localDate(to), label, startYear, sm };
}
export const inRange = (d, from, to) => Boolean(d) && (!from || String(d) >= from) && (!to || String(d) <= to);
export const monthKey = (d) => String(d).slice(0, 7);

// ── settings every screen needs ──────────────────────────────────────────────
export const DEFAULT_CFG = {
  allow_partial_payment: true, auto_update_invoice_status: true, generate_receipt: true, send_payment_notification: true, allow_payment_reminders: true, reminder_gap_days: 1,
  date_format: 'DD MMM YYYY', fiscal_year_start: 'April', invoice_prefix: 'INV', invoice_start_number: 1, company_gstin: '',
  gst_treatment: 'Intra-State (Same State)', terms: '', invoice_footer: 'This is a system generated invoice and does not require a signature.',
};
export function useBillingContext() {
  const settings = useApi('/settings');
  const cfg = useApi('/config/payment-settings');
  const methods = useApi('/store/payment-methods');
  return useMemo(() => {
    const platform = settings.data?.platform || {};
    const billing = settings.data?.billing || {};
    const c = { ...DEFAULT_CFG, ...(cfg.data || {}) };
    const gstin = c.company_gstin || platform.gstin || '';
    const modes = (methods.data || []).filter((m) => m.active).map((m) => m.name);
    return { platform, billing, cfg: c, gstin, modes: modes.length ? modes : (billing.payment_modes || ['Bank Transfer', 'UPI', 'Cheque', 'Cash']), loading: settings.loading || cfg.loading || methods.loading };
  }, [settings.data, settings.loading, cfg.data, cfg.loading, methods.data, methods.loading]);
}

// ── payment receipts (uploaded proof of payment) ──────────────────────────────
export const RECEIPT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const RECEIPT_MAX_BYTES = 1024 * 1024;
/** Client-side check + read of a chosen receipt file. Resolves to { receipt } or { error }. */
export function readReceiptFile(file) {
  return new Promise((resolve) => {
    if (!file) { resolve({ receipt: null }); return; }
    if (!RECEIPT_TYPES.includes(file.type)) { resolve({ error: 'The receipt must be a PDF, JPG or PNG file.' }); return; }
    if (file.size > RECEIPT_MAX_BYTES) { resolve({ error: 'The receipt file must be 1 MB or smaller.' }); return; }
    const reader = new FileReader();
    reader.onload = () => resolve({ receipt: { name: file.name, type: file.type, size: file.size, data: reader.result } });
    reader.onerror = () => resolve({ error: 'The receipt file could not be read.' });
    reader.readAsDataURL(file);
  });
}
/** Fetches a payment's receipt and opens it in a new tab (or saves it when download is true). Throws on failure. */
export async function openReceiptFile(paymentId, download = false) {
  const r = await api.get(`/payments/${paymentId}/receipt`);
  const bin = atob(String(r.data).split(',')[1] || '');
  const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: r.type }));
  if (download) { const a = document.createElement('a'); a.href = url; a.download = r.name || 'receipt'; a.click(); } else if (!window.open(url, '_blank')) throw new Error('Allow pop-ups to view the receipt.');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ── payment modes ────────────────────────────────────────────────────────────
export const modeIcon = (mode) => ({ 'Bank Transfer': Landmark, UPI: Smartphone, Cheque: CreditCard, Cash: Banknote, Card: CreditCard }[mode] || CircleDollarSign);
export function ModeLabel({ mode }) {
  const I = modeIcon(mode);
  return <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, whiteSpace: 'nowrap' }}><I size={15} color={neutral[600]} />{mode || '—'}</Box>;
}
export const MODE_COLORS = ['#1557D6', '#15A34A', '#F59E0B', '#8B5CF6', '#64748B', '#0EA5E9'];

// ── CSV / print ──────────────────────────────────────────────────────────────
export function downloadCsv(filename, header, rows) {
  const lines = [header, ...rows].map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(','));
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const PRINT_CSS = 'body{font-family:Arial,sans-serif;padding:32px;color:#141824;max-width:760px;margin:auto}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border-bottom:1px solid #e5e7eb;padding:8px;font-size:13px;text-align:left}h1{margin:0;font-size:22px}.r{text-align:right}.muted{color:#6b7385;font-size:13px}.total{font-size:16px;font-weight:bold}.stamp{display:inline-block;border:3px solid #15803d;color:#15803d;font-weight:bold;letter-spacing:3px;padding:4px 14px;transform:rotate(-8deg);margin-top:12px}';
function printHtml(title, body) {
  const w = window.open('', '_blank', 'width=820,height=960'); if (!w) return false;
  w.document.write(`<html><head><title>${esc(title)}</title><style>${PRINT_CSS}</style></head><body>${body}</body></html>`);
  w.document.close(); w.focus(); w.print();
  return true;
}
const billTo = (c) => [c?.address, [c?.city, c?.pin].filter(Boolean).join(' – '), c?.state].filter(Boolean);
export function printInvoice(inv, company, platform, gstin) {
  const rows = inv.items.map((i, n) => `<tr><td>${n + 1}</td><td>${esc(i.description)}</td><td class="r">${i.qty}</td><td class="r">${inr(i.rate)}</td><td class="r">${inr(i.qty * i.rate)}</td></tr>`).join('');
  return printHtml(inv.number || 'DRAFT', `<h1>TAX INVOICE${inv.draft ? ' (DRAFT)' : ''}</h1><p><b>${esc(platform?.name || 'Venturing Digitally Pvt. Ltd.')}</b><br>${esc(platform?.address)}<br>GSTIN ${esc(gstin)}</p>
<p><b>${esc(inv.number || 'DRAFT')}</b><br>Invoice date: ${fmtDate(inv.issue_date)}<br>Due date: ${fmtDate(inv.due_date)}</p>
<p><b>Bill to</b><br><b>${esc(inv.company_name || company?.name)}</b><br>${billTo(company).map(esc).join('<br>')}${company?.gstin ? `<br>GSTIN ${esc(company.gstin)}` : ''}</p>
<table><tr><th>#</th><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount</th></tr>${rows}</table>
<p class="r">Subtotal ${inr(inv.subtotal)}<br>GST (${inv.gst_rate}%) ${inr(inv.gst)}<br><span class="total">Total ${inr(inv.total)}</span><br>Paid ${inr(inv.paid || 0)} · Balance ${inr(inv.balance ?? inv.total)}</p>
<p class="muted">Amount in words: ${esc(amountInWords(inv.total))}</p>${inv.status === 'Paid' ? '<div class="stamp">PAID</div>' : ''}${inv.notes ? `<p class="muted">Notes: ${esc(inv.notes)}</p>` : ''}`);
}
export function printReceipt(pay, inv, company, platform, gstin) {
  return printHtml(`Receipt ${pay.number}`, `<h1>PAYMENT RECEIPT</h1><p><b>${esc(platform?.name || 'Venturing Digitally Pvt. Ltd.')}</b><br>${esc(platform?.address)}<br>GSTIN ${esc(gstin)}</p>
<table><tr><td>Receipt / Payment ID</td><td><b>${esc(pay.number)}</b></td></tr><tr><td>Received from</td><td>${esc(pay.company_name || company?.name)}</td></tr><tr><td>Against invoice</td><td>${esc(pay.invoice_number)}${inv ? ` (total ${inr(inv.total)})` : ''}</td></tr>
<tr><td>Payment date</td><td>${fmtDate(pay.date)}</td></tr><tr><td>Payment mode</td><td>${esc(pay.mode)}</td></tr><tr><td>Reference no.</td><td>${esc(pay.reference) || '—'}</td></tr><tr><td>Status</td><td>${esc(pay.status)}</td></tr>
<tr><td><b>Amount received</b></td><td class="total">${inr(pay.amount)}</td></tr></table><p class="muted">Amount in words: ${esc(amountInWords(pay.amount))}</p>${pay.remarks ? `<p class="muted">Remarks: ${esc(pay.remarks)}</p>` : ''}<p class="muted">This is a system generated receipt and does not require a signature.</p>`);
}

// ── the mini tax invoice (used by the Invoices side panel and the Create Invoice preview) ──
export function InvoicePaper({ inv, company, platform, gstin, type = 'Subscription', terms, footer, showPaid = true, itemNote }) {
  const lines = billTo(company);
  const th = { fontSize: 11, fontWeight: 600, color: neutral[700], py: 0.5, borderBottom: `1px solid ${neutral[100]}`, bgcolor: '#F4F7FB' };
  return (
    <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: '12px', p: 2, bgcolor: '#fff', fontSize: 12, position: 'relative', overflow: 'hidden' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, mb: 1.5 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Box sx={{ width: 34, height: 34, borderRadius: '9px', bgcolor: '#1557D6', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 600, fontSize: 12.5 }}>VD</Box>
          <Box><Typography sx={{ fontWeight: 600, fontSize: 12.5, lineHeight: 1.2 }}>{platform?.name || 'Venturing Digitally Pvt. Ltd.'}</Typography><Typography sx={{ fontSize: 11, color: neutral[500] }}>{platform?.address}</Typography><Typography sx={{ fontSize: 11, color: neutral[500] }}>GSTIN: {gstin || '—'}</Typography></Box>
        </Box>
        <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
          <Typography sx={{ fontWeight: 600, fontSize: 13 }}>TAX INVOICE</Typography>
          <Box sx={{ display: 'inline-block', px: 1, borderRadius: '6px', bgcolor: '#E6F0FE', color: '#1557D6', fontWeight: 600, fontSize: 11.5 }}>{inv.draft ? 'DRAFT' : (inv.number || 'Number assigned on save')}</Box>
        </Box>
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mb: 1.5 }}>
        <Box><Typography sx={{ fontSize: 11, color: neutral[500] }}>Bill To</Typography><Typography sx={{ fontWeight: 600, fontSize: 12.5 }}>{inv.company_name || company?.name || '—'}</Typography>{lines.map((l) => <Typography key={l} sx={{ fontSize: 11, color: neutral[600] }}>{l}</Typography>)}{company?.gstin && <Typography sx={{ fontSize: 11, color: neutral[600] }}>GSTIN: {company.gstin}</Typography>}</Box>
        <Box sx={{ fontSize: 11, color: neutral[700], display: 'grid', gridTemplateColumns: 'auto auto', columnGap: 1, rowGap: 0.25, alignContent: 'start' }}>
          <span>Invoice Date</span><b>: {fmtDate(inv.issue_date)}</b><span>Due Date</span><b>: {fmtDate(inv.due_date)}</b><span>Invoice Type</span><b>: {type}</b>
          {inv.status && <><span>Payment Status</span><b>: {inv.status}</b></>}
        </Box>
      </Box>
      <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { px: 0.75, textAlign: 'left' } }}>
        <thead><tr><Box component="th" sx={th}>#</Box><Box component="th" sx={th}>Description</Box><Box component="th" sx={{ ...th, textAlign: 'right !important' }}>Qty</Box><Box component="th" sx={{ ...th, textAlign: 'right !important' }}>Unit Price</Box><Box component="th" sx={{ ...th, textAlign: 'right !important' }}>Amount (₹)</Box></tr></thead>
        <tbody>{inv.items.map((it, n) => (
          <tr key={n}><Box component="td" sx={{ py: 0.6, verticalAlign: 'top' }}>{n + 1}</Box><Box component="td" sx={{ py: 0.6 }}>{it.description || '—'}{n === 0 && itemNote && <Box sx={{ fontSize: 10.5, color: neutral[500] }}>{itemNote}</Box>}</Box><Box component="td" sx={{ py: 0.6, textAlign: 'right !important' }}>{it.qty}</Box><Box component="td" sx={{ py: 0.6, textAlign: 'right !important' }}>{Number(it.rate || 0).toLocaleString('en-IN')}</Box><Box component="td" sx={{ py: 0.6, textAlign: 'right !important' }}>{(Number(it.qty || 0) * Number(it.rate || 0)).toLocaleString('en-IN')}</Box></tr>
        ))}</tbody>
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', mt: 1, gap: 1 }}>
        <Box sx={{ minHeight: 60, display: 'grid', placeItems: 'center' }}>
          {showPaid && inv.status === 'Paid' && <Box aria-label="Paid" sx={{ width: 84, height: 84, borderRadius: '50%', border: '3px double #15803D', color: '#15803D', display: 'grid', placeItems: 'center', transform: 'rotate(-14deg)', opacity: 0.85, boxShadow: 'inset 0 0 0 3px #fff, inset 0 0 0 4px #15803D55' }}><Box sx={{ textAlign: 'center', lineHeight: 1 }}><Box sx={{ fontWeight: 700, letterSpacing: 2, fontSize: 18 }}>PAID</Box><Box sx={{ fontSize: 8.5, letterSpacing: 1, mt: 0.25 }}>VENTURING DIGITALLY</Box></Box></Box>}
        </Box>
        <Box sx={{ minWidth: 190 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.25 }}><span>Subtotal</span><span>{inr(inv.subtotal)}</span></Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.25 }}><span>GST ({inv.gst_rate}%)</span><span>{inr(inv.gst)}</span></Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5, px: 1, mt: 0.5, bgcolor: '#DCEAFD', borderRadius: '6px', fontWeight: 600 }}><span>Total Amount (₹)</span><span>{inr(inv.total)}</span></Box>
        </Box>
      </Box>
      <Typography sx={{ mt: 1.25, fontSize: 11.5 }}><b>Amount in Words:</b> {amountInWords(inv.total)}</Typography>
      {(inv.notes || terms || footer) && (
        <Box sx={{ mt: 1, fontSize: 11, color: neutral[600] }}>
          {inv.notes && (String(inv.notes).includes('\n')
            ? <Box sx={{ fontSize: 11 }}><b>Notes:</b><Box component="ul" sx={{ m: 0, pl: 2.25 }}>{String(inv.notes).split('\n').filter((x) => x.trim()).map((x, k) => <li key={k}>{x.trim()}</li>)}</Box></Box>
            : <Typography sx={{ fontSize: 11 }}><b>Notes:</b> {inv.notes}</Typography>)}
          {terms && <Typography noWrap title={terms} sx={{ fontSize: 11 }}><b>Terms:</b> {terms}</Typography>}
          {footer && <Typography sx={{ fontSize: 11 }}>{footer}</Typography>}
        </Box>
      )}
    </Box>
  );
}
