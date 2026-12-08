import { useContext } from 'react';
import { ServiceContext } from './ServiceContext';
import type { ServiceContextType } from './ServiceContext';

// Hooks live outside the provider module so React Fast Refresh keeps working
// (a component file must only export components).
export function useServices(): ServiceContextType {
  const context = useContext(ServiceContext);
  if (context === undefined) {
    throw new Error('useServices must be used within a ServiceProvider');
  }
  return context;
}

// Individual service hooks for convenience
export function useTransactionService() {
  return useServices().transactionService;
}

export function useAccountService() {
  return useServices().accountService;
}

export function useBudgetService() {
  return useServices().budgetService;
}

export function useGoalService() {
  return useServices().goalService;
}

export function useReportService() {
  return useServices().reportService;
}

export function useTestService() {
  return useServices().testService;
}
