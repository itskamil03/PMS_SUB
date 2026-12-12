'use client';
import { ErrorState } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import PlanForm from '../_PlanForm';

export default function NewPlanPage() {
  const { can } = useAuth();
  if (!can('subscriptions', 'add')) return <ErrorState message="Your role cannot create plans." />;
  return <PlanForm />;
}
