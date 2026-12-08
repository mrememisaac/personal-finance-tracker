import { createContext } from 'react';
import type { TransactionService } from '../slices/transaction';
import type { AccountService } from '../slices/accounts';
import type { BudgetService } from '../slices/budget';
import type { GoalService } from '../slices/goals';
import type { ReportService } from '../slices/reports';
import type { TestService } from '../slices/testing';

export interface ServiceContextType {
  transactionService: TransactionService;
  accountService: AccountService;
  budgetService: BudgetService;
  goalService: GoalService;
  reportService: ReportService;
  testService: TestService;
}

export const ServiceContext = createContext<ServiceContextType | undefined>(undefined);
