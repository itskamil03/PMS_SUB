'use client';
import { Suspense } from 'react';
import NotificationSettings from '../NotificationSettings';

export default function Page() {
  return <Suspense fallback={null}><NotificationSettings initialTab="templates" /></Suspense>;
}
