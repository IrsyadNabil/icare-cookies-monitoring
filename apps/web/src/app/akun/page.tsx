'use client';

import { AppShell } from '@/components/AppShell';
import { AccountManagementView } from '@/features/users/components/AccountManagementView';

export default function AkunPage() {
  return (
    <AppShell allowedRoles={['ADMIN']}>
      <AccountManagementView />
    </AppShell>
  );
}
