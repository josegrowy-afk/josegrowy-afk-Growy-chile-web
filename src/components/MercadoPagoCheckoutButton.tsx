import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, ExternalLink, Loader2, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  isValidBuyerEmail,
  navigateToMercadoPagoCheckout,
  requestMercadoPagoOrderCheckout,
  type MercadoPagoCheckoutItemInput,
} from '../services/mercadoPagoOrdersClient';
import { GROWY_EASE } from './MotionPrimitives';

interface MercadoPagoCheckoutButtonProps {
  items: MercadoPagoCheckoutItemInput[];
  /** Email precargado (por ejemplo, desde la sesión del usuario o formulario) */
  defaultEmail?: string;
  /** Etiqueta del botón */
  label?: string;
  /** Sub-variante visual alineada al sistema de diseño de GROWy */
  variant?: 'navy' | 'soft';
  size?: 'sm' | 'md';
  disabled?: boolean;
  fullWidth?: boolean;
  /** Si true y ya hay defaultEmail válido, inicia el pago al clic sin pedir confirmar el correo */
  skipEmailPromptIfValid?: boolean;
  /** Validación adicional opcional antes de crear la orden (ej. aceptar términos) */
  onBeforeCheckout?: () => string | null;
  onSuccess?: (info: { checkoutUrl: string; openedInNewTab: boolean }) => void;
  className?: string;
}

/**
 * Botón único "Pagar con Mercado Pago" conectado a POST /api/checkout (API de Orders).
 * - Pide el correo del comprador antes de iniciar el pago.
 * - Muestra carga, bloquea doble clic y maneja errores con claridad.
 * - Si la app corre dentro de un iframe, abre checkout_url en una pestaña nueva
 *   y deja un enlace directo visible por si el navegador bloquea la ventana.
 */
export const MercadoPagoCheckoutButton: React.FC<MercadoPagoCheckoutButtonProps> = ({
  items,
  defaultEmail = '',
  label = 'Pagar con Mercado Pago',
  variant = 'navy',
  size = 'md',
  disabled = false,
  fullWidth = false,
  skipEmailPromptIfValid = false,
  onBeforeCheckout,
  onSuccess,
  className = '',
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [emailInput, setEmailInput] = useState(defaultEmail);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newTabCheckoutUrl, setNewTabCheckoutUrl] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (defaultEmail && !emailInput) {
      setEmailInput(defaultEmail);
    }
  }, [defaultEmail, emailInput]);

  const executeCheckout = async (rawEmail: string) => {
    if (inFlightRef.current || loading) return;
    setError(null);
    setNewTabCheckoutUrl(null);

    if (onBeforeCheckout) {
      const validationMsg = onBeforeCheckout();
      if (validationMsg) {
        setError(validationMsg);
        return;
      }
    }

    const cleanEmail = rawEmail.trim().toLowerCase();
    if (!isValidBuyerEmail(cleanEmail)) {
      setError('Ingresa un correo electrónico válido para continuar.');
      return;
    }

    inFlightRef.current = true;
    setLoading(true);
    try {
      const { checkout_url } = await requestMercadoPagoOrderCheckout({
        items,
        email: cleanEmail,
      });

      const { openedInNewTab } = navigateToMercadoPagoCheckout(checkout_url);
      if (openedInNewTab) {
        setNewTabCheckoutUrl(checkout_url);
      }
      onSuccess?.({ checkoutUrl: checkout_url, openedInNewTab });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No pudimos conectar con Mercado Pago. Intenta nuevamente.'
      );
      if (!modalOpen) {
        setModalOpen(true);
      }
    } finally {
      setLoading(false);
      inFlightRef.current = false;
    }
  };

  const handlePrimaryClick = () => {
    if (disabled || loading || inFlightRef.current) return;
    setError(null);
    setNewTabCheckoutUrl(null);

    if (onBeforeCheckout) {
      const validationMsg = onBeforeCheckout();
      if (validationMsg) {
        setError(validationMsg);
        setModalOpen(true);
        return;
      }
    }

    const candidateEmail = (defaultEmail || emailInput).trim();
    if (skipEmailPromptIfValid && isValidBuyerEmail(candidateEmail)) {
      void executeCheckout(candidateEmail);
      return;
    }

    setEmailInput(candidateEmail);
    setModalOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeCheckout(emailInput);
  };

  const sizeClass =
    size === 'sm' ? 'min-h-[42px] px-4 py-2 text-xs' : 'min-h-[48px] px-6 py-2.5 text-sm';

  const variantClass =
    variant === 'navy'
      ? 'hover:opacity-92 shadow-xs'
      : 'border border-[var(--ink-border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-soft)] text-[var(--text-primary)]';

  return (
    <>
      <button
        type="button"
        disabled={disabled || loading}
        onClick={handlePrimaryClick}
        style={
          variant === 'navy'
            ? { backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }
            : undefined
        }
        className={`${fullWidth ? 'w-full' : ''} ${sizeClass} ${variantClass} rounded-full font-bold inline-flex items-center justify-center gap-2 transition-opacity cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
        ) : (
          <ShieldCheck className="w-4 h-4 shrink-0" />
        )}
        <span>{loading ? 'Abriendo Mercado Pago...' : label}</span>
        {!loading && <ArrowRight className="w-4 h-4 shrink-0" />}
      </button>

      {newTabCheckoutUrl && !modalOpen && (
        <a
          href={newTabCheckoutUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[var(--accent-strong)] underline"
        >
          <span>Abrir checkout de Mercado Pago en nueva pestaña</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
      )}

      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => !loading && setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mp-checkout-email-title"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.2, ease: GROWY_EASE }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleFormSubmit}
              className="w-full max-w-md rounded-[28px] bg-[var(--bg-surface)] border border-[var(--ink-border)] shadow-xl p-6 space-y-4 text-left"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="growy-eyebrow-serif text-xs uppercase text-[var(--editorial-crimson)]">
                    Pago directo · Chile (CLP)
                  </p>
                  <h3
                    id="mp-checkout-email-title"
                    className="font-display text-lg font-extrabold text-[var(--text-primary)] leading-tight"
                  >
                    Pagar con Mercado Pago
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setModalOpen(false)}
                  aria-label="Cerrar"
                  className="w-8 h-8 rounded-full border border-[var(--border-hairline)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Ingresa tu correo electrónico para recibir tu comprobante y continuar de forma
                segura en Mercado Pago.
                {items.some((i) => i.id === 'equilibrio_annual') && (
                  <>
                    {' '}
                    <strong className="text-[var(--text-primary)]">
                      Pago único por 12 meses, sin renovación automática (no se renueva solo).
                    </strong>
                  </>
                )}
              </p>

              <div className="space-y-1.5">
                <label
                  htmlFor="mp-buyer-email-input"
                  className="block text-xs font-bold text-[var(--text-primary)]"
                >
                  Correo electrónico
                </label>
                <input
                  id="mp-buyer-email-input"
                  type="email"
                  required
                  autoFocus
                  autoComplete="email"
                  placeholder="tucorreo@ejemplo.cl"
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    if (error) setError(null);
                  }}
                  disabled={loading}
                  className="boho-input w-full"
                />
              </div>

              {error && (
                <div className="p-3 rounded-2xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-xs font-semibold text-[var(--danger-text)] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {newTabCheckoutUrl && (
                <div className="p-3 rounded-2xl bg-[var(--pos-soft)] border border-[var(--pos-border)] text-xs text-[var(--text-primary)] space-y-2">
                  <p className="font-semibold">
                    Abrimos Mercado Pago en una pestaña nueva para tu seguridad.
                  </p>
                  <a
                    href={newTabCheckoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold text-[var(--pos-text)] underline"
                  >
                    <span>Si no se abrió, haz clic aquí para pagar</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-soft-alt)] text-xs font-bold text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    backgroundColor: 'var(--btn-navy-bg)',
                    color: 'var(--btn-navy-text)',
                  }}
                  className="flex-1 min-h-[44px] px-5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:opacity-92 transition-opacity cursor-pointer disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>{loading ? 'Generando orden...' : 'Continuar a Mercado Pago'}</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
