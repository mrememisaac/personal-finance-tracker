/**
 * Goal progress types shared by the goals slice.
 *
 * These lived in `services/GoalService.ts`, the duplicate service the app never
 * instantiated. Keeping the types here means the components no longer have to import a
 * service module just to describe their props.
 */

export interface GoalProgress {
  goalId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  remainingAmount: number;
  progress: number;
  status: 'completed' | 'on-track' | 'behind' | 'overdue';
  daysRemaining: number;
  projectedCompletionDate: Date;
  requiredDailyContribution: number;
}

export interface GoalNotification {
  goalId: string;
  name: string;
  type: 'milestone' | 'completion' | 'overdue' | 'behind-schedule';
  message: string;
  severity: 'info' | 'success' | 'warning' | 'danger';
}
