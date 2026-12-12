'use client';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { useToast } from '@/components/ui/feedback';
import PasswordChangeForm from './PasswordChangeForm';

/** "Change password" from the account menu (the voluntary version of the forced screen). */
export default function ChangePasswordDialog({ open, onClose }) {
  const toast = useToast();
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Change password</DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <PasswordChangeForm submitLabel="Update password" onDone={() => { toast.success('Password updated'); onClose(); }} />
      </DialogContent>
    </Dialog>
  );
}
