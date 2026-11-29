import type {
  BudgetDistributionRule,
  CategoryEvaluation,
  FinancialDiagnosis,
  PersonalAlertSeverity,
  PersonalBudgetAlert,
  PersonalBudgetState,
  PersonalBudgetWizardAnswers,
  PersonalDebtItem,
  PersonalDebtType,
  PersonalExpenseCategory,
  PersonalIncomeSubType,
  PersonalMonthEvaluation,
  PersonalMonthPlan,
  PersonalSavingsGoal,
} from '../types/personalBudget';

export const PERSONAL_BUDGET_STORAGE_KEY = 'growy_personal_budget_v1';

export const PERSONAL_INCOME_OPTIONS: Array<{
  value: PersonalIncomeSubType;
  label: string;
  group: 'fixed' | 'variable';
  hint: string;
}> = [
  {
    value: 'fijo_pyme',
    label: 'Monto fijo desde la pyme',
    group: 'fixed',
    hint: 'Tu sueldo o retiro fijo acordado',
  },
  {
    value: 'sueldo_contrato',
    label: 'Sueldo por contrato',
    group: 'fixed',
    hint: 'Remuneración fija externa',
  },
  {
    value: 'arriendos',
    label: 'Arriendos',
    group: 'fixed',
    hint: 'Ingresos mensuales por arriendo',
  },
  {
    value: 'pensiones',
    label: 'Pensiones',
    group: 'fixed',
    hint: 'Pensión o asignación estable',
  },
  {
    value: 'retiro_pyme',
    label: 'Utilidades o retiros de la pyme',
    group: 'variable',
    hint: 'Retiro variable desde la empresa',
  },
  {
    value: 'honorarios',
    label: 'Honorarios',
    group: 'variable',
    hint: 'Boletas o servicios puntuales',
  },
  {
    value: 'bonos',
    label: 'Bonos',
    group: 'variable',
    hint: 'Comisiones o bonos variables',
  },
  {
    value: 'esporadicas',
    label: 'Ganancias esporádicas',
    group: 'variable',
    hint: 'Ventas personales u otros ingresos',
  },
  {
    value: 'pasivo',
    label: 'Ingreso pasivo',
    group: 'variable',
    hint: 'Dividendos, intereses o regalías',
  },
];

export const DEBT_TYPE_LABELS: Record<PersonalDebtType, string> = {
  tarjeta: 'Tarjeta de crédito',
  consumo: 'Crédito de consumo',
  hipotecario: 'Crédito hipotecario',
  automotriz: 'Crédito automotriz',
  otro: 'Otra deuda',
};

export function formatPersonalCLP(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  const abs = Math.abs(safe).toLocaleString('es-CL');
  return safe < 0 ? `-$${abs}` : `$${abs}`;
}

export function getCurrentPersonalMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function shiftPersonalMonth(yearMonth: string, deltaMonths: number): string {
  const [yRaw, mRaw] = yearMonth.split('-').map(Number);
  const y = Number.isFinite(yRaw) ? yRaw : new Date().getFullYear();
  const m = Number.isFinite(mRaw) ? mRaw - 1 : new Date().getMonth();
  const d = new Date(y, m + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatPersonalMonthLabel(yearMonth: string): string {
  const [yRaw, mRaw] = yearMonth.split('-').map(Number);
  if (!Number.isFinite(yRaw) || !Number.isFinite(mRaw)) return yearMonth;
  const d = new Date(yRaw, mRaw - 1, 1);
  const label = d.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function createDefaultWizardAnswers(): PersonalBudgetWizardAnswers {
  return {
    completed: false,
    incomeOrigin: 'only_pyme',
    pymePayMode: 'fixed',
    pymeFixedAmount: 900000,
    pymePayDay: 5,
    pymeLast3Withdrawals: [750000, 900000, 850000],
    extraIncomeKind: 'fixed',
    externalFixedAmount: 0,
    externalVariableAvg: 0,
    passiveIncomeAmount: 0,
    incomeVariability: 'moderate',
    accountMixing: 'sometimes',
    paysHousing: true,
    housingAmount: 380000,
    hasDependents: false,
    dependentsCount: 0,
    educationHealthAmount: 0,
    livingExpensesTotal: 420000,
    tracksExpenses: 'sometimes',
    hasPersonalDebts: false,
    debts: [],
    isPymeGuarantor: false,
    pymeGuarantorAmount: 0,
    currentlySaves: false,
    currentMonthlySavings: 0,
    emergencyMonthsCovered: 1,
    hasGoal: true,
    goalName: 'Fondo de tranquilidad',
    goalTargetAmount: 3000000,
    goalMonths: 12,
  };
}

export function computeIncomeBreakdownFromWizard(answers: PersonalBudgetWizardAnswers): {
  fixedMonthlyIncome: number;
  variableAverageIncome: number;
  variableHaircutPercent: number;
  planningBaseIncome: number;
  pymeFixedSalaryTarget: number;
} {
  let fixedMonthlyIncome = 0;
  let variableAverageIncome = 0;
  let pymeFixedSalaryTarget = 0;

  if (answers.incomeOrigin === 'only_pyme' || answers.incomeOrigin === 'pyme_and_other') {
    if (answers.pymePayMode === 'fixed') {
      const pymeFix = Math.max(0, Math.round(answers.pymeFixedAmount || 0));
      fixedMonthlyIncome += pymeFix;
      pymeFixedSalaryTarget = pymeFix;
    } else {
      const arr = answers.pymeLast3Withdrawals || [0, 0, 0];
      const valid = arr.map((n) => Math.max(0, Number(n) || 0));
      const nonZero = valid.filter((n) => n > 0);
      const divisor = nonZero.length > 0 ? nonZero.length : 3;
      const avgPyme = valid.reduce((acc, v) => acc + v, 0) / divisor;
      variableAverageIncome += Math.round(avgPyme);
    }
  }

  if (answers.incomeOrigin === 'pyme_and_other' || answers.incomeOrigin === 'only_external') {
    if (
      answers.incomeOrigin === 'only_external' ||
      answers.extraIncomeKind === 'fixed' ||
      answers.extraIncomeKind === 'both'
    ) {
      fixedMonthlyIncome += Math.max(0, Math.round(answers.externalFixedAmount || 0));
    }
    if (
      answers.incomeOrigin === 'only_external' ||
      answers.extraIncomeKind === 'variable' ||
      answers.extraIncomeKind === 'both'
    ) {
      variableAverageIncome += Math.max(0, Math.round(answers.externalVariableAvg || 0));
    }
    fixedMonthlyIncome += Math.max(0, Math.round(answers.passiveIncomeAmount || 0));
  }

  // Base de planificación: ingresos fijos + 70% del promedio de ingresos variables
  // (más conservador si respondió "Varían mucho": 55%)
  const variableFactor = answers.incomeVariability === 'high' ? 0.55 : 0.7;
  const variableHaircutPercent = Math.round(variableFactor * 100);
  const planningBaseIncome = Math.max(
    0,
    fixedMonthlyIncome + Math.round(variableAverageIncome * variableFactor)
  );

  return {
    fixedMonthlyIncome,
    variableAverageIncome,
    variableHaircutPercent,
    planningBaseIncome,
    pymeFixedSalaryTarget,
  };
}

export function computeSuggestedDistribution(
  answers: PersonalBudgetWizardAnswers,
  planningBaseIncome: number
): BudgetDistributionRule {
  let necesidadesPct = 50;
  let deseosPct = 30;
  let ahorroDeudasPct = 20;
  const reasons: string[] = [];

  const totalDebtPayments = (answers.hasPersonalDebts ? answers.debts : []).reduce(
    (sum, d) => sum + Math.max(0, d.monthlyPayment || 0),
    0
  );
  const hasHighRateDebt = (answers.hasPersonalDebts ? answers.debts : []).some(
    (d) => (d.interestRatePercent || 0) >= 18
  );
  const highDebtBurden =
    planningBaseIncome > 0 && totalDebtPayments / planningBaseIncome > 0.15;

  if (hasHighRateDebt || highDebtBurden) {
    deseosPct -= 5;
    ahorroDeudasPct += 5;
    reasons.push('subimos Ahorro y Deudas para acelerar el pago de tu deuda más cara');
  }

  if (answers.emergencyMonthsCovered < 1 || answers.incomeVariability === 'high') {
    const shift = deseosPct >= 25 ? 5 : 0;
    if (shift > 0) {
      deseosPct -= shift;
      ahorroDeudasPct += shift;
      reasons.push(
        answers.incomeVariability === 'high'
          ? 'reforzamos el fondo de estabilización por la variación de tus ingresos'
          : 'priorizamos armar tu primer colchón de emergencia'
      );
    }
  }

  return {
    necesidadesPct,
    deseosPct,
    ahorroDeudasPct,
    adjustmentReason:
      reasons.length > 0
        ? `Base 50/30/20 adaptada: ${reasons.join(' y ')}.`
        : 'Distribución equilibrada 50% necesidades / 30% deseos / 20% ahorro y deudas.',
  };
}

export function generateDiagnosisFromWizard(
  answers: PersonalBudgetWizardAnswers,
  plan: PersonalMonthPlan
): FinancialDiagnosis {
  const incomeBreakdown = computeIncomeBreakdownFromWizard(answers);
  const totalFixedExpenses = plan.categories
    .filter((c) => c.kind === 'fixed')
    .reduce((sum, c) => sum + c.plannedAmount, 0);

  const recommendedStabilizationMonths = answers.incomeVariability === 'high' ? 6 : 3;
  const stabilizationBase = Math.max(totalFixedExpenses, 350000);
  const recommendedStabilizationAmount = stabilizationBase * recommendedStabilizationMonths;

  const strengths: string[] = [];
  const alerts: string[] = [];

  // Evaluar fortalezas reales
  if (answers.accountMixing === 'never') {
    strengths.push('Ya separas por completo tus gastos personales de la cuenta de tu pyme.');
  }
  if (
    (answers.incomeOrigin === 'only_pyme' || answers.incomeOrigin === 'pyme_and_other') &&
    answers.pymePayMode === 'fixed' &&
    answers.pymeFixedAmount > 0
  ) {
    strengths.push(
      `Tienes definido un monto fijo mensual desde tu pyme (${formatPersonalCLP(answers.pymeFixedAmount)}), lo que protege la caja del negocio.`
    );
  }
  if (answers.emergencyMonthsCovered >= 3) {
    strengths.push(
      `Cuentas con un colchón de emergencia de ${answers.emergencyMonthsCovered} meses de gastos.`
    );
  }
  if (answers.currentlySaves && answers.currentMonthlySavings > 0) {
    strengths.push(
      `Mantienes el hábito de ahorrar ${formatPersonalCLP(answers.currentMonthlySavings)} cada mes.`
    );
  }
  if (!answers.hasPersonalDebts || answers.debts.length === 0) {
    strengths.push('No arrastras cuotas de deudas personales, lo que te da holgura mensual.');
  }
  if (answers.tracksExpenses === 'yes') {
    strengths.push('Ya llevas registro de tus gastos, así te será muy fácil cumplir tu plan.');
  }
  if (answers.hasGoal && answers.goalName.trim()) {
    strengths.push(`Tienes una meta clara (${answers.goalName.trim()}) para darle propósito a tu ahorro.`);
  }

  // Completar hasta 3 fortalezas con mensajes reales y constructivos
  const fallbackStrengths = [
    'Diste el paso clave de ordenar tus números personales separado de tu empresa.',
    'Ahora tienes un plan mensual claro en CLP para anticipar tus compromisos.',
    'Puedes ajustar tu plan cada mes sin perder el control de tu caja.',
  ];
  for (const s of fallbackStrengths) {
    if (strengths.length >= 3) break;
    if (!strengths.includes(s)) strengths.push(s);
  }

  // Evaluar alertas reales
  const accountSeparationAlertActive = answers.accountMixing !== 'never';
  if (accountSeparationAlertActive) {
    alerts.push(
      'Mezclas gastos personales con la cuenta de tu pyme: abre una cuenta personal exclusiva y paga todo lo personal solo desde ahí.'
    );
  }
  if (answers.isPymeGuarantor) {
    alerts.push(
      `Eres aval o codeudor de deudas de tu pyme${answers.pymeGuarantorAmount > 0 ? ` (${formatPersonalCLP(answers.pymeGuarantorAmount)})` : ''}: mantén un colchón personal para proteger tu patrimonio.`
    );
  }
  if (
    incomeBreakdown.planningBaseIncome > 0 &&
    totalFixedExpenses > incomeBreakdown.planningBaseIncome * 0.5
  ) {
    alerts.push(
      'Tus gastos fijos superan el 50% de tu base de ingresos: cuida no sumar nuevas cuotas fijas.'
    );
  }
  if (answers.incomeVariability === 'high' && answers.emergencyMonthsCovered < 3) {
    alerts.push(
      `Tus ingresos varían mucho y tu colchón es menor a 3 meses: prioriza armar un fondo de estabilización de 3 a 6 meses de gastos fijos (${formatPersonalCLP(recommendedStabilizationAmount)}).`
    );
  } else if (answers.emergencyMonthsCovered < 1) {
    alerts.push(
      'No tienes colchón de emergencia todavía: cualquier imprevisto te puede empujar a sacar dinero de la pyme.'
    );
  }
  if (
    !answers.currentlySaves ||
    (incomeBreakdown.planningBaseIncome > 0 &&
      answers.currentMonthlySavings < incomeBreakdown.planningBaseIncome * 0.1)
  ) {
    alerts.push('Tu ahorro actual está bajo el 10% de tus ingresos.');
  }
  if (
    (answers.incomeOrigin === 'only_pyme' || answers.incomeOrigin === 'pyme_and_other') &&
    answers.pymePayMode === 'variable'
  ) {
    alerts.push(
      'Retiras según utilidades variables: fija un retiro mensual estable para no desordenar la caja de tu empresa.'
    );
  }

  const fallbackAlerts = [
    'Revisa una vez a la semana tus gastos variables para no pasarte del presupuesto.',
    'Evita hacer retiros extraordinarios de la pyme fuera de tu fecha o monto definido.',
    'Reserva 15 minutos al final de cada mes para cerrar tus números y copiar el plan.',
  ];
  for (const a of fallbackAlerts) {
    if (alerts.length >= 3) break;
    if (!alerts.includes(a)) alerts.push(a);
  }

  return {
    strengths: strengths.slice(0, 3),
    alerts: alerts.slice(0, 3),
    planningBaseIncome: incomeBreakdown.planningBaseIncome,
    variableHaircutPercent: incomeBreakdown.variableHaircutPercent,
    recommendedStabilizationMonths,
    recommendedStabilizationAmount,
    accountSeparationAlertActive,
  };
}

export function generateInitialBudgetFromWizard(
  answers: PersonalBudgetWizardAnswers,
  month = getCurrentPersonalMonth()
): PersonalBudgetState {
  const incomeInfo = computeIncomeBreakdownFromWizard(answers);
  const baseIncome = incomeInfo.planningBaseIncome;
  const distribution = computeSuggestedDistribution(answers, baseIncome);

  const housing = answers.paysHousing ? Math.max(0, Math.round(answers.housingAmount || 0)) : 0;
  const eduHealth = answers.hasDependents
    ? Math.max(0, Math.round(answers.educationHealthAmount || 0))
    : 0;
  const livingTotal = Math.max(0, Math.round(answers.livingExpensesTotal || 0));
  const debts = answers.hasPersonalDebts
    ? answers.debts.map((d) => ({
        ...d,
        balance: Math.max(0, Math.round(d.balance || 0)),
        monthlyPayment: Math.max(0, Math.round(d.monthlyPayment || 0)),
        interestRatePercent: Math.max(0, Number(d.interestRatePercent || 0)),
      }))
    : [];
  const totalDebtPayments = debts.reduce((s, d) => s + d.monthlyPayment, 0);

  // Desglosar alimentación, transporte y cuentas básicas desde livingTotal
  const utilitiesPlanned = Math.round(livingTotal * 0.25);
  const foodPlanned = Math.round(livingTotal * 0.5);
  const transportPlanned = Math.max(0, livingTotal - utilitiesPlanned - foodPlanned);

  const rawNeedsBudget = Math.round((baseIncome * distribution.necesidadesPct) / 100);
  const rawWantsBudget = Math.round((baseIncome * distribution.deseosPct) / 100);
  const rawSavingsDebtBudget = Math.max(
    0,
    baseIncome - rawNeedsBudget - rawWantsBudget
  );

  const personalWantsPlanned =
    rawWantsBudget > 0
      ? Math.round(rawWantsBudget * 0.72)
      : Math.max(80000, Math.round(livingTotal * 0.2));
  const bufferPlanned =
    rawWantsBudget > 0
      ? Math.max(30000, rawWantsBudget - personalWantsPlanned)
      : 50000;

  const categories: PersonalExpenseCategory[] = [
    {
      id: 'cat-arriendo',
      name: 'Arriendo o dividendo',
      kind: 'fixed',
      bucket: 'necesidades',
      plannedAmount: housing,
    },
    {
      id: 'cat-cuentas',
      name: 'Cuentas básicas del hogar',
      kind: 'fixed',
      bucket: 'necesidades',
      plannedAmount: utilitiesPlanned,
    },
    {
      id: 'cat-edu-salud',
      name: 'Educación, salud y cargas',
      kind: 'fixed',
      bucket: 'necesidades',
      plannedAmount: eduHealth,
    },
    {
      id: 'cat-deudas',
      name: 'Cuotas de deudas personales',
      kind: 'fixed',
      bucket: 'ahorro_deudas',
      plannedAmount: totalDebtPayments,
    },
    {
      id: 'cat-alimentacion',
      name: 'Alimentación y supermercado',
      kind: 'variable',
      bucket: 'necesidades',
      plannedAmount: foodPlanned,
    },
    {
      id: 'cat-transporte',
      name: 'Transporte y movilización',
      kind: 'variable',
      bucket: 'necesidades',
      plannedAmount: transportPlanned,
    },
    {
      id: 'cat-gustos',
      name: 'Gustos, salidas y ocio',
      kind: 'variable',
      bucket: 'deseos',
      plannedAmount: personalWantsPlanned,
    },
    {
      id: 'cat-imprevistos',
      name: 'Imprevistos personales',
      kind: 'variable',
      bucket: 'deseos',
      plannedAmount: bufferPlanned,
    },
  ];

  const plannedSavingsTarget = Math.max(
    answers.currentlySaves ? Math.round(answers.currentMonthlySavings || 0) : 0,
    Math.max(0, rawSavingsDebtBudget - totalDebtPayments),
    baseIncome > 0 ? Math.round(baseIncome * 0.1) : 50000
  );

  const monthPlan: PersonalMonthPlan = {
    month,
    plannedFixedIncome: incomeInfo.fixedMonthlyIncome,
    plannedVariableIncome: incomeInfo.variableAverageIncome,
    planningBaseIncome: baseIncome,
    pymeFixedSalaryTarget: incomeInfo.pymeFixedSalaryTarget,
    plannedSavingsTarget,
    distribution,
    categories,
  };

  const diagnosis = generateDiagnosisFromWizard(answers, monthPlan);
  const fixedExpensesTotal = categories
    .filter((c) => c.kind === 'fixed')
    .reduce((sum, c) => sum + c.plannedAmount, 0);
  const monthlyExpenseBase = Math.max(
    fixedExpensesTotal + foodPlanned + transportPlanned,
    400000
  );
  const initialEmergencyBalance = Math.round(
    Math.max(0, answers.emergencyMonthsCovered || 0) * monthlyExpenseBase
  );

  const goals: PersonalSavingsGoal[] =
    answers.hasGoal && answers.goalName.trim()
      ? [
          {
            id: `goal-${Date.now()}`,
            name: answers.goalName.trim(),
            targetAmount: Math.max(50000, Math.round(answers.goalTargetAmount || 1000000)),
            currentAmount: 0,
            targetMonths: Math.max(1, Math.round(answers.goalMonths || 12)),
          },
        ]
      : [];

  return {
    version: 1,
    activeMonth: month,
    wizardCompleted: true,
    isDemoData: false,
    wizardAnswers: { ...answers, completed: true },
    diagnosis,
    emergencyFundBalance: initialEmergencyBalance,
    goals,
    debts,
    monthPlans: {
      [month]: monthPlan,
    },
    incomes: [],
    expenses: [],
    savingsMovements: [],
    debtPayments: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createEmptyPersonalBudgetState(
  month = getCurrentPersonalMonth()
): PersonalBudgetState {
  const blankAnswers: PersonalBudgetWizardAnswers = {
    completed: false,
    incomeOrigin: 'only_pyme',
    pymePayMode: 'fixed',
    pymeFixedAmount: 0,
    pymePayDay: 5,
    pymeLast3Withdrawals: [0, 0, 0],
    extraIncomeKind: 'fixed',
    externalFixedAmount: 0,
    externalVariableAvg: 0,
    passiveIncomeAmount: 0,
    incomeVariability: 'moderate',
    accountMixing: 'never',
    paysHousing: false,
    housingAmount: 0,
    hasDependents: false,
    dependentsCount: 0,
    educationHealthAmount: 0,
    livingExpensesTotal: 0,
    tracksExpenses: 'no',
    hasPersonalDebts: false,
    debts: [],
    isPymeGuarantor: false,
    pymeGuarantorAmount: 0,
    currentlySaves: false,
    currentMonthlySavings: 0,
    emergencyMonthsCovered: 0,
    hasGoal: false,
    goalName: '',
    goalTargetAmount: 0,
    goalMonths: 12,
  };

  const monthPlan: PersonalMonthPlan = {
    month,
    plannedFixedIncome: 0,
    plannedVariableIncome: 0,
    planningBaseIncome: 0,
    pymeFixedSalaryTarget: 0,
    plannedSavingsTarget: 0,
    distribution: {
      necesidadesPct: 50,
      deseosPct: 30,
      ahorroDeudasPct: 20,
      adjustmentReason: 'Distribución base 50% necesidades / 30% deseos / 20% ahorro y deudas.',
    },
    categories: [
      { id: 'cat-arriendo', name: 'Arriendo o dividendo', kind: 'fixed', bucket: 'necesidades', plannedAmount: 0 },
      { id: 'cat-cuentas', name: 'Cuentas básicas del hogar', kind: 'fixed', bucket: 'necesidades', plannedAmount: 0 },
      { id: 'cat-edu-salud', name: 'Educación, salud y cargas', kind: 'fixed', bucket: 'necesidades', plannedAmount: 0 },
      { id: 'cat-deudas', name: 'Cuotas de deudas personales', kind: 'fixed', bucket: 'ahorro_deudas', plannedAmount: 0 },
      { id: 'cat-alimentacion', name: 'Alimentación y supermercado', kind: 'variable', bucket: 'necesidades', plannedAmount: 0 },
      { id: 'cat-transporte', name: 'Transporte y movilización', kind: 'variable', bucket: 'necesidades', plannedAmount: 0 },
      { id: 'cat-gustos', name: 'Gustos, salidas y ocio', kind: 'variable', bucket: 'deseos', plannedAmount: 0 },
      { id: 'cat-imprevistos', name: 'Imprevistos personales', kind: 'variable', bucket: 'deseos', plannedAmount: 0 },
    ],
  };

  const diagnosis = generateDiagnosisFromWizard(blankAnswers, monthPlan);

  return {
    version: 1,
    activeMonth: month,
    wizardCompleted: false,
    isDemoData: false,
    wizardAnswers: blankAnswers,
    diagnosis,
    emergencyFundBalance: 0,
    goals: [],
    debts: [],
    monthPlans: {
      [month]: monthPlan,
    },
    incomes: [],
    expenses: [],
    savingsMovements: [],
    debtPayments: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createSamplePersonalBudgetState(
  month = getCurrentPersonalMonth()
): PersonalBudgetState {
  const sampleAnswers: PersonalBudgetWizardAnswers = {
    completed: true,
    incomeOrigin: 'pyme_and_other',
    pymePayMode: 'fixed',
    pymeFixedAmount: 1100000,
    pymePayDay: 5,
    pymeLast3Withdrawals: [1100000, 1250000, 1100000],
    extraIncomeKind: 'variable',
    externalFixedAmount: 0,
    externalVariableAvg: 260000,
    passiveIncomeAmount: 120000,
    incomeVariability: 'moderate',
    accountMixing: 'sometimes',
    paysHousing: true,
    housingAmount: 430000,
    hasDependents: true,
    dependentsCount: 1,
    educationHealthAmount: 130000,
    livingExpensesTotal: 420000,
    tracksExpenses: 'sometimes',
    hasPersonalDebts: true,
    debts: [
      {
        id: 'debt-tc',
        name: 'Tarjeta Banco Principal',
        type: 'tarjeta',
        balance: 680000,
        monthlyPayment: 85000,
        interestRatePercent: 31.5,
      },
      {
        id: 'debt-auto',
        name: 'Crédito Automotriz',
        type: 'automotriz',
        balance: 3200000,
        monthlyPayment: 145000,
        interestRatePercent: 14.2,
      },
    ],
    isPymeGuarantor: true,
    pymeGuarantorAmount: 4500000,
    currentlySaves: true,
    currentMonthlySavings: 140000,
    emergencyMonthsCovered: 1.5,
    hasGoal: true,
    goalName: 'Pie segunda propiedad / tranquilidad',
    goalTargetAmount: 5000000,
    goalMonths: 24,
  };

  const base = generateInitialBudgetFromWizard(sampleAnswers, month);
  const prevMonth = shiftPersonalMonth(month, -1);
  const prevPlan: PersonalMonthPlan = {
    ...JSON.parse(JSON.stringify(base.monthPlans[month])),
    month: prevMonth,
    closeReflection:
      'El mes pasado hice dos compras del supermercado con la tarjeta de la pyme. Este mes abrí una cuenta personal exclusiva para no mezclar más.',
    closeChecklist: {
      separatedAccounts: false,
      respectedPymeSalary: true,
      savedMonthlyTarget: true,
      reviewedDeviations: true,
    },
    closedAt: `${prevMonth}-28T18:00:00Z`,
  };

  return {
    ...base,
    isDemoData: true,
    emergencyFundBalance: 1250000,
    goals: [
      {
        id: 'goal-sample-1',
        name: 'Pie propiedad o reserva familiar',
        targetAmount: 5000000,
        currentAmount: 1150000,
        targetMonths: 24,
      },
      {
        id: 'goal-sample-2',
        name: 'Fondo de educación e imprevistos',
        targetAmount: 1800000,
        currentAmount: 620000,
        targetMonths: 12,
      },
    ],
    monthPlans: {
      [prevMonth]: prevPlan,
      [month]: base.monthPlans[month],
    },
    incomes: [
      {
        id: 'inc-sample-1',
        month,
        date: `${month}-05`,
        amount: 1100000,
        group: 'fixed',
        type: 'fijo_pyme',
        source: 'Tu Pyme SpA',
        note: 'Sueldo fijo día 5',
      },
      {
        id: 'inc-sample-2',
        month,
        date: `${month}-10`,
        amount: 120000,
        group: 'fixed',
        type: 'arriendos',
        source: 'Bodega / estacionamiento',
        note: 'Arriendo mensual',
      },
      {
        id: 'inc-sample-3',
        month,
        date: `${month}-16`,
        amount: 210000,
        group: 'variable',
        type: 'honorarios',
        source: 'Asesoría puntual',
        note: 'Charla para emprendedores',
      },
      {
        id: 'inc-sample-4',
        month,
        date: `${month}-21`,
        amount: 180000,
        group: 'variable',
        type: 'retiro_pyme',
        source: 'Tu Pyme SpA',
        note: 'Retiro extra por gasto familiar',
      },
    ],
    expenses: [
      {
        id: 'exp-sample-1',
        month,
        date: `${month}-02`,
        categoryId: 'cat-arriendo',
        amount: 430000,
        note: 'Dividendo mes',
        paidFromAccount: 'personal',
      },
      {
        id: 'exp-sample-2',
        month,
        date: `${month}-06`,
        categoryId: 'cat-cuentas',
        amount: 112000,
        note: 'Luz, agua, internet y celular',
        paidFromAccount: 'personal',
      },
      {
        id: 'exp-sample-3',
        month,
        date: `${month}-08`,
        categoryId: 'cat-edu-salud',
        amount: 130000,
        note: 'Isapre y colegiatura',
        paidFromAccount: 'personal',
      },
      {
        id: 'exp-sample-4',
        month,
        date: `${month}-11`,
        categoryId: 'cat-deudas',
        amount: 230000,
        note: 'Cuota tarjeta + automotriz',
        paidFromAccount: 'personal',
      },
      {
        id: 'exp-sample-5',
        month,
        date: `${month}-14`,
        categoryId: 'cat-alimentacion',
        amount: 245000,
        note: 'Supermercado y feria',
        paidFromAccount: 'personal',
      },
      {
        id: 'exp-sample-6',
        month,
        date: `${month}-18`,
        categoryId: 'cat-transporte',
        amount: 95000,
        note: 'Bencina y tag',
        paidFromAccount: 'personal',
      },
      {
        id: 'exp-sample-7',
        month,
        date: `${month}-19`,
        categoryId: 'cat-gustos',
        amount: 145000,
        note: 'Restaurante y compras personales',
        paidFromAccount: 'pyme',
      },
    ],
    savingsMovements: [
      {
        id: 'sav-sample-1',
        month,
        date: `${month}-06`,
        target: 'emergency',
        amount: 90000,
        note: 'Aporte automático día 6',
      },
      {
        id: 'sav-sample-2',
        month,
        date: `${month}-12`,
        target: 'goal',
        goalId: 'goal-sample-1',
        amount: 80000,
        note: 'Abono a meta de propiedad',
      },
    ],
    debtPayments: [
      {
        id: 'dp-sample-1',
        month,
        date: `${month}-11`,
        debtId: 'debt-tc',
        amount: 85000,
        note: 'Cuota mensual tarjeta',
      },
      {
        id: 'dp-sample-2',
        month,
        date: `${month}-11`,
        debtId: 'debt-auto',
        amount: 145000,
        note: 'Cuota mensual crédito auto',
      },
    ],
  };
}

export function ensureMonthPlanExists(
  state: PersonalBudgetState,
  month: string
): PersonalMonthPlan {
  if (state.monthPlans[month]) {
    return state.monthPlans[month];
  }

  const existingMonths = Object.keys(state.monthPlans).sort();
  const templateMonth =
    existingMonths.filter((m) => m < month).pop() ||
    existingMonths[existingMonths.length - 1];

  if (templateMonth && state.monthPlans[templateMonth]) {
    const template = state.monthPlans[templateMonth];
    return {
      ...JSON.parse(JSON.stringify(template)),
      month,
      closeReflection: '',
      closeChecklist: undefined,
      closedAt: undefined,
    };
  }

  return createEmptyPersonalBudgetState(month).monthPlans[month];
}

export function copyMonthPlanToNext(
  state: PersonalBudgetState,
  fromMonth: string
): { nextState: PersonalBudgetState; targetMonth: string } {
  const targetMonth = shiftPersonalMonth(fromMonth, 1);
  const sourcePlan = ensureMonthPlanExists(state, fromMonth);
  const copiedPlan: PersonalMonthPlan = {
    ...JSON.parse(JSON.stringify(sourcePlan)),
    month: targetMonth,
    closeReflection: '',
    closeChecklist: undefined,
    closedAt: undefined,
  };

  return {
    targetMonth,
    nextState: {
      ...state,
      activeMonth: targetMonth,
      monthPlans: {
        ...state.monthPlans,
        [targetMonth]: copiedPlan,
      },
      updatedAt: new Date().toISOString(),
    },
  };
}

export function sortDebtsByPriority(debts: PersonalDebtItem[]): PersonalDebtItem[] {
  return [...debts]
    .filter((d) => d.balance > 0 || d.monthlyPayment > 0)
    .sort((a, b) => {
      if (b.interestRatePercent !== a.interestRatePercent) {
        return b.interestRatePercent - a.interestRatePercent;
      }
      return b.balance - a.balance;
    });
}

export function evaluatePersonalBudgetMonth(
  state: PersonalBudgetState,
  month: string
): PersonalMonthEvaluation {
  const plan = ensureMonthPlanExists(state, month);
  const monthIncomes = state.incomes.filter((i) => i.month === month);
  const monthExpenses = state.expenses.filter((e) => e.month === month);
  const monthSavings = state.savingsMovements.filter((s) => s.month === month);
  const monthDebtPayments = state.debtPayments.filter((p) => p.month === month);

  const actualFixedIncome = monthIncomes
    .filter((i) => i.group === 'fixed')
    .reduce((sum, i) => sum + Math.max(0, i.amount), 0);
  const actualVariableIncome = monthIncomes
    .filter((i) => i.group === 'variable')
    .reduce((sum, i) => sum + Math.max(0, i.amount), 0);
  const actualTotalIncome = actualFixedIncome + actualVariableIncome;

  const expenseSumByCat = new Map<string, number>();
  let usedPymeAccountForPersonalExpense = false;
  for (const exp of monthExpenses) {
    expenseSumByCat.set(
      exp.categoryId,
      (expenseSumByCat.get(exp.categoryId) || 0) + Math.max(0, exp.amount)
    );
    if (exp.paidFromAccount === 'pyme') {
      usedPymeAccountForPersonalExpense = true;
    }
  }

  const categories: CategoryEvaluation[] = plan.categories.map((cat) => {
    const planned = Math.max(0, cat.plannedAmount);
    const actual = Math.max(0, expenseSumByCat.get(cat.id) || 0);
    const diffMoney = actual - planned;
    const diffPercent =
      planned > 0 ? Math.round(((actual - planned) / planned) * 100) : actual > 0 ? 100 : 0;
    const ratio = planned > 0 ? actual / planned : actual > 0 ? 1.5 : 0;

    let status: 'green' | 'amber' | 'red' = 'green';
    let statusLabel = 'En orden';
    if (planned === 0 && actual > 0) {
      status = 'red';
      statusLabel = 'Fuera de plan';
    } else if (ratio > 1) {
      status = 'red';
      statusLabel = 'Sobre lo planificado';
    } else if (ratio >= 0.8 && actual > 0) {
      status = 'amber';
      statusLabel = 'Cerca del tope';
    }

    return {
      category: cat,
      planned,
      actual,
      diffMoney,
      diffPercent,
      ratio,
      status,
      statusLabel,
    };
  });

  const plannedFixedExpenses = categories
    .filter((c) => c.category.kind === 'fixed')
    .reduce((s, c) => s + c.planned, 0);
  const plannedVariableExpenses = categories
    .filter((c) => c.category.kind === 'variable')
    .reduce((s, c) => s + c.planned, 0);
  const plannedTotalExpenses = plannedFixedExpenses + plannedVariableExpenses;

  const actualFixedExpenses = categories
    .filter((c) => c.category.kind === 'fixed')
    .reduce((s, c) => s + c.actual, 0);
  const actualVariableExpenses = categories
    .filter((c) => c.category.kind === 'variable')
    .reduce((s, c) => s + c.actual, 0);
  const actualTotalExpenses = actualFixedExpenses + actualVariableExpenses;

  const actualSavingsMonth = monthSavings.reduce((s, m) => s + m.amount, 0);
  const actualDebtPaymentsMonth = monthDebtPayments.reduce((s, d) => s + d.amount, 0);
  const totalDebtMonthlyScheduled = state.debts.reduce(
    (s, d) => s + Math.max(0, d.monthlyPayment),
    0
  );
  const totalDebtBalance = state.debts.reduce((s, d) => s + Math.max(0, d.balance), 0);

  const freeBalanceReal = actualTotalIncome - actualTotalExpenses - actualSavingsMonth;
  const freeBalancePlanned =
    plan.planningBaseIncome - plannedTotalExpenses - plan.plannedSavingsTarget;

  // Retiros desde la pyme en el mes (monto fijo pyme + utilidades/retiros de la pyme)
  const pymeWithdrawalsTotalMonth = monthIncomes
    .filter((i) => i.type === 'fijo_pyme' || i.type === 'retiro_pyme')
    .reduce((s, i) => s + Math.max(0, i.amount), 0);
  const pymeFixedSalaryTarget = Math.max(0, plan.pymeFixedSalaryTarget || 0);
  const pymeWithdrawalExcess =
    pymeFixedSalaryTarget > 0 && pymeWithdrawalsTotalMonth > pymeFixedSalaryTarget
      ? pymeWithdrawalsTotalMonth - pymeFixedSalaryTarget
      : 0;

  const variableSurplusOverPlan =
    actualVariableIncome > plan.plannedVariableIncome
      ? actualVariableIncome - plan.plannedVariableIncome
      : 0;

  // Las 3 mayores desviaciones (ordenadas por magnitud de exceso o desvío)
  const top3Deviations = [...categories]
    .filter((c) => c.planned > 0 || c.actual > 0)
    .sort((a, b) => Math.abs(b.diffMoney) - Math.abs(a.diffMoney))
    .slice(0, 3);

  // Alertas automáticas en lenguaje sencillo y sin tecnicismos
  const alerts: PersonalBudgetAlert[] = [];

  if (state.wizardAnswers.accountMixing !== 'never' || usedPymeAccountForPersonalExpense) {
    alerts.push({
      id: 'alert-account-mixing',
      code: 'account_mixing',
      severity: 'danger',
      title: 'Separa tu cuenta personal de la cuenta de tu pyme',
      message: usedPymeAccountForPersonalExpense
        ? 'Registraste gastos personales pagados desde la cuenta de la pyme este mes. Pasa esos movimientos a una cuenta personal exclusiva.'
        : 'Indicaste que a veces o seguido mezclas gastos personales con la pyme. Abre una cuenta personal exclusiva y paga todo lo tuyo solo desde ahí.',
    });
  }

  if (pymeWithdrawalExcess > 0) {
    alerts.push({
      id: 'alert-pyme-withdrawal',
      code: 'pyme_withdrawal_over_fixed',
      severity: 'danger',
      title: 'Retiro fuera de tu monto fijo: afecta la caja de tu pyme',
      message: `Sacaste ${formatPersonalCLP(pymeWithdrawalsTotalMonth)} de tu empresa este mes y tu monto fijo es ${formatPersonalCLP(pymeFixedSalaryTarget)} (${formatPersonalCLP(pymeWithdrawalExcess)} por encima).`,
    });
  }

  const overspentCategories = categories.filter((c) => c.status === 'red' && c.actual > 0);
  if (
    (plannedTotalExpenses > 0 && actualTotalExpenses > plannedTotalExpenses) ||
    overspentCategories.length > 0
  ) {
    const names = overspentCategories
      .slice(0, 2)
      .map((c) => c.category.name)
      .join(', ');
    alerts.push({
      id: 'alert-expense-over-100',
      code: 'expense_over_100',
      severity: 'danger',
      title: 'Gasto real sobre 100% de lo planificado',
      message:
        actualTotalExpenses > plannedTotalExpenses
          ? `Llevas ${formatPersonalCLP(actualTotalExpenses)} gastados frente a un plan de ${formatPersonalCLP(plannedTotalExpenses)}.`
          : `Superaste el presupuesto planificado en ${names}.`,
    });
  }

  const incomeRefForFixedRatio =
    actualTotalIncome > 0 ? actualTotalIncome : plan.planningBaseIncome;
  const fixedExpensesToCheck =
    actualFixedExpenses > 0 ? actualFixedExpenses : plannedFixedExpenses;
  if (incomeRefForFixedRatio > 0 && fixedExpensesToCheck > incomeRefForFixedRatio * 0.5) {
    const pct = Math.round((fixedExpensesToCheck / incomeRefForFixedRatio) * 100);
    alerts.push({
      id: 'alert-fixed-over-50',
      code: 'fixed_expenses_over_50',
      severity: 'warn',
      title: 'Gastos fijos sobre 50% de tus ingresos',
      message: `Tus compromisos fijos representan el ${pct}% de tus ingresos. Cuida no comprometer más gastos mensuales fijos.`,
    });
  }

  const incomeRefForSavings =
    actualTotalIncome > 0 ? actualTotalIncome : plan.planningBaseIncome;
  if (
    incomeRefForSavings > 0 &&
    actualSavingsMonth < incomeRefForSavings * 0.1 &&
    (monthIncomes.length > 0 || monthExpenses.length > 0 || monthSavings.length > 0)
  ) {
    const pct = Math.round((actualSavingsMonth / incomeRefForSavings) * 100);
    alerts.push({
      id: 'alert-savings-under-10',
      code: 'savings_under_10',
      severity: 'warn',
      title: 'Ahorro bajo 10% este mes',
      message: `Has apartado ${formatPersonalCLP(actualSavingsMonth)} (${pct}% de tus ingresos). Intenta separar al menos ${formatPersonalCLP(Math.round(incomeRefForSavings * 0.1))} al inicio del mes.`,
    });
  }

  if (
    plan.plannedVariableIncome > 0 &&
    monthIncomes.length > 0 &&
    actualVariableIncome < plan.plannedVariableIncome * 0.85
  ) {
    alerts.push({
      id: 'alert-variable-under-avg',
      code: 'variable_income_under_avg',
      severity: 'warn',
      title: 'Ingresos variables bajo el promedio',
      message: `Este mes van ${formatPersonalCLP(actualVariableIncome)} en ingresos variables, bajo tu promedio de ${formatPersonalCLP(plan.plannedVariableIncome)}. Recorta deseos para no retirar extra de la pyme.`,
    });
  }

  if (state.wizardAnswers.isPymeGuarantor) {
    alerts.push({
      id: 'alert-pyme-guarantor',
      code: 'pyme_guarantor_risk',
      severity: 'warn' as PersonalAlertSeverity,
      title: 'Riesgo: eres aval o codeudor de deudas de tu pyme',
      message: `Respondes personalmente por ${state.wizardAnswers.pymeGuarantorAmount > 0 ? formatPersonalCLP(state.wizardAnswers.pymeGuarantorAmount) : 'créditos de tu empresa'}. Mantén tu fondo de emergencia firme y separa tus cuentas.`,
    });
  }

  const sortedDebtsByPriority = sortDebtsByPriority(state.debts);
  const highestRateDebt = sortedDebtsByPriority[0] ?? null;

  const recommendedStabilizationMonths =
    state.wizardAnswers.incomeVariability === 'high' ? 6 : 3;
  const fixedRef = Math.max(plannedFixedExpenses, actualFixedExpenses, 350000);
  const recommendedStabilizationAmount = fixedRef * recommendedStabilizationMonths;
  const monthlyExpenseRef = Math.max(
    plannedFixedExpenses + plannedVariableExpenses * 0.6,
    350000
  );
  const emergencyCoverageMonths =
    monthlyExpenseRef > 0
      ? Number((state.emergencyFundBalance / monthlyExpenseRef).toFixed(1))
      : 0;

  return {
    month,
    plannedFixedIncome: plan.plannedFixedIncome,
    plannedVariableIncome: plan.plannedVariableIncome,
    planningBaseIncome: plan.planningBaseIncome,
    actualFixedIncome,
    actualVariableIncome,
    actualTotalIncome,
    plannedFixedExpenses,
    plannedVariableExpenses,
    plannedTotalExpenses,
    actualFixedExpenses,
    actualVariableExpenses,
    actualTotalExpenses,
    plannedSavingsTarget: plan.plannedSavingsTarget,
    actualSavingsMonth,
    actualDebtPaymentsMonth,
    totalDebtMonthlyScheduled,
    totalDebtBalance,
    freeBalanceReal,
    freeBalancePlanned,
    pymeWithdrawalsTotalMonth,
    pymeFixedSalaryTarget,
    pymeWithdrawalExcess,
    variableSurplusOverPlan,
    categories,
    top3Deviations,
    alerts,
    highestRateDebt,
    sortedDebtsByPriority,
    recommendedStabilizationMonths,
    recommendedStabilizationAmount,
    emergencyCoverageMonths,
  };
}

export function loadPersonalBudgetState(): PersonalBudgetState {
  const currentMonth = getCurrentPersonalMonth();
  try {
    const raw = localStorage.getItem(PERSONAL_BUDGET_STORAGE_KEY);
    if (!raw) {
      return createSamplePersonalBudgetState(currentMonth);
    }
    const parsed = JSON.parse(raw) as Partial<PersonalBudgetState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.monthPlans) {
      return createSamplePersonalBudgetState(currentMonth);
    }
    return {
      ...createEmptyPersonalBudgetState(currentMonth),
      ...parsed,
      activeMonth: parsed.activeMonth || currentMonth,
    };
  } catch {
    return createSamplePersonalBudgetState(currentMonth);
  }
}

export function savePersonalBudgetState(state: PersonalBudgetState): void {
  try {
    localStorage.setItem(PERSONAL_BUDGET_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignorar error de cuota localStorage
  }
}
