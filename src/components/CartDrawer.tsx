import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  FileSpreadsheet,
  Lock,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { calculatePlanComparisonFromConfig } from '../finance/phase1Insights';
import {
  BILLING_DAY_OPTIONS,
  calculateDiscountedClp,
  formatClp,
  getPersonalBudgetPricing,
  normalizeCouponCode,
} from '../finance/subscription';
import {
  createCartCheckoutSession,
  trackFunnelStepOncePerSession,
  validateDiscountCoupon,
} from '../firebase/services';
import type { AppConfig, BillingDay, CartItemId, UserProfile } from '../types/finance';
import { useCart } from './CartContext';
import { EquilibrioProductIcon } from './GrowyMotifs';
import { GROWY_EASE } from './MotionPrimitives';

export const REOPEN_CART_AFTER_AUTH_KEY = 'growy_reopen_cart_after_auth';

interface CartButtonProps {
  compact?: boolean;
}

export const CartButton: React.FC<CartButtonProps> = ({ compact = false }) => {
  const { itemCount, openCart } = useCart();

  return (
    <button
      type="button"
      onClick={openCart}
      aria-label={`Abrir carrito de compra (${itemCount} producto${itemCount === 1 ? '' : 's'})`}
      title="Carrito de compra"
      className={`relative min-h-[38px] ${
        compact ? 'min-w-[38px] px-2.5' : 'px-3.5'
      } rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[#F4D8E2]/55 dark:hover:bg-[#372A57] text-[var(--text-primary)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-border)]`}
    >
      <ShoppingBag className="w-4 h-4 shrink-0 text-[var(--editorial-crimson)]" />
      {!compact && <span className="hidden sm:inline whitespace-nowrap">Carrito</span>}
      {itemCount > 0 && (
        <span
          style={{
            backgroundColor: '#F5BE49',
            color: '#18131D',
          }}
          className="min-w-[18px] h-[18px] px-1 rounded-full border border-[#18131D] font-mono tabular-nums text-[10px] font-extrabold inline-flex items-center justify-center"
        >
          {itemCount}
        </span>
      )}
    </button>
  );
};

interface CartDrawerProps {
  config: AppConfig;
  isSignedIn: boolean;
  profile: UserProfile | null;
  onRequestLoginForCart: () => void;
  onOpenLicenseTerms: () => void;
  onOpenPrivacy: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  config,
  isSignedIn,
  profile,
  onRequestLoginForCart,
  onOpenLicenseTerms,
  onOpenPrivacy,
}) => {
  const {
    items,
    appliedCoupon,
    isOpen,
    addItem,
    removeItem,
    closeCart,
    setAppliedCoupon,
  } = useCart();

  const planSummary = useMemo(() => calculatePlanComparisonFromConfig(config), [config]);
  const pbPricing = useMemo(() => getPersonalBudgetPricing(config), [config]);
  const excelBaseClp = Math.max(100, Math.round(Number(config.excelPriceAmount) || 4990));
  const excelProductName = config.excelProductName || 'Equilibrio Lite Excel';
  const excelEnabled = config.excelActive !== false;

  const hasMonthly = items.includes('equilibrio_monthly');
  const hasAnnual = items.includes('equilibrio_annual');
  const hasEquilibrio = hasMonthly || hasAnnual;
  const hasExcel = items.includes('excel_lite');
  const hasPersonalBudget = items.includes('personal_budget');
  const requiresAuth = hasEquilibrio || hasPersonalBudget;

  const [couponInput, setCouponInput] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [billingDay, setBillingDay] = useState<BillingDay>(
    profile?.billingDay === 5 || profile?.billingDay === 15 || profile?.billingDay === 30
      ? profile.billingDay
      : 5
  );
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerEmailConfirm, setBuyerEmailConfirm] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.billingDay === 5 || profile?.billingDay === 15 || profile?.billingDay === 30) {
      setBillingDay(profile.billingDay);
    }
    if (profile?.displayName && !buyerName) {
      setBuyerName(profile.displayName);
    }
    if (profile?.email && !buyerEmail) {
      setBuyerEmail(profile.email);
      setBuyerEmailConfirm(profile.email);
    }
  }, [profile?.billingDay, profile?.displayName, profile?.email]);

  const lines = useMemo(() => {
    return items.map((id) => {
      const base =
        id === 'equilibrio_annual'
          ? planSummary.annualPriceClp
          : id === 'equilibrio_monthly'
            ? planSummary.monthlyPriceClp
            : id === 'personal_budget'
              ? pbPricing.priceClp
              : excelBaseClp;
      const calc = calculateDiscountedClp(base, appliedCoupon?.discountPercent);
      return {
        id,
        title:
          id === 'equilibrio_annual'
            ? 'GROWy Equilibrio · Plan Anual'
            : id === 'equilibrio_monthly'
              ? 'GROWy Equilibrio · Plan Mensual'
              : id === 'personal_budget'
                ? 'Presupuesto Personal · Creadores'
                : excelProductName,
        subtitle:
          id === 'equilibrio_annual'
            ? '12 meses completos · máx. 2 empresas'
            : id === 'equilibrio_monthly'
              ? 'Acceso mensual · máx. 2 empresas'
              : id === 'personal_budget'
                ? 'Suscripción mensual · finanzas del dueño pyme'
                : 'Pago único · entrega por correo',
        baseClp: calc.subtotalClp,
        finalClp: calc.finalClp,
        discountClp: calc.discountClp,
      };
    });
  }, [items, planSummary, pbPricing.priceClp, excelBaseClp, excelProductName, appliedCoupon]);

  const subtotalClp = useMemo(
    () => lines.reduce((sum, l) => sum + l.baseClp, 0),
    [lines]
  );
  const totalClp = useMemo(() => lines.reduce((sum, l) => sum + l.finalClp, 0), [lines]);
  const discountClp = Math.max(0, subtotalClp - totalClp);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeCouponCode(couponInput);
    if (!normalized) {
      setCouponFeedback({ type: 'err', text: 'Escribe tu código de cupón.' });
      return;
    }
    setCouponBusy(true);
    setCouponFeedback(null);
    setCheckoutError(null);
    try {
      const check = await validateDiscountCoupon(normalized);
      if (!check.valid || !check.coupon) {
        setCouponFeedback({
          type: 'err',
          text: check.message || 'Ese cupón no es válido o está desactivado.',
        });
        return;
      }
      setAppliedCoupon(check.coupon);
      setCouponInput('');
      setCouponFeedback({
        type: 'ok',
        text: `Cupón ${check.coupon.code} aplicado (-${check.coupon.discountPercent}% de descuento).`,
      });
    } catch {
      setCouponFeedback({
        type: 'err',
        text: 'No pudimos validar tu cupón en este momento.',
      });
    } finally {
      setCouponBusy(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponFeedback(null);
    setCheckoutError(null);
  };

  const handleStartLoginFromCart = () => {
    try {
      sessionStorage.setItem(REOPEN_CART_AFTER_AUTH_KEY, '1');
    } catch {
      // Ignorar
    }
    closeCart();
    onRequestLoginForCart();
  };

  const handleCheckout = async () => {
    setCheckoutError(null);
    if (items.length === 0) return;

    if (requiresAuth && !isSignedIn) {
      handleStartLoginFromCart();
      return;
    }

    if (hasExcel) {
      const cleanName = buyerName.trim();
      const cleanEmail = buyerEmail.trim().toLowerCase();
      const cleanConfirm = buyerEmailConfirm.trim().toLowerCase();
      if (cleanName.length < 2 || cleanName.length > 100) {
        setCheckoutError(
          'Ingresa tu nombre completo (2 a 100 caracteres) para emitir tu licencia de Equilibrio Lite Excel.'
        );
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
        setCheckoutError('Ingresa un correo electrónico válido para enviarte la planilla Excel.');
        return;
      }
      if (cleanEmail !== cleanConfirm) {
        setCheckoutError('Los correos electrónicos ingresados no coinciden.');
        return;
      }
      if (!termsAccepted) {
        setCheckoutError(
          'Debes aceptar los Términos de licencia personal y la Política de privacidad.'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      void trackFunnelStepOncePerSession('payment', {
        source: 'landing',
        planType: hasAnnual ? 'annual' : 'monthly',
      });
      const res = await createCartCheckoutSession({
        items,
        couponCode: appliedCoupon?.code,
        billingDay: hasMonthly ? billingDay : undefined,
        buyerName: hasExcel ? buyerName.trim() : profile?.displayName,
        buyerEmail: hasExcel ? buyerEmail.trim().toLowerCase() : profile?.email,
        buyerEmailConfirm: hasExcel ? buyerEmailConfirm.trim().toLowerCase() : undefined,
        termsAccepted: hasExcel ? termsAccepted : true,
      });
      if (res.checkoutUrl && typeof window !== 'undefined') {
        window.location.assign(res.checkoutUrl);
      }
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'No pudimos preparar tu pago en este momento. Intenta nuevamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
          onClick={closeCart}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-drawer-title"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: GROWY_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full growy-solid border-l border-[var(--border-hairline)] flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="p-5 sm:p-6 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-soft-border)] flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5 text-[var(--accent-strong)]" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="cart-drawer-title"
                    className="font-display text-xl font-extrabold text-[var(--text-primary)] tracking-tight"
                  >
                    Carrito de compra
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {items.length === 0
                      ? 'Aún no agregas productos'
                      : `${items.length} producto${items.length === 1 ? '' : 's'} seleccionado${items.length === 1 ? '' : 's'}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCart}
                aria-label="Cerrar carrito"
                className="min-w-[40px] min-h-[40px] rounded-full hover:bg-[var(--bg-soft)] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5 text-[var(--text-primary)]" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {items.length === 0 ? (
                <div className="py-6 space-y-5">
                  <div className="p-5 rounded-[24px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] text-center space-y-2">
                    <p className="font-display text-lg font-bold text-[var(--text-primary)]">
                      Tu carrito está vacío
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      Elige el producto que mejor se adapte a tu momento y activa un cupón de
                      descuento al pagar.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--sec-text)]">
                      Agregar al carrito
                    </p>
                    <button
                      type="button"
                      onClick={() => addItem('equilibrio_annual')}
                      className="w-full p-4 rounded-[22px] border border-[var(--pos-border)] bg-[var(--pos-soft)]/50 hover:bg-[var(--pos-soft)] text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <EquilibrioProductIcon size="xs" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--text-primary)]">
                            Equilibrio · Plan Anual
                          </p>
                          <p className="text-xs text-[var(--text-secondary)]">
                            12 meses · hasta 2 empresas
                          </p>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-sm font-bold text-[var(--pos-text)] shrink-0">
                        {planSummary.annualPriceFormatted}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => addItem('equilibrio_monthly')}
                      className="w-full p-4 rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-soft-alt)] text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <EquilibrioProductIcon size="xs" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--text-primary)]">
                            Equilibrio · Plan Mensual
                          </p>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Suscripción mes a mes · hasta 2 empresas
                          </p>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-sm font-bold text-[var(--text-primary)] shrink-0">
                        {planSummary.monthlyPriceFormatted}
                      </span>
                    </button>

                    {excelEnabled && (
                      <button
                        type="button"
                        onClick={() => addItem('excel_lite')}
                        className="w-full p-4 rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-soft-alt)] text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-xl bg-[var(--sec-soft)] border border-[var(--sec-border)] flex items-center justify-center shrink-0">
                            <FileSpreadsheet className="w-4 h-4 text-[var(--sec-text)]" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[var(--text-primary)]">
                              {excelProductName}
                            </p>
                            <p className="text-xs text-[var(--text-secondary)]">
                              Pago único · envío automático
                            </p>
                          </div>
                        </div>
                        <span className="font-mono tabular-nums text-sm font-bold text-[var(--text-primary)] shrink-0">
                          {formatClp(excelBaseClp)}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => addItem('personal_budget')}
                      className="w-full p-4 rounded-[22px] border border-[var(--sec-border)] bg-[var(--sec-soft)]/50 hover:bg-[var(--sec-soft)] text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-xl bg-[var(--bg-surface)] border border-[var(--sec-border)] flex items-center justify-center shrink-0">
                          <Wallet className="w-4 h-4 text-[var(--sec-text)]" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--text-primary)]">
                            Presupuesto Personal · Creadores
                          </p>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Suscripción mensual · Producto 02
                          </p>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-sm font-bold text-[var(--sec-text)] shrink-0">
                        {formatClp(pbPricing.priceClp)}/mes
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Productos seleccionados */}
                  <div className="space-y-3">
                    {lines.map((line) => (
                      <div
                        key={line.id}
                        className="p-4 rounded-[22px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                              {line.title}
                            </p>
                            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                              {line.subtitle}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(line.id)}
                            aria-label={`Quitar ${line.title}`}
                            className="min-w-[34px] min-h-[34px] rounded-full hover:bg-[var(--danger-soft)] text-[var(--danger-text)] flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-hairline)]">
                          {line.id === 'equilibrio_monthly' || line.id === 'equilibrio_annual' ? (
                            <div className="inline-flex items-center gap-1 p-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px]">
                              <button
                                type="button"
                                onClick={() => addItem('equilibrio_monthly')}
                                className={`px-2.5 py-1 rounded-full font-bold cursor-pointer transition-colors ${
                                  hasMonthly
                                    ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)]'
                                    : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                Mensual
                              </button>
                              <button
                                type="button"
                                onClick={() => addItem('equilibrio_annual')}
                                className={`px-2.5 py-1 rounded-full font-bold cursor-pointer transition-colors ${
                                  hasAnnual
                                    ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)]'
                                    : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                Anual
                              </button>
                            </div>
                          ) : line.id === 'personal_budget' ? (
                            <span className="text-[11px] font-semibold text-[var(--sec-text)]">
                              Suscripción mensual
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-[var(--sec-text)]">
                              Pago único
                            </span>
                          )}

                          <div className="text-right font-mono tabular-nums">
                            {appliedCoupon && line.discountClp > 0 ? (
                              <div className="flex items-baseline gap-1.5 justify-end">
                                <span className="text-xs line-through text-[var(--text-secondary)]">
                                  {formatClp(line.baseClp)}
                                </span>
                                <span className="text-sm font-extrabold text-[var(--pos-text)]">
                                  {formatClp(line.finalClp)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-sm font-extrabold text-[var(--text-primary)]">
                                {formatClp(line.finalClp)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}

                    {/* Sugerencia rápida para agregar producto complementario */}
                    <div className="flex flex-wrap gap-2">
                      {!hasEquilibrio && (
                        <button
                          type="button"
                          onClick={() => addItem('equilibrio_annual')}
                          className="min-h-[36px] px-3.5 rounded-full border border-[var(--sec-border)] bg-[var(--sec-soft)]/50 text-xs font-bold text-[var(--sec-text)] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--sec-soft)] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Sumar Equilibrio</span>
                        </button>
                      )}
                      {!hasExcel && excelEnabled && (
                        <button
                          type="button"
                          onClick={() => addItem('excel_lite')}
                          className="min-h-[36px] px-3.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-soft-alt)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-soft)] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Sumar {excelProductName}</span>
                        </button>
                      )}
                      {!hasPersonalBudget && (
                        <button
                          type="button"
                          onClick={() => addItem('personal_budget')}
                          className="min-h-[36px] px-3.5 rounded-full border border-[var(--sec-border)] bg-[var(--sec-soft)]/50 text-xs font-bold text-[var(--sec-text)] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--sec-soft)] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Sumar Presupuesto Personal ({formatClp(pbPricing.priceClp)}/mes)</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Cupón de descuento (50% o 15%) */}
                  <div className="p-4 rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                        <Tag className="w-3.5 h-3.5 text-[var(--accent-strong)]" />
                        <span>Cupón de descuento</span>
                      </span>
                      {appliedCoupon && (
                        <button
                          type="button"
                          onClick={handleRemoveCoupon}
                          className="text-xs font-semibold text-[var(--danger-text)] hover:underline cursor-pointer"
                        >
                          Quitar cupón
                        </button>
                      )}
                    </div>

                    {appliedCoupon ? (
                      <div className="p-3 rounded-2xl bg-[var(--pos-soft)] border border-[var(--pos-border)] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-extrabold text-[var(--pos-text)]">
                            {appliedCoupon.code} · -{appliedCoupon.discountPercent}% dcto
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            Se aplicará automáticamente al total en Mercado Pago.
                          </p>
                        </div>
                        <Check className="w-4 h-4 text-[var(--pos-text)] shrink-0" />
                      </div>
                    ) : (
                      <form onSubmit={handleApplyCoupon} className="flex gap-2">
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => {
                            setCouponInput(e.target.value.toUpperCase());
                            setCouponFeedback(null);
                          }}
                          placeholder="Ej. PYME50 o BIENVENIDA15"
                          className="boho-input flex-1 font-mono uppercase text-xs !py-2 !min-h-[40px]"
                        />
                        <button
                          type="submit"
                          disabled={couponBusy}
                          className="min-h-[40px] px-4 rounded-full border border-[var(--sec-border)] bg-[var(--sec-soft)] text-[var(--sec-text)] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 hover:opacity-90"
                        >
                          {couponBusy ? 'Validando...' : 'Activar'}
                        </button>
                      </form>
                    )}

                    {couponFeedback && (
                      <p
                        className={`text-xs font-semibold ${
                          couponFeedback.type === 'ok'
                            ? 'text-[var(--pos-text)]'
                            : 'text-[var(--danger-text)]'
                        }`}
                      >
                        {couponFeedback.text}
                      </p>
                    )}
                  </div>

                  {/* Requisitos para productos con cuenta vinculada (Equilibrio y/o Presupuesto Personal) */}
                  {requiresAuth && (
                    <div className="p-4 rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-soft-alt)] space-y-3">
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        Vinculación de tu cuenta GROWy
                      </p>
                      {isSignedIn && profile ? (
                        <div className="space-y-2.5">
                          <p className="text-xs text-[var(--pos-text)] font-semibold flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>Cuenta conectada: {profile.email}</span>
                          </p>
                          {hasMonthly && (
                            <div className="space-y-1.5">
                              <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                                Elige tu día de pago mensual:
                              </span>
                              <div className="grid grid-cols-3 gap-2">
                                {BILLING_DAY_OPTIONS.map((day) => {
                                  const active = billingDay === day;
                                  return (
                                    <button
                                      key={day}
                                      type="button"
                                      onClick={() => setBillingDay(day)}
                                      style={
                                        active
                                          ? {
                                              backgroundColor: 'var(--btn-navy-bg)',
                                              color: 'var(--btn-navy-text)',
                                            }
                                          : undefined
                                      }
                                      className={`min-h-[38px] rounded-2xl border font-mono text-xs font-bold cursor-pointer ${
                                        active
                                          ? 'border-transparent'
                                          : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-primary)]'
                                      }`}
                                    >
                                      Día {day}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            Para activar automáticamente tu suscripción tras pagar, inicia sesión o
                            crea tu cuenta primero. Tu carrito se mantendrá guardado.
                          </p>
                          <button
                            type="button"
                            onClick={handleStartLoginFromCart}
                            className="w-full min-h-[42px] px-4 rounded-full border border-[var(--sec-border)] bg-[var(--bg-surface)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--sec-soft)]"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Iniciar sesión para vincular suscripción</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Datos obligatorios si Equilibrio Lite Excel está en el carrito */}
                  {hasExcel && (
                    <div className="p-4 rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-soft-alt)] space-y-3">
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        Datos de entrega y licencia para {excelProductName}
                      </p>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1 text-[var(--text-secondary)]">
                          Nombre completo
                        </label>
                        <input
                          type="text"
                          placeholder="Ej. Camila Rojas Soto"
                          value={buyerName}
                          onChange={(e) => setBuyerName(e.target.value)}
                          className="boho-input w-full text-xs !py-2 !min-h-[40px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1 text-[var(--text-secondary)]">
                          Correo donde enviaremos tu planilla
                        </label>
                        <input
                          type="email"
                          placeholder="tu@correo.cl"
                          value={buyerEmail}
                          onChange={(e) => setBuyerEmail(e.target.value)}
                          className="boho-input w-full text-xs !py-2 !min-h-[40px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1 text-[var(--text-secondary)]">
                          Confirma tu correo electrónico
                        </label>
                        <input
                          type="email"
                          placeholder="Repite tu correo"
                          value={buyerEmailConfirm}
                          onChange={(e) => setBuyerEmailConfirm(e.target.value)}
                          className="boho-input w-full text-xs !py-2 !min-h-[40px]"
                        />
                      </div>
                      <label className="flex items-start gap-2 text-[11px] text-[var(--text-secondary)] cursor-pointer leading-relaxed">
                        <input
                          type="checkbox"
                          checked={termsAccepted}
                          onChange={(e) => setTermsAccepted(e.target.checked)}
                          className="w-4 h-4 mt-0.5 accent-[var(--accent-strong)] shrink-0"
                        />
                        <span>
                          Acepto los{' '}
                          <button
                            type="button"
                            onClick={onOpenLicenseTerms}
                            className="underline font-bold text-[var(--text-primary)] cursor-pointer"
                          >
                            Términos de licencia personal
                          </button>{' '}
                          y la{' '}
                          <button
                            type="button"
                            onClick={onOpenPrivacy}
                            className="underline font-bold text-[var(--text-primary)] cursor-pointer"
                          >
                            Política de privacidad
                          </button>
                          .
                        </span>
                      </label>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer resumen + botón de pago */}
            {items.length > 0 && (
              <div className="p-5 sm:p-6 border-t border-[var(--border-hairline)] bg-[var(--bg-soft-alt)] space-y-3.5 shrink-0">
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[var(--text-secondary)]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatClp(subtotalClp)}</span>
                  </div>
                  {appliedCoupon && discountClp > 0 && (
                    <div className="flex items-center justify-between text-[var(--pos-text)] font-semibold">
                      <span>
                        Descuento cupón {appliedCoupon.code} (-{appliedCoupon.discountPercent}%)
                      </span>
                      <span className="font-mono tabular-nums">-{formatClp(discountClp)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-hairline)] text-sm font-extrabold text-[var(--text-primary)]">
                    <span>Total a pagar</span>
                    <span className="font-mono tabular-nums text-lg">
                      {formatClp(totalClp)} CLP
                    </span>
                  </div>
                </div>

                {checkoutError && (
                  <div className="p-3 rounded-2xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-xs font-semibold text-[var(--danger-text)] flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{checkoutError}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCheckout()}
                  style={{
                    backgroundColor: 'var(--btn-navy-bg)',
                    color: 'var(--btn-navy-text)',
                  }}
                  className="w-full min-h-[48px] px-6 rounded-full text-sm font-bold inline-flex items-center justify-center gap-2 hover:opacity-92 transition-opacity cursor-pointer disabled:opacity-60 shadow-xs"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {submitting
                      ? 'Preparando Mercado Pago...'
                      : requiresAuth && !isSignedIn
                        ? 'Iniciar sesión para pagar'
                        : `Pagar ${formatClp(totalClp)} en Mercado Pago`}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
