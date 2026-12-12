/**
 * Extra demo data for the "billing" screens, served by the generic /store and /config endpoints.
 *   store:  { <name>: { module: '<permission module>', rows: [ { id, ... } ] } }   -> GET/POST/PATCH/DELETE /api/store/<name>[/:id]
 *   config: { <name>: { module: '<permission module>', value: { ... } } }          -> GET/PUT /api/config/<name>
 *
 * 'payment-settings' is also read by the demo server itself: invoice_prefix and invoice_start_number
 * build new invoice numbers; allow_partial_payment, auto_update_invoice_status and
 * send_payment_notification change how payments are accepted. allow_payment_reminders and
 * reminder_gap_days control POST /invoices/:id/remind.
 */
export default {
  store: {
    'payment-methods': {
      module: 'billing',
      rows: [
        { id: 1, name: 'Bank Transfer', type: 'Bank Transfer', details: 'Bank account for NEFT / RTGS / IMPS', active: true },
        { id: 2, name: 'UPI', type: 'UPI', details: 'UPI ID: payments@vdpl', active: true },
        { id: 3, name: 'Cheque', type: 'Cheque', details: 'Company cheque / DD in favour of Venturing Digitally Pvt. Ltd.', active: true },
        { id: 4, name: 'Cash', type: 'Cash', details: 'For offline collections (if allowed)', active: true },
      ],
    },
  },
  config: {
    'payment-settings': {
      module: 'billing',
      value: {
        allow_partial_payment: true,
        auto_update_invoice_status: true,
        generate_receipt: true,
        send_payment_notification: true,
        allow_payment_reminders: true,
        reminder_gap_days: 1,
        date_format: 'DD MMM YYYY',
        fiscal_year_start: 'April',
        invoice_prefix: 'INV',
        invoice_start_number: 1001,
        company_gstin: '20AABCV1234K1Z3',
        gst_treatment: 'Intra-State (Same State)',
        terms: 'Payment is due by the due date shown on this invoice. Late payments may lead to suspension of the licence. All amounts are in Indian Rupees and inclusive of applicable GST as shown.',
        invoice_footer: 'This is a system generated invoice and does not require a signature.',
      },
    },
  },
};
