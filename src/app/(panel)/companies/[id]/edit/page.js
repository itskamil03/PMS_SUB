'use client';
import { useParams, useRouter } from 'next/navigation';
import { Skeleton } from '@mui/material';
import { ErrorState, PageHeader } from '@/components/ui';
import CompanyForm from '@/components/CompanyForm';
import { useApi } from '@/hooks/useApi';
import { api } from '@/api/client';
import { useToast } from '@/components/ui/feedback';

export default function EditCompanyPage() {
  const { id } = useParams();
  const router = useRouter();
  const toast = useToast();
  const { data, loading, error, reload } = useApi(`/companies/${id}`);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data) return <Skeleton height={300} />;
  return (
    <>
      <PageHeader title={`Edit ${data.name}`} description={data.code} />
      <CompanyForm initial={data} onCancel={() => router.push(`/companies/${id}`)}
        onSubmit={async (v) => { await api.patch(`/companies/${id}`, v); toast.success('Company updated'); router.push(`/companies/${id}`); }} />
    </>
  );
}
