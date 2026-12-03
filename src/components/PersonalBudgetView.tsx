import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  FileText,
  Flame,
  PiggyBank,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { ChartConfiguration } from 'chart.js';
import {
  copyMonthPlanToNext,
  createEmptyPersonalBudgetState,
  createSamplePersonalBudgetState,
  DEBT_TYPE_LABELS,
  ensureMonthPlanExists,
  evaluatePersonalBudgetMonth,
  formatPersonalCLP,
  formatPersonalMonthLabel,
  getCurrentPersonalMonth,
  loadPersonalBudgetState,
  PERSONAL_INCOME_OPTIONS,
  savePersonalBudgetState,
  shiftPersonalMonth,
} from '../finance/personalBudget';
import type {
  BudgetDistributionBucket,
  PersonalBudgetState,
  PersonalDebtItem,
  PersonalDebtType,
  PersonalExpenseCategory,
  PersonalIncomeSubType,
  PersonalMonthPlan,
  PersonalSavingsGoal,
} from '../types/personalBudget';
import { exportPersonalBudgetToPDF } from '../utils/exportPersonalBudgetPdf';
import { ChartCanvas } from './ChartCanvas';
import {
  CraftEthnicCornerAccent,
  CraftPatternDivider,
  CraftStampBadge,
} from './CraftPatterns';
import { GlassCard, HeroBanner, SectionTitle, SolidCard } from './design-system';
import { PersonalBudgetWizard } from './PersonalBudgetWizard';

type PersonalBudgetTab =
  | 'resumen'
  | 'ingresos'
  | 'gastos'
  | 'ahorro_deudas'
  | 'cierre'
  | 'configuracion';

interface PersonalBudgetViewProps {
  isDark?: boolean;
  isAdmin?: boolean;
  priceLabel?: string;
  onGoToEquilibrio?: () => void;
  equilibrioLabel?: string;
}

export const PersonalBudgetView: React.FC<PersonalBudgetViewProps> = ({
  isDark = false,
  isAdmin = false,
  priceLabel = '$990 / mes',
  onGoToEquilibrio,
  equilibrioLabel = 'Volver a Equilibrio',
}) => {
  const [state, setState] = useState<PersonalBudgetState>(() => loadPersonalBudgetState());
  const [activeTab, setActiveTab] = useState<PersonalBudgetTab>('resumen');
  const [showWizard, setShowWizard] = useState<boolean>(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Formularios rápidos: Ingresos
  const [incAmount, setIncAmount] = useState('');
  const [incDate, setIncDate] = useState(() => `${getCurrentPersonalMonth()}-05`);
  const [incType, setIncType] = useState<PersonalIncomeSubType>('fijo_pyme');
  const [incSource, setIncSource] = useState('');
  const [incNote, setIncNote] = useState('');

  // Formularios rápidos: Gastos
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expCatId, setExpCatId] = useState('cat-alimentacion');
  const [expNote, setExpNote] = useState('');
  const [expPaidFrom, setExpPaidFrom] = useState<'personal' | 'pyme'>('personal');
  const [newCatName, setNewCatName] = useState('');
  const [newCatKind, setNewCatKind] = useState<'fixed' | 'variable'>('variable');
  const [newCatBucket, setNewCatBucket] = useState<BudgetDistributionBucket>('deseos');
  const [newCatPlanned, setNewCatPlanned] = useState('');

  // Formularios: Ahorro y Metas
  const [emergencyInput, setEmergencyInput] = useState('');
  const [emergencyNote, setEmergencyNote] = useState('');
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalMonths, setGoalMonths] = useState('12');
  const [goalContributionMap, setGoalContributionMap] = useState<Record<string, string>>({});

  // Formularios: Deudas
  const [newDebtName, setNewDebtName] = useState('');
  const [newDebtType, setNewDebtType] = useState<PersonalDebtType>('tarjeta');
  const [newDebtBalance, setNewDebtBalance] = useState('');
  const [newDebtPayment, setNewDebtPayment] = useState('');
  const [newDebtRate, setNewDebtRate] = useState('');
  const [debtPaymentMap, setDebtPaymentMap] = useState<Record<string, string>>({});

  // Persistir automáticamente en localStorage
  useEffect(() => {
    savePersonalBudgetState(state);
  }, [state]);

  const activeMonth = state.activeMonth || getCurrentPersonalMonth();
  const activePlan = useMemo(
    () => ensureMonthPlanExists(state, activeMonth),
    [state, activeMonth]
  );
  const evaluation = useMemo(
    () => evaluatePersonalBudgetMonth(state, activeMonth),
    [state, activeMonth]
  );

  // Mantener fecha de formularios coherente con el mes seleccionado
  useEffect(() => {
    if (!incDate.startsWith(activeMonth)) {
      setIncDate(`${activeMonth}-05`);
    }
    if (!expDate.startsWith(activeMonth)) {
      setExpDate(`${activeMonth}-10`);
    }
  }, [activeMonth, incDate, expDate]);

  useEffect(() => {
    if (!activePlan.categories.some((c) => c.id === expCatId) && activePlan.categories[0]) {
      setExpCatId(activePlan.categories[0].id);
    }
  }, [activePlan.categories, expCatId]);

  const notify = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => {
      setFeedbackMsg((cur) => (cur === msg ? null : cur));
    }, 5000);
  };

  const updateActivePlan = (updater: (plan: PersonalMonthPlan) => PersonalMonthPlan) => {
    setState((prev) => {
      const currentPlan = ensureMonthPlanExists(prev, activeMonth);
      const nextPlan = updater(currentPlan);
      return {
        ...prev,
        monthPlans: {
          ...prev.monthPlans,
          [activeMonth]: nextPlan,
        },
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const chartConfig: ChartConfiguration = useMemo(() => {
    const style =
      typeof window !== 'undefined' ? getComputedStyle(document.documentElement) : null;
    const plannedColor = style?.getPropertyValue('--chart-expense').trim() || '#cfc5ee';
    const realColor = style?.getPropertyValue('--chart-income').trim() || '#1f1b2e';
    const gridColor = style?.getPropertyValue('--chart-grid').trim() || 'rgba(31,27,46,0.08)';
    const tickColor = style?.getPropertyValue('--chart-tick').trim() || '#5a5470';

    return {
      type: 'bar',
      data: {
        labels: ['Ingresos', 'Gastos Fijos', 'Gastos Var.', 'Ahorro', 'Deudas'],
        datasets: [
          {
            label: 'Planificado',
            data: [
              evaluation.planningBaseIncome,
              evaluation.plannedFixedExpenses,
              evaluation.plannedVariableExpenses,
              evaluation.plannedSavingsTarget,
              evaluation.totalDebtMonthlyScheduled,
            ],
            backgroundColor: plannedColor,
            borderRadius: 10,
            barPercentage: 0.72,
          },
          {
            label: 'Real',
            data: [
              evaluation.actualTotalIncome,
              evaluation.actualFixedExpenses,
              evaluation.actualVariableExpenses,
              evaluation.actualSavingsMonth,
              evaluation.actualDebtPaymentsMonth,
            ],
            backgroundColor: realColor,
            borderRadius: 10,
            barPercentage: 0.72,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: tickColor,
              usePointStyle: true,
              boxWidth: 8,
              font: { size: 11, weight: 'bold' },
            },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${formatPersonalCLP(Number(ctx.raw) || 0)}`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: tickColor, font: { size: 11 } },
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: tickColor,
              font: { size: 11 },
              callback: (val) => formatPersonalCLP(Number(val) || 0),
            },
          },
        },
      },
    };
  }, [evaluation, isDark]);

  // Handlers de acciones
  const handleAddIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(incAmount) || 0);
    if (amount <= 0) return;
    const option = PERSONAL_INCOME_OPTIONS.find((o) => o.value === incType)!;
    const entryMonth = incDate.slice(0, 7) || activeMonth;

    setState((prev) => ({
      ...prev,
      isDemoData: false,
      incomes: [
        {
          id: `inc-${Date.now()}`,
          month: entryMonth,
          date: incDate || `${activeMonth}-05`,
          amount,
          group: option.group,
          type: incType,
          source: incSource.trim() || option.label,
          note: incNote.trim() || undefined,
        },
        ...prev.incomes,
      ],
      updatedAt: new Date().toISOString(),
    }));

    const isPyme = incType === 'fijo_pyme' || incType === 'retiro_pyme';
    const nextPymeTotal = evaluation.pymeWithdrawalsTotalMonth + (isPyme ? amount : 0);
    if (
      isPyme &&
      evaluation.pymeFixedSalaryTarget > 0 &&
      nextPymeTotal > evaluation.pymeFixedSalaryTarget
    ) {
      notify('Retiro fuera de tu monto fijo: afecta la caja de tu pyme.');
    } else {
      notify('Ingreso registrado correctamente.');
    }

    setIncAmount('');
    setIncSource('');
    setIncNote('');
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(expAmount) || 0);
    if (amount <= 0 || !expCatId) return;
    const entryMonth = expDate.slice(0, 7) || activeMonth;

    setState((prev) => ({
      ...prev,
      isDemoData: false,
      expenses: [
        {
          id: `exp-${Date.now()}`,
          month: entryMonth,
          date: expDate || `${activeMonth}-10`,
          categoryId: expCatId,
          amount,
          note: expNote.trim() || undefined,
          paidFromAccount: expPaidFrom,
        },
        ...prev.expenses,
      ],
      updatedAt: new Date().toISOString(),
    }));

    if (expPaidFrom === 'pyme') {
      notify('Ojo: marcaste este gasto personal como pagado desde la cuenta de la pyme.');
    } else {
      notify('Gasto registrado.');
    }

    setExpAmount('');
    setExpNote('');
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const newCat: PersonalExpenseCategory = {
      id: `cat-${Date.now()}`,
      name: newCatName.trim(),
      kind: newCatKind,
      bucket: newCatBucket,
      plannedAmount: Math.max(0, Math.round(Number(newCatPlanned) || 0)),
    };
    updateActivePlan((plan) => ({
      ...plan,
      categories: [...plan.categories, newCat],
    }));
    setNewCatName('');
    setNewCatPlanned('');
    notify(`Categoría "${newCat.name}" agregada.`);
  };

  const handleAddEmergencyDeposit = (amountRaw: number, customNote?: string) => {
    const amount = Math.round(amountRaw);
    if (amount <= 0) return;
    setState((prev) => ({
      ...prev,
      isDemoData: false,
      emergencyFundBalance: prev.emergencyFundBalance + amount,
      savingsMovements: [
        {
          id: `sav-${Date.now()}`,
          month: activeMonth,
          date: new Date().toISOString().slice(0, 10),
          target: 'emergency',
          amount,
          note: customNote || emergencyNote.trim() || 'Aporte al fondo de emergencia/estabilización',
        },
        ...prev.savingsMovements,
      ],
      updatedAt: new Date().toISOString(),
    }));
    setEmergencyInput('');
    setEmergencyNote('');
    notify(`Sumaste ${formatPersonalCLP(amount)} a tu fondo de emergencia.`);
  };

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Math.round(Number(goalTarget) || 0);
    if (!goalName.trim() || target <= 0) return;
    const goal: PersonalSavingsGoal = {
      id: `goal-${Date.now()}`,
      name: goalName.trim(),
      targetAmount: target,
      currentAmount: 0,
      targetMonths: Math.max(1, Math.round(Number(goalMonths) || 12)),
    };
    setState((prev) => ({
      ...prev,
      isDemoData: false,
      goals: [...prev.goals, goal],
      updatedAt: new Date().toISOString(),
    }));
    setGoalName('');
    setGoalTarget('');
    notify(`Meta "${goal.name}" creada.`);
  };

  const handleContributeGoal = (goalId: string) => {
    const amount = Math.round(Number(goalContributionMap[goalId]) || 0);
    if (amount <= 0) return;
    setState((prev) => ({
      ...prev,
      isDemoData: false,
      goals: prev.goals.map((g) =>
        g.id === goalId ? { ...g, currentAmount: g.currentAmount + amount } : g
      ),
      savingsMovements: [
        {
          id: `sav-${Date.now()}`,
          month: activeMonth,
          date: new Date().toISOString().slice(0, 10),
          target: 'goal',
          goalId,
          amount,
          note: 'Aporte a meta personal',
        },
        ...prev.savingsMovements,
      ],
      updatedAt: new Date().toISOString(),
    }));
    setGoalContributionMap((prev) => ({ ...prev, [goalId]: '' }));
    notify(`Aporte de ${formatPersonalCLP(amount)} registrado en tu meta.`);
  };

  const handleCreateDebt = (e: React.FormEvent) => {
    e.preventDefault();
    const balance = Math.max(0, Math.round(Number(newDebtBalance) || 0));
    const payment = Math.max(0, Math.round(Number(newDebtPayment) || 0));
    if (balance <= 0 && payment <= 0) return;
    const debt: PersonalDebtItem = {
      id: `debt-${Date.now()}`,
      name: newDebtName.trim() || DEBT_TYPE_LABELS[newDebtType],
      type: newDebtType,
      balance,
      monthlyPayment: payment,
      interestRatePercent: Math.max(0, Number(newDebtRate) || 0),
    };
    setState((prev) => ({
      ...prev,
      isDemoData: false,
      debts: [...prev.debts, debt],
      updatedAt: new Date().toISOString(),
    }));
    setNewDebtName('');
    setNewDebtBalance('');
    setNewDebtPayment('');
    setNewDebtRate('');
    notify(`Deuda "${debt.name}" agregada.`);
  };

  const handlePayDebt = (debtId: string, overrideAmount?: number, customNote?: string) => {
    const debt = state.debts.find((d) => d.id === debtId);
    if (!debt) return;
    const amount = Math.round(
      overrideAmount ?? (Number(debtPaymentMap[debtId]) || debt.monthlyPayment || 0)
    );
    if (amount <= 0) return;

    setState((prev) => ({
      ...prev,
      isDemoData: false,
      debts: prev.debts.map((d) =>
        d.id === debtId ? { ...d, balance: Math.max(0, d.balance - amount) } : d
      ),
      debtPayments: [
        {
          id: `dp-${Date.now()}`,
          month: activeMonth,
          date: new Date().toISOString().slice(0, 10),
          debtId,
          amount,
          note: customNote || `Pago a ${debt.name}`,
        },
        ...prev.debtPayments,
      ],
      updatedAt: new Date().toISOString(),
    }));
    setDebtPaymentMap((prev) => ({ ...prev, [debtId]: '' }));
    notify(`Pago de ${formatPersonalCLP(amount)} aplicado a ${debt.name}.`);
  };

  const handleCopyToNextMonth = () => {
    const { nextState, targetMonth } = copyMonthPlanToNext(state, activeMonth);
    setState(nextState);
    notify(`Plan copiado a ${formatPersonalMonthLabel(targetMonth)}.`);
  };

  if (showWizard) {
    return (
      <div className="py-2 sm:py-4">
        <PersonalBudgetWizard
          initialAnswers={state.wizardAnswers}
          targetMonth={activeMonth}
          onCancel={() => setShowWizard(false)}
          onComplete={(generatedState) => {
            setState({
              ...generatedState,
              incomes: state.incomes,
              expenses: state.expenses,
              savingsMovements: state.savingsMovements,
              debtPayments: state.debtPayments,
              goals:
                generatedState.goals.length > 0 ? generatedState.goals : state.goals,
              emergencyFundBalance:
                state.emergencyFundBalance > 0
                  ? state.emergencyFundBalance
                  : generatedState.emergencyFundBalance,
            });
            setShowWizard(false);
            setActiveTab('resumen');
            notify('Tu presupuesto personal quedó configurado según tus respuestas.');
          }}
        />
      </div>
    );
  }

  const monthIncomes = state.incomes.filter((i) => i.month === activeMonth);
  const fixedIncomes = monthIncomes.filter((i) => i.group === 'fixed');
  const variableIncomes = monthIncomes.filter((i) => i.group === 'variable');
  const monthExpenses = state.expenses.filter((e) => e.month === activeMonth);

  return (
    <div className="space-y-6">
      {/* Banner superior del producto */}
      <HeroBanner
        eyebrow={
          isAdmin
            ? 'Producto 02 · Acceso gratuito Administrador'
            : `Producto 02 · Finanzas del dueño o representante legal · ${priceLabel}`
        }
        headline="Presupuesto Personal para *Creadores* de Grandes Ideas"
        subtitle="Ordena tus finanzas personales en CLP, fija cuánto recibes al mes y protege la caja de tu pyme evitando retiros improvisados o cuentas mezcladas."
        rightSlot={
          <div className="growy-ambient-halo w-full max-w-[336px]">
            <div className="growy-dashboard-float relative z-10 overflow-hidden w-full p-4 sm:p-5 space-y-3">
              <CraftEthnicCornerAccent variant="ikatWeave" opacity={0.08} className="-top-2 -right-2" />
              <div className="relative z-10 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#1f1b2e] dark:text-[#fff7f3]">
                  <span className="inline-flex items-center gap-2">
                    <CraftStampBadge variant="fret-lilac" className="scale-75 -ml-1 shrink-0" />
                    <span>Mes activo</span>
                  </span>
                  <span className="font-mono tabular-nums text-[var(--accent-strong)]">
                    {formatPersonalMonthLabel(activeMonth)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setState((p) => ({ ...p, activeMonth: shiftPersonalMonth(activeMonth, -1) }))
                    }
                    aria-label="Mes anterior"
                    className="min-w-[38px] min-h-[38px] rounded-full bg-white dark:bg-[#272139] border border-[#1f1b2e]/12 flex items-center justify-center cursor-pointer hover:opacity-85"
                  >
                    <ChevronLeft className="w-4 h-4 text-[var(--text-primary)]" />
                  </button>
                  <input
                    type="month"
                    value={activeMonth}
                    onChange={(e) => {
                      if (e.target.value) {
                        setState((p) => ({ ...p, activeMonth: e.target.value }));
                      }
                    }}
                    aria-label="Seleccionar mes"
                    className="boho-input !min-h-[38px] !py-1 !px-3 text-xs font-mono font-bold text-center flex-1"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setState((p) => ({ ...p, activeMonth: shiftPersonalMonth(activeMonth, 1) }))
                    }
                    aria-label="Mes siguiente"
                    className="min-w-[38px] min-h-[38px] rounded-full bg-white dark:bg-[#272139] border border-[#1f1b2e]/12 flex items-center justify-center cursor-pointer hover:opacity-85"
                  >
                    <ChevronRight className="w-4 h-4 text-[var(--text-primary)]" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1 print:hidden">
                  <button
                    type="button"
                    onClick={() => setShowWizard(true)}
                    style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                    className="flex-1 min-h-[40px] px-3.5 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-92 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{state.wizardCompleted ? 'Asistente guiado' : 'Iniciar asistente'}</span>
                  </button>
                  {onGoToEquilibrio && (
                    <button
                      type="button"
                      onClick={onGoToEquilibrio}
                      className="min-h-[40px] px-3.5 rounded-full bg-white/90 text-[#1f1b2e] border border-[#1f1b2e]/15 text-xs font-bold cursor-pointer hover:bg-white whitespace-nowrap"
                    >
                      {equilibrioLabel}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        }
      />

      <CraftPatternDivider variant="ikatWeave" />

      {/* Barra de utilidades: Ejemplo, Desde cero, PDF, Imprimir y Aviso */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="growy-tab-track overflow-x-auto max-w-full">
          {(
            [
              { id: 'resumen', label: 'Resumen' },
              { id: 'ingresos', label: 'Ingresos' },
              { id: 'gastos', label: 'Gastos' },
              { id: 'ahorro_deudas', label: 'Ahorro y Deudas' },
              { id: 'cierre', label: 'Cierre de mes' },
              { id: 'configuracion', label: 'Configuración' },
            ] as Array<{ id: PersonalBudgetTab; label: string }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] shadow-xs'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface)]/70'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const sample = createSamplePersonalBudgetState(activeMonth);
              setState(sample);
              notify('Cargamos datos de ejemplo para que explores todas las funciones.');
            }}
            className="min-h-[38px] px-3.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-soft)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Datos de ejemplo</span>
          </button>

          {!confirmResetOpen ? (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="min-h-[38px] px-3.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--danger-text)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Empezar desde cero</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--danger-soft)] border border-[var(--accent-soft-border)] text-xs">
              <span className="font-semibold text-[var(--danger-text)]">¿Borrar todo?</span>
              <button
                type="button"
                onClick={() => {
                  setState(createEmptyPersonalBudgetState(activeMonth));
                  setConfirmResetOpen(false);
                  setShowWizard(true);
                }}
                className="px-2.5 py-1 rounded-full bg-[var(--danger-text)] text-white font-bold cursor-pointer"
              >
                Sí, reiniciar
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-2 py-1 text-[var(--text-primary)] font-semibold cursor-pointer"
              >
                No
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => exportPersonalBudgetToPDF(state, activeMonth)}
            className="min-h-[38px] px-3.5 rounded-full border border-[var(--sec-border)] bg-[var(--sec-soft)] text-xs font-bold text-[var(--sec-text)] hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] px-3.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-soft)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir</span>
          </button>
        </div>
      </div>

      {/* Mensaje de confirmación */}
      {feedbackMsg && (
        <SolidCard className="p-3.5 !bg-[var(--pos-soft)] !border-[var(--pos-border)] text-xs font-semibold text-[var(--pos-text)] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </SolidCard>
      )}

      {/* PESTAÑA 1: RESUMEN */}
      {activeTab === 'resumen' && (
        <div className="space-y-6">
          {/* Aviso de ejemplo */}
          {state.isDemoData && (
            <SolidCard className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <p className="text-[var(--text-primary)]">
                Estás viendo <strong>datos de ejemplo</strong> de un dueño de pyme en Chile. Puedes
                editarlos libremente, repetir el asistente o empezar desde cero.
              </p>
              <button
                type="button"
                onClick={() => setShowWizard(true)}
                className="min-h-[34px] px-4 rounded-full bg-[var(--accent-soft)] text-[var(--accent-strong)] font-bold cursor-pointer whitespace-nowrap"
              >
                Configurar con mis datos
              </button>
            </SolidCard>
          )}

          {/* 5 Tarjetas principales */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <SolidCard floatingGlow className="p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="font-semibold">Ingresos del mes</span>
                <TrendingUp className="w-4 h-4 text-[var(--pos-text)]" />
              </div>
              <p className="font-mono tabular-nums text-2xl font-bold text-[var(--text-primary)]">
                {formatPersonalCLP(evaluation.actualTotalIncome)}
              </p>
              <p className="font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
                Base plan: {formatPersonalCLP(evaluation.planningBaseIncome)}
              </p>
            </SolidCard>

            <SolidCard floatingGlow className="p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="font-semibold">Gastos reales</span>
                <Wallet className="w-4 h-4 text-[var(--accent-strong)]" />
              </div>
              <p className="font-mono tabular-nums text-2xl font-bold text-[var(--text-primary)]">
                {formatPersonalCLP(evaluation.actualTotalExpenses)}
              </p>
              <p className="font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
                Plan: {formatPersonalCLP(evaluation.plannedTotalExpenses)}
              </p>
            </SolidCard>

            <SolidCard floatingGlow className="p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="font-semibold">Ahorro del mes</span>
                <PiggyBank className="w-4 h-4 text-[var(--pos-text)]" />
              </div>
              <p className="font-mono tabular-nums text-2xl font-bold text-[var(--text-primary)]">
                {formatPersonalCLP(evaluation.actualSavingsMonth)}
              </p>
              <p className="font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
                Meta: {formatPersonalCLP(evaluation.plannedSavingsTarget)}
              </p>
            </SolidCard>

            <SolidCard floatingGlow className="p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="font-semibold">Deudas</span>
                <CreditCard className="w-4 h-4 text-[var(--sec-text)]" />
              </div>
              <p className="font-mono tabular-nums text-2xl font-bold text-[var(--text-primary)]">
                {formatPersonalCLP(evaluation.actualDebtPaymentsMonth)}
              </p>
              <p className="font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
                Saldo total: {formatPersonalCLP(evaluation.totalDebtBalance)}
              </p>
            </SolidCard>

            <SolidCard
              floatingGlow
              className={`p-4 space-y-1 ${
                evaluation.freeBalanceReal < 0
                  ? '!bg-[var(--danger-soft)] !border-[var(--accent-soft-border)]'
                  : '!bg-[var(--pos-soft)] !border-[var(--pos-border)]'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="font-bold text-[var(--text-primary)]">Saldo libre</span>
                <Banknote className="w-4 h-4 text-[var(--text-primary)]" />
              </div>
              <p className="font-mono tabular-nums text-2xl font-bold text-[var(--text-primary)]">
                {formatPersonalCLP(evaluation.freeBalanceReal)}
              </p>
              <p className="font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
                Disponible tras gastos y ahorro
              </p>
            </SolidCard>
          </div>

          {/* Alertas automáticas */}
          {evaluation.alerts.length > 0 && (
            <SolidCard radius="lg" floatingGlow className="p-5 sm:p-6 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)] flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-[var(--danger-text)]" />
                  <span>Alertas para proteger tu bolsillo y tu pyme</span>
                </h3>
                <span className="font-mono tabular-nums text-xs font-bold text-[var(--text-secondary)]">
                  {evaluation.alerts.length} activas
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {evaluation.alerts.map((alert) => {
                  const isDanger = alert.severity === 'danger';
                  return (
                    <div
                      key={alert.id}
                      className={`p-4 rounded-[20px] border flex items-start gap-3 ${
                        isDanger
                          ? 'bg-[var(--danger-soft)] border-[var(--accent-soft-border)] text-[var(--danger-text)]'
                          : 'bg-[var(--warn-soft)] border-[var(--warn-border)] text-[var(--warn-text)]'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="space-y-0.5 text-xs leading-relaxed">
                        <p className="font-bold">{alert.title}</p>
                        <p className="text-[var(--text-primary)]">{alert.message}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </SolidCard>
          )}

          {/* Gráfico Planificado vs Real + Semáforo por categoría */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <SolidCard
              radius="lg"
              floatingGlow
              className="relative overflow-hidden lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4"
            >
              <CraftEthnicCornerAccent variant="ikatWeave" opacity={0.05} />
              <div className="space-y-1">
                <SectionTitle
                  eyebrow="Comparación del mes"
                  title="Planificado vs *Real*"
                  size="sm"
                />
                <p className="text-xs text-[var(--text-secondary)]">
                  Revisa rápido si tus gastos y retiros reales siguen dentro de tu plan.
                </p>
              </div>
              <ChartCanvas
                config={chartConfig}
                heightClass="h-64 sm:h-72"
                ariaLabel="Gráfico de barras Planificado vs Real del presupuesto personal"
              />
            </SolidCard>

            <SolidCard radius="lg" floatingGlow className="lg:col-span-7 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SectionTitle
                  eyebrow="Control por categoría"
                  title="Semáforo de *gastos*"
                  size="sm"
                />
                <button
                  type="button"
                  onClick={() => setActiveTab('gastos')}
                  className="text-xs font-bold text-[var(--accent-strong)] hover:underline cursor-pointer print:hidden"
                >
                  Editar montos o agregar gasto
                </button>
              </div>

              <div className="space-y-3">
                {evaluation.categories.map((item) => {
                  const pct =
                    item.planned > 0
                      ? Math.min(100, Math.round((item.actual / item.planned) * 100))
                      : item.actual > 0
                        ? 100
                        : 0;
                  const statusToneClass =
                    item.status === 'red'
                      ? 'text-[var(--danger-text)] bg-[var(--danger-soft)] border-[var(--accent-soft-border)]'
                      : item.status === 'amber'
                        ? 'text-[var(--warn-text)] bg-[var(--warn-soft)] border-[var(--warn-border)]'
                        : 'text-[var(--pos-text)] bg-[var(--pos-soft)] border-[var(--pos-border)]';
                  const barColor =
                    item.status === 'red'
                      ? 'var(--danger-text)'
                      : item.status === 'amber'
                        ? 'var(--warn-bar)'
                        : 'var(--pos-dot)';

                  return (
                    <div
                      key={item.category.id}
                      className="p-3.5 rounded-[18px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-sm text-[var(--text-primary)] truncate">
                            {item.category.name}
                          </span>
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            · {item.category.kind === 'fixed' ? 'Fijo' : 'Variable'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono tabular-nums text-xs text-[var(--text-primary)] font-bold">
                            {formatPersonalCLP(item.actual)} / {formatPersonalCLP(item.planned)}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap ${statusToneClass}`}
                          >
                            {item.statusLabel}
                          </span>
                        </div>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[var(--bg-track)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: barColor }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </SolidCard>
          </div>

          {/* Diagnóstico financiero del perfil */}
          <GlassCard radius="lg" floatingGlow className="relative overflow-hidden p-5 sm:p-6 space-y-4">
            <CraftEthnicCornerAccent variant="ikatWeave" opacity={0.06} className="-top-2 -right-2" />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                Diagnóstico financiero de tu perfil
              </h3>
              <button
                type="button"
                onClick={() => setShowWizard(true)}
                className="text-xs font-bold text-[var(--sec-text)] hover:underline cursor-pointer print:hidden"
              >
                Actualizar diagnóstico
              </button>
            </div>
            <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <p className="text-xs font-bold text-[var(--pos-text)] uppercase tracking-wide">
                  3 Fortalezas
                </p>
                <ul className="space-y-1.5 text-xs text-[var(--text-primary)]">
                  {state.diagnosis.strengths.map((s, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[var(--pos-text)] shrink-0 mt-0.5" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-bold text-[var(--warn-text)] uppercase tracking-wide">
                  3 Puntos de atención
                </p>
                <ul className="space-y-1.5 text-xs text-[var(--text-primary)]">
                  {state.diagnosis.alerts.map((a, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-[var(--warn-text)] shrink-0 mt-0.5" />
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </GlassCard>
        </div>
      )}

      {/* PESTAÑA 2: INGRESOS */}
      {activeTab === 'ingresos' && (
        <div className="space-y-6">
          {/* Regla de monto fijo desde la pyme */}
          <SolidCard radius="lg" floatingGlow className="relative overflow-hidden p-5 sm:p-6 space-y-4">
            <CraftEthnicCornerAccent variant="ikatWeave" opacity={0.05} className="-top-2 -right-2" />
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                  Regla de oro: tu monto fijo mensual desde la pyme
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Define cuánto puedes sacar al mes desde tu empresa sin dañar su caja. Si un retiro supera este monto, te avisaremos de inmediato.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <label className="text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                  Monto fijo (CLP):
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={activePlan.pymeFixedSalaryTarget || ''}
                  onChange={(e) => {
                    const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                    updateActivePlan((plan) => ({
                      ...plan,
                      pymeFixedSalaryTarget: val,
                    }));
                  }}
                  placeholder="Ej: 1100000"
                  className="boho-input !min-h-[40px] w-40 font-mono tabular-nums text-sm"
                />
              </div>
            </div>

            {evaluation.pymeWithdrawalExcess > 0 && (
              <div className="p-4 rounded-[20px] bg-[var(--danger-soft)] border border-[var(--accent-soft-border)] text-[var(--danger-text)] flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-extrabold text-sm">
                    Retiro fuera de tu monto fijo: afecta la caja de tu pyme
                  </p>
                  <p className="text-[var(--text-primary)]">
                    En {formatPersonalMonthLabel(activeMonth)} ya retiraste{' '}
                    <strong className="font-mono tabular-nums">
                      {formatPersonalCLP(evaluation.pymeWithdrawalsTotalMonth)}
                    </strong>{' '}
                    desde tu empresa, superando en{' '}
                    <strong className="font-mono tabular-nums">
                      {formatPersonalCLP(evaluation.pymeWithdrawalExcess)}
                    </strong>{' '}
                    tu monto fijo definido ({formatPersonalCLP(evaluation.pymeFixedSalaryTarget)}).
                  </p>
                </div>
              </div>
            )}
          </SolidCard>

          {/* Formulario nuevo ingreso */}
          <SolidCard radius="lg" floatingGlow className="p-5 sm:p-6 space-y-4">
            <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
              Registrar ingreso personal
            </h3>
            <form onSubmit={handleAddIncome} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Monto (CLP)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={incAmount}
                  onChange={(e) => setIncAmount(e.target.value)}
                  placeholder="Ej: 900000"
                  className="boho-input w-full font-mono tabular-nums text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  required
                  value={incDate}
                  onChange={(e) => setIncDate(e.target.value)}
                  className="boho-input w-full text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Tipo de ingreso
                </label>
                <select
                  value={incType}
                  onChange={(e) => setIncType(e.target.value as PersonalIncomeSubType)}
                  className="boho-input w-full text-sm"
                >
                  <optgroup label="Ingresos Fijos">
                    {PERSONAL_INCOME_OPTIONS.filter((o) => o.group === 'fixed').map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Ingresos Variables">
                    {PERSONAL_INCOME_OPTIONS.filter((o) => o.group === 'variable').map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Fuente
                </label>
                <input
                  type="text"
                  value={incSource}
                  onChange={(e) => setIncSource(e.target.value)}
                  placeholder="Ej: Mi Pyme SpA"
                  className="boho-input w-full text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Nota breve
                </label>
                <input
                  type="text"
                  value={incNote}
                  onChange={(e) => setIncNote(e.target.value)}
                  placeholder="Opcional"
                  className="boho-input w-full text-sm"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
                <button
                  type="submit"
                  style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                  className="min-h-[44px] px-6 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer hover:opacity-92"
                >
                  <Plus className="w-4 h-4" />
                  <span>Guardar ingreso</span>
                </button>
              </div>
            </form>
          </SolidCard>

          {/* Listados separados: Fijos vs Variables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <SolidCard radius="lg" floatingGlow className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                    Ingresos Fijos
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Sueldo por contrato, monto fijo desde la pyme, arriendos, pensiones
                  </p>
                </div>
                <span className="font-mono tabular-nums text-base font-bold text-[var(--pos-text)]">
                  {formatPersonalCLP(evaluation.actualFixedIncome)}
                </span>
              </div>

              {fixedIncomes.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
                  No hay ingresos fijos registrados en {formatPersonalMonthLabel(activeMonth)}.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {fixedIncomes.map((inc) => {
                    const optLabel =
                      PERSONAL_INCOME_OPTIONS.find((o) => o.value === inc.type)?.label || inc.type;
                    const singleExcess =
                      inc.type === 'fijo_pyme' &&
                      evaluation.pymeFixedSalaryTarget > 0 &&
                      inc.amount > evaluation.pymeFixedSalaryTarget;
                    return (
                      <div
                        key={inc.id}
                        className="p-3.5 rounded-[18px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-bold text-[var(--text-primary)] truncate">
                            {inc.source} · {optLabel}
                          </p>
                          <p className="text-[var(--text-secondary)]">
                            {inc.date}
                            {inc.note ? ` · ${inc.note}` : ''}
                          </p>
                          {singleExcess && (
                            <p className="text-[var(--danger-text)] font-bold">
                              Retiro fuera de tu monto fijo: afecta la caja de tu pyme
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums font-bold text-sm text-[var(--text-primary)]">
                            {formatPersonalCLP(inc.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setState((p) => ({
                                ...p,
                                incomes: p.incomes.filter((i) => i.id !== inc.id),
                              }))
                            }
                            aria-label="Eliminar ingreso"
                            className="min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center text-[var(--danger-text)] hover:bg-[var(--danger-soft)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SolidCard>

            <SolidCard radius="lg" floatingGlow className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                    Ingresos Variables
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Utilidades o retiros de la pyme, honorarios, bonos, esporádicas, ingreso pasivo
                  </p>
                </div>
                <span className="font-mono tabular-nums text-base font-bold text-[var(--sec-text)]">
                  {formatPersonalCLP(evaluation.actualVariableIncome)}
                </span>
              </div>

              {variableIncomes.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
                  No hay ingresos variables registrados en {formatPersonalMonthLabel(activeMonth)}.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {variableIncomes.map((inc) => {
                    const optLabel =
                      PERSONAL_INCOME_OPTIONS.find((o) => o.value === inc.type)?.label || inc.type;
                    const pymeOverflow =
                      inc.type === 'retiro_pyme' &&
                      evaluation.pymeFixedSalaryTarget > 0 &&
                      evaluation.pymeWithdrawalsTotalMonth > evaluation.pymeFixedSalaryTarget;
                    return (
                      <div
                        key={inc.id}
                        className="p-3.5 rounded-[18px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-bold text-[var(--text-primary)] truncate">
                            {inc.source} · {optLabel}
                          </p>
                          <p className="text-[var(--text-secondary)]">
                            {inc.date}
                            {inc.note ? ` · ${inc.note}` : ''}
                          </p>
                          {pymeOverflow && (
                            <p className="text-[var(--danger-text)] font-bold">
                              Retiro fuera de tu monto fijo: afecta la caja de tu pyme
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums font-bold text-sm text-[var(--text-primary)]">
                            {formatPersonalCLP(inc.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setState((p) => ({
                                ...p,
                                incomes: p.incomes.filter((i) => i.id !== inc.id),
                              }))
                            }
                            aria-label="Eliminar ingreso"
                            className="min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center text-[var(--danger-text)] hover:bg-[var(--danger-soft)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SolidCard>
          </div>
        </div>
      )}

      {/* PESTAÑA 3: GASTOS */}
      {activeTab === 'gastos' && (
        <div className="space-y-6">
          {/* Registrar gasto real */}
          <SolidCard radius="lg" floatingGlow className="p-5 sm:p-6 space-y-4">
            <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
              Registrar gasto del mes
            </h3>
            <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Monto (CLP)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="Ej: 45000"
                  className="boho-input w-full font-mono tabular-nums text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  required
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="boho-input w-full text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Categoría
                </label>
                <select
                  value={expCatId}
                  onChange={(e) => setExpCatId(e.target.value)}
                  className="boho-input w-full text-sm"
                >
                  {activePlan.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.kind === 'fixed' ? 'Fijo' : 'Variable'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Cuenta utilizada
                </label>
                <select
                  value={expPaidFrom}
                  onChange={(e) => setExpPaidFrom(e.target.value as 'personal' | 'pyme')}
                  className="boho-input w-full text-sm"
                >
                  <option value="personal">Cuenta personal</option>
                  <option value="pyme">Cuenta de la pyme (alerta)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Detalle o nota
                </label>
                <input
                  type="text"
                  value={expNote}
                  onChange={(e) => setExpNote(e.target.value)}
                  placeholder="Ej: Supermercado"
                  className="boho-input w-full text-sm"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center justify-between gap-3">
                {expPaidFrom === 'pyme' ? (
                  <p className="text-xs font-bold text-[var(--danger-text)] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Recuerda no usar la tarjeta de tu pyme para gastos personales.</span>
                  </p>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                  className="min-h-[44px] px-6 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer hover:opacity-92"
                >
                  <Plus className="w-4 h-4" />
                  <span>Guardar gasto</span>
                </button>
              </div>
            </form>
          </SolidCard>

          {/* Categorías Fijas y Variables (Planificado editable + Real) */}
          {(['fixed', 'variable'] as const).map((kind) => {
            const list = evaluation.categories.filter((c) => c.category.kind === kind);
            return (
              <SolidCard key={kind} radius="lg" floatingGlow className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                      {kind === 'fixed' ? 'Gastos Fijos' : 'Gastos Variables'}
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Edita el monto planificado en cada categoría o revisa cuánto llevas gastado.
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-bold text-[var(--text-primary)]">
                    Real:{' '}
                    {formatPersonalCLP(
                      kind === 'fixed'
                        ? evaluation.actualFixedExpenses
                        : evaluation.actualVariableExpenses
                    )}{' '}
                    / Plan:{' '}
                    {formatPersonalCLP(
                      kind === 'fixed'
                        ? evaluation.plannedFixedExpenses
                        : evaluation.plannedVariableExpenses
                    )}
                  </span>
                </div>

                <div className="space-y-3">
                  {list.map((item) => {
                    const pct =
                      item.planned > 0
                        ? Math.min(100, Math.round((item.actual / item.planned) * 100))
                        : item.actual > 0
                          ? 100
                          : 0;
                    return (
                      <div
                        key={item.category.id}
                        className="p-4 rounded-[20px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] space-y-2.5"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                          <div className="md:col-span-5 min-w-0">
                            <p className="font-bold text-sm text-[var(--text-primary)] truncate">
                              {item.category.name}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              Bloque:{' '}
                              {item.category.bucket === 'necesidades'
                                ? 'Necesidades'
                                : item.category.bucket === 'deseos'
                                  ? 'Deseos'
                                  : 'Ahorro y Deudas'}
                            </p>
                          </div>

                          <div className="md:col-span-3">
                            <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-0.5">
                              Planificado (CLP)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={5000}
                              value={item.category.plannedAmount}
                              onChange={(e) => {
                                const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                                updateActivePlan((plan) => ({
                                  ...plan,
                                  categories: plan.categories.map((c) =>
                                    c.id === item.category.id ? { ...c, plannedAmount: val } : c
                                  ),
                                }));
                              }}
                              className="boho-input !min-h-[38px] !py-1 w-full font-mono tabular-nums text-xs"
                            />
                          </div>

                          <div className="md:col-span-2 text-left md:text-right">
                            <span className="block text-[10px] font-semibold text-[var(--text-secondary)]">
                              Real
                            </span>
                            <span className="font-mono tabular-nums text-sm font-bold text-[var(--text-primary)]">
                              {formatPersonalCLP(item.actual)}
                            </span>
                          </div>

                          <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2">
                            <span
                              className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                                item.status === 'red'
                                  ? 'text-[var(--danger-text)] bg-[var(--danger-soft)] border-[var(--accent-soft-border)]'
                                  : item.status === 'amber'
                                    ? 'text-[var(--warn-text)] bg-[var(--warn-soft)] border-[var(--warn-border)]'
                                    : 'text-[var(--pos-text)] bg-[var(--pos-soft)] border-[var(--pos-border)]'
                              }`}
                            >
                              {item.statusLabel}
                            </span>
                          </div>
                        </div>

                        <div className="w-full h-2 rounded-full bg-[var(--bg-track)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              backgroundColor:
                                item.status === 'red'
                                  ? 'var(--danger-text)'
                                  : item.status === 'amber'
                                    ? 'var(--warn-bar)'
                                    : 'var(--pos-dot)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SolidCard>
            );
          })}

          {/* Agregar nueva categoría + Movimientos del mes */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <SolidCard radius="lg" floatingGlow className="lg:col-span-5 p-5 sm:p-6 space-y-4">
              <h4 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                Agregar categoría personalizada
              </h4>
              <form onSubmit={handleAddCategory} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                    Nombre
                  </label>
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Ej: Gimnasio, Mascotas, Seguros"
                    className="boho-input w-full text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Tipo
                    </label>
                    <select
                      value={newCatKind}
                      onChange={(e) => setNewCatKind(e.target.value as 'fixed' | 'variable')}
                      className="boho-input w-full text-sm"
                    >
                      <option value="fixed">Gasto Fijo</option>
                      <option value="variable">Gasto Variable</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Bloque
                    </label>
                    <select
                      value={newCatBucket}
                      onChange={(e) =>
                        setNewCatBucket(e.target.value as BudgetDistributionBucket)
                      }
                      className="boho-input w-full text-sm"
                    >
                      <option value="necesidades">Necesidades</option>
                      <option value="deseos">Deseos</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                    Monto planificado (CLP)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={newCatPlanned}
                    onChange={(e) => setNewCatPlanned(e.target.value)}
                    placeholder="50000"
                    className="boho-input w-full font-mono tabular-nums text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-full bg-[var(--sec-soft)] border border-[var(--sec-border)] text-xs font-bold text-[var(--sec-text)] inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                >
                  <Plus className="w-4 h-4" />
                  <span>Crear categoría</span>
                </button>
              </form>
            </SolidCard>

            <SolidCard radius="lg" floatingGlow className="lg:col-span-7 p-5 sm:p-6 space-y-4">
              <h4 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                Movimientos de gastos ({formatPersonalMonthLabel(activeMonth)})
              </h4>
              {monthExpenses.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
                  Aún no registras gastos este mes.
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {monthExpenses.map((exp) => {
                    const cat = activePlan.categories.find((c) => c.id === exp.categoryId);
                    return (
                      <div
                        key={exp.id}
                        className="p-3 rounded-[16px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[var(--text-primary)] truncate">
                            {cat?.name || 'Otro gasto'}
                            {exp.note ? ` · ${exp.note}` : ''}
                          </p>
                          <p className="text-[var(--text-secondary)]">
                            {exp.date} ·{' '}
                            {exp.paidFromAccount === 'pyme' ? (
                              <span className="font-bold text-[var(--danger-text)]">
                                Pagado desde cuenta pyme
                              </span>
                            ) : (
                              'Cuenta personal'
                            )}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums font-bold text-sm text-[var(--text-primary)]">
                            {formatPersonalCLP(exp.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setState((p) => ({
                                ...p,
                                expenses: p.expenses.filter((item) => item.id !== exp.id),
                              }))
                            }
                            aria-label="Eliminar gasto"
                            className="min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center text-[var(--danger-text)] hover:bg-[var(--danger-soft)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SolidCard>
          </div>
        </div>
      )}

      {/* PESTAÑA 4: AHORRO Y DEUDAS */}
      {activeTab === 'ahorro_deudas' && (
        <div className="space-y-6">
          {/* Fondo de emergencia / estabilización */}
          <SolidCard radius="lg" floatingGlow className="relative overflow-hidden p-5 sm:p-6 space-y-4">
            <CraftEthnicCornerAccent variant="ikatWeave" opacity={0.05} className="-top-2 -right-2" />
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wide text-[var(--pos-text)]">
                  Tu escudo anti-retiros de la pyme
                </span>
                <h3 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
                  Fondo de emergencia y estabilización
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Cubre{' '}
                  <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                    {evaluation.emergencyCoverageMonths} meses
                  </strong>{' '}
                  de tus gastos. Meta sugerida ({evaluation.recommendedStabilizationMonths} meses de
                  gastos fijos):{' '}
                  <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                    {formatPersonalCLP(evaluation.recommendedStabilizationAmount)}
                  </strong>
                  .
                </p>
              </div>
              <div className="text-left md:text-right shrink-0">
                <p className="text-xs text-[var(--text-secondary)]">Saldo actual acumulado</p>
                <p className="font-mono tabular-nums text-3xl font-extrabold text-[var(--pos-text)]">
                  {formatPersonalCLP(state.emergencyFundBalance)}
                </p>
              </div>
            </div>

            <div className="w-full h-3 rounded-full bg-[var(--bg-track)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      (state.emergencyFundBalance /
                        Math.max(1, evaluation.recommendedStabilizationAmount)) *
                        100
                    )
                  )}%`,
                  backgroundColor: 'var(--pos-dot)',
                }}
              />
            </div>

            <div className="flex flex-wrap items-end gap-3 pt-1">
              <div className="w-44">
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Aportar monto (CLP)
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={emergencyInput}
                  onChange={(e) => setEmergencyInput(e.target.value)}
                  placeholder="Ej: 100000"
                  className="boho-input w-full font-mono tabular-nums text-sm"
                />
              </div>
              <div className="flex-1 min-w-[180px]">
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Nota (opcional)
                </label>
                <input
                  type="text"
                  value={emergencyNote}
                  onChange={(e) => setEmergencyNote(e.target.value)}
                  placeholder="Ej: Transferencia automática"
                  className="boho-input w-full text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => handleAddEmergencyDeposit(Number(emergencyInput) || 0)}
                style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                className="min-h-[44px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-92"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar aporte</span>
              </button>
            </div>
          </SolidCard>

          {/* Metas personales + Deudas */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Metas */}
            <SolidCard radius="lg" floatingGlow className="lg:col-span-6 p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <h4 className="font-display text-lg font-extrabold text-[var(--text-primary)] flex items-center gap-2">
                    <Target className="w-4 h-4 text-[var(--accent-strong)]" />
                    <span>Tus metas personales</span>
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Casa, jubilación, viaje, estudios o capital propio.
                  </p>
                </div>
              </div>

              {state.goals.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] py-3">
                  Aún no agregas metas. Crea una abajo para ver su barra de progreso.
                </p>
              ) : (
                <div className="space-y-3.5">
                  {state.goals.map((g) => {
                    const pct = Math.min(
                      100,
                      Math.round((g.currentAmount / Math.max(1, g.targetAmount)) * 100)
                    );
                    return (
                      <div
                        key={g.id}
                        className="p-4 rounded-[20px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-sm text-[var(--text-primary)]">{g.name}</p>
                            <p className="font-mono tabular-nums text-xs text-[var(--text-secondary)]">
                              {formatPersonalCLP(g.currentAmount)} de{' '}
                              {formatPersonalCLP(g.targetAmount)} ({pct}%) · Plazo {g.targetMonths}{' '}
                              meses
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setState((p) => ({
                                ...p,
                                goals: p.goals.filter((item) => item.id !== g.id),
                              }))
                            }
                            aria-label={`Eliminar meta ${g.name}`}
                            className="min-w-[32px] min-h-[32px] rounded-full flex items-center justify-center text-[var(--danger-text)] hover:bg-[var(--danger-soft)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="w-full h-2.5 rounded-full bg-[var(--bg-track)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, backgroundColor: 'var(--accent-strong)' }}
                          />
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="number"
                            min={0}
                            step={10000}
                            value={goalContributionMap[g.id] || ''}
                            onChange={(e) =>
                              setGoalContributionMap((prev) => ({
                                ...prev,
                                [g.id]: e.target.value,
                              }))
                            }
                            placeholder="Aporte CLP"
                            className="boho-input !min-h-[36px] !py-1 flex-1 font-mono tabular-nums text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleContributeGoal(g.id)}
                            className="min-h-[36px] px-4 rounded-full bg-[var(--pos-soft)] border border-[var(--pos-border)] text-xs font-bold text-[var(--pos-text)] cursor-pointer hover:opacity-90 whitespace-nowrap"
                          >
                            Aportar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Crear nueva meta */}
              <form
                onSubmit={handleCreateGoal}
                className="pt-4 border-t border-[var(--border-hairline)] space-y-3"
              >
                <p className="text-xs font-bold text-[var(--text-primary)]">Agregar nueva meta</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={goalName}
                    onChange={(e) => setGoalName(e.target.value)}
                    placeholder="Nombre de la meta"
                    className="boho-input sm:col-span-3 text-sm"
                  />
                  <input
                    type="number"
                    min={10000}
                    step={50000}
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(e.target.value)}
                    placeholder="Monto meta CLP"
                    className="boho-input sm:col-span-2 font-mono tabular-nums text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    max={360}
                    value={goalMonths}
                    onChange={(e) => setGoalMonths(e.target.value)}
                    placeholder="Meses"
                    className="boho-input font-mono tabular-nums text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] px-5 rounded-full bg-[var(--sec-soft)] border border-[var(--sec-border)] text-xs font-bold text-[var(--sec-text)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Guardar meta</span>
                </button>
              </form>
            </SolidCard>

            {/* Deudas + Aval pyme */}
            <SolidCard radius="lg" floatingGlow className="lg:col-span-6 p-5 sm:p-6 space-y-5">
              <div className="space-y-1">
                <h4 className="font-display text-lg font-extrabold text-[var(--text-primary)] flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[var(--danger-text)]" />
                  <span>Deudas ordenadas por prioridad</span>
                </h4>
                <p className="text-xs text-[var(--text-secondary)]">
                  Siempre conviene pagar primero la deuda con mayor tasa de interés para ahorrar plata cada mes.
                </p>
              </div>

              {evaluation.highestRateDebt && (
                <div className="p-4 rounded-[20px] bg-[var(--warn-soft)] border border-[var(--warn-border)] text-xs text-[var(--warn-text)] space-y-1">
                  <p className="font-extrabold">
                    Sugerencia: paga primero &ldquo;{evaluation.highestRateDebt.name}&rdquo;
                  </p>
                  <p className="text-[var(--text-primary)]">
                    Tiene la tasa más alta (
                    <strong className="font-mono tabular-nums">
                      {evaluation.highestRateDebt.interestRatePercent}% anual
                    </strong>
                    ). Cualquier ingreso extra o abono adicional destínalo aquí primero.
                  </p>
                </div>
              )}

              {evaluation.sortedDebtsByPriority.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] py-2">
                  No tienes deudas personales activas registradas.
                </p>
              ) : (
                <div className="space-y-3">
                  {evaluation.sortedDebtsByPriority.map((d, idx) => (
                    <div
                      key={d.id}
                      className={`p-4 rounded-[20px] border space-y-2.5 ${
                        idx === 0
                          ? 'bg-[var(--accent-soft)]/50 border-[var(--accent-soft-border)]'
                          : 'bg-[var(--bg-soft-alt)] border-[var(--border-hairline)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-[var(--text-primary)]">
                              {d.name}
                            </span>
                            {idx === 0 && (
                              <span className="text-[11px] font-extrabold text-[var(--danger-text)]">
                                · Prioridad #1
                              </span>
                            )}
                          </div>
                          <p className="font-mono tabular-nums text-xs text-[var(--text-secondary)]">
                            {DEBT_TYPE_LABELS[d.type]} · Saldo {formatPersonalCLP(d.balance)} · Cuota{' '}
                            {formatPersonalCLP(d.monthlyPayment)} · Tasa {d.interestRatePercent}%
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setState((p) => ({
                              ...p,
                              debts: p.debts.filter((item) => item.id !== d.id),
                            }))
                          }
                          aria-label={`Eliminar deuda ${d.name}`}
                          className="min-w-[32px] min-h-[32px] rounded-full flex items-center justify-center text-[var(--danger-text)] hover:bg-[var(--danger-soft)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          step={5000}
                          value={debtPaymentMap[d.id] || ''}
                          onChange={(e) =>
                            setDebtPaymentMap((prev) => ({ ...prev, [d.id]: e.target.value }))
                          }
                          placeholder={`Cuota (${formatPersonalCLP(d.monthlyPayment)})`}
                          className="boho-input !min-h-[36px] !py-1 flex-1 font-mono tabular-nums text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handlePayDebt(d.id)}
                          className="min-h-[36px] px-4 rounded-full bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] text-xs font-bold cursor-pointer hover:opacity-92 whitespace-nowrap"
                        >
                          Registrar pago
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Aval / Codeudor de pyme */}
              <div className="p-4 rounded-[20px] bg-[var(--bg-soft)] border border-[var(--border-hairline)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    ¿Eres aval o codeudor de deudas de tu pyme?
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setState((p) => ({
                        ...p,
                        wizardAnswers: {
                          ...p.wizardAnswers,
                          isPymeGuarantor: !p.wizardAnswers.isPymeGuarantor,
                        },
                      }))
                    }
                    className={`min-h-[32px] px-3.5 rounded-full text-xs font-bold cursor-pointer ${
                      state.wizardAnswers.isPymeGuarantor
                        ? 'bg-[var(--danger-soft)] text-[var(--danger-text)] border border-[var(--accent-soft-border)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                    }`}
                  >
                    {state.wizardAnswers.isPymeGuarantor ? 'Sí · Riesgo activo' : 'No'}
                  </button>
                </div>
                {state.wizardAnswers.isPymeGuarantor && (
                  <div className="flex items-center gap-3">
                    <label className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
                      Monto avalado (CLP):
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={state.wizardAnswers.pymeGuarantorAmount || ''}
                      onChange={(e) =>
                        setState((p) => ({
                          ...p,
                          wizardAnswers: {
                            ...p.wizardAnswers,
                            pymeGuarantorAmount: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="boho-input !min-h-[36px] !py-1 flex-1 font-mono tabular-nums text-xs"
                    />
                  </div>
                )}
              </div>

              {/* Agregar nueva deuda */}
              <form
                onSubmit={handleCreateDebt}
                className="pt-4 border-t border-[var(--border-hairline)] space-y-3"
              >
                <p className="text-xs font-bold text-[var(--text-primary)]">Agregar nueva deuda</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={newDebtType}
                    onChange={(e) => setNewDebtType(e.target.value as PersonalDebtType)}
                    className="boho-input text-sm"
                  >
                    {Object.entries(DEBT_TYPE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newDebtName}
                    onChange={(e) => setNewDebtName(e.target.value)}
                    placeholder="Nombre (ej: Tarjeta)"
                    className="boho-input text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    value={newDebtBalance}
                    onChange={(e) => setNewDebtBalance(e.target.value)}
                    placeholder="Saldo CLP"
                    className="boho-input font-mono tabular-nums text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    value={newDebtPayment}
                    onChange={(e) => setNewDebtPayment(e.target.value)}
                    placeholder="Cuota mensual CLP"
                    className="boho-input font-mono tabular-nums text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={newDebtRate}
                    onChange={(e) => setNewDebtRate(e.target.value)}
                    placeholder="Tasa anual (%)"
                    className="boho-input sm:col-span-2 font-mono tabular-nums text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] px-5 rounded-full bg-[var(--sec-soft)] border border-[var(--sec-border)] text-xs font-bold text-[var(--sec-text)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Guardar deuda</span>
                </button>
              </form>
            </SolidCard>
          </div>
        </div>
      )}

      {/* PESTAÑA 5: CIERRE DE MES */}
      {activeTab === 'cierre' && (
        <div className="space-y-6">
          <SolidCard radius="lg" floatingGlow className="relative overflow-hidden p-5 sm:p-6 space-y-5">
            <CraftEthnicCornerAccent variant="ikatWeave" opacity={0.05} className="-top-2 -right-2" />
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wide text-[var(--sec-text)]">
                  Guía de 15 minutos
                </span>
                <h3 className="font-display text-2xl font-extrabold text-[var(--text-primary)]">
                  Cierre de mes · {formatPersonalMonthLabel(activeMonth)}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Revisa qué pasó frente a tu plan, corrige desvíos y deja listo el próximo mes con un clic.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyToNextMonth}
                style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                className="min-h-[46px] px-6 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-92 whitespace-nowrap shrink-0"
              >
                <Copy className="w-4 h-4" />
                <span>Copiar plan al mes siguiente</span>
              </button>
            </div>

            {/* Checklist rápido de 15 minutos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(
                [
                  { key: 'separatedAccounts', label: 'No mezclé la cuenta de la pyme' },
                  { key: 'respectedPymeSalary', label: 'Respeté mi monto fijo mensual' },
                  { key: 'savedMonthlyTarget', label: 'Aparté mi ahorro del mes' },
                  { key: 'reviewedDeviations', label: 'Revisé mis 3 mayores desvíos' },
                ] as const
              ).map((chk) => {
                const checked = Boolean(activePlan.closeChecklist?.[chk.key]);
                return (
                  <button
                    key={chk.key}
                    type="button"
                    onClick={() =>
                      updateActivePlan((plan) => ({
                        ...plan,
                        closeChecklist: {
                          ...(plan.closeChecklist ?? {}),
                          [chk.key]: !checked,
                        },
                      }))
                    }
                    className={`min-h-[54px] p-3.5 rounded-[18px] border text-left text-xs font-semibold flex items-center gap-2.5 cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[var(--pos-soft)] border-[var(--pos-border)] text-[var(--pos-text)]'
                        : 'bg-[var(--bg-soft-alt)] border-[var(--border-hairline)] text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                        checked
                          ? 'bg-[var(--pos-text)] text-white border-transparent'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                    <span>{chk.label}</span>
                  </button>
                );
              })}
            </div>
          </SolidCard>

          {/* Excedente de ingresos variables */}
          {evaluation.variableSurplusOverPlan > 0 && (
            <SolidCard
              radius="lg"
              floatingGlow
              className="p-5 sm:p-6 !bg-[var(--pos-soft)] !border-[var(--pos-border)] space-y-3"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--pos-text)]">
                    Excedente en ingresos variables
                  </p>
                  <p className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                    Recibiste{' '}
                    <span className="font-mono tabular-nums">
                      {formatPersonalCLP(evaluation.variableSurplusOverPlan)}
                    </span>{' '}
                    sobre lo presupuestado este mes
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Para no inflar tus gastos fijos, destina ese dinero extra a fortalecer tu fondo de estabilización o amortizar tu deuda de mayor tasa.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      handleAddEmergencyDeposit(
                        evaluation.variableSurplusOverPlan,
                        'Excedente de ingresos variables del cierre de mes'
                      );
                    }}
                    className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--pos-border)] text-xs font-bold text-[var(--pos-text)] cursor-pointer hover:opacity-90"
                  >
                    Enviar a fondo de estabilización
                  </button>
                  {evaluation.highestRateDebt && (
                    <button
                      type="button"
                      onClick={() => {
                        handlePayDebt(
                          evaluation.highestRateDebt!.id,
                          evaluation.variableSurplusOverPlan,
                          'Abono extraordinario con excedente variable'
                        );
                      }}
                      style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                      className="min-h-[42px] px-4 rounded-full text-xs font-bold cursor-pointer hover:opacity-92"
                    >
                      Abonar a {evaluation.highestRateDebt.name}
                    </button>
                  )}
                </div>
              </div>
            </SolidCard>
          )}

          {/* Las 3 mayores desviaciones */}
          <SolidCard radius="lg" floatingGlow className="p-5 sm:p-6 space-y-4">
            <h4 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
              Las 3 mayores desviaciones del mes
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {evaluation.top3Deviations.map((dev, idx) => {
                const over = dev.diffMoney > 0;
                return (
                  <div
                    key={dev.category.id}
                    className={`p-4 rounded-[20px] border space-y-1.5 ${
                      over
                        ? 'bg-[var(--danger-soft)]/70 border-[var(--accent-soft-border)]'
                        : 'bg-[var(--pos-soft)]/70 border-[var(--pos-border)]'
                    }`}
                  >
                    <p className="text-[11px] font-bold text-[var(--text-secondary)]">
                      Desviación #{idx + 1} · {dev.category.kind === 'fixed' ? 'Fijo' : 'Variable'}
                    </p>
                    <p className="font-display text-base font-extrabold text-[var(--text-primary)]">
                      {dev.category.name}
                    </p>
                    <p className="font-mono tabular-nums text-lg font-bold text-[var(--text-primary)] flex items-center gap-1">
                      {over ? (
                        <ArrowUpRight className="w-4 h-4 text-[var(--danger-text)]" />
                      ) : (
                        <ArrowDownRight className="w-4 h-4 text-[var(--pos-text)]" />
                      )}
                      <span>
                        {over ? '+' : ''}
                        {formatPersonalCLP(dev.diffMoney)} ({over ? '+' : ''}
                        {dev.diffPercent}%)
                      </span>
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Plan {formatPersonalCLP(dev.planned)} vs Real {formatPersonalCLP(dev.actual)}
                    </p>
                  </div>
                );
              })}
            </div>
          </SolidCard>

          {/* Tabla Planificado vs Real por categoría */}
          <SolidCard radius="lg" floatingGlow className="p-5 sm:p-6 space-y-4">
            <h4 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
              Comparación completa por categoría
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[11px] font-bold text-[var(--text-secondary)] uppercase">
                    <th className="py-2.5 pr-3">Categoría</th>
                    <th className="py-2.5 px-3 text-right">Planificado</th>
                    <th className="py-2.5 px-3 text-right">Real</th>
                    <th className="py-2.5 px-3 text-right">Diferencia ($)</th>
                    <th className="py-2.5 pl-3 text-right">Diferencia (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {evaluation.categories.map((row) => {
                    const over = row.diffMoney > 0;
                    return (
                      <tr key={row.category.id} className="hover:bg-[var(--bg-soft-alt)]">
                        <td className="py-3 pr-3 font-semibold text-[var(--text-primary)]">
                          {row.category.name}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {formatPersonalCLP(row.planned)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold">
                          {formatPersonalCLP(row.actual)}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-bold ${
                            over ? 'text-[var(--danger-text)]' : 'text-[var(--pos-text)]'
                          }`}
                        >
                          {over ? '+' : ''}
                          {formatPersonalCLP(row.diffMoney)}
                        </td>
                        <td
                          className={`py-3 pl-3 text-right font-mono tabular-nums font-bold ${
                            over ? 'text-[var(--danger-text)]' : 'text-[var(--pos-text)]'
                          }`}
                        >
                          {over ? '+' : ''}
                          {row.diffPercent}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SolidCard>

          {/* Reflexión: ¿Qué ajustarás el próximo mes? */}
          <SolidCard radius="lg" floatingGlow className="p-5 sm:p-6 space-y-3">
            <label
              htmlFor="personal-budget-reflection"
              className="block font-display text-lg font-extrabold text-[var(--text-primary)]"
            >
              ¿Qué ajustarás el próximo mes?
            </label>
            <p className="text-xs text-[var(--text-secondary)]">
              Anota una decisión concreta para proteger tu bolsillo y evitar retiros de la pyme el próximo mes.
            </p>
            <textarea
              id="personal-budget-reflection"
              rows={3}
              value={activePlan.closeReflection ?? ''}
              onChange={(e) => {
                const text = e.target.value;
                updateActivePlan((plan) => ({
                  ...plan,
                  closeReflection: text,
                }));
              }}
              placeholder="Ej: Dejaré de usar la tarjeta de la pyme en supermercados y subiré en $30.000 mi aporte al fondo de estabilización..."
              className="boho-input w-full text-sm leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1 print:hidden">
              <button
                type="button"
                onClick={() => {
                  updateActivePlan((plan) => ({
                    ...plan,
                    closedAt: new Date().toISOString(),
                  }));
                  notify('Cierre de mes guardado.');
                }}
                className="min-h-[42px] px-5 rounded-full border border-[var(--pos-border)] bg-[var(--pos-soft)] text-xs font-bold text-[var(--pos-text)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarCheck className="w-4 h-4" />
                <span>Guardar cierre de {formatPersonalMonthLabel(activeMonth)}</span>
              </button>
              <button
                type="button"
                onClick={handleCopyToNextMonth}
                style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                className="min-h-[42px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>Copiar plan al mes siguiente</span>
              </button>
            </div>
          </SolidCard>
        </div>
      )}

      {/* PESTAÑA 6: CONFIGURACIÓN */}
      {activeTab === 'configuracion' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SolidCard radius="lg" floatingGlow className="p-5 sm:p-6 space-y-4">
            <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)] flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-[var(--sec-text)]" />
              <span>Asistente y datos</span>
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Todos tus datos de &ldquo;Presupuesto Personal para Creadores de Grandes Ideas&rdquo; se
              guardan automáticamente en este dispositivo en CLP. Puedes repetir el asistente inicial
              cuando cambien tus ingresos o tu situación familiar.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setShowWizard(true)}
                style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                className="min-h-[44px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Repetir asistente inicial</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setState(createSamplePersonalBudgetState(activeMonth));
                  setActiveTab('resumen');
                  notify('Datos de ejemplo restaurados.');
                }}
                className="min-h-[44px] px-5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-soft)] cursor-pointer"
              >
                Cargar datos de ejemplo
              </button>
              <button
                type="button"
                onClick={() => {
                  setState(createEmptyPersonalBudgetState(activeMonth));
                  setShowWizard(true);
                }}
                className="min-h-[44px] px-5 rounded-full border border-[var(--accent-soft-border)] bg-[var(--danger-soft)] text-xs font-bold text-[var(--danger-text)] cursor-pointer"
              >
                Empezar desde cero
              </button>
            </div>
          </SolidCard>

          <SolidCard radius="lg" floatingGlow className="p-5 sm:p-6 space-y-4">
            <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
              Separación de cuentas y exportación
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  ¿Mezclas gastos personales con la pyme?
                </label>
                <select
                  value={state.wizardAnswers.accountMixing}
                  onChange={(e) =>
                    setState((p) => ({
                      ...p,
                      wizardAnswers: {
                        ...p.wizardAnswers,
                        accountMixing: e.target.value as 'never' | 'sometimes' | 'often',
                      },
                    }))
                  }
                  className="boho-input w-full text-sm"
                >
                  <option value="never">Nunca (Cuentas 100% separadas)</option>
                  <option value="sometimes">A veces (Activar alerta de separación)</option>
                  <option value="often">Seguido (Activar alerta fuerte)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Meta mensual de ahorro (CLP)
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={activePlan.plannedSavingsTarget}
                  onChange={(e) => {
                    const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                    updateActivePlan((plan) => ({ ...plan, plannedSavingsTarget: val }));
                  }}
                  className="boho-input w-full font-mono tabular-nums text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => exportPersonalBudgetToPDF(state, activeMonth)}
                  className="min-h-[42px] px-5 rounded-full border border-[var(--sec-border)] bg-[var(--sec-soft)] text-xs font-bold text-[var(--sec-text)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Exportar resumen del mes a PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[42px] px-5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir resumen</span>
                </button>
              </div>
            </div>
          </SolidCard>
        </div>
      )}
    </div>
  );
};
