'use client';

import { ExpenseManagementView } from './expense-management-view';
import { FinanceOverviewView } from './finance-overview-view';
import { useAuthSession } from '@/features/identity/auth-gate';

export function FinanceWorkspaceView() {
  const session = useAuthSession();
  const ownerBypass = session.isOwner && session.mfaEnabled;
  const canReadOverview = ownerBypass || session.permissions.includes('finance.read');
  const canReadExpenses = ownerBypass || session.permissions.includes('finance.expense.read');
  const canReadCategories = ownerBypass || session.permissions.includes('finance.expense_category.read');
  const canManageCategories = ownerBypass || session.permissions.includes('finance.expense_category.manage');
  const canCreateExpense = ownerBypass || session.permissions.includes('finance.expense.create');
  const canOpenExpenseWorkspace = canReadExpenses || (canReadCategories && (canManageCategories || canCreateExpense));

  return (
    <div className="space-y-10">
      {canReadOverview ? <FinanceOverviewView /> : null}
      {canOpenExpenseWorkspace ? <ExpenseManagementView /> : null}
      {!canReadOverview && !canOpenExpenseWorkspace ? (
        <p role="alert" className="border-y border-red-300 py-5 text-sm text-red-800">
          Akun ini belum memiliki akses ke ringkasan Finance atau catatan pengeluaran.
        </p>
      ) : null}
    </div>
  );
}
