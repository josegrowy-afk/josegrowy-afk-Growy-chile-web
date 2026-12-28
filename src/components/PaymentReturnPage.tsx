import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  fetchOrderStatus,
  type PublicExcelDeliveryStatus,
  type PublicOrderStatus,
} from '../services/mercadoPagoOrdersClient';
import { BackdropBlobs, GlassCard } from './design-system';
import { GrowyMascot } from './GrowyMascot';
import { GrowyLogoMark } from './GrowyMotifs';

export type PaymentReturnRouteKind = 'exito' | 'error' | 'pendiente';

interface PaymentReturnPageProps {
  routeKind: PaymentReturnRouteKind;
  onGoHome: () => void;
}

/**
 * Páginas de retorno: /pago/exito, /pago/error y /pago/pendiente.
 * Nunca confían en parámetros de estado de la URL: consultan siempre el estado real
 * en el servidor mediante GET /api/pedidos/:id/estado (sin datos personales).
 */
export const PaymentReturnPage: React.FC<PaymentReturnPageProps> = ({
  routeKind,
  onGoHome,
}) => {
  const [orderId] = useState<string>(() => {
    try {
      const qs = new URLSearchParams(window.location.search);
      return (qs.get('pedido') || qs.get('external_reference') || '').trim();
    } catch {
      return '';
    }
  });

  const [estado, setEstado] = useState<PublicOrderStatus | null>(null);
  const [hasExcel, setHasExcel] = useState(false);
  const [deliveryStatus, setDeliveryStatus] = useState<PublicExcelDeliveryStatus>('no_aplica');
  const [loading, setLoading] = useState<boolean>(Boolean(orderId));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshStatus = useCallback(
    async (silent = false) => {
      if (!orderId) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setErrorMsg(null);
      try {
        const result = await fetchOrderStatus(orderId);
        setEstado(result.estado);
        setHasExcel(result.hasExcel);
        setDeliveryStatus(result.deliveryStatus);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No pudimos consultar el estado de tu pedido en este momento.'
        );
      } finally {
        setLoading(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    if (!orderId) return;
    void refreshStatus(false);
  }, [orderId, refreshStatus]);

  // Sondeo breve si el servidor todavía reporta "pendiente" mientras llega el webhook
  useEffect(() => {
    if (!orderId || estado !== 'pendiente') return;
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      if (attempts > 6) {
        window.clearInterval(timer);
        return;
      }
      void refreshStatus(true);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [orderId, estado, refreshStatus]);

  // El contenido mostrado SIEMPRE obedece al estado real devuelto por el servidor
  const isPaid = estado === 'pagado';
  const isRejectedOrError = estado === 'rechazado' || estado === 'error' || Boolean(errorMsg);
  const isPending = estado === 'pendiente' && !isRejectedOrError;

  const title = !orderId
    ? 'No encontramos el número de tu pedido'
    : loading && !estado
      ? 'Confirmando tu pago con el servidor...'
      : isPaid
        ? '¡Pago confirmado!'
        : isPending
          ? 'Tu pago está pendiente de confirmación'
          : routeKind === 'error' && !estado
            ? 'No se completó el pago'
            : 'No pudimos confirmar tu pago';

  const description = !orderId
    ? 'Vuelve al inicio para revisar tu cuenta o iniciar una nueva compra en Mercado Pago.'
    : loading && !estado
      ? 'Estamos verificando el estado real del pedido en nuestra base de datos. Solo toma un momento.'
      : isPaid
        ? 'Tu pedido quedó marcado como pagado correctamente en nuestro servidor. Ya puedes volver a GROWy.'
        : isPending
          ? 'Mercado Pago aún está acreditando el movimiento. Apenas llegue la confirmación oficial, este estado cambiará a pagado.'
          : errorMsg ||
            'El pedido no figura como pagado en nuestro servidor. Si el cobro se realizó en tu banco, espera unos minutos y vuelve a consultar.';

  const mascotPose = isPaid
    ? 'feliz'
    : isPending || (loading && !estado)
      ? 'investigando'
      : 'sorprendido';

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 sm:p-6 overflow-hidden">
      <BackdropBlobs />
      <GlassCard className="relative z-10 w-full max-w-lg p-6 sm:p-8 text-center space-y-5">
        <GrowyLogoMark size="md" className="mx-auto" />

        <GrowyMascot
          pose={mascotPose}
          size="md"
          priority
          animate="pop"
          className="mx-auto"
          alt="Mascota de GROWy mostrando el estado de tu pago"
        />

        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border border-[var(--ink-border)] bg-[var(--bg-soft-alt)] text-[var(--text-primary)] mx-auto">
          {loading && !estado ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isPaid ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--pos-text)]" />
          ) : isPending ? (
            <Clock3 className="w-3.5 h-3.5 text-[var(--sec-text)]" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 text-[var(--danger-text)]" />
          )}
          <span>
            {estado
              ? `Estado del pedido: ${estado}`
              : loading
                ? 'Consultando servidor...'
                : 'Sin estado confirmado'}
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
            {title}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{description}</p>
        </div>

        {isPaid && hasExcel && (
          <div
            className={`p-4 rounded-[20px] border text-left space-y-2 text-xs leading-relaxed ${
              deliveryStatus === 'entregada'
                ? 'bg-[var(--pos-soft)] border-[var(--pos-border)] text-[var(--text-primary)]'
                : 'bg-[var(--sec-soft)] border-[var(--sec-border)] text-[var(--text-primary)]'
            }`}
          >
            <p className="font-bold text-sm">
              {deliveryStatus === 'entregada'
                ? '¡Enviamos tu Equilibrio Lite Excel por correo!'
                : 'Tu pago está confirmado · entrega de Excel en curso'}
            </p>
            <p>
              {deliveryStatus === 'entregada'
                ? 'Revisa la bandeja de entrada del correo que ingresaste al comprar (y también las carpetas Spam, Correo no deseado o Promociones). El mensaje incluye tu archivo personalizado y un enlace seguro de descarga.'
                : 'Tu pedido sigue registrado como pagado, pero la entrega por correo quedó marcada como entrega pendiente. Si no ves el correo en unos minutos (revisa también Spam o Promociones), nuestro equipo podrá reintentar el envío de inmediato.'}
            </p>
            <p className="text-[var(--text-secondary)]">
              Si necesitas ayuda o quieres confirmar la dirección de entrega, escríbenos a{' '}
              <strong className="text-[var(--text-primary)]">jose.growy@gmail.com</strong> indicando
              el número de tu pedido.
            </p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
          {orderId && !isPaid && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void refreshStatus(false)}
              className="min-h-[44px] px-5 rounded-full border border-[var(--ink-border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-soft)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar estado</span>
            </button>
          )}
          <button
            type="button"
            onClick={onGoHome}
            style={{
              backgroundColor: 'var(--btn-navy-bg)',
              color: 'var(--btn-navy-text)',
            }}
            className="min-h-[44px] px-6 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:opacity-92 transition-opacity cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver a GROWy</span>
          </button>
        </div>
      </GlassCard>
    </div>
  );
};
