'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box } from '@mui/material';
import { Users } from 'lucide-react';
import { PageHeader, Panel } from '@/components/ui';
import { useStore } from '@/hooks/useStore';
import { CompanyUsageTable, UsageSidePanel, useUsageRows } from '../_parts';

export default function CompanyUsagePage() {
  const router = useRouter();
  const { rows, loading, error, reload } = useUsageRows();
  const history = useStore('usage-history');
  const [selectedId, setSelectedId] = useState(null);
  const selected = rows.find((r) => r.id === selectedId) || null;
  const openCompany = (r) => router.push(`/companies/${r.company}`);
  return (
    <>
      <PageHeader title="Company Usage" description="Users, storage and projects used against each company's plan limits." icon={Users} />
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', xl: 'minmax(0, 1fr) 360px' }, alignItems: 'start' }}>
        <CompanyUsageTable rows={rows} loading={loading} error={error} onRetry={reload} onView={openCompany} onSelect={(r) => setSelectedId(r.id)} selectedId={selectedId} extraFilters pageSize={10} />
        <Panel title="Usage Details"><UsageSidePanel row={selected} history={history.rows} onOpenCompany={openCompany} /></Panel>
      </Box>
    </>
  );
}
