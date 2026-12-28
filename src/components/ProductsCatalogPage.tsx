import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  Eye,
  FileSpreadsheet,
  HelpCircle,
  LayoutGrid,
  Minus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  buildComparisonRows,
  formatCatalogClp,
  GROWY_PRODUCTS,
  PRECIO_ANUAL_EQUILIBRIO,
  PRECIO_LITE_EXCEL,
  recommendGrowyProduct,
  type GrowyProductCatalogItem,
  type GrowyProductId,
  type QuizFormatAnswer,
  type QuizPaymentAnswer,
  type QuizScopeAnswer,
} from '../data/productsCatalog';
import { trackFunnelStepOncePerSession } from '../firebase/services';
import type { AppConfig, PlanType } from '../types/finance';
import { useCart } from './CartContext';
import { CartButton } from './CartDrawer';
import {
  BackdropBlobs,
  EditorialText,
  FloatingNav,
  GlassCard,
  SectionTitle,
  SolidCard,
  type FloatingNavItem,
} from './design-system';
import {
  EquilibrioLiteExcelCheckoutModal,
  ExcelReturnStatusBanner,
  type ExcelReturnStatus,
} from './EquilibrioLiteExcelSection';
import {
  CraftClosingDarkQuote,
  CraftEthnicCornerAccent,
  CraftPatternDivider,
  CraftStampBadge,
} from './CraftPatterns';
import { GrowyLogoMark } from './GrowyMotifs';
import {
  GROWY_GUIDE_MESSAGES,
  GrowyGuideBubble,
  GrowyMascot,
  type MascotPose,
} from './GrowyMascot';
import { GROWY_EASE } from './MotionPrimitives';
import { EquilibrioProductMockup } from './ProductShowcaseCard';

interface ProductsCatalogPageProps {
  config: AppConfig;
  isDark: boolean;
  isSignedIn: boolean;
  authLoading: boolean;
  initialFocusProductId?: GrowyProductId | null;
  excelReturnStatus: ExcelReturnStatus | null;
  onDismissReturnStatus: () => void;
  onToggleTheme: () => void;
  onLoginClick: () => void;
  onGoHome: (sectionHash?: string) => void;
  onCheckoutPlan?: (planType: PlanType) => Promise<void> | void;
  checkoutLoadingPlan?: PlanType | null;
  onOpenPersonalBudget: () => void;
}

const EXCEL_SHEETS_PREVIEW = [
  { code: '01', name: 'Inicio', note: 'Guía rápida de uso' },
  { code: '02', name: 'Resumen', note: 'Semáforo del mes' },
  { code: '03', name: 'Mi negocio', note: 'Meta y moneda CLP' },
  { code: '04', name: 'Costos fijos', note: 'Arriendo, sueldos, luz' },
  { code: '05', name: 'Productos', note: 'Hasta 10 productos' },
  { code: '06', name: 'Punto de equilibrio', note: 'Unidades mínimas' },
  { code: '07', name: 'Ventas reales', note: 'Registro mensual' },
  { code: '08', name: 'Caja', note: 'Entradas y salidas' },
  { code: '09', name: 'Cobrar y pagar', note: 'Pendientes del mes' },
  { code: '10', name: 'Siguiente paso', note: 'Plan de acción' },
];

const ExcelProductPreviewMockup: React.FC = () => {
  const [tab, setTab] = useState<'hojas' | 'semaforo'>('hojas');
  return (
    <div className="growy-ambient-halo relative overflow-hidden rounded-[28px] border border-[var(--ink-border)]/45 bg-[var(--bg-soft-alt)] p-4 sm:p-6 space-y-4">
      <CraftEthnicCornerAccent variant="leafDiamond" opacity={0.09} className="-top-2 -right-2" />
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
          <FileSpreadsheet className="w-4 h-4 text-[var(--pos-text)]" />
          <span>Vista previa · Planilla Excel (.xlsx)</span>
        </span>
        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs">
          {(
            [
              { id: 'hojas', label: '10 hojas' },
              { id: 'semaforo', label: 'Semáforo y cifras' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 rounded-full font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'hojas' ? (
        <div className="growy-dashboard-float relative z-10 rounded-[24px] bg-[var(--bg-surface)] border border-[var(--ink-border)]/65 p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
            <p className="font-display text-base font-extrabold text-[var(--text-primary)]">
              Estructura lista en Microsoft Excel
            </p>
            <span className="font-mono text-xs text-[var(--pos-text)] font-semibold">
              Archivo local
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {EXCEL_SHEETS_PREVIEW.map((sheet) => (
              <div
                key={sheet.code}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] text-xs"
              >
                <span className="font-semibold text-[var(--text-primary)] truncate">
                  <span className="font-mono text-[var(--sec-text)] mr-1.5">{sheet.code}</span>
                  {sheet.name}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                  {sheet.note}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="growy-dashboard-float relative z-10 rounded-[24px] bg-[var(--bg-surface)] border border-[var(--ink-border)]/65 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
            <p className="font-display text-base font-extrabold text-[var(--text-primary)]">
              Ejemplo de lectura automática en Excel
            </p>
            <span className="font-mono text-xs text-[var(--pos-text)] font-semibold">
              CLP
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
              <p className="text-[11px] text-[var(--text-secondary)]">Equilibrio calculado</p>
              <p className="font-mono tabular-nums text-xl font-bold text-[var(--text-primary)] mt-1">
                42 unidades
              </p>
              <p className="text-[11px] text-[var(--pos-text)] mt-0.5">
                Cubres costos fijos del mes
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[var(--pos-soft)] border border-[var(--pos-border)]">
              <p className="text-[11px] text-[var(--pos-text)]">Estado actual</p>
              <p className="font-mono tabular-nums text-xl font-bold text-[var(--text-primary)] mt-1">
                54 unidades
              </p>
              <p className="text-[11px] text-[var(--pos-text)] mt-0.5">
                Semáforo verde: en utilidad
              </p>
            </div>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Se envía a tu correo en formato .xlsx con licencia personal única e instrucciones paso a paso.
          </p>
        </div>
      )}
    </div>
  );
};

const PersonalBudgetProductPreviewMockup: React.FC = () => {
  const [tab, setTab] = useState<'resumen' | 'retiros' | 'cierre'>('resumen');
  return (
    <div className="growy-ambient-halo relative overflow-hidden rounded-[28px] border border-[var(--ink-border)]/45 bg-[var(--bg-soft-alt)] p-4 sm:p-6 space-y-4">
      <CraftEthnicCornerAccent variant="ikatWeave" opacity={0.09} className="-top-2 -right-2" />
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
          <Wallet className="w-4 h-4 text-[var(--sec-text)]" />
          <span>Vista previa · Finanzas del dueño (CLP)</span>
        </span>
        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs">
          {(
            [
              { id: 'resumen', label: 'Diagnóstico' },
              { id: 'retiros', label: 'Retiros pyme' },
              { id: 'cierre', label: 'Cierre 15 min' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 rounded-full font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'resumen' && (
        <div className="growy-dashboard-float relative z-10 rounded-[24px] bg-[var(--bg-surface)] border border-[var(--ink-border)]/65 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Base de planificación</p>
              <p className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                Distribución 50 / 30 / 20
              </p>
            </div>
            <span className="font-mono tabular-nums text-sm font-bold text-[var(--pos-text)]">
              $1.280.000 CLP
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
              <p className="text-[var(--text-secondary)]">Necesidades 50%</p>
              <p className="font-mono tabular-nums font-bold text-sm text-[var(--text-primary)] mt-1">
                $640.000
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--sec-soft)] border border-[var(--sec-border)]">
              <p className="text-[var(--sec-text)]">Deseos 30%</p>
              <p className="font-mono tabular-nums font-bold text-sm text-[var(--text-primary)] mt-1">
                $384.000
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--pos-soft)] border border-[var(--pos-border)]">
              <p className="text-[var(--pos-text)]">Ahorro/Deudas 20%</p>
              <p className="font-mono tabular-nums font-bold text-sm text-[var(--text-primary)] mt-1">
                $256.000
              </p>
            </div>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            El asistente inicial ajusta los porcentajes automáticamente si tienes deudas con tasa alta o necesitas colchón de estabilidad.
          </p>
        </div>
      )}

      {tab === 'retiros' && (
        <div className="growy-dashboard-float relative z-10 rounded-[24px] bg-[var(--bg-surface)] border border-[var(--ink-border)]/65 p-5 space-y-3">
          <div className="p-3.5 rounded-2xl bg-[var(--warn-soft)] border border-[var(--warn-border)] text-xs space-y-1">
            <p className="font-bold text-[var(--warn-text)]">
              Alerta activa de protección a tu pyme
            </p>
            <p className="text-[var(--text-primary)]">
              Retiro fuera de tu monto fijo ($950.000): afecta la caja de tu pyme.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
              <p className="text-[var(--text-secondary)]">Sueldo fijo desde pyme</p>
              <p className="font-mono tabular-nums text-base font-bold text-[var(--text-primary)] mt-1">
                $950.000 / mes
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
              <p className="text-[var(--text-secondary)]">Colchón de emergencia</p>
              <p className="font-mono tabular-nums text-base font-bold text-[var(--pos-text)] mt-1">
                3,5 meses cubiertos
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'cierre' && (
        <div className="growy-dashboard-float relative z-10 rounded-[24px] bg-[var(--bg-surface)] border border-[var(--ink-border)]/65 p-5 space-y-3 text-xs">
          <p className="font-display text-base font-extrabold text-[var(--text-primary)]">
            Guía de cierre mensual en 15 minutos
          </p>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Revisa tus 3 mayores desviaciones en pesos y %, registra qué ajustarás el próximo mes, destina excedentes a deudas de mayor tasa o fondo de estabilización y exporta el resumen a PDF.
          </p>
          <div className="p-3 rounded-2xl bg-[var(--pos-soft)] border border-[var(--pos-border)] flex items-center justify-between">
            <span className="font-semibold text-[var(--pos-text)]">Saldo libre del mes</span>
            <span className="font-mono tabular-nums font-bold text-[var(--pos-text)]">+$145.000 CLP</span>
          </div>
        </div>
      )}
    </div>
  );
};

export const ProductsCatalogPage: React.FC<ProductsCatalogPageProps> = ({
  config,
  isDark,
  isSignedIn,
  authLoading,
  initialFocusProductId = null,
  excelReturnStatus,
  onDismissReturnStatus,
  onToggleTheme,
  onLoginClick,
  onGoHome,
  onCheckoutPlan,
  checkoutLoadingPlan = null,
  onOpenPersonalBudget,
}) => {
  const { addItem, openCart } = useCart();
  const [equilibrioCycle, setEquilibrioCycle] = useState<'monthly' | 'annual'>('monthly');
  const [equilibrioAnnualNotice, setEquilibrioAnnualNotice] = useState(false);
  const [detailProductId, setDetailProductId] = useState<GrowyProductId | null>(null);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [legalModal, setLegalModal] = useState<'privacy' | 'excel_license' | null>(null);

  // Estado del asistente "¿No sabes cuál elegir?"
  const [quizFormat, setQuizFormat] = useState<QuizFormatAnswer | null>(null);
  const [quizPayment, setQuizPayment] = useState<QuizPaymentAnswer | null>(null);
  const [quizScope, setQuizScope] = useState<QuizScopeAnswer | null>(null);
  const [highlightedProductId, setHighlightedProductId] = useState<GrowyProductId | null>(
    initialFocusProductId
  );

  const cardsSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (initialFocusProductId) {
      setHighlightedProductId(initialFocusProductId);
    }
  }, [initialFocusProductId]);

  const recommendation = useMemo(
    () =>
      recommendGrowyProduct({
        format: quizFormat,
        payment: quizPayment,
        scope: quizScope,
      }),
    [quizFormat, quizPayment, quizScope]
  );

  useEffect(() => {
    if (recommendation) {
      setHighlightedProductId(recommendation.productId);
    }
  }, [recommendation]);

  const comparisonRows = useMemo(() => buildComparisonRows(), []);

  const detailProduct = useMemo(
    () => GROWY_PRODUCTS.find((p) => p.id === detailProductId) ?? null,
    [detailProductId]
  );

  const navItems: FloatingNavItem[] = useMemo(
    () => [
      {
        id: 'inicio',
        label: 'Inicio',
        shortLabel: 'Inicio',
        icon: <Sparkles className="w-4 h-4" />,
        onClick: () => onGoHome(),
      },
      {
        id: 'productos',
        label: 'Productos',
        shortLabel: 'Productos',
        active: true,
        icon: <LayoutGrid className="w-4 h-4" />,
        onClick: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
      },
      {
        id: 'cimientos',
        label: 'Punto de equilibrio',
        shortLabel: 'Cimientos',
        icon: <Calculator className="w-4 h-4" />,
        onClick: () => onGoHome('#punto-de-equilibrio'),
      },
      {
        id: 'creador',
        label: 'Quién soy',
        shortLabel: 'Quién soy',
        onClick: () => onGoHome('#creador'),
      },
      {
        id: 'guias',
        label: 'Guías',
        shortLabel: 'Guías',
        icon: <BookOpen className="w-4 h-4" />,
        onClick: () => onGoHome('#guias'),
      },
      {
        id: 'faq',
        label: 'Preguntas',
        shortLabel: 'Dudas',
        icon: <HelpCircle className="w-4 h-4" />,
        onClick: () => onGoHome('#faq'),
      },
    ],
    [onGoHome]
  );

  const mobileDockItems = useMemo(
    () => [navItems[0], navItems[1], navItems[2], navItems[5]],
    [navItems]
  );

  const effectiveAnnualPrice =
    typeof config.annualPriceClp === 'number' && config.annualPriceClp > 0
      ? config.annualPriceClp
      : PRECIO_ANUAL_EQUILIBRIO;

  const handlePrimaryProductAction = (product: GrowyProductCatalogItem) => {
    if (product.id === 'equilibrio') {
      if (equilibrioCycle === 'annual' && effectiveAnnualPrice <= 0) {
        setEquilibrioAnnualNotice(true);
        return;
      }
      setEquilibrioAnnualNotice(false);
      trackFunnelStepOncePerSession('payment', {
        source: 'landing',
        planType: equilibrioCycle,
      });
      if (isSignedIn && onCheckoutPlan) {
        void onCheckoutPlan(equilibrioCycle);
        return;
      }
      try {
        sessionStorage.setItem('growy_pending_checkout_plan', equilibrioCycle);
      } catch {
        // Ignorar
      }
      onLoginClick();
      return;
    }

    if (product.id === 'equilibrio-lite-excel') {
      void trackFunnelStepOncePerSession('payment', { source: 'landing' });
      setDetailProductId(null);
      setExcelModalOpen(true);
      return;
    }

    if (product.id === 'presupuesto-personal') {
      void trackFunnelStepOncePerSession('payment', {
        source: 'landing',
        planType: 'monthly',
      });
      setDetailProductId(null);
      onOpenPersonalBudget();
    }
  };

  const handleAddProductToCart = (product: GrowyProductCatalogItem) => {
    if (product.id === 'equilibrio') {
      if (equilibrioCycle === 'annual' && effectiveAnnualPrice <= 0) {
        setEquilibrioAnnualNotice(true);
        return;
      }
      void trackFunnelStepOncePerSession('payment', {
        source: 'landing',
        planType: equilibrioCycle,
      });
      addItem(equilibrioCycle === 'annual' ? 'equilibrio_annual' : 'equilibrio_monthly');
      openCart();
      return;
    }
    if (product.id === 'equilibrio-lite-excel') {
      void trackFunnelStepOncePerSession('payment', { source: 'landing' });
      addItem('excel_lite');
      openCart();
      return;
    }
    void trackFunnelStepOncePerSession('payment', {
      source: 'landing',
      planType: 'monthly',
    });
    addItem('personal_budget');
    openCart();
  };

  const renderProductIcon = (productId: GrowyProductId) => {
    if (productId === 'equilibrio') {
      return <CraftStampBadge variant="spiral-gold" />;
    }
    if (productId === 'equilibrio-lite-excel') {
      return <CraftStampBadge variant="hand-pink" />;
    }
    return <CraftStampBadge variant="fret-lilac" />;
  };

  const renderCardPriceBlock = (product: GrowyProductCatalogItem) => {
    if (product.id === 'equilibrio') {
      const isAnnual = equilibrioCycle === 'annual';
      const annualDefined = effectiveAnnualPrice > 0;
      const displayedPrice = isAnnual
        ? formatCatalogClp(effectiveAnnualPrice)
        : formatCatalogClp(product.monthlyPriceClp ?? 5990);

      return (
        <div className="p-4 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--ink-border)]/45 space-y-3">
          {/* Interruptor Mensual / Anual */}
          <div
            className="flex items-center justify-between gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              role="tablist"
              aria-label="Modalidad de pago de Equilibrio"
              className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={equilibrioCycle === 'monthly'}
                onClick={() => {
                  setEquilibrioCycle('monthly');
                  setEquilibrioAnnualNotice(false);
                }}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  equilibrioCycle === 'monthly'
                    ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Mensual
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={equilibrioCycle === 'annual'}
                onClick={() => setEquilibrioCycle('annual')}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  equilibrioCycle === 'annual'
                    ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Anual
              </button>
            </div>
            <span className="text-[11px] font-bold text-[var(--pos-text)] text-right">
              {annualDefined
                ? `${formatCatalogClp(effectiveAnnualPrice)} / año`
                : product.annualBadgeLabel}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <div className="flex items-baseline gap-1.5">
              <span className="font-display tabular-nums text-3xl sm:text-[2.1rem] font-extrabold text-[var(--text-primary)] leading-none">
                {displayedPrice}
              </span>
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                {isAnnual ? (annualDefined ? '/ año' : 'CLP') : product.priceSuffix}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[var(--sec-text)]">
              {isAnnual
                ? annualDefined
                  ? 'Pago único 12 meses · no se renueva solo (ahorras $21.890)'
                  : product.annualNoteWhenZero || 'definir precio'
                : annualDefined
                  ? `Débito automático mensual · cancelable cuando quieras (o anual ${formatCatalogClp(effectiveAnnualPrice)} pago único)`
                  : 'Débito automático mensual · cancelable cuando quieras'}
            </span>
          </div>

          <p className="text-[11px] font-bold text-[var(--pos-text)] bg-[var(--pos-soft)] border border-[var(--pos-border)] rounded-xl px-3 py-2 leading-snug">
            Incluye GRATIS Presupuesto Personal para Creadores de Grandes Ideas (valor normal $990/mes) en plan mensual y anual.
          </p>

          {equilibrioAnnualNotice && isAnnual && !annualDefined && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="p-2.5 rounded-xl bg-[var(--warn-soft)] border border-[var(--warn-border)] text-[11px] text-[var(--warn-text)] space-y-1.5"
            >
              <p className="font-semibold">
                El precio anual aún está por definir. Puedes suscribirte hoy con el plan mensual de $5.990 / mes.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEquilibrioCycle('monthly');
                  setEquilibrioAnnualNotice(false);
                }}
                className="underline font-bold cursor-pointer"
              >
                Cambiar a plan mensual ($5.990 / mes)
              </button>
            </div>
          )}
        </div>
      );
    }

    if (product.id === 'equilibrio-lite-excel') {
      return (
        <div className="p-4 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--ink-border)]/45 space-y-2.5 flex flex-col justify-between min-h-[106px]">
          <p className="text-[11px] font-bold text-[var(--pos-text)]">
            {product.paymentBadgeNote}
          </p>
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <div className="flex items-baseline gap-1.5">
              <span className="font-display tabular-nums text-3xl sm:text-[2.1rem] font-extrabold text-[var(--text-primary)] leading-none">
                {formatCatalogClp(PRECIO_LITE_EXCEL)}
              </span>
              <span className="text-xs font-semibold text-[var(--text-secondary)]">CLP</span>
            </div>
            <span className="text-[11px] font-semibold text-[var(--sec-text)]">
              Pago único
            </span>
          </div>
        </div>
      );
    }

    return (
      <div className="p-4 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--ink-border)]/45 space-y-2.5 flex flex-col justify-between min-h-[106px]">
        <p className="text-[11px] font-bold text-[var(--sec-text)]">
          Suscripción mensual · Gratis si adquieres Equilibrio
        </p>
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display tabular-nums text-3xl sm:text-[2.1rem] font-extrabold text-[var(--text-primary)] leading-none">
              {formatCatalogClp(product.monthlyPriceClp ?? 990)}
            </span>
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {product.priceSuffix}
            </span>
          </div>
          <span className="text-[11px] font-semibold text-[var(--sec-text)]">
            Gratis con Equilibrio
          </span>
        </div>
      </div>
    );
  };

  return (
    <div id="productos-page" className="relative min-h-screen flex flex-col">
      <BackdropBlobs />

      <FloatingNav
        items={navItems}
        mobileItems={mobileDockItems}
        onLogoClick={() => onGoHome()}
        isDark={isDark}
        onToggleTheme={onToggleTheme}
        extraRightSlot={<CartButton />}
        mobileExtraRightSlot={<CartButton compact />}
        primaryAction={{
          label: isSignedIn ? 'Ir a mi cuenta' : authLoading ? 'Conectando...' : 'Entrar',
          onClick: authLoading ? undefined : onLoginClick,
        }}
        onCenterMobileClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        centerMobileLabel="Productos Growy"
        centerMobileActive
        className="relative z-40"
      />

      <main className="relative z-10 flex-1 pb-28 md:pb-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 space-y-14">
          {excelReturnStatus && (
            <ExcelReturnStatusBanner
              returnStatus={excelReturnStatus}
              onDismissReturnStatus={onDismissReturnStatus}
            />
          )}

          {/* ENCABEZADO DEL CATÁLOGO + GUÍA CLARA DE USO */}
          <header className="space-y-6">
            <div className="space-y-3 max-w-3xl">
              <p className="growy-eyebrow-serif text-[15px] sm:text-base uppercase text-[var(--editorial-crimson)]">
                Catálogo Growy · 3 herramientas en CLP
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[var(--text-primary)] tracking-tight leading-[1.08] text-balance">
                <EditorialText text="Elige la *herramienta* que necesitas" />
              </h1>
              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                Todas nuestras herramientas están pensadas para pymes y dueños de negocios en Chile, con lenguaje claro, moneda CLP y el mismo enfoque de tranquilidad financiera.
              </p>
            </div>

            <GlassCard
              radius="md"
              floatingGlow
              className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs"
            >
              <div className="flex items-start gap-3">
                <span className="font-mono font-bold text-[var(--editorial-crimson)] shrink-0 mt-0.5">
                  01
                </span>
                <div>
                  <p className="font-display font-extrabold text-[var(--text-primary)]">
                    Elige app o planilla Excel
                  </p>
                  <p className="text-[var(--text-secondary)] leading-relaxed mt-0.5">
                    Usa la tabla comparativa o el buscador rápido de abajo si dudas cuál te sirve más.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="font-mono font-bold text-[var(--editorial-crimson)] shrink-0 mt-0.5">
                  02
                </span>
                <div>
                  <p className="font-display font-extrabold text-[var(--text-primary)]">
                    Paga en CLP con Mercado Pago
                  </p>
                  <p className="text-[var(--text-secondary)] leading-relaxed mt-0.5">
                    Mensual con débito automático (cancelable cuando quieras); Anual, Excel y Presupuesto en pago único.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="font-mono font-bold text-[var(--editorial-crimson)] shrink-0 mt-0.5">
                  03
                </span>
                <div>
                  <p className="font-display font-extrabold text-[var(--text-primary)]">
                    Empieza a ordenar al tiro
                  </p>
                  <p className="text-[var(--text-secondary)] leading-relaxed mt-0.5">
                    Las apps abren directo en tu cuenta y el Excel llega listo a tu correo personal.
                  </p>
                </div>
              </div>
            </GlassCard>

            <div className="p-4 sm:px-6 rounded-[22px] bg-[var(--pos-soft)] border border-[var(--pos-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-[var(--bg-surface)] border border-[var(--pos-border)] flex items-center justify-center shrink-0">
                  <Check className="w-4 h-4 text-[var(--pos-text)]" strokeWidth={2.7} />
                </span>
                <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-snug">
                  <strong className="text-[var(--pos-text)]">2 herramientas por 1:</strong> Al suscribirte a{' '}
                  <strong>Equilibrio</strong> (plan mensual o anual), te llevas{' '}
                  <strong className="text-[var(--pos-text)]">GRATIS</strong> el producto{' '}
                  <strong>Presupuesto Personal para Creadores de Grandes Ideas</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailProductId('equilibrio')}
                className="min-h-[36px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--pos-border)] text-xs font-extrabold text-[var(--pos-text)] hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                Ver Equilibrio
              </button>
            </div>
          </header>

          {/* LAS 3 TARJETAS UNIFORMES EN EL ORDEN EXACTO */}
          <section
            ref={cardsSectionRef}
            aria-label="Catálogo de productos Growy"
            className="scroll-mt-24"
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch pt-2">
              {GROWY_PRODUCTS.map((product, idx) => {
                const isRecommended = highlightedProductId === product.id;
                const isCenterFeatured = idx === 1;
                const paymentTag =
                  product.id === 'equilibrio' && equilibrioCycle === 'annual'
                    ? 'Plan anual'
                    : product.paymentTypeLabel;
                const patternVariant =
                  product.id === 'equilibrio'
                    ? 'kambiru'
                    : product.id === 'equilibrio-lite-excel'
                      ? 'spiralHand'
                      : 'fanBrush';

                const productMascotPose: MascotPose =
                  product.id === 'equilibrio'
                    ? 'trabajando'
                    : product.id === 'equilibrio-lite-excel'
                      ? 'estudiando'
                      : 'relajado';

                return (
                  <div
                    key={product.id}
                    className={`${
                      isCenterFeatured ? 'growy-burgundy-halo lg:-translate-y-3' : 'growy-ambient-halo'
                    } h-full transition-transform duration-200`}
                  >
                    <SolidCard
                      as="article"
                      radius="lg"
                      interactive
                      floatingGlow
                      onClick={() => setDetailProductId(product.id)}
                      className={`relative z-10 overflow-hidden !rounded-[28px] p-6 sm:p-7 h-full flex flex-col justify-between gap-6 cursor-pointer transition-all ${
                        isCenterFeatured
                          ? 'border-[#7A1F2B]/35 dark:border-[#F4B4C8]/35 shadow-[0_28px_58px_-16px_rgba(122,31,43,0.34),0_12px_28px_-10px_rgba(23,19,15,0.2)]'
                          : ''
                      } ${
                        isRecommended
                          ? 'ring-2 ring-[#F2B632] ring-offset-2 ring-offset-[var(--bg-canvas)]'
                          : ''
                      }`}
                    >
                      <CraftEthnicCornerAccent variant={patternVariant} opacity={0.075} />
                      <div className="relative z-10 space-y-5">
                        {/* Línea de tipo consistente */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="growy-eyebrow-serif text-xs sm:text-sm uppercase text-[var(--editorial-crimson)]">
                            {product.formatLabel} · {paymentTag}
                          </span>
                          {isRecommended && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F2B632] border border-[#17130F] text-[#17130F] text-[10px] font-extrabold uppercase tracking-[0.04em]">
                              Recomendado
                            </span>
                          )}
                        </div>

                        {/* Sello + Nombre + Pose dedicada por producto */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3.5 min-w-0">
                            {renderProductIcon(product.id)}
                            <div className="min-w-0">
                              <span className="block font-mono text-[11px] font-bold text-[var(--text-secondary)]">
                                Producto {product.orderNumber}
                              </span>
                              <h2 className="font-display text-xl sm:text-[1.3rem] font-extrabold text-[var(--text-primary)] leading-snug tracking-tight">
                                {product.name}
                              </h2>
                            </div>
                          </div>

                          <GrowyMascot
                            pose={productMascotPose}
                            size="sm"
                            className="shrink-0"
                          />
                        </div>

                        {/* Descripción de una línea */}
                        <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                          {product.oneLineDescription}
                        </p>

                        {/* Ideal para */}
                        <div className="p-3.5 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--ink-border)]/35">
                          <p className="text-[11px] font-extrabold uppercase tracking-[0.04em] text-[var(--sec-text)] mb-1">
                            Ideal para
                          </p>
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            {product.idealFor}
                          </p>
                        </div>

                        {/* 4 beneficios con check */}
                        <ul className="space-y-2.5 text-xs sm:text-[13px] text-[var(--text-primary)]">
                          {product.benefits.map((benefit) => (
                            <li key={benefit} className="flex items-start gap-2.5 leading-snug">
                              <span className="w-5 h-5 rounded-full bg-[#F9DFB0] border border-[var(--ink-border)]/70 flex items-center justify-center shrink-0 mt-0.5">
                                <Check
                                  className="w-3 h-3 text-[#18131D]"
                                  strokeWidth={2.7}
                                />
                              </span>
                              <span>{benefit}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Bloque inferior homologado: Precio + botones */}
                      <div className="relative z-10 space-y-3.5 pt-3 border-t border-dashed border-[var(--ink-border)]/25">
                        {renderCardPriceBlock(product)}

                        <div
                          className="flex flex-col sm:flex-row gap-2.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={
                              product.id === 'equilibrio' && checkoutLoadingPlan !== null
                            }
                            onClick={() => handlePrimaryProductAction(product)}
                            style={{
                              backgroundColor: 'var(--btn-navy-bg)',
                              color: 'var(--btn-navy-text)',
                            }}
                            className="flex-1 min-h-[44px] px-5 rounded-full border border-[var(--ink-border)] text-xs font-extrabold uppercase tracking-[0.04em] inline-flex items-center justify-center gap-2 transition-transform hover:-translate-y-0.5 cursor-pointer whitespace-nowrap disabled:opacity-60 shadow-xs"
                          >
                            <span>
                              {product.id === 'equilibrio' && checkoutLoadingPlan !== null
                                ? 'Abriendo...'
                                : product.ctaLabel}
                            </span>
                            <ArrowRight className="w-4 h-4 shrink-0" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setDetailProductId(product.id)}
                            className="min-h-[44px] px-4 rounded-full border border-[var(--ink-border)] bg-[var(--bg-surface)] hover:bg-[#C6B1F8]/45 text-xs font-extrabold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>Ver detalle</span>
                          </button>
                        </div>

                        <div
                          className="flex items-center justify-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleAddProductToCart(product)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--editorial-crimson)] hover:underline cursor-pointer py-1"
                          >
                            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                            <span>Agregar al carrito</span>
                          </button>
                        </div>
                      </div>
                    </SolidCard>
                  </div>
                );
              })}
            </div>
          </section>

          <CraftPatternDivider variant="kambiru" />

          {/* TABLA COMPARATIVA SIMPLE */}
          <section aria-labelledby="comparativa-productos-title" className="space-y-6">
            <SectionTitle
              eyebrow="Comparación directa"
              title="Compara las *tres herramientas* lado a lado"
              subtitle="Para quién es cada una, su formato, modalidad de pago, precio en CLP y lo que incluye."
            />

            <SolidCard
              radius="lg"
              shadowTone="lilac"
              radiusTone="a"
              floatingGlow
              className="overflow-hidden"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[680px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-soft-alt)]">
                      <th className="py-4 px-5 font-bold text-[var(--text-secondary)] w-[28%]">
                        Característica
                      </th>
                      <th className="py-4 px-5 font-display font-extrabold text-[var(--text-primary)] w-[24%]">
                        01 · Equilibrio
                      </th>
                      <th className="py-4 px-5 font-display font-extrabold text-[var(--text-primary)] w-[24%]">
                        02 · Equilibrio Lite Excel
                      </th>
                      <th className="py-4 px-5 font-display font-extrabold text-[var(--text-primary)] w-[24%]">
                        03 · Presupuesto Personal
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {comparisonRows.map((row) => (
                      <tr key={row.label} className="hover:bg-[var(--bg-soft-alt)]/55">
                        <td className="py-3.5 px-5 font-semibold text-[var(--text-primary)]">
                          {row.label}
                        </td>
                        {([row.equilibrio, row.excelLite, row.personalBudget] as const).map(
                          (cell, colIdx) => (
                            <td
                              key={`${row.label}-${colIdx}`}
                              className="py-3.5 px-5 text-[var(--text-secondary)] tabular-nums"
                            >
                              {typeof cell === 'boolean' ? (
                                cell ? (
                                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--pos-text)]">
                                    <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                                    <span>Incluido</span>
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center text-[var(--text-secondary)]/70"
                                    aria-label="No incluido"
                                  >
                                    <Minus className="w-4 h-4" />
                                  </span>
                                )
                              ) : (
                                <span
                                  className={
                                    row.label === 'Precio'
                                      ? 'font-mono font-bold text-[var(--text-primary)]'
                                      : ''
                                  }
                                >
                                  {cell}
                                </span>
                              )}
                            </td>
                          )
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SolidCard>
          </section>

          {/* BLOQUE "¿NO SABES CUÁL ELEGIR?" */}
          <section aria-labelledby="quiz-eleccion-title" className="space-y-6">
            <GlassCard
              radius="lg"
              shadowTone="pink"
              radiusTone="b"
              floatingGlow
              className="p-6 sm:p-10 space-y-7"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-2 max-w-2xl">
                  <p className="growy-eyebrow-serif text-[15px] sm:text-base uppercase text-[var(--editorial-crimson)]">
                    Guía rápida en 3 pasos
                  </p>
                  <h2
                    id="quiz-eleccion-title"
                    className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight"
                  >
                    <EditorialText text="¿No sabes *cuál elegir*?" />
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Responde estas 3 preguntas rápidas y te recomendamos al tiro la herramienta que calza contigo.
                  </p>
                </div>

                {/* Mascota guía única dentro del selector rápido de producto */}
                <GrowyMascot
                  pose="investigando"
                  size="sm"
                  alt="Mascota de GROWy ayudándote a elegir tu herramienta ideal"
                  className="shrink-0 self-start"
                />
              </div>

              <GrowyGuideBubble
                message={GROWY_GUIDE_MESSAGES.productSelector}
                tone="lilac"
                showMascot={false}
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Pregunta 1 */}
                <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--ink-border)] shadow-xs space-y-3">
                  <p className="font-mono text-xs font-extrabold text-[var(--editorial-crimson)]">Pregunta 01</p>
                  <p className="font-display text-base font-extrabold text-[var(--text-primary)]">
                    ¿Quieres una app web o una planilla en Excel?
                  </p>
                  <div className="space-y-2">
                    {(
                      [
                        { id: 'app', label: 'Aplicación web' },
                        { id: 'excel', label: 'Planilla Excel' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setQuizFormat(opt.id)}
                        className={`w-full min-h-[42px] px-4 rounded-full text-xs font-bold border border-[var(--ink-border)] text-left transition-colors cursor-pointer flex items-center justify-between ${
                          quizFormat === opt.id
                            ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)]'
                            : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] hover:bg-[#C6B1F8]/35'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {quizFormat === opt.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Pregunta 2 */}
                <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--ink-border)] shadow-xs space-y-3">
                  <p className="font-mono text-xs font-extrabold text-[var(--editorial-crimson)]">Pregunta 02</p>
                  <p className="font-display text-base font-extrabold text-[var(--text-primary)]">
                    ¿Prefieres pagar mensual o una sola vez?
                  </p>
                  <div className="space-y-2">
                    {(
                      [
                        { id: 'mensual', label: 'Suscripción mensual' },
                        { id: 'unico', label: 'Pago único (una sola vez)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setQuizPayment(opt.id)}
                        className={`w-full min-h-[42px] px-4 rounded-full text-xs font-bold border border-[var(--ink-border)] text-left transition-colors cursor-pointer flex items-center justify-between ${
                          quizPayment === opt.id
                            ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)]'
                            : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] hover:bg-[#C6B1F8]/35'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {quizPayment === opt.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Pregunta 3 */}
                <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--ink-border)] shadow-xs space-y-3">
                  <p className="font-mono text-xs font-extrabold text-[var(--editorial-crimson)]">Pregunta 03</p>
                  <p className="font-display text-base font-extrabold text-[var(--text-primary)]">
                    ¿Es para tu empresa o para tus finanzas personales?
                  </p>
                  <div className="space-y-2">
                    {(
                      [
                        { id: 'empresa', label: 'Para mi empresa o pyme' },
                        { id: 'personal', label: 'Para mis finanzas personales' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setQuizScope(opt.id)}
                        className={`w-full min-h-[42px] px-4 rounded-full text-xs font-bold border border-[var(--ink-border)] text-left transition-colors cursor-pointer flex items-center justify-between ${
                          quizScope === opt.id
                            ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)]'
                            : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] hover:bg-[#C6B1F8]/35'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {quizScope === opt.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {recommendation ? (
                (() => {
                  const recProduct = GROWY_PRODUCTS.find(
                    (p) => p.id === recommendation.productId
                  );
                  if (!recProduct) return null;
                  return (
                    <div className="p-6 rounded-2xl bg-[var(--pos-soft)] border border-[var(--ink-border)] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                      <div className="flex items-start gap-4 min-w-0">
                        {renderProductIcon(recProduct.id)}
                        <div className="space-y-1">
                          <p className="text-xs font-extrabold uppercase tracking-[0.05em] text-[var(--pos-text)]">
                            Te recomendamos · {recProduct.formatLabel} · {recProduct.paymentTypeLabel}
                          </p>
                          <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                            {recProduct.name}
                          </h3>
                          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                            {recommendation.reason}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setHighlightedProductId(recProduct.id);
                            cardsSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="min-h-[42px] px-5 rounded-full border border-[var(--ink-border)] bg-[var(--bg-surface)] text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-soft)] cursor-pointer whitespace-nowrap"
                        >
                          Ver tarjeta resaltada
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrimaryProductAction(recProduct)}
                          style={{
                            backgroundColor: 'var(--btn-navy-bg)',
                            color: 'var(--btn-navy-text)',
                          }}
                          className="min-h-[42px] px-6 rounded-full border border-[var(--ink-border)] text-xs font-extrabold uppercase tracking-[0.04em] inline-flex items-center gap-2 transition-transform hover:-translate-y-0.5 cursor-pointer whitespace-nowrap shadow-xs"
                        >
                          <span>{recProduct.ctaLabel}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <p className="text-xs text-[var(--text-secondary)] font-semibold">
                  Selecciona una respuesta en las 3 preguntas para ver tu recomendación personalizada.
                </p>
              )}
            </GlassCard>
          </section>
        </div>

        {/* Franja oscura de cierre (Página 3 de la lámina) */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
          <CraftClosingDarkQuote />
        </section>
      </main>

      <footer className="relative z-10 border-t border-[var(--border-subtle)] pt-8 pb-28 md:pb-8 bg-[var(--bg-canvas)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-3">
            {/* Versión miniatura del personaje en el pie de página */}
            <GrowyMascot
              pose="mini"
              size="xs"
              medallion
              animate="none"
              className="!w-9 !h-9"
            />
            <GrowyLogoMark size="sm" />
            <span className="hidden sm:inline opacity-75">· {config.contactEmail}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => onGoHome()}
              className="hover:underline cursor-pointer min-h-[36px]"
            >
              Volver al inicio
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="hover:underline cursor-pointer min-h-[36px]"
            >
              Aviso de privacidad
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('excel_license')}
              className="hover:underline cursor-pointer min-h-[36px]"
            >
              Licencia Excel
            </button>
          </div>
        </div>
      </footer>

      {/* VISTA PREVIA / MODAL DE DETALLE DEL PRODUCTO */}
      <AnimatePresence>
        {detailProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-detail-title"
            onClick={() => setDetailProductId(null)}
          >
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: GROWY_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl growy-solid rounded-[30px] p-6 sm:p-8 space-y-6 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  {renderProductIcon(detailProduct.id)}
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-bold text-[var(--sec-text)]">
                      {detailProduct.formatLabel} · {detailProduct.paymentTypeLabel}
                    </p>
                    <h3
                      id="product-detail-title"
                      className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight"
                    >
                      {detailProduct.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                      {detailProduct.previewTagline}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailProductId(null)}
                  aria-label="Cerrar detalle del producto"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-[var(--bg-soft)] cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Captura / Vista previa visual interactiva según el producto */}
              {detailProduct.id === 'equilibrio' ? (
                <EquilibrioProductMockup />
              ) : detailProduct.id === 'equilibrio-lite-excel' ? (
                <ExcelProductPreviewMockup />
              ) : (
                <PersonalBudgetProductPreviewMockup />
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                <div className="md:col-span-7 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-[0.04em] text-[var(--sec-text)]">
                    Qué incluye en detalle
                  </p>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                    {detailProduct.idealFor}
                  </p>
                  <ul className="space-y-2 text-xs sm:text-sm text-[var(--text-primary)]">
                    {[...detailProduct.benefits, ...detailProduct.previewHighlights].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <Check
                          className="w-4 h-4 text-[var(--pos-text)] shrink-0 mt-0.5"
                          strokeWidth={2.5}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="md:col-span-5 space-y-3.5">
                  {renderCardPriceBlock(detailProduct)}
                  <button
                    type="button"
                    onClick={() => handlePrimaryProductAction(detailProduct)}
                    style={{
                      backgroundColor: 'var(--btn-navy-bg)',
                      color: 'var(--btn-navy-text)',
                    }}
                    className="w-full min-h-[48px] px-6 rounded-full text-sm font-bold inline-flex items-center justify-center gap-2 hover:opacity-92 transition-opacity cursor-pointer shadow-xs"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>{detailProduct.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddProductToCart(detailProduct)}
                    className="w-full min-h-[42px] px-5 rounded-full border border-[var(--sec-border)] bg-[var(--bg-surface)] hover:bg-[var(--sec-soft)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                    <span>Agregar al carrito</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL COMPRA EQUILIBRIO LITE EXCEL */}
      <EquilibrioLiteExcelCheckoutModal
        open={excelModalOpen}
        onClose={() => setExcelModalOpen(false)}
        config={config}
        onOpenLicenseTerms={() => setLegalModal('excel_license')}
        onOpenPrivacy={() => setLegalModal('privacy')}
      />

      {/* MODAL LEGAL */}
      <AnimatePresence>
        {legalModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: GROWY_EASE }}
              className="w-full max-w-lg growy-solid rounded-[28px] p-6 space-y-4 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-2xl font-extrabold">
                  {legalModal === 'privacy'
                    ? 'Aviso de privacidad'
                    : 'Términos de licencia personal'}
                </h3>
                <button
                  type="button"
                  onClick={() => setLegalModal(null)}
                  aria-label="Cerrar ventana legal"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-[var(--bg-soft)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {legalModal === 'privacy' ? (
                <div className="text-sm text-[var(--text-secondary)] space-y-3 leading-relaxed">
                  <p>
                    Growy y sus herramientas almacenan únicamente tu correo, nombre y la información financiera que registras voluntariamente dentro de tu cuenta. Nunca solicitamos claves bancarias ni del SII.
                  </p>
                  <p>
                    Consultas o eliminación de datos: {config.contactEmail}.
                  </p>
                </div>
              ) : (
                <div className="text-sm text-[var(--text-secondary)] space-y-3 leading-relaxed">
                  <p>
                    Al adquirir <strong>Equilibrio Lite Excel</strong>, GROWy te otorga una{' '}
                    <strong>licencia personal, única e intransferible</strong> para gestionar tu propio negocio. Cada archivo incluye tu nombre completo y código de licencia único.
                  </p>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
