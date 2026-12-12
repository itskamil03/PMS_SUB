'use client';
import { useParams } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader } from '@/components/ui';
import { Skeleton } from '@mui/material';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import RoleForm from '../../_RoleForm';

export default function EditRolePage() {
  const { id } = useParams();
  const { can } = useAuth();
  const { data, loading, error, reload } = useApi('/roles');
  const role = (data || []).find((r) => String(r.id) === String(id));
  return (
    <>
      <PageHeader title={role ? `Edit Role – ${role.name}` : 'Edit Role'} description="Update the role information and module permissions." icon={ShieldCheck} crumb="Edit Role" />
      {error ? <ErrorState message={error} onRetry={reload} /> : loading ? <Skeleton variant="rounded" height={420} />
        : !role ? <EmptyState title="Role not found" description="It may have been deleted." />
        : !can('admin', 'edit') ? <EmptyState title="You cannot edit roles" description="Ask a Super Admin for access." />
        : <RoleForm key={role.id} role={role} />}
    </>
  );
}
