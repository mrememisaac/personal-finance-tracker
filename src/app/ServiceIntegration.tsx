import React, { useMemo } from 'react';
import { useAppContext } from '../shared/context/AppContext';
import { ServiceContext } from './ServiceContext';

// Import all services
import { TransactionService } from '../slices/transaction';
import { AccountService } from '../slices/accounts';
import { BudgetService } from '../slices/budget';
import { GoalService } from '../slices/goals';
import { ReportService } from '../slices/reports';
import { TestService } from '../slices/testing';

interface ServiceProviderProps {
  children: React.ReactNode;
}

export function ServiceProvider({ children }: ServiceProviderProps) {
  const { state, dispatch } = useAppContext();

  // Create service instances with shared state and dispatch
  const services = useMemo(() => {
    const transactionService = new TransactionService(state, dispatch);
    const accountService = new AccountService(state, dispatch);
    const budgetService = new BudgetService(state, dispatch);
    const goalService = new GoalService(state, dispatch);
    const reportService = new ReportService(state, dispatch);
    const testService = new TestService(state, dispatch);

    // Set up cross-slice dependencies
    transactionService.setBudgetService(budgetService);
    transactionService.setAccountService(accountService);
    budgetService.setTransactionService(transactionService);
    goalService.setAccountService(accountService);
    reportService.setTransactionService(transactionService);
    reportService.setAccountService(accountService);
    reportService.setBudgetService(budgetService);

    return {
      transactionService,
      accountService,
      budgetService,
      goalService,
      reportService,
      testService,
    };
  }, [state, dispatch]);

  return (
    <ServiceContext.Provider value={services}>
      {children}
    </ServiceContext.Provider>
  );
}

