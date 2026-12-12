'use client';
import { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Skeleton } from '@mui/material';
import { ErrorState } from '@/components/ui';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import PlanForm from '../../_PlanForm';

function EditPlan() {
  const { id } = useParams();
  const view = useSearchParams().get('mode') === 'view';
  const { can } = useAuth();
  const { data, loading, error, reload } = useApi('/plans');
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading) return <Skeleton variant="rounded" height={420} />;
  const plan = (data || []).find((p) => String(p.id) === String(id));
  if (!plan) return <ErrorState message="This plan does not exist." />;
  const readOnly = view || !can('subscriptions', 'edit');
  return <PlanForm key={`${plan.id}-${readOnly}`} plan={plan} readOnly={readOnly} />;
}

export default function EditPlanPage() { return <Suspense fallback={null}><EditPlan /></Suspense>; }
