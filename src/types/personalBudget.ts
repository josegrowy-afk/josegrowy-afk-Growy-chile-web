export type IncomeOriginType = 'only_pyme' | 'pyme_and_other' | 'only_external';
export type PymePayMode = 'fixed' | 'variable';
export type ExtraIncomeKind = 'fixed' | 'variable' | 'both';
export type IncomeVariabilityLevel = 'stable' | 'moderate' | 'high';
export type AccountMixingFrequency = 'never' | 'sometimes' | 'often';
export type ExpenseTrackingHabit = 'yes' | 'sometimes' | 'no';

export type PersonalDebtType =
  | 'tarjeta'
  | 'consumo'
  | 'hipotecario'
  | 'automotriz'
  | 'otro';

export interface PersonalDebtItem {
  id: string;
  name: string;
  type: PersonalDebtType;
  balance: number;
  monthlyPayment: number;
  interestRatePercent: number;
}

export interface PersonalSavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetMonths: number;
}

export interface PersonalBudgetWizardAnswers {
  completed: boolean;
  skippedAll?: boolean;
  // 1. Ingresos
  incomeOrigin: IncomeOriginType;
  pymePayMode: PymePayMode;
  pymeFixedAmount: number;
  pymePayDay: number;
  pymeLast3Withdrawals: [number, number, number];
  extraIncomeKind: ExtraIncomeKind;
  externalFixedAmount: number;
  externalVariableAvg: number;
  passiveIncomeAmount: number;
  // 2. Variabilidad
  incomeVariability: IncomeVariabilityLevel;
  // 3. Mezcla de cuentas
  accountMixing: AccountMixingFrequency;
  // 4. Vivienda
  paysHousing: boolean;
  housingAmount: number;
  // 5. Cargas familiares
  hasDependents: boolean;
  dependentsCount: number;
  educationHealthAmount: number;
  // 6. Alimentación, transporte y cuentas básicas
  livingExpensesTotal: number;
  // 7. Registro actual
  tracksExpenses: ExpenseTrackingHabit;
  // 8. Deudas personales
  hasPersonalDebts: boolean;
  debts: PersonalDebtItem[];
  // 9. Aval pyme
  isPymeGuarantor: boolean;
  pymeGuarantorAmount: number;
  // 10. Ahorro actual
  currentlySaves: boolean;
  currentMonthlySavings: number;
  // 11. Colchón de emergencia
  emergencyMonthsCovered: number;
  // 12. Meta principal
  hasGoal: boolean;
  goalName: string;
  goalTargetAmount: number;
  goalMonths: number;
}

export type IncomeKindGroup = 'fixed' | 'variable';

export type PersonalIncomeSubType =
  | 'sueldo_contrato'
  | 'fijo_pyme'
  | 'arriendos'
  | 'pensiones'
  | 'retiro_pyme'
  | 'honorarios'
  | 'bonos'
  | 'esporadicas'
  | 'pasivo';

export interface PersonalIncomeEntry {
  id: string;
  month: string;
  date: string;
  amount: number;
  group: IncomeKindGroup;
  type: PersonalIncomeSubType;
  source: string;
  note?: string;
}

export type BudgetDistributionBucket = 'necesidades' | 'deseos' | 'ahorro_deudas';

export interface PersonalExpenseCategory {
  id: string;
  name: string;
  kind: 'fixed' | 'variable';
  bucket: BudgetDistributionBucket;
  plannedAmount: number;
}

export interface PersonalExpenseEntry {
  id: string;
  month: string;
  date: string;
  categoryId: string;
  amount: number;
  note?: string;
  paidFromAccount?: 'personal' | 'pyme';
}

export interface PersonalSavingsMovement {
  id: string;
  month: string;
  date: string;
  target: 'emergency' | 'goal';
  goalId?: string;
  amount: number;
  note?: string;
}

export interface PersonalDebtPayment {
  id: string;
  month: string;
  date: string;
  debtId: string;
  amount: number;
  note?: string;
}

export interface BudgetDistributionRule {
  necesidadesPct: number;
  deseosPct: number;
  ahorroDeudasPct: number;
  adjustmentReason?: string;
}

export interface PersonalMonthPlan {
  month: string;
  plannedFixedIncome: number;
  plannedVariableIncome: number;
  planningBaseIncome: number;
  pymeFixedSalaryTarget: number;
  plannedSavingsTarget: number;
  distribution: BudgetDistributionRule;
  categories: PersonalExpenseCategory[];
  closeReflection?: string;
  closeChecklist?: {
    separatedAccounts?: boolean;
    respectedPymeSalary?: boolean;
    savedMonthlyTarget?: boolean;
    reviewedDeviations?: boolean;
  };
  closedAt?: string;
}

export interface FinancialDiagnosis {
  strengths: string[];
  alerts: string[];
  planningBaseIncome: number;
  variableHaircutPercent: number;
  recommendedStabilizationMonths: number;
  recommendedStabilizationAmount: number;
  accountSeparationAlertActive: boolean;
}

export type PersonalAlertSeverity = 'danger' | 'warn' | 'info';

export interface PersonalBudgetAlert {
  id: string;
  code:
    | 'expense_over_100'
    | 'pyme_withdrawal_over_fixed'
    | 'fixed_expenses_over_50'
    | 'savings_under_10'
    | 'variable_income_under_avg'
    | 'pyme_guarantor_risk'
    | 'account_mixing';
  severity: PersonalAlertSeverity;
  title: string;
  message: string;
}

export interface CategoryEvaluation {
  category: PersonalExpenseCategory;
  planned: number;
  actual: number;
  diffMoney: number;
  diffPercent: number;
  ratio: number;
  status: 'green' | 'amber' | 'red';
  statusLabel: string;
}

export interface PersonalMonthEvaluation {
  month: string;
  plannedFixedIncome: number;
  plannedVariableIncome: number;
  planningBaseIncome: number;
  actualFixedIncome: number;
  actualVariableIncome: number;
  actualTotalIncome: number;
  plannedFixedExpenses: number;
  plannedVariableExpenses: number;
  plannedTotalExpenses: number;
  actualFixedExpenses: number;
  actualVariableExpenses: number;
  actualTotalExpenses: number;
  plannedSavingsTarget: number;
  actualSavingsMonth: number;
  actualDebtPaymentsMonth: number;
  totalDebtMonthlyScheduled: number;
  totalDebtBalance: number;
  freeBalanceReal: number;
  freeBalancePlanned: number;
  pymeWithdrawalsTotalMonth: number;
  pymeFixedSalaryTarget: number;
  pymeWithdrawalExcess: number;
  variableSurplusOverPlan: number;
  categories: CategoryEvaluation[];
  top3Deviations: CategoryEvaluation[];
  alerts: PersonalBudgetAlert[];
  highestRateDebt: PersonalDebtItem | null;
  sortedDebtsByPriority: PersonalDebtItem[];
  recommendedStabilizationMonths: number;
  recommendedStabilizationAmount: number;
  emergencyCoverageMonths: number;
}

export interface PersonalBudgetState {
  version: number;
  activeMonth: string;
  wizardCompleted: boolean;
  isDemoData: boolean;
  wizardAnswers: PersonalBudgetWizardAnswers;
  diagnosis: FinancialDiagnosis;
  emergencyFundBalance: number;
  goals: PersonalSavingsGoal[];
  debts: PersonalDebtItem[];
  monthPlans: Record<string, PersonalMonthPlan>;
  incomes: PersonalIncomeEntry[];
  expenses: PersonalExpenseEntry[];
  savingsMovements: PersonalSavingsMovement[];
  debtPayments: PersonalDebtPayment[];
  updatedAt: string;
}
