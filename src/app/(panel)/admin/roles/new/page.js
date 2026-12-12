'use client';
import { PageHeader } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { EmptyState } from '@/components/ui';
import { ShieldCheck } from 'lucide-react';
import RoleForm from '../_RoleForm';

export default function NewRolePage() {
  const { can } = useAuth();
  return (
    <>
      <PageHeader title="Create New Role" description="Define a new role and configure module-wise permissions." icon={ShieldCheck} crumb="Create New Role" />
      {can('admin', 'add') ? <RoleForm /> : <EmptyState title="You cannot create roles" description="Ask a Super Admin for access." />}
    </>
  );
}
