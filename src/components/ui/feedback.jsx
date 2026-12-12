/**
 * App-wide feedback: toasts and confirmation dialogs.
 * Replaces window.alert / window.confirm (DESIGN_AND_LAYOUT_SPEC.md §6).
 *
 *   const toast = useToast();      toast.success('Lead saved'); toast.error(msg);
 *   const confirm = useConfirm();  if (await confirm({ title, message, danger: true })) …
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Snackbar, Typography,
} from '@mui/material';

const ToastContext = createContext(null);
const ConfirmContext = createContext(null);

export function FeedbackProvider({ children }) {
  // ── Toasts ────────────────────────────────────────────────────────────────
  const [toast, setToast] = useState(null);
  const show = useCallback((message, severity = 'success') => {
    setToast({ message, severity, key: Date.now() });
  }, []);
  const toastApi = useMemo(() => ({
    success: (m) => show(m, 'success'),
    error: (m) => show(m, 'error'),
    info: (m) => show(m, 'info'),
    warning: (m) => show(m, 'warning'),
  }), [show]);

  // ── Confirm dialog ────────────────────────────────────────────────────────
  const [dialog, setDialog] = useState(null);
  const resolverRef = useRef(null);
  const confirm = useCallback((opts) => new Promise((resolve) => {
    resolverRef.current = resolve;
    setDialog({
      title: 'Are you sure?',
      message: '',
      confirmLabel: 'Confirm',
      cancelLabel: 'Cancel',
      danger: false,
      ...opts,
    });
  }), []);
  const close = (result) => {
    resolverRef.current?.(result);
    resolverRef.current = null;
    setDialog(null);
  };

  return (
    <ToastContext.Provider value={toastApi}>
      <ConfirmContext.Provider value={confirm}>
        {children}

        <Snackbar
          key={toast?.key}
          open={Boolean(toast)}
          autoHideDuration={toast?.severity === 'error' ? 8000 : 4000}
          onClose={(_, reason) => { if (reason !== 'clickaway') setToast(null); }}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        >
          {toast ? (
            <Alert
              severity={toast.severity}
              variant="filled"
              onClose={() => setToast(null)}
              sx={{ minWidth: 280, maxWidth: 440, alignItems: 'center', boxShadow: '0 8px 24px rgba(20,24,36,0.18)' }}
            >
              {toast.message}
            </Alert>
          ) : <span />}
        </Snackbar>

        <Dialog open={Boolean(dialog)} onClose={() => close(false)} maxWidth="xs" fullWidth aria-labelledby="confirm-title">
          {dialog && (
            <>
              <DialogTitle id="confirm-title">{dialog.title}</DialogTitle>
              {dialog.message && (
                <DialogContent>
                  <Typography variant="body1" sx={{ color: 'text.secondary' }}>{dialog.message}</Typography>
                </DialogContent>
              )}
              <DialogActions sx={{ px: 3, pb: 2.5 }}>
                <Button variant="outlined" onClick={() => close(false)}>{dialog.cancelLabel}</Button>
                <Button
                  variant="contained"
                  color={dialog.danger ? 'error' : 'primary'}
                  onClick={() => close(true)}
                  autoFocus
                >
                  {dialog.confirmLabel}
                </Button>
              </DialogActions>
            </>
          )}
        </Dialog>
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside FeedbackProvider');
  return ctx;
};

export const useConfirm = () => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside FeedbackProvider');
  return ctx;
};
