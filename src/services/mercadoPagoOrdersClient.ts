import { auth } from '../firebase/client';

/**
 * Productos habilitados para Checkout Pro Orders API (POST /api/checkout).
 * Nota: equilibrio_monthly utiliza débito automático mensual vía /api/payments/mercadopago-subscription.
 */
export type MercadoPagoCheckoutItemId =
  | 'equilibrio_annual'
  | 'excel_lite'
  | 'personal_budget';

export interface MercadoPagoCheckoutItemInput {
  id: MercadoPagoCheckoutItemId;
  quantity: number;
}

export type PublicOrderStatus = 'pendiente' | 'pagado' | 'rechazado' | 'error';
export type PublicExcelDeliveryStatus =
  | 'no_aplica'
  | 'pendiente_pago'
  | 'entrega_pendiente'
  | 'entregada';

export interface PublicOrderStatusResponse {
  estado: PublicOrderStatus;
  hasExcel: boolean;
  deliveryStatus: PublicExcelDeliveryStatus;
}

export interface ServerAccessStatusResponse {
  ok: boolean;
  allowed: boolean;
  reason: string;
  isExpired: boolean;
  isLegacyExempt: boolean;
  hasActiveAutoDebit: boolean;
  hasPendingAutoDebit: boolean;
  serverDateISO: string;
  nextPaymentDueAt: string | null;
  planType: 'monthly' | 'annual';
  accessStatus: string;
  mpSubscriptionStatus: string;
  hasPreapprovalId: boolean;
}

export function isValidBuyerEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim().toLowerCase());
}

export function isRunningInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isSafeCheckoutHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Llama a POST /api/checkout enviando IDs de productos, cantidades, email y nombre opcional
 * (para personalizar la planilla Excel). El servidor calcula precios/total, guarda el pedido
 * en Firestore y devuelve exclusivamente { checkout_url }.
 */
export async function requestMercadoPagoOrderCheckout(params: {
  items: MercadoPagoCheckoutItemInput[];
  email: string;
  buyerName?: string;
}): Promise<{ checkout_url: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!isValidBuyerEmail(cleanEmail)) {
    throw new Error('Ingresa un correo electrónico válido para continuar.');
  }

  const sanitizedItems = params.items.map((item) => ({
    id: item.id,
    quantity: Math.max(1, Math.min(10, Math.round(Number(item.quantity) || 1))),
  }));
  if (sanitizedItems.length === 0) {
    throw new Error('Agrega al menos un producto para pagar.');
  }

  const requiresAuth = sanitizedItems.some(
    (item) => item.id === 'equilibrio_annual' || item.id === 'personal_budget'
  );

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken().catch(() => '');
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    } else if (requiresAuth) {
      throw new Error('Tu sesión expiró. Vuelve a iniciar sesión antes de pagar.');
    }
  } else if (requiresAuth) {
    throw new Error(
      'Debes iniciar sesión con tu cuenta antes de pagar Equilibrio Anual o Presupuesto Personal.'
    );
  }

  const body: Record<string, unknown> = {
    items: sanitizedItems,
    email: cleanEmail,
  };
  if (params.buyerName && params.buyerName.trim().length >= 2) {
    body.buyerName = params.buyerName.trim().slice(0, 120);
  }

  const response = await fetch('/api/checkout', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    checkout_url?: string;
    error?: string;
  };

  if (!response.ok || !payload.checkout_url || !isSafeCheckoutHttpsUrl(payload.checkout_url)) {
    throw new Error(
      payload.error || 'No pudimos iniciar el pago con Mercado Pago. Intenta nuevamente.'
    );
  }

  return { checkout_url: payload.checkout_url };
}

/**
 * Abre la URL de checkout de Mercado Pago.
 * Si la aplicación corre dentro de un iframe (vista previa), abre una pestaña nueva.
 */
export function navigateToMercadoPagoCheckout(checkoutUrl: string): {
  openedInNewTab: boolean;
} {
  if (!isSafeCheckoutHttpsUrl(checkoutUrl)) {
    throw new Error('El enlace de pago devuelto por Mercado Pago no es válido.');
  }

  if (isRunningInsideIframe()) {
    const link = document.createElement('a');
    link.href = checkoutUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return { openedInNewTab: true };
  }

  window.location.assign(checkoutUrl);
  return { openedInNewTab: false };
}

/**
 * Consulta el estado real del pedido y entrega no personal en GET /api/pedidos/:id/estado (sin PII).
 */
export async function fetchOrderStatus(orderId: string): Promise<PublicOrderStatusResponse> {
  const cleanId = orderId.trim();
  if (!cleanId) {
    throw new Error('No encontramos el identificador del pedido.');
  }

  const res = await fetch(`/api/pedidos/${encodeURIComponent(cleanId)}/estado`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });

  const data = (await res.json().catch(() => ({}))) as {
    estado?: PublicOrderStatus;
    hasExcel?: boolean;
    deliveryStatus?: PublicExcelDeliveryStatus;
    error?: string;
  };

  if (!res.ok || !data.estado) {
    throw new Error(data.error || 'No pudimos verificar el estado del pedido.');
  }

  return {
    estado: data.estado,
    hasExcel: Boolean(data.hasExcel),
    deliveryStatus: data.deliveryStatus ?? (data.hasExcel ? 'pendiente_pago' : 'no_aplica'),
  };
}

/**
 * Consulta el estado de vigencia y débito automático evaluado con la hora del servidor.
 */
export async function fetchServerAccessStatus(): Promise<ServerAccessStatusResponse | null> {
  if (!auth.currentUser) return null;
  const token = await auth.currentUser.getIdToken().catch(() => '');
  if (!token) return null;

  const res = await fetch('/api/account/access-status', {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as ServerAccessStatusResponse | null;
  return data?.ok ? data : null;
}

/**
 * Solicita al servidor cancelar el débito automático mensual activo en Mercado Pago.
 */
export async function cancelMercadoPagoSubscription(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!auth.currentUser) {
    throw new Error('Debes iniciar sesión para cancelar tu suscripción automática.');
  }
  const token = await auth.currentUser.getIdToken().catch(() => '');
  if (!token) {
    throw new Error('Tu sesión expiró. Vuelve a iniciar sesión para cancelar tu suscripción.');
  }

  const res = await fetch('/api/payments/mercadopago-subscription-cancel', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({}),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: string;
    error?: string;
  };

  if (!res.ok || !data.ok) {
    throw new Error(
      data.error ||
        'No pudimos cancelar la suscripción automática en este momento. También puedes cancelarla directamente en Mercado Pago → Suscripciones.'
    );
  }

  return {
    ok: true,
    message:
      data.message ||
      'Tu débito automático mensual fue cancelado. Mantendrás acceso hasta el término del período ya pagado.',
  };
}
