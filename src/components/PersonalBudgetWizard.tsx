import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Plus,
  ShieldAlert,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  computeIncomeBreakdownFromWizard,
  computeSuggestedDistribution,
  createDefaultWizardAnswers,
  DEBT_TYPE_LABELS,
  formatPersonalCLP,
  generateDiagnosisFromWizard,
  generateInitialBudgetFromWizard,
  getCurrentPersonalMonth,
} from '../finance/personalBudget';
import type {
  AccountMixingFrequency,
  BudgetDistributionRule,
  ExpenseTrackingHabit,
  ExtraIncomeKind,
  IncomeOriginType,
  IncomeVariabilityLevel,
  PersonalBudgetState,
  PersonalBudgetWizardAnswers,
  PersonalDebtItem,
  PersonalDebtType,
  PymePayMode,
} from '../types/personalBudget';
import { CraftEthnicCornerAccent, CraftStampBadge } from './CraftPatterns';
import { EditorialText, GlassCard, SolidCard } from './design-system';
import { GROWY_EASE } from './MotionPrimitives';

interface PersonalBudgetWizardProps {
  initialAnswers?: PersonalBudgetWizardAnswers;
  targetMonth?: string;
  onComplete: (newState: PersonalBudgetState) => void;
  onCancel?: () => void;
}

type WizardStepId =
  | 'income_origin'
  | 'pyme_pay_mode'
  | 'extra_income'
  | 'income_variability'
  | 'account_mixing'
  | 'housing'
  | 'dependents'
  | 'living_expenses'
  | 'tracks_expenses'
  | 'debts'
  | 'pyme_guarantor'
  | 'currently_saves'
  | 'emergency_cushion'
  | 'goal'
  | 'summary';

const LIVING_EXPENSE_RANGES: Array<{ label: string; sub: string; amount: number }> = [
  { label: 'Hasta $250.000', sub: 'Gastos acotados', amount: 250000 },
  { label: '$250.000 a $500.000', sub: 'Persona sola / pareja', amount: 400000 },
  { label: '$500.000 a $800.000', sub: 'Hogar mediano', amount: 650000 },
  { label: '$800.000 a $1.200.000', sub: 'Hogar familiar', amount: 950000 },
  { label: 'Más de $1.200.000', sub: 'Gastos altos del hogar', amount: 1350000 },
];

const GOAL_PRESETS = [
  { name: 'Pie para casa o departamento', amount: 8000000, months: 24 },
  { name: 'Fondo para jubilación', amount: 10000000, months: 60 },
  { name: 'Viaje familiar o descanso', amount: 2000000, months: 12 },
  { name: 'Estudios o especialización', amount: 3000000, months: 18 },
  { name: 'Capital personal para impulsar la pyme', amount: 4000000, months: 12 },
];

export const PersonalBudgetWizard: React.FC<PersonalBudgetWizardProps> = ({
  initialAnswers,
  targetMonth = getCurrentPersonalMonth(),
  onComplete,
  onCancel,
}) => {
  const [answers, setAnswers] = useState<PersonalBudgetWizardAnswers>(() => ({
    ...createDefaultWizardAnswers(),
    ...(initialAnswers ?? {}),
  }));
  const [stepIndex, setStepIndex] = useState(0);

  // Estado temporal para agregar nueva deuda en paso 8
  const [debtDraftName, setDebtDraftName] = useState('');
  const [debtDraftType, setDebtDraftType] = useState<PersonalDebtType>('tarjeta');
  const [debtDraftBalance, setDebtDraftBalance] = useState('');
  const [debtDraftPayment, setDebtDraftPayment] = useState('');
  const [debtDraftRate, setDebtDraftRate] = useState('');

  // Distribución editable en pantalla de resumen
  const [customDist, setCustomDist] = useState<BudgetDistributionRule | null>(null);

  const steps: WizardStepId[] = useMemo(() => {
    const list: WizardStepId[] = ['income_origin'];
    if (answers.incomeOrigin === 'only_pyme' || answers.incomeOrigin === 'pyme_and_other') {
      list.push('pyme_pay_mode');
    }
    if (answers.incomeOrigin === 'pyme_and_other' || answers.incomeOrigin === 'only_external') {
      list.push('extra_income');
    }
    list.push(
      'income_variability',
      'account_mixing',
      'housing',
      'dependents',
      'living_expenses',
      'tracks_expenses',
      'debts',
      'pyme_guarantor',
      'currently_saves',
      'emergency_cushion',
      'goal',
      'summary'
    );
    return list;
  }, [answers.incomeOrigin]);

  const safeIndex = Math.min(stepIndex, steps.length - 1);
  const currentStep = steps[safeIndex];
  const progressPct = Math.round(((safeIndex + 1) / steps.length) * 100);

  const previewBudget = useMemo(() => {
    const generated = generateInitialBudgetFromWizard(answers, targetMonth);
    if (!customDist) return generated;
    const plan = generated.monthPlans[targetMonth];
    const sum =
      customDist.necesidadesPct + customDist.deseosPct + customDist.ahorroDeudasPct;
    if (sum !== 100) return generated;
    const updatedPlan = {
      ...plan,
      distribution: customDist,
      plannedSavingsTarget: Math.max(
        0,
        Math.round((plan.planningBaseIncome * customDist.ahorroDeudasPct) / 100) -
          generated.debts.reduce((s, d) => s + d.monthlyPayment, 0)
      ),
    };
    return {
      ...generated,
      diagnosis: generateDiagnosisFromWizard(answers, updatedPlan),
      monthPlans: {
        ...generated.monthPlans,
        [targetMonth]: updatedPlan,
      },
    };
  }, [answers, customDist, targetMonth]);

  const pymeVariableAvg = useMemo(() => {
    const vals = answers.pymeLast3Withdrawals.map((n) => Math.max(0, Number(n) || 0));
    const nonZero = vals.filter((n) => n > 0);
    return nonZero.length > 0
      ? Math.round(vals.reduce((a, b) => a + b, 0) / nonZero.length)
      : 0;
  }, [answers.pymeLast3Withdrawals]);

  const goNext = () => {
    setStepIndex((prev) => Math.min(steps.length - 1, prev + 1));
  };

  const goPrev = () => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  };

  const handleSkipStep = () => {
    if (currentStep === 'housing') {
      setAnswers((p) => ({ ...p, paysHousing: false, housingAmount: 0 }));
    } else if (currentStep === 'dependents') {
      setAnswers((p) => ({
        ...p,
        hasDependents: false,
        dependentsCount: 0,
        educationHealthAmount: 0,
      }));
    } else if (currentStep === 'debts') {
      setAnswers((p) => ({ ...p, hasPersonalDebts: false, debts: [] }));
    } else if (currentStep === 'pyme_guarantor') {
      setAnswers((p) => ({ ...p, isPymeGuarantor: false, pymeGuarantorAmount: 0 }));
    } else if (currentStep === 'currently_saves') {
      setAnswers((p) => ({ ...p, currentlySaves: false, currentMonthlySavings: 0 }));
    } else if (currentStep === 'goal') {
      setAnswers((p) => ({ ...p, hasGoal: false, goalName: '', goalTargetAmount: 0 }));
    }
    goNext();
  };

  const handleAddDebt = () => {
    const balance = Math.max(0, Number(debtDraftBalance) || 0);
    const payment = Math.max(0, Number(debtDraftPayment) || 0);
    const rate = Math.max(0, Number(debtDraftRate) || 0);
    if (balance <= 0 && payment <= 0) return;

    const newDebt: PersonalDebtItem = {
      id: `debt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: debtDraftName.trim() || DEBT_TYPE_LABELS[debtDraftType],
      type: debtDraftType,
      balance,
      monthlyPayment: payment,
      interestRatePercent: rate,
    };

    setAnswers((prev) => ({
      ...prev,
      hasPersonalDebts: true,
      debts: [...prev.debts, newDebt],
    }));
    setDebtDraftName('');
    setDebtDraftBalance('');
    setDebtDraftPayment('');
    setDebtDraftRate('');
  };

  const handleApplyDistribution = (field: 'necesidadesPct' | 'deseosPct' | 'ahorroDeudasPct', rawVal: number) => {
    const currentPlan = previewBudget.monthPlans[targetMonth];
    const cur = customDist ?? currentPlan.distribution;
    const val = Math.max(0, Math.min(100, Math.round(rawVal || 0)));

    let necesidadesPct = cur.necesidadesPct;
    let deseosPct = cur.deseosPct;
    let ahorroDeudasPct = cur.ahorroDeudasPct;

    if (field === 'necesidadesPct') {
      necesidadesPct = val;
      const rest = Math.max(0, 100 - val);
      const ratioAhorro = cur.deseosPct + cur.ahorroDeudasPct > 0
        ? cur.ahorroDeudasPct / (cur.deseosPct + cur.ahorroDeudasPct)
        : 0.4;
      ahorroDeudasPct = Math.round(rest * ratioAhorro);
      deseosPct = Math.max(0, 100 - necesidadesPct - ahorroDeudasPct);
    } else if (field === 'deseosPct') {
      deseosPct = val;
      const rest = Math.max(0, 100 - val);
      const ratioAhorro = cur.necesidadesPct + cur.ahorroDeudasPct > 0
        ? cur.ahorroDeudasPct / (cur.necesidadesPct + cur.ahorroDeudasPct)
        : 0.3;
      ahorroDeudasPct = Math.round(rest * ratioAhorro);
      necesidadesPct = Math.max(0, 100 - deseosPct - ahorroDeudasPct);
    } else {
      ahorroDeudasPct = val;
      const rest = Math.max(0, 100 - val);
      const ratioDes = cur.necesidadesPct + cur.deseosPct > 0
        ? cur.deseosPct / (cur.necesidadesPct + cur.deseosPct)
        : 0.35;
      deseosPct = Math.round(rest * ratioDes);
      necesidadesPct = Math.max(0, 100 - ahorroDeudasPct - deseosPct);
    }

    setCustomDist({
      necesidadesPct,
      deseosPct,
      ahorroDeudasPct,
      adjustmentReason: 'Distribución personalizada por ti.',
    });
  };

  const incomeCalc = computeIncomeBreakdownFromWizard(answers);
  const suggestedDist = computeSuggestedDistribution(answers, incomeCalc.planningBaseIncome);
  const activeDist = customDist ?? suggestedDist;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Cabecera y barra de progreso */}
      <div className="growy-ambient-halo">
        <GlassCard radius="lg" floatingGlow className="relative z-10 overflow-hidden p-5 sm:p-6 space-y-4">
          <CraftEthnicCornerAccent variant="ikatWeave" opacity={0.07} className="-top-2 -right-2" />
          <div className="relative z-10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <CraftStampBadge variant="fret-lilac" className="scale-90 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--sec-text)]">
                    Asistente inicial · Presupuesto Personal
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
                    <EditorialText text="Ordena tu bolsillo *sin enredos*" />
                  </h2>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono tabular-nums text-xs font-bold text-[var(--text-secondary)]">
                  Paso {safeIndex + 1} de {steps.length}
                </span>
                {onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="min-h-[36px] px-3.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Volver
                  </button>
                )}
              </div>
            </div>

            <div className="w-full h-2.5 rounded-full bg-[var(--bg-track)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: 'var(--accent-strong)',
                }}
              />
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Tarjeta de pregunta */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentStep}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22, ease: GROWY_EASE }}
        >
          <SolidCard radius="lg" floatingGlow className="p-6 sm:p-8 space-y-6">
            {currentStep === 'income_origin' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 1 · Tus ingresos
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight text-balance">
                    ¿Tus ingresos provienen solo de tu pyme o también de otras fuentes?
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Así armamos tu presupuesto base sin contar dinero que en realidad pertenece a tu empresa.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {(
                    [
                      {
                        value: 'only_pyme',
                        title: 'Solo de mi pyme',
                        desc: 'Vivo principalmente de lo que me pago o retiro de mi empresa.',
                      },
                      {
                        value: 'pyme_and_other',
                        title: 'De mi pyme y otros ingresos',
                        desc: 'Combino ingresos de mi empresa con otro sueldo, honorarios o arriendos.',
                      },
                      {
                        value: 'only_external',
                        title: 'Solo ingresos externos (la pyme es pasiva o no me pago)',
                        desc: 'Aún no saco sueldo de la pyme o se mantiene sola con otro equipo.',
                      },
                    ] as Array<{ value: IncomeOriginType; title: string; desc: string }>
                  ).map((opt) => {
                    const selected = answers.incomeOrigin === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setAnswers((prev) => ({ ...prev, incomeOrigin: opt.value }));
                          setStepIndex((i) => i + 1);
                        }}
                        className={`min-h-[68px] p-4 sm:p-5 rounded-[22px] border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                          selected
                            ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent shadow-xs'
                            : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--bg-soft)]'
                        }`}
                      >
                        <div className="space-y-0.5">
                          <span className="block font-display text-base font-bold">{opt.title}</span>
                          <span className="block text-xs opacity-80">{opt.desc}</span>
                        </div>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {currentStep === 'pyme_pay_mode' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 1 · Desde tu pyme
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Te pagas un monto fijo mensual o retiras según las utilidades?
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      {
                        value: 'fixed',
                        title: 'Monto fijo mensual',
                        desc: 'Tengo un sueldo o retiro fijo acordado.',
                      },
                      {
                        value: 'variable',
                        title: 'Retiro según utilidades',
                        desc: 'Saco dinero de forma variable según el mes.',
                      },
                    ] as Array<{ value: PymePayMode; title: string; desc: string }>
                  ).map((opt) => {
                    const selected = answers.pymePayMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setAnswers((p) => ({ ...p, pymePayMode: opt.value }))}
                        className={`min-h-[64px] p-4 rounded-[20px] border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                            : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--bg-soft)]'
                        }`}
                      >
                        <span className="block font-bold text-sm">{opt.title}</span>
                        <span className="block text-xs opacity-80 mt-0.5">{opt.desc}</span>
                      </button>
                    );
                  })}
                </div>

                {answers.pymePayMode === 'fixed' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                        Monto mensual que te pagas (CLP)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={10000}
                        value={answers.pymeFixedAmount || ''}
                        onChange={(e) =>
                          setAnswers((p) => ({
                            ...p,
                            pymeFixedAmount: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        placeholder="Ej: 900000"
                        className="boho-input w-full font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                        Día del mes en que te pagas
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={answers.pymePayDay || ''}
                        onChange={(e) =>
                          setAnswers((p) => ({
                            ...p,
                            pymePayDay: Math.max(1, Math.min(31, Number(e.target.value) || 5)),
                          }))
                        }
                        placeholder="Ej: 5"
                        className="boho-input w-full font-mono tabular-nums"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1">
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      Ingresa cuánto retiraste en los últimos 3 meses para calcular tu promedio:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {[0, 1, 2].map((idx) => (
                        <div key={idx}>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Mes {idx + 1} (CLP)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={10000}
                            value={answers.pymeLast3Withdrawals[idx] || ''}
                            onChange={(e) => {
                              const next = [...answers.pymeLast3Withdrawals] as [
                                number,
                                number,
                                number,
                              ];
                              next[idx] = Math.max(0, Number(e.target.value) || 0);
                              setAnswers((p) => ({ ...p, pymeLast3Withdrawals: next }));
                            }}
                            placeholder="Ej: 850000"
                            className="boho-input w-full font-mono tabular-nums"
                          />
                        </div>
                      ))}
                    </div>
                    <div className="p-3.5 rounded-[18px] bg-[var(--sec-soft)] border border-[var(--sec-border)] text-xs text-[var(--sec-text)] flex items-center justify-between">
                      <span>Promedio calculado de tus últimos 3 meses:</span>
                      <strong className="font-mono tabular-nums text-sm">
                        {formatPersonalCLP(pymeVariableAvg)}
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            )}

            {currentStep === 'extra_income' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 1 · Ingresos fuera de la pyme
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    {answers.incomeOrigin === 'only_external'
                      ? '¿Cuánto recibes al mes en ingresos externos?'
                      : '¿Tus ingresos extra son contrato fijo, ingreso variable o ambos?'}
                  </h3>
                </div>

                {answers.incomeOrigin === 'pyme_and_other' && (
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        { value: 'fixed', label: 'Contrato fijo' },
                        { value: 'variable', label: 'Variable' },
                        { value: 'both', label: 'Ambos' },
                      ] as Array<{ value: ExtraIncomeKind; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setAnswers((p) => ({ ...p, extraIncomeKind: opt.value }))}
                        className={`min-h-[48px] px-3 rounded-[18px] border text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                          answers.extraIncomeKind === opt.value
                            ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                            : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--bg-soft)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(answers.incomeOrigin === 'only_external' ||
                    answers.extraIncomeKind === 'fixed' ||
                    answers.extraIncomeKind === 'both') && (
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                        Monto neto mensual fijo (CLP)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={10000}
                        value={answers.externalFixedAmount || ''}
                        onChange={(e) =>
                          setAnswers((p) => ({
                            ...p,
                            externalFixedAmount: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        placeholder="Ej: 650000"
                        className="boho-input w-full font-mono tabular-nums"
                      />
                    </div>
                  )}

                  {(answers.incomeOrigin === 'only_external' ||
                    answers.extraIncomeKind === 'variable' ||
                    answers.extraIncomeKind === 'both') && (
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                        Promedio variable últimos 3 meses (CLP)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={10000}
                        value={answers.externalVariableAvg || ''}
                        onChange={(e) =>
                          setAnswers((p) => ({
                            ...p,
                            externalVariableAvg: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        placeholder="Ej: 300000"
                        className="boho-input w-full font-mono tabular-nums"
                      />
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                      Ingreso pasivo mensual, si tienes (arriendos, inversiones) — opcional
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={answers.passiveIncomeAmount || ''}
                      onChange={(e) =>
                        setAnswers((p) => ({
                          ...p,
                          passiveIncomeAmount: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      placeholder="Ej: 150000"
                      className="boho-input w-full font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}

            {currentStep === 'income_variability' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 1 · Estabilidad
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Tus ingresos cambian mucho de un mes a otro?
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Si varían mucho, planificaremos más conservadoramente y te sugeriremos un fondo de estabilización.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {(
                    [
                      {
                        value: 'stable',
                        title: 'Estables',
                        desc: 'Casi todos los meses recibo prácticamente lo mismo.',
                      },
                      {
                        value: 'moderate',
                        title: 'Varían algo',
                        desc: 'Tengo una base, pero algunos meses suben o bajan.',
                      },
                      {
                        value: 'high',
                        title: 'Varían mucho',
                        desc: 'Hay meses muy buenos y otros bastante más bajos.',
                      },
                    ] as Array<{ value: IncomeVariabilityLevel; title: string; desc: string }>
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setAnswers((p) => ({ ...p, incomeVariability: opt.value }));
                        goNext();
                      }}
                      className={`min-h-[64px] p-4 rounded-[20px] border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                        answers.incomeVariability === opt.value
                          ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                          : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--bg-soft)]'
                      }`}
                    >
                      <div>
                        <span className="block font-bold text-base">{opt.title}</span>
                        <span className="block text-xs opacity-80">{opt.desc}</span>
                      </div>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {currentStep === 'account_mixing' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 2 · Separación pyme / personal
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Mezclas gastos personales con la cuenta de la pyme?
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Supermercado, bencina, comidas o compras personales pagadas con la tarjeta de la empresa.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { value: 'never', label: 'Nunca' },
                      { value: 'sometimes', label: 'A veces' },
                      { value: 'often', label: 'Seguido' },
                    ] as Array<{ value: AccountMixingFrequency; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setAnswers((p) => ({ ...p, accountMixing: opt.value }))}
                      className={`min-h-[58px] px-4 rounded-[20px] border font-display text-base font-bold cursor-pointer transition-colors ${
                        answers.accountMixing === opt.value
                          ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                          : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--bg-soft)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {answers.accountMixing !== 'never' && (
                  <div className="p-4 rounded-[20px] bg-[var(--danger-soft)] border border-[var(--accent-soft-border)] text-[var(--danger-text)] flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs leading-relaxed">
                      <p className="font-bold text-sm">
                        Alerta de separación de cuentas activada
                      </p>
                      <p>
                        Mezclar cuentas genera fugas invisibles y desordena la caja de tu empresa.
                        Sugerencia inmediata: abre una <strong>cuenta vista o corriente personal exclusiva</strong>{' '}
                        (aunque sea sin costo) y transfiérete allí tu monto mensual fijo.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {currentStep === 'housing' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 2 · Gastos de vivienda
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Pagas arriendo o dividendo?
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAnswers((p) => ({ ...p, paysHousing: true }))}
                    className={`min-h-[54px] rounded-[20px] border font-bold text-sm cursor-pointer transition-colors ${
                      answers.paysHousing
                        ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                        : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Sí, pago arriendo o dividendo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAnswers((p) => ({ ...p, paysHousing: false, housingAmount: 0 }));
                      goNext();
                    }}
                    className={`min-h-[54px] rounded-[20px] border font-bold text-sm cursor-pointer transition-colors ${
                      !answers.paysHousing
                        ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                        : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    No pago arriendo / dividendo
                  </button>
                </div>

                {answers.paysHousing && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                      ¿Cuál es el monto mensual (incluye gastos comunes si aplica)? (CLP)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={answers.housingAmount || ''}
                      onChange={(e) =>
                        setAnswers((p) => ({
                          ...p,
                          housingAmount: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      placeholder="Ej: 450000"
                      className="boho-input w-full font-mono tabular-nums"
                    />
                  </div>
                )}
              </div>
            )}

            {currentStep === 'dependents' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 2 · Cargas familiares
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Tienes cargas familiares (hijos, padres, pareja)?
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setAnswers((p) => ({
                        ...p,
                        hasDependents: true,
                        dependentsCount: Math.max(1, p.dependentsCount || 1),
                      }))
                    }
                    className={`min-h-[54px] rounded-[20px] border font-bold text-sm cursor-pointer transition-colors ${
                      answers.hasDependents
                        ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                        : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Sí, tengo cargas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAnswers((p) => ({
                        ...p,
                        hasDependents: false,
                        dependentsCount: 0,
                        educationHealthAmount: 0,
                      }));
                      goNext();
                    }}
                    className={`min-h-[54px] rounded-[20px] border font-bold text-sm cursor-pointer transition-colors ${
                      !answers.hasDependents
                        ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                        : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    No tengo cargas
                  </button>
                </div>

                {answers.hasDependents && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                        Número de personas a tu cargo
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={15}
                        value={answers.dependentsCount || ''}
                        onChange={(e) =>
                          setAnswers((p) => ({
                            ...p,
                            dependentsCount: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="boho-input w-full font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                        Gasto mensual aprox. en educación y salud (CLP)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={10000}
                        value={answers.educationHealthAmount || ''}
                        onChange={(e) =>
                          setAnswers((p) => ({
                            ...p,
                            educationHealthAmount: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        placeholder="Ej: 160000"
                        className="boho-input w-full font-mono tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {currentStep === 'living_expenses' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 2 · Vida diaria
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Cuánto gastas al mes en alimentación, transporte y cuentas básicas?
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Elige un rango aproximado o ajusta el monto exacto en CLP.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {LIVING_EXPENSE_RANGES.map((r) => {
                    const selected = answers.livingExpensesTotal === r.amount;
                    return (
                      <button
                        key={r.amount}
                        type="button"
                        onClick={() =>
                          setAnswers((p) => ({ ...p, livingExpensesTotal: r.amount }))
                        }
                        className={`min-h-[58px] p-3.5 rounded-[18px] border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                            : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--bg-soft)]'
                        }`}
                      >
                        <span className="block font-mono text-sm font-bold">{r.label}</span>
                        <span className="block text-[11px] opacity-80">{r.sub}</span>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    O escribe tu monto estimado mensual (CLP)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={answers.livingExpensesTotal || ''}
                    onChange={(e) =>
                      setAnswers((p) => ({
                        ...p,
                        livingExpensesTotal: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="boho-input w-full font-mono tabular-nums"
                  />
                </div>
              </div>
            )}

            {currentStep === 'tracks_expenses' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 2 · Hábito de registro
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Llevas registro de tus gastos hoy?
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { value: 'yes', label: 'Sí, casi todo' },
                      { value: 'sometimes', label: 'A veces' },
                      { value: 'no', label: 'No llevo registro' },
                    ] as Array<{ value: ExpenseTrackingHabit; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setAnswers((p) => ({ ...p, tracksExpenses: opt.value }));
                        goNext();
                      }}
                      className={`min-h-[58px] px-4 rounded-[20px] border font-bold text-sm cursor-pointer transition-colors ${
                        answers.tracksExpenses === opt.value
                          ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                          : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--bg-soft)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {currentStep === 'debts' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 3 · Deudas personales
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Tienes deudas personales?
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Puedes agregar una o varias para ordenarlas y saber cuál conviene pagar primero.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAnswers((p) => ({ ...p, hasPersonalDebts: true }))}
                    className={`min-h-[52px] rounded-[20px] border font-bold text-sm cursor-pointer transition-colors ${
                      answers.hasPersonalDebts
                        ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                        : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Sí, tengo deudas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAnswers((p) => ({ ...p, hasPersonalDebts: false, debts: [] }));
                      goNext();
                    }}
                    className={`min-h-[52px] rounded-[20px] border font-bold text-sm cursor-pointer transition-colors ${
                      !answers.hasPersonalDebts
                        ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                        : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    No tengo deudas personales
                  </button>
                </div>

                {answers.hasPersonalDebts && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-[22px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Tipo de deuda
                          </label>
                          <select
                            value={debtDraftType}
                            onChange={(e) => setDebtDraftType(e.target.value as PersonalDebtType)}
                            className="boho-input w-full text-sm"
                          >
                            {Object.entries(DEBT_TYPE_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Nombre corto (opcional)
                          </label>
                          <input
                            type="text"
                            value={debtDraftName}
                            onChange={(e) => setDebtDraftName(e.target.value)}
                            placeholder="Ej: Visa Banco X"
                            className="boho-input w-full text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Saldo total (CLP)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={debtDraftBalance}
                            onChange={(e) => setDebtDraftBalance(e.target.value)}
                            placeholder="650000"
                            className="boho-input w-full font-mono tabular-nums text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Cuota mensual (CLP)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={debtDraftPayment}
                            onChange={(e) => setDebtDraftPayment(e.target.value)}
                            placeholder="80000"
                            className="boho-input w-full font-mono tabular-nums text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                            Tasa interés anual (%)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={0.5}
                            value={debtDraftRate}
                            onChange={(e) => setDebtDraftRate(e.target.value)}
                            placeholder="28"
                            className="boho-input w-full font-mono tabular-nums text-sm"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddDebt}
                        className="min-h-[42px] px-5 rounded-full bg-[var(--sec-soft)] border border-[var(--sec-border)] text-xs font-bold text-[var(--sec-text)] inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Agregar deuda a la lista</span>
                      </button>
                    </div>

                    {answers.debts.length > 0 && (
                      <div className="space-y-2">
                        {answers.debts.map((d) => (
                          <div
                            key={d.id}
                            className="flex items-center justify-between gap-3 px-4 py-3 rounded-[18px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-[var(--text-primary)] truncate">
                                {d.name} · {DEBT_TYPE_LABELS[d.type]}
                              </p>
                              <p className="font-mono tabular-nums text-[var(--text-secondary)]">
                                Saldo {formatPersonalCLP(d.balance)} · Cuota{' '}
                                {formatPersonalCLP(d.monthlyPayment)}/mes · Tasa {d.interestRatePercent}%
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setAnswers((p) => ({
                                  ...p,
                                  debts: p.debts.filter((item) => item.id !== d.id),
                                }))
                              }
                              aria-label={`Eliminar deuda ${d.name}`}
                              className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-[var(--danger-text)] hover:bg-[var(--danger-soft)] cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {currentStep === 'pyme_guarantor' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 3 · Riesgo como representante
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Eres aval o codeudor de deudas de tu pyme?
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Muchos dueños responden con su patrimonio personal por créditos o líneas de la empresa.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAnswers((p) => ({ ...p, isPymeGuarantor: true }))}
                    className={`min-h-[54px] rounded-[20px] border font-bold text-sm cursor-pointer transition-colors ${
                      answers.isPymeGuarantor
                        ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                        : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Sí, soy aval o codeudor
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAnswers((p) => ({
                        ...p,
                        isPymeGuarantor: false,
                        pymeGuarantorAmount: 0,
                      }));
                      goNext();
                    }}
                    className={`min-h-[54px] rounded-[20px] border font-bold text-sm cursor-pointer transition-colors ${
                      !answers.isPymeGuarantor
                        ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                        : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    No soy aval de la pyme
                  </button>
                </div>

                {answers.isPymeGuarantor && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                        Monto total aproximado que avalas (CLP)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={answers.pymeGuarantorAmount || ''}
                        onChange={(e) =>
                          setAnswers((p) => ({
                            ...p,
                            pymeGuarantorAmount: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        placeholder="Ej: 4500000"
                        className="boho-input w-full font-mono tabular-nums"
                      />
                    </div>
                    <div className="p-4 rounded-[20px] bg-[var(--warn-soft)] border border-[var(--warn-border)] text-xs text-[var(--warn-text)] flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Lo marcaremos como <strong>riesgo patrimonial activo</strong> para ayudarte a
                        priorizar tu colchón personal y no comprometer más deudas.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {currentStep === 'currently_saves' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 4 · Ahorro mensual
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Ahorras actualmente cada mes?
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAnswers((p) => ({ ...p, currentlySaves: true }))}
                    className={`min-h-[54px] rounded-[20px] border font-bold text-sm cursor-pointer transition-colors ${
                      answers.currentlySaves
                        ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                        : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Sí, ahorro cada mes
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAnswers((p) => ({
                        ...p,
                        currentlySaves: false,
                        currentMonthlySavings: 0,
                      }));
                      goNext();
                    }}
                    className={`min-h-[54px] rounded-[20px] border font-bold text-sm cursor-pointer transition-colors ${
                      !answers.currentlySaves
                        ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                        : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Aún no ahorro
                  </button>
                </div>

                {answers.currentlySaves && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                      Monto mensual aproximado que ahorras (CLP)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={answers.currentMonthlySavings || ''}
                      onChange={(e) =>
                        setAnswers((p) => ({
                          ...p,
                          currentMonthlySavings: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      placeholder="Ej: 150000"
                      className="boho-input w-full font-mono tabular-nums"
                    />
                  </div>
                )}
              </div>
            )}

            {currentStep === 'emergency_cushion' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 4 · Colchón de emergencia
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Tienes un colchón de emergencia personal?
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    ¿Cuántos meses de tus gastos personales podrías cubrir hoy sin pedir prestado ni retirar de la pyme?
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {[
                    { months: 0, label: '0 meses (No tengo)' },
                    { months: 1, label: '1 mes' },
                    { months: 2, label: '2 meses' },
                    { months: 3, label: '3 meses' },
                    { months: 4, label: '4 meses' },
                    { months: 6, label: '6 meses o más' },
                  ].map((opt) => (
                    <button
                      key={opt.months}
                      type="button"
                      onClick={() => {
                        setAnswers((p) => ({ ...p, emergencyMonthsCovered: opt.months }));
                        goNext();
                      }}
                      className={`min-h-[56px] px-4 rounded-[18px] border font-bold text-sm cursor-pointer transition-colors ${
                        answers.emergencyMonthsCovered === opt.months
                          ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                          : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--bg-soft)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {currentStep === 'goal' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--sec-text)]">
                    Bloque 4 · Tu gran meta
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    ¿Tienes una meta en mente?
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Casa, jubilación, viaje, estudios o capital propio para hacer crecer tu proyecto.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {GOAL_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        setAnswers((p) => ({
                          ...p,
                          hasGoal: true,
                          goalName: preset.name,
                          goalTargetAmount: preset.amount,
                          goalMonths: preset.months,
                        }))
                      }
                      className={`min-h-[40px] px-3.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
                        answers.hasGoal && answers.goalName === preset.name
                          ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border-transparent'
                          : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--bg-soft)]'
                      }`}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Nombre de tu meta
                    </label>
                    <input
                      type="text"
                      value={answers.goalName}
                      onChange={(e) =>
                        setAnswers((p) => ({
                          ...p,
                          hasGoal: Boolean(e.target.value.trim()),
                          goalName: e.target.value,
                        }))
                      }
                      placeholder="Ej: Pie para casa, viaje, capital..."
                      className="boho-input w-full"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Monto objetivo (CLP)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={answers.goalTargetAmount || ''}
                      onChange={(e) =>
                        setAnswers((p) => ({
                          ...p,
                          hasGoal: true,
                          goalTargetAmount: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="boho-input w-full font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Plazo (meses)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={360}
                      value={answers.goalMonths || ''}
                      onChange={(e) =>
                        setAnswers((p) => ({
                          ...p,
                          hasGoal: true,
                          goalMonths: Math.max(1, Number(e.target.value) || 12),
                        }))
                      }
                      className="boho-input w-full font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}

            {currentStep === 'summary' && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--pos-text)]">
                    Presupuesto generado automáticamente
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                    Tu Diagnóstico Financiero inicial
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Calculado con tus ingresos fijos más el {incomeCalc.variableHaircutPercent}% de tus ingresos variables promedio.
                  </p>
                </div>

                {/* Base de planificación */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-[20px] bg-[var(--pos-soft)] border border-[var(--pos-border)]">
                    <p className="text-xs font-semibold text-[var(--pos-text)]">
                      Base de planificación
                    </p>
                    <p className="font-mono tabular-nums text-2xl font-bold text-[var(--text-primary)] mt-1">
                      {formatPersonalCLP(previewBudget.monthPlans[targetMonth].planningBaseIncome)}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      Presupuesto mensual seguro
                    </p>
                  </div>
                  <div className="p-4 rounded-[20px] bg-[var(--sec-soft)] border border-[var(--sec-border)]">
                    <p className="text-xs font-semibold text-[var(--sec-text)]">
                      Ahorro sugerido / mes
                    </p>
                    <p className="font-mono tabular-nums text-2xl font-bold text-[var(--text-primary)] mt-1">
                      {formatPersonalCLP(previewBudget.monthPlans[targetMonth].plannedSavingsTarget)}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      Meta mensual de reserva
                    </p>
                  </div>
                  <div className="p-4 rounded-[20px] bg-[var(--bg-soft)] border border-[var(--border-hairline)]">
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      Fondo estabilización sugerido
                    </p>
                    <p className="font-mono tabular-nums text-2xl font-bold text-[var(--text-primary)] mt-1">
                      {formatPersonalCLP(previewBudget.diagnosis.recommendedStabilizationAmount)}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      Equivale a {previewBudget.diagnosis.recommendedStabilizationMonths} meses de gastos fijos
                    </p>
                  </div>
                </div>

                {/* Distribución sugerida editable */}
                <div className="p-5 rounded-[22px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      Distribución sugerida (editable)
                    </p>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {activeDist.adjustmentReason}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                        Necesidades (%)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={80}
                        value={activeDist.necesidadesPct}
                        onChange={(e) =>
                          handleApplyDistribution('necesidadesPct', Number(e.target.value))
                        }
                        className="boho-input w-full font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                        Deseos (%)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={60}
                        value={activeDist.deseosPct}
                        onChange={(e) =>
                          handleApplyDistribution('deseosPct', Number(e.target.value))
                        }
                        className="boho-input w-full font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                        Ahorro y Deudas (%)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={70}
                        value={activeDist.ahorroDeudasPct}
                        onChange={(e) =>
                          handleApplyDistribution('ahorroDeudasPct', Number(e.target.value))
                        }
                        className="boho-input w-full font-mono tabular-nums text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* 3 Fortalezas y 3 Alertas */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-[22px] bg-[var(--pos-soft)] border border-[var(--pos-border)] space-y-2.5">
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--pos-text)] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>3 Fortalezas de tu perfil</span>
                    </p>
                    <ul className="space-y-2 text-xs text-[var(--text-primary)] leading-relaxed">
                      {previewBudget.diagnosis.strengths.map((s, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[var(--pos-text)] shrink-0 mt-0.5" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-[22px] bg-[var(--warn-soft)] border border-[var(--warn-border)] space-y-2.5">
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--warn-text)] flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" />
                      <span>3 Alertas a cuidar desde hoy</span>
                    </p>
                    <ul className="space-y-2 text-xs text-[var(--text-primary)] leading-relaxed">
                      {previewBudget.diagnosis.alerts.map((a, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 text-[var(--warn-text)] shrink-0 mt-0.5" />
                          <span>{a}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* Barra de navegación del asistente */}
            <div className="pt-4 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {safeIndex > 0 && (
                  <button
                    type="button"
                    onClick={goPrev}
                    className="min-h-[44px] px-4 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:bg-[var(--bg-soft)] cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Anterior</span>
                  </button>
                )}

                {currentStep !== 'summary' && (
                  <button
                    type="button"
                    onClick={handleSkipStep}
                    className="min-h-[44px] px-4 rounded-full text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-soft)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>Saltar</span>
                  </button>
                )}
              </div>

              {currentStep !== 'summary' ? (
                <button
                  type="button"
                  onClick={goNext}
                  style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                  className="min-h-[46px] px-6 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:opacity-92 cursor-pointer transition-opacity"
                >
                  <span>Continuar</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onComplete(previewBudget)}
                  style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                  className="min-h-[48px] px-7 rounded-full text-sm font-bold inline-flex items-center gap-2 hover:opacity-92 cursor-pointer transition-opacity shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Guardar y abrir mi presupuesto</span>
                </button>
              )}
            </div>
          </SolidCard>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
