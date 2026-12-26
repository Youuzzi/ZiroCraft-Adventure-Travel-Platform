'use client';

import { ExpenseManagementView } from './expense-management-view.js';
import { FinanceOverviewView } from './finance-overview-view.js';
import { useAuthSession } from '@/features/identity/auth-gate';

export function FinanceWorkspaceView() {
  const session = useAuthSession();
  const ownerBypass = session.isOwner && session.mfaEnabled;
  const canReadOverview = ownerBypass || session.permissions.includes('finance.read');
  const canReadExpenses = ownerBypass || session.permissions.includes('finance.expense.read');

  return (
    <div className="space-y-10">
      {canReadOverview ? <FinanceOverviewView /> : null}
      {canReadExpenses ? <ExpenseManagementView /> : null}
      {!canReadOverview && !canReadExpenses ? (
        <p role="alert" className="border-y border-red-300 py-5 text-sm text-red-800">
          Akun ini belum memiliki akses ke ringkasan Finance atau catatan pengeluaran.
        </p>
      ) : null}
    </div>
  );
}
