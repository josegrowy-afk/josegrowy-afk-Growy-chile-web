import crypto from 'node:crypto';
import type { Request } from 'express';
import {
  InvalidWebhookSignatureError,
  WebhookSignatureValidator,
} from 'mercadopago';
import {
  ANNUAL_PRICE_CLP,
  isComplimentaryClientEmail,
  MONTHLY_PRICE_CLP,
  PERSONAL_BUDGET_PRICE_CLP,
} from '../src/finance/subscription';
import {
  PRECIO_ANUAL_EQUILIBRIO,
  PRECIO_LITE_EXCEL,
} from '../src/data/productsCatalog';
import {
  fulfillExcelOrderIdempotent,
  generateUniqueLicenseId,
  getPublicAppBaseUrl,
  type ExcelOrderDoc,
  type FulfillExcelResult,
} from './excelDelivery';
import {
  ensureServerPaymentFirestore,
  isServerSessionError,
  ServerFieldValue,
  type ServerDocRef,
  type ServerFirestoreDb,
} from './firebaseServerClient';
import {
  checkEquilibrioPurchaseConflict,
  computeNonDestructiveSubscriptionPatch,
  type UserAccessCandidate,
} from './accessControl';

export type OrderStatus = 'pendiente' | 'pagado' | 'rechazado' | 'error';
export type ExcelDeliveryState = 'no_aplica' | 'pendiente_pago' | 'entrega_pendiente' | 'entregada';

export type CheckoutProductId =
  | 'equilibrio_monthly'
  | 'equilibrio_annual'
  | 'excel_lite'
  | 'personal_budget';

export interface ServerCatalogProduct {
  id: CheckoutProductId;
  title: string;
  unitPriceClp: number;
}

/**
 * Catálogo autoritativo del servidor para la API de Orders de Mercado Pago (Chile, CLP).
 * El navegador solo envía IDs y cantidades; los precios y títulos siempre salen de aquí.
 */
export const SERVER_PRODUCT_CATALOG: Record<CheckoutProductId, ServerCatalogProduct> = {
  equilibrio_monthly: {
    id: 'equilibrio_monthly',
    title: 'GROWy Equilibrio · 1 mes (pago único, no se renueva solo + Presupuesto Personal gratis)',
    unitPriceClp: MONTHLY_PRICE_CLP,
  },
  equilibrio_annual: {
    id: 'equilibrio_annual',
    title: 'GROWy Equilibrio · 12 meses (pago único, no se renueva solo + Presupuesto Personal gratis)',
    unitPriceClp: PRECIO_ANUAL_EQUILIBRIO || ANNUAL_PRICE_CLP,
  },
  excel_lite: {
    id: 'excel_lite',
    title: 'Equilibrio Lite Excel · Pago único',
    unitPriceClp: PRECIO_LITE_EXCEL,
  },
  personal_budget: {
    id: 'personal_budget',
    title: 'Presupuesto Personal para Creadores de Grandes Ideas · 1 mes (pago único)',
    unitPriceClp: PERSONAL_BUDGET_PRICE_CLP,
  },
};

export const CHECKOUT_PRO_ALLOWED_IDS: ReadonlySet<CheckoutProductId> = new Set([
  'equilibrio_annual',
  'excel_lite',
  'personal_budget',
]);

export function orderIncludesAccountProduct(
  items: ReadonlyArray<{ id: CheckoutProductId }>
): boolean {
  return items.some(
    (item) =>
      item.id === 'equilibrio_monthly' ||
      item.id === 'equilibrio_annual' ||
      item.id === 'personal_budget'
  );
}

export function orderIncludesEquilibrio(
  items: ReadonlyArray<{ id: CheckoutProductId }>
): boolean {
  return items.some((item) => item.id === 'equilibrio_monthly' || item.id === 'equilibrio_annual');
}

export function orderIncludesExcel(
  items: ReadonlyArray<{ id: CheckoutProductId }>
): boolean {
  return items.some((item) => item.id === 'excel_lite');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toISODateLocal(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseISODateLocal(raw?: string | null): Date | null {
  if (typeof raw !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function getDaysInMonth(year: number, month1to12: number): number {
  return new Date(year, month1to12, 0).getDate();
}

function diffCalendarDaysISO(fromISO: string, toISO: string): number {
  const a = parseISODateLocal(fromISO);
  const b = parseISODateLocal(toISO);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / (1000 * 60 * 60 * 24));
}

function pickLaterISODate(a?: string | null, b?: string | null): string | null {
  if (a && b) {
    return diffCalendarDaysISO(a, b) > 0 ? b : a;
  }
  return a || b || null;
}

/**
 * Calcula la fecha de vencimiento (YYYY-MM-DD) sumando 1 mes o 1 año calendario.
 * Si el usuario ya tiene una fecha vigente en el futuro, extiende desde esa fecha.
 * Ajusta el día al último día del mes destino (ej. 31 ene + 1 mes = 28/29 feb).
 */
export function computeOrderNextDueDateISO(
  period: 'monthly' | 'annual',
  currentDueISO?: string | null,
  referenceDate: Date = new Date()
): string {
  const todayISO = toISODateLocal(referenceDate);
  let baseDate = referenceDate;
  if (currentDueISO) {
    const parsed = parseISODateLocal(currentDueISO);
    if (parsed && diffCalendarDaysISO(todayISO, currentDueISO) > 0) {
      baseDate = parsed;
    }
  }
  const totalMonths = baseDate.getFullYear() * 12 + baseDate.getMonth() + (period === 'annual' ? 12 : 1);
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth1to12 = (totalMonths % 12) + 1;
  const clampedDay = Math.min(baseDate.getDate(), getDaysInMonth(targetYear, targetMonth1to12));
  return `${targetYear}-${pad2(targetMonth1to12)}-${pad2(clampedDay)}`;
}

const PRODUCT_ID_ALIASES: Record<string, CheckoutProductId> = {
  equilibrio_monthly: 'equilibrio_monthly',
  equilibrio: 'equilibrio_monthly',
  equilibrio_annual: 'equilibrio_annual',
  excel_lite: 'excel_lite',
  'equilibrio-lite-excel': 'excel_lite',
  personal_budget: 'personal_budget',
  'presupuesto-personal': 'personal_budget',
};

const ORDER_ID_REGEX = /^[a-zA-Z0-9_-]{4,128}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidOrderId(id: unknown): id is string {
  return typeof id === 'string' && ORDER_ID_REGEX.test(id.trim());
}

export function normalizeBuyerEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase().slice(0, 160);
  if (!EMAIL_REGEX.test(clean)) return null;
  return clean;
}

export function normalizeBuyerName(raw: unknown, fallbackEmail: string): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 120);
    if (cleaned.length >= 2) return cleaned;
  }
  const emailPrefix = fallbackEmail.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || '';
  if (emailPrefix.length >= 2) {
    return emailPrefix
      .split(/\s+/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ')
      .slice(0, 120);
  }
  return 'Cliente GROWy';
}

export interface SanitizedCheckoutItem {
  id: CheckoutProductId;
  title: string;
  unitPriceClp: number;
  quantity: number;
}

export function sanitizeAndPriceCheckoutItems(rawItems: unknown):
  | { ok: true; items: SanitizedCheckoutItem[]; totalAmountClp: number }
  | { ok: false; error: string } {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 20) {
    return {
      ok: false,
      error: 'Debes seleccionar al menos un producto válido para pagar.',
    };
  }

  const quantityMap = new Map<CheckoutProductId, number>();

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: 'Formato de producto inválido.' };
    }
    const candidateId =
      typeof (raw as { id?: unknown }).id === 'string'
        ? (raw as { id: string }).id.trim().toLowerCase()
        : '';
    const canonicalId = PRODUCT_ID_ALIASES[candidateId];
    if (!canonicalId) {
      return { ok: false, error: 'Uno de los productos seleccionados no existe.' };
    }

    // Punto 5: equilibrio_monthly usa exclusivamente débito automático (/api/payments/mercadopago-subscription)
    if (!CHECKOUT_PRO_ALLOWED_IDS.has(canonicalId)) {
      return {
        ok: false,
        error:
          'El plan Equilibrio Mensual utiliza débito automático mensual. Contrátalo desde el botón de Suscripción Mensual (/api/payments/mercadopago-subscription).',
      };
    }

    const rawQty = (raw as { quantity?: unknown }).quantity;
    const quantity = rawQty === undefined ? 1 : Number(rawQty);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      return { ok: false, error: 'La cantidad por producto debe ser un entero entre 1 y 10.' };
    }

    const nextQty = Math.min(10, (quantityMap.get(canonicalId) ?? 0) + quantity);
    quantityMap.set(canonicalId, nextQty);
  }

  // Regla comercial GROWy: Equilibrio anual incluye Presupuesto Personal gratis.
  const hasEquilibrio = quantityMap.has('equilibrio_annual');
  if (hasEquilibrio && quantityMap.has('personal_budget')) {
    quantityMap.delete('personal_budget');
  }

  if (quantityMap.size === 0) {
    return { ok: false, error: 'No hay productos válidos en tu pedido.' };
  }

  const items: SanitizedCheckoutItem[] = [];
  let totalAmountClp = 0;

  for (const [id, quantity] of quantityMap.entries()) {
    const def = SERVER_PRODUCT_CATALOG[id];
    const unitPriceClp = Math.round(def.unitPriceClp);
    if (!Number.isInteger(unitPriceClp) || unitPriceClp <= 0) {
      return { ok: false, error: 'Precio inválido en el catálogo del servidor.' };
    }
    items.push({
      id,
      title: def.title,
      unitPriceClp,
      quantity,
    });
    totalAmountClp += unitPriceClp * quantity;
  }

  if (!Number.isInteger(totalAmountClp) || totalAmountClp <= 0) {
    return { ok: false, error: 'No pudimos calcular el total del pedido.' };
  }

  return { ok: true, items, totalAmountClp };
}

function getAppBaseUrl(req: Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(configured)) {
    return configured;
  }
  return getPublicAppBaseUrl(req).replace(/\/+$/, '');
}

function getMpAccessToken(): string {
  return (process.env.MP_ACCESS_TOKEN || '').trim();
}

function getMpWebhookSecret(): string {
  return (process.env.MP_WEBHOOK_SECRET || '').trim();
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export interface StoredOrderDoc {
  id: string;
  externalReference: string;
  estado: OrderStatus;
  email: string;
  buyerName?: string;
  items: Array<{
    id: CheckoutProductId;
    title: string;
    unit_price: string;
    quantity: number;
  }>;
  totalAmountClp: number;
  totalAmountStr: string;
  currency: 'CLP';
  mpOrderId?: string;
  processedMpOrderId?: string;
  mpStatus?: string;
  mpStatusDetail?: string;
  uid?: string;
  authEmail?: string;
  paidAt?: string;
  fulfilledAt?: string;
  fulfillmentOutcome?:
    | 'activated'
    | 'revoked'
    | 'missing_authenticated_user'
    | 'user_not_found'
    | 'no_account_product';
  excelOrderId?: string;
  excelLicenseId?: string;
  excelDeliveredAt?: string;
  deliveryStatus?: ExcelDeliveryState;
  lastDeliveryError?: string;
  nextPaymentDueAt?: string;
  lastError?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

/**
 * Crea un pedido en Firestore (estado "pendiente") y genera la Order de Checkout Pro
 * en Mercado Pago (POST /v1/orders, processing_mode: "manual").
 * Si incluye productos ligados a una cuenta (Equilibrio o Presupuesto Personal), exige
 * un usuario autenticado y verificado en el servidor (authUid).
 * Devuelve únicamente checkout_url al frontend.
 */
export async function createMercadoPagoCheckoutOrder(params: {
  req: Request;
  rawItems: unknown;
  rawEmail: unknown;
  rawBuyerName?: unknown;
  authUid?: string;
  authEmail?: string;
}): Promise<
  | { ok: true; checkout_url: string }
  | { ok: false; status: number; error: string }
> {
  const email = normalizeBuyerEmail(params.rawEmail);
  if (!email) {
    return {
      ok: false,
      status: 400,
      error: 'Ingresa un correo electrónico válido para continuar con tu compra.',
    };
  }

  const priced = sanitizeAndPriceCheckoutItems(params.rawItems);
  if (!priced.ok) {
    return { ok: false, status: 400, error: priced.error };
  }

  if (orderIncludesAccountProduct(priced.items) && !params.authUid) {
    return {
      ok: false,
      status: 401,
      error:
        'Debes iniciar sesión con tu cuenta verificada antes de pagar Equilibrio o Presupuesto Personal.',
    };
  }

  const mpAccessToken = getMpAccessToken();
  if (!mpAccessToken) {
    return {
      ok: false,
      status: 503,
      error:
        'El pago directo con Mercado Pago aún no está configurado en el servidor (falta MP_ACCESS_TOKEN).',
    };
  }

  let db: ServerFirestoreDb;
  try {
    db = (await ensureServerPaymentFirestore()).db;
  } catch (err) {
    if (isServerSessionError(err)) {
      console.error('[MP Orders] Sesión técnica del servidor no disponible antes de crear cobro.');
      return {
        ok: false,
        status: 503,
        error:
          'El sistema de pagos no está disponible temporalmente porque la sesión segura del servidor no está iniciada. No se realizó ningún cobro.',
      };
    }
    console.error('[MP Orders] Error inicializando sesión Firestore del servidor:', err);
    return {
      ok: false,
      status: 503,
      error: 'No pudimos conectar con la base de datos para registrar tu pedido. No se realizó ningún cobro.',
    };
  }

  // Punto 3: bloquear compra de otro plan Equilibrio si ya hay débito automático activo
  if (orderIncludesEquilibrio(priced.items) && params.authUid) {
    try {
      const userSnap = await db.collection('users').doc(params.authUid).get();
      if (userSnap.exists) {
        const conflict = checkEquilibrioPurchaseConflict(userSnap.data() as UserAccessCandidate);
        if (conflict.blocked) {
          return { ok: false, status: conflict.status, error: conflict.error };
        }
      }
    } catch (err) {
      if (isServerSessionError(err)) {
        return {
          ok: false,
          status: 503,
          error:
            'No pudimos validar tu suscripción actual porque la sesión del servidor no tiene permisos o no está activa. No se realizó ningún cobro.',
        };
      }
      console.error('[MP Orders] No se pudo verificar suscripción activa:', err);
      return {
        ok: false,
        status: 500,
        error: 'No pudimos verificar el estado actual de tu suscripción. Intenta nuevamente.',
      };
    }
  }

  const hasExcel = orderIncludesExcel(priced.items);
  const buyerName = normalizeBuyerName(params.rawBuyerName, email);
  const orderId = `ord_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
  const totalAmountStr = String(priced.totalAmountClp);
  const mpItems = priced.items.map((item) => ({
    title: item.title,
    unit_price: String(item.unitPriceClp),
    quantity: item.quantity,
  }));

  const storedItems = priced.items.map((item) => ({
    id: item.id,
    title: item.title,
    unit_price: String(item.unitPriceClp),
    quantity: item.quantity,
  }));

  // 1) Guardar pedido en Firestore con estado "pendiente" antes de llamar a Mercado Pago
  try {
    const orderDoc: Record<string, unknown> = {
      id: orderId,
      externalReference: orderId,
      estado: 'pendiente' as OrderStatus,
      email,
      buyerName,
      items: storedItems,
      totalAmountClp: priced.totalAmountClp,
      totalAmountStr,
      currency: 'CLP',
      deliveryStatus: (hasExcel ? 'pendiente_pago' : 'no_aplica') as ExcelDeliveryState,
      createdAt: ServerFieldValue.serverTimestamp(),
      updatedAt: ServerFieldValue.serverTimestamp(),
    };
    if (params.authUid) {
      orderDoc.uid = params.authUid;
    }
    if (params.authEmail) {
      orderDoc.authEmail = params.authEmail.trim().toLowerCase().slice(0, 160);
    }
    await db.collection('orders').doc(orderId).set(orderDoc);
  } catch (err) {
    if (isServerSessionError(err)) {
      return {
        ok: false,
        status: 503,
        error:
          'No pudimos registrar tu pedido en la base de datos por sesión del servidor no disponible. No se realizó ningún cobro.',
      };
    }
    console.error('[MP Orders] No se pudo guardar pedido en Firestore:', err);
    return {
      ok: false,
      status: 500,
      error: 'No pudimos registrar tu pedido. Intenta nuevamente.',
    };
  }

  // 2) Llamar a POST https://api.mercadopago.com/v1/orders (API de Orders, NO Preferencias)
  const appUrl = getAppBaseUrl(params.req);
  const orderBody = {
    type: 'online',
    processing_mode: 'manual',
    total_amount: totalAmountStr,
    external_reference: orderId,
    payer: {
      email,
    },
    items: mpItems,
    config: {
      online: {
        success_url: `${appUrl}/pago/exito?pedido=${encodeURIComponent(orderId)}`,
        failure_url: `${appUrl}/pago/error?pedido=${encodeURIComponent(orderId)}`,
        pending_url: `${appUrl}/pago/pendiente?pedido=${encodeURIComponent(orderId)}`,
        auto_return: 'approved',
      },
    },
  };

  let mpResponseData: { id?: string; checkout_url?: string } = {};
  try {
    const mpRes = await fetch('https://api.mercadopago.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mpAccessToken}`,
        'X-Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify(orderBody),
    });

    const rawText = await mpRes.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }

    if (!mpRes.ok) {
      const safeErrMsg =
        typeof parsed.message === 'string' && parsed.message.trim()
          ? parsed.message.trim().slice(0, 240)
          : `Mercado Pago respondió HTTP ${mpRes.status}`;
      console.error('[MP Orders] Error creando order:', mpRes.status, safeErrMsg);
      await db
        .collection('orders')
        .doc(orderId)
        .set(
          {
            estado: 'error' as OrderStatus,
            lastError: safeErrMsg,
            updatedAt: ServerFieldValue.serverTimestamp(),
          },
          { merge: true }
        )
        .catch(() => undefined);

      return {
        ok: false,
        status: 502,
        error: 'Mercado Pago no pudo crear la orden de pago. Intenta nuevamente en unos segundos.',
      };
    }

    mpResponseData = {
      id: typeof parsed.id === 'string' ? parsed.id.trim() : undefined,
      checkout_url:
        typeof parsed.checkout_url === 'string' ? parsed.checkout_url.trim() : undefined,
    };
  } catch (err) {
    console.error('[MP Orders] Excepción llamando a Mercado Pago Orders API:', err);
    await db
      .collection('orders')
      .doc(orderId)
      .set(
        {
          estado: 'error' as OrderStatus,
          lastError: 'Error de conexión con Mercado Pago Orders API.',
          updatedAt: ServerFieldValue.serverTimestamp(),
        },
        { merge: true }
      )
      .catch(() => undefined);

    return {
      ok: false,
      status: 502,
      error: 'No pudimos conectar con Mercado Pago en este momento. Intenta nuevamente.',
    };
  }

  if (!mpResponseData.id || !isSafeHttpsUrl(mpResponseData.checkout_url)) {
    await db
      .collection('orders')
      .doc(orderId)
      .set(
        {
          estado: 'error' as OrderStatus,
          lastError: 'Respuesta de Mercado Pago sin id o checkout_url válido.',
          updatedAt: ServerFieldValue.serverTimestamp(),
        },
        { merge: true }
      )
      .catch(() => undefined);

    return {
      ok: false,
      status: 502,
      error: 'Mercado Pago no devolvió un enlace de pago válido.',
    };
  }

  // 3) Guardar el id de la order de Mercado Pago y devolver únicamente checkout_url
  await db.collection('orders').doc(orderId).set(
    {
      mpOrderId: mpResponseData.id,
      updatedAt: ServerFieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  return {
    ok: true,
    checkout_url: mpResponseData.checkout_url,
  };
}

function parseMpAmountToClp(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.round(raw);
  }
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Number(raw.trim());
    if (Number.isFinite(parsed)) {
      return Math.round(parsed);
    }
  }
  return null;
}

export interface OrdersWebhookDeps {
  db?: ServerFirestoreDb;
  fulfillExcel?: (params: {
    orderId: string;
    paymentReference?: string;
    baseUrl: string;
    forceResend?: boolean;
  }) => Promise<FulfillExcelResult>;
  generateLicenseId?: (db: ServerFirestoreDb) => Promise<string>;
  now?: () => Date;
}

/**
 * Procesa el webhook confirmado de una orden ya validada contra GET /v1/orders/{id}.
 * Exportado para reutilización y pruebas unitarias determinísticas.
 */
function detectOrderRevocationStatus(
  mpOrder: Record<string, unknown>,
  mpStatus: string,
  mpStatusDetail: string
): 'refunded' | 'charged_back' | null {
  if (mpStatus === 'charged_back') return 'charged_back';
  if (mpStatus === 'refunded') return 'refunded';
  if (mpStatusDetail.includes('charged_back') || mpStatusDetail.includes('chargeback')) {
    return 'charged_back';
  }
  if (mpStatusDetail.includes('refund')) {
    return 'refunded';
  }
  const txObj = mpOrder.transactions as { payments?: unknown } | undefined;
  if (txObj && Array.isArray(txObj.payments)) {
    for (const p of txObj.payments) {
      if (!p || typeof p !== 'object') continue;
      const pStatus = String((p as { status?: unknown }).status || '').trim().toLowerCase();
      if (pStatus === 'charged_back') return 'charged_back';
      if (pStatus === 'refunded') return 'refunded';
    }
  }
  return null;
}

export async function processConfirmedOrderFromMercadoPago(params: {
  mpOrderId: string;
  mpOrder: Record<string, unknown>;
  baseUrl: string;
  deps?: OrdersWebhookDeps;
}): Promise<{
  status: number;
  body: Record<string, unknown>;
}> {
  const { mpOrderId, mpOrder, baseUrl, deps } = params;
  const mpStatus = String(mpOrder.status || '').trim().toLowerCase();
  const mpStatusDetail = String(mpOrder.status_detail || '').trim().toLowerCase();
  const externalReference = String(mpOrder.external_reference || '').trim();
  const mpTotalAmount = parseMpAmountToClp(mpOrder.total_amount);
  const revocationStatus = detectOrderRevocationStatus(mpOrder, mpStatus, mpStatusDetail);

  if (!isValidOrderId(externalReference)) {
    return { status: 200, body: { ok: true, ignored: true, reason: 'Sin external_reference válido.' } };
  }

  let db: ServerFirestoreDb;
  try {
    db = deps?.db ?? (await ensureServerPaymentFirestore()).db;
  } catch (err) {
    console.error('[MP Orders Webhook] Sesión técnica del servidor no disponible:', isServerSessionError(err) ? 'auth/session' : 'error');
    return { status: 200, body: { ok: false, error: 'Sesión segura de Firestore no disponible.' } };
  }

  const fulfillExcel = deps?.fulfillExcel ?? fulfillExcelOrderIdempotent;
  const genLicenseId = deps?.generateLicenseId ?? generateUniqueLicenseId;
  const getNow = deps?.now ?? (() => new Date());

  const orderRef = db.collection('orders').doc(externalReference);
  const idempotencyRef = db.collection('processedPayments').doc(`order_${mpOrderId}`);

  // Pre-generar un licenseId único fuera de la transacción si el pedido incluye excel_lite
  let candidateLicenseId: string | null = null;
  try {
    const preSnap = await orderRef.get();
    if (preSnap.exists) {
      const preData = preSnap.data() as StoredOrderDoc;
      if (
        Array.isArray(preData.items) &&
        orderIncludesExcel(preData.items) &&
        !preData.excelLicenseId &&
        preData.deliveryStatus !== 'entregada'
      ) {
        candidateLicenseId = await genLicenseId(db);
      }
    }
  } catch (err) {
    console.warn('[MP Orders Webhook] No se pudo pre-generar licenseId:', err);
  }

  try {
    const txOutcome = await db.runTransaction(async (tx) => {
      const [orderSnap, processedSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(idempotencyRef),
      ]);

      if (!orderSnap.exists) {
        return {
          found: false,
          alreadyProcessed: false,
          transitionedToPaid: false,
          fulfillmentOutcome: null as StoredOrderDoc['fulfillmentOutcome'] | null,
          excelOrderId: null as string | null,
          excelNeedsDelivery: false,
          excelLicenseId: null as string | null,
        };
      }

      const stored = orderSnap.data() as StoredOrderDoc;
      const items = Array.isArray(stored.items) ? stored.items : [];
      const hasExcel = orderIncludesExcel(items);
      const deterministicExcelOrderId = hasExcel
        ? stored.excelOrderId || `ex_${stored.id}`
        : null;
      const excelOrderRef = deterministicExcelOrderId
        ? db.collection('excelOrders').doc(deterministicExcelOrderId)
        : null;
      const excelOrderSnap = excelOrderRef ? await tx.get(excelOrderRef) : null;

      // Manejo idempotente de reembolsos y contracargos (incluso si el pedido ya estaba "pagado")
      if (revocationStatus && externalReference === stored.id) {
        const procData = (processedSnap.exists ? processedSnap.data() : undefined) as
          | { fulfillmentOutcome?: string; status?: string }
          | undefined;
        if (
          procData?.fulfillmentOutcome === 'revoked' &&
          procData?.status === revocationStatus &&
          stored.mpStatus === revocationStatus
        ) {
          return {
            found: true,
            alreadyProcessed: true,
            transitionedToPaid: false,
            revoked: true,
            fulfillmentOutcome: 'revoked' as StoredOrderDoc['fulfillmentOutcome'] | 'revoked',
            excelOrderId: deterministicExcelOrderId,
            excelNeedsDelivery: false,
            excelLicenseId: stored.excelLicenseId || null,
          };
        }

        const hasMonthly = items.some((i) => i.id === 'equilibrio_monthly');
        const hasAnnual = items.some((i) => i.id === 'equilibrio_annual');
        const hasPb = items.some((i) => i.id === 'personal_budget');
        const needsUserRevocation = (hasMonthly || hasAnnual || hasPb) && typeof stored.uid === 'string' && stored.uid.trim().length > 0;

        let userRefForRevoke: ServerDocRef | null = null;
        let userDataForRevoke: {
          role?: string;
          email?: string;
          personalBudgetSubscriptionStatus?: string;
        } | null = null;

        if (needsUserRevocation) {
          userRefForRevoke = db.collection('users').doc(stored.uid!.trim());
          const userSnap = await tx.get(userRefForRevoke);
          if (userSnap.exists) {
            userDataForRevoke = (userSnap.data() ?? {}) as {
              role?: string;
              email?: string;
              personalBudgetSubscriptionStatus?: string;
            };
          }
        }

        if (
          userRefForRevoke &&
          userDataForRevoke &&
          userDataForRevoke.role !== 'admin' &&
          !isComplimentaryClientEmail(userDataForRevoke.email)
        ) {
          if (hasMonthly || hasAnnual) {
            const revokePatch: Record<string, unknown> = {
              accessStatus: 'revoked',
              paymentReference: `Reembolso/Contracargo MP-ORDER-${mpOrderId}`.slice(0, 120),
              updatedAt: ServerFieldValue.serverTimestamp(),
            };
            if (userDataForRevoke.personalBudgetSubscriptionStatus !== 'authorized') {
              revokePatch.personalBudgetAccessStatus = 'revoked';
            }
            tx.update(userRefForRevoke, revokePatch);
          } else if (hasPb) {
            tx.update(userRefForRevoke, {
              personalBudgetAccessStatus: 'revoked',
              updatedAt: ServerFieldValue.serverTimestamp(),
            });
          }
        }

        if (excelOrderRef && excelOrderSnap?.exists) {
          tx.update(excelOrderRef, {
            status: 'anulada',
            lastError: `Orden ${revocationStatus} en Mercado Pago (${mpOrderId})`.slice(0, 400),
          });
        }

        tx.set(
          orderRef,
          {
            estado: 'rechazado' as OrderStatus,
            mpOrderId,
            mpStatus: revocationStatus,
            mpStatusDetail: mpStatusDetail || revocationStatus,
            fulfillmentOutcome: 'revoked',
            revokedAt: getNow().toISOString(),
            updatedAt: ServerFieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        if (processedSnap.exists) {
          // Conservar processedAt y campos inmutables para cumplir allow update en las reglas
          tx.update(idempotencyRef, {
            status: revocationStatus,
            statusDetail: (mpStatusDetail || revocationStatus).slice(0, 80),
            fulfillmentOutcome: 'revoked',
          });
        } else {
          tx.set(idempotencyRef, {
            paymentId: `order_${mpOrderId}`,
            mpOrderId,
            orderId: stored.id,
            uid: stored.uid ?? null,
            source: 'mercadopago_orders_webhook',
            amountCLP: stored.totalAmountClp,
            status: revocationStatus,
            statusDetail: (mpStatusDetail || revocationStatus).slice(0, 80),
            fulfillmentOutcome: 'revoked',
            nextPaymentDueAt: null,
            excelOrderId: deterministicExcelOrderId,
            processedAt: ServerFieldValue.serverTimestamp(),
          });
        }

        return {
          found: true,
          alreadyProcessed: false,
          transitionedToPaid: false,
          revoked: true,
          fulfillmentOutcome: 'revoked' as StoredOrderDoc['fulfillmentOutcome'] | 'revoked',
          excelOrderId: deterministicExcelOrderId,
          excelNeedsDelivery: false,
          excelLicenseId: stored.excelLicenseId || null,
        };
      }

      // Idempotencia: si ya fue pagado, activado o procesado este mpOrderId, no repetir
      if (
        stored.estado === 'pagado' ||
        Boolean(stored.fulfilledAt) ||
        processedSnap.exists ||
        stored.processedMpOrderId === mpOrderId
      ) {
        const excelAlreadyDelivered =
          stored.deliveryStatus === 'entregada' ||
          (excelOrderSnap?.exists &&
            (excelOrderSnap.data() as { status?: string } | undefined)?.status === 'entregada');
        return {
          found: true,
          alreadyProcessed: true,
          transitionedToPaid: false,
          revoked: false,
          fulfillmentOutcome: stored.fulfillmentOutcome ?? null,
          excelOrderId: deterministicExcelOrderId,
          excelNeedsDelivery: false,
          excelLicenseId:
            stored.excelLicenseId ||
            (excelOrderSnap?.data() as { licenseId?: string } | undefined)?.licenseId ||
            null,
          excelAlreadyDelivered,
        };
      }

      const matchesReference = externalReference === stored.id;
      const matchesAmount =
        mpTotalAmount !== null && mpTotalAmount === Math.round(Number(stored.totalAmountClp));

      if (mpStatus === 'processed' && mpStatusDetail === 'accredited' && matchesReference && matchesAmount) {
        const now = getNow();
        const nowISO = now.toISOString();
        const hasMonthly = items.some((i) => i.id === 'equilibrio_monthly');
        const hasAnnual = items.some((i) => i.id === 'equilibrio_annual');
        const hasPb = items.some((i) => i.id === 'personal_budget');
        const needsAccountActivation = hasMonthly || hasAnnual || hasPb;

        // Leer usuario ANTES de ejecutar cualquier escritura dentro de la transacción.
        // Regla estricta: se usa SOLO stored.uid (verificado por el servidor al crear el pedido),
        // nunca el email escrito manualmente en el formulario.
        let userRef: ServerDocRef | null = null;
        let existingUser: (UserAccessCandidate & {
          nextPaymentDueAt?: string | null;
          personalBudgetNextPaymentDueAt?: string | null;
        }) | null = null;
        let fulfillmentOutcome: NonNullable<StoredOrderDoc['fulfillmentOutcome']> =
          'no_account_product';

        if (needsAccountActivation) {
          if (typeof stored.uid === 'string' && stored.uid.trim()) {
            userRef = db.collection('users').doc(stored.uid.trim());
            const userSnap = await tx.get(userRef);
            if (userSnap.exists) {
              existingUser = (userSnap.data() ?? {}) as UserAccessCandidate & {
                nextPaymentDueAt?: string | null;
                personalBudgetNextPaymentDueAt?: string | null;
              };
            } else {
              userRef = null;
              fulfillmentOutcome = 'user_not_found';
            }
          } else {
            fulfillmentOutcome = 'missing_authenticated_user';
          }
        }

        let computedNextDueISO: string | undefined;

        if (userRef && existingUser) {
          const userPatch: Record<string, unknown> = {
            updatedAt: ServerFieldValue.serverTimestamp(),
          };

          if (hasMonthly || hasAnnual) {
            const period: 'monthly' | 'annual' = hasAnnual ? 'annual' : 'monthly';
            const eqNextDueISO = computeOrderNextDueDateISO(
              period,
              existingUser.nextPaymentDueAt ?? null,
              now
            );
            computedNextDueISO = eqNextDueISO;
            userPatch.accessStatus = 'active';
            userPatch.paymentStatus = 'paid';
            userPatch.planType = period;
            userPatch.nextPaymentDueAt = eqNextDueISO;
            userPatch.lastPaymentAt = nowISO;
            userPatch.paymentReference = mpOrderId;
            // Punto 3: nunca sobrescribir mpSubscriptionStatus ni autoRenewEnabled si hay suscripción activa
            Object.assign(userPatch, computeNonDestructiveSubscriptionPatch(existingUser));
            // Equilibrio mensual o anual siempre incluye Presupuesto Personal gratis
            userPatch.personalBudgetAccessStatus = 'active';
            userPatch.personalBudgetNextPaymentDueAt =
              pickLaterISODate(existingUser.personalBudgetNextPaymentDueAt ?? null, eqNextDueISO) ||
              eqNextDueISO;
            userPatch.personalBudgetLastPaymentAt = nowISO;
          } else if (hasPb) {
            const pbNextDueISO = computeOrderNextDueDateISO(
              'monthly',
              existingUser.personalBudgetNextPaymentDueAt ?? null,
              now
            );
            computedNextDueISO = pbNextDueISO;
            userPatch.personalBudgetAccessStatus = 'active';
            userPatch.personalBudgetNextPaymentDueAt = pbNextDueISO;
            userPatch.personalBudgetLastPaymentAt = nowISO;
            userPatch.personalBudgetSubscriptionStatus = 'none';
          }

          tx.set(userRef, userPatch, { merge: true });
          fulfillmentOutcome = 'activated';
        }

        // Punto 1: crear/vincular orden en excelOrders reutilizando el sistema de /api/excel/*
        let resolvedExcelLicenseId: string | null = null;
        let excelNeedsDelivery = false;
        let initialDeliveryStatus: ExcelDeliveryState = 'no_aplica';

        if (hasExcel && excelOrderRef && deterministicExcelOrderId) {
          const excelItem = items.find((i) => i.id === 'excel_lite');
          const excelUnitPrice = excelItem
            ? parseMpAmountToClp(excelItem.unit_price) ?? SERVER_PRODUCT_CATALOG.excel_lite.unitPriceClp
            : SERVER_PRODUCT_CATALOG.excel_lite.unitPriceClp;
          const buyerName = normalizeBuyerName(stored.buyerName, stored.email);

          if (excelOrderSnap?.exists) {
            const existingExcel = excelOrderSnap.data() as Partial<ExcelOrderDoc>;
            resolvedExcelLicenseId = existingExcel.licenseId || stored.excelLicenseId || null;
            if (existingExcel.status === 'entregada') {
              initialDeliveryStatus = 'entregada';
              excelNeedsDelivery = false;
            } else {
              initialDeliveryStatus = 'entrega_pendiente';
              excelNeedsDelivery = true;
            }
          } else {
            resolvedExcelLicenseId =
              stored.excelLicenseId ||
              candidateLicenseId ||
              `GROWY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
            const excelDoc: Record<string, unknown> = {
              id: deterministicExcelOrderId,
              name: buyerName,
              email: stored.email,
              licenseId: resolvedExcelLicenseId,
              amountCLP: excelUnitPrice,
              status: 'pagada',
              paymentReference: `MP-ORDER-${mpOrderId}`,
              sourceOrderId: stored.id,
              termsAcceptedAt: nowISO,
              createdAt: ServerFieldValue.serverTimestamp(),
              paidAt: nowISO,
              deliveryAttempts: 0,
            };
            tx.set(excelOrderRef, excelDoc);
            initialDeliveryStatus = 'entrega_pendiente';
            excelNeedsDelivery = true;
          }
        }

        const orderUpdate: Record<string, unknown> = {
          estado: 'pagado' as OrderStatus,
          mpOrderId,
          processedMpOrderId: mpOrderId,
          mpStatus,
          mpStatusDetail,
          paidAt: nowISO,
          fulfilledAt: nowISO,
          fulfillmentOutcome,
          deliveryStatus: initialDeliveryStatus,
          updatedAt: ServerFieldValue.serverTimestamp(),
        };
        if (computedNextDueISO) {
          orderUpdate.nextPaymentDueAt = computedNextDueISO;
        }
        if (deterministicExcelOrderId) {
          orderUpdate.excelOrderId = deterministicExcelOrderId;
        }
        if (resolvedExcelLicenseId) {
          orderUpdate.excelLicenseId = resolvedExcelLicenseId;
        }

        tx.set(orderRef, orderUpdate, { merge: true });
        tx.set(idempotencyRef, {
          paymentId: `order_${mpOrderId}`,
          mpOrderId,
          orderId: stored.id,
          uid: stored.uid ?? null,
          source: 'mercadopago_orders_webhook',
          amountCLP: stored.totalAmountClp,
          status: mpStatus,
          statusDetail: mpStatusDetail,
          fulfillmentOutcome,
          nextPaymentDueAt: computedNextDueISO ?? null,
          excelOrderId: deterministicExcelOrderId,
          processedAt: ServerFieldValue.serverTimestamp(),
        });

        return {
          found: true,
          alreadyProcessed: false,
          transitionedToPaid: true,
          fulfillmentOutcome,
          excelOrderId: deterministicExcelOrderId,
          excelNeedsDelivery,
          excelLicenseId: resolvedExcelLicenseId,
        };
      }

      if (
        mpStatus === 'failed' ||
        mpStatus === 'canceled' ||
        mpStatus === 'cancelled' ||
        mpStatus === 'expired' ||
        mpStatus === 'refunded'
      ) {
        tx.set(
          orderRef,
          {
            estado: 'rechazado' as OrderStatus,
            mpOrderId,
            mpStatus,
            mpStatusDetail,
            updatedAt: ServerFieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      } else {
        tx.set(
          orderRef,
          {
            mpOrderId,
            mpStatus,
            mpStatusDetail,
            updatedAt: ServerFieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      }

      return {
        found: true,
        alreadyProcessed: false,
        transitionedToPaid: false,
        fulfillmentOutcome: null as StoredOrderDoc['fulfillmentOutcome'] | null,
        excelOrderId: null as string | null,
        excelNeedsDelivery: false,
        excelLicenseId: null as string | null,
      };
    });

    if (
      txOutcome.transitionedToPaid &&
      (txOutcome.fulfillmentOutcome === 'missing_authenticated_user' ||
        txOutcome.fulfillmentOutcome === 'user_not_found')
    ) {
      console.warn(
        `[MP Orders Webhook] Orden ${externalReference} pagada pero sin activación automática (${txOutcome.fulfillmentOutcome}).`
      );
    }

    // Entrega automática e idempotente de excel_lite fuera de la transacción
    let excelDeliveryStatus: ExcelDeliveryState | undefined;
    if (txOutcome.transitionedToPaid && txOutcome.excelOrderId && txOutcome.excelNeedsDelivery) {
      try {
        const result = await fulfillExcel({
          orderId: txOutcome.excelOrderId,
          paymentReference: `MP-ORDER-${mpOrderId}`,
          baseUrl,
        });

        if (result.ok || result.alreadyDelivered) {
          excelDeliveryStatus = 'entregada';
          await orderRef.set(
            {
              deliveryStatus: 'entregada' as ExcelDeliveryState,
              excelLicenseId: result.licenseId || txOutcome.excelLicenseId || null,
              excelDeliveredAt: getNow().toISOString(),
              lastDeliveryError: ServerFieldValue.delete(),
              updatedAt: ServerFieldValue.serverTimestamp(),
            },
            { merge: true }
          );
        } else {
          // El pedido sigue "pagado", queda marcado como "entrega_pendiente" para reintento
          excelDeliveryStatus = 'entrega_pendiente';
          await orderRef.set(
            {
              estado: 'pagado' as OrderStatus,
              deliveryStatus: 'entrega_pendiente' as ExcelDeliveryState,
              excelLicenseId: result.licenseId || txOutcome.excelLicenseId || null,
              lastDeliveryError: (result.message || 'No pudimos enviar el correo del Excel.').slice(0, 390),
              updatedAt: ServerFieldValue.serverTimestamp(),
            },
            { merge: true }
          );
        }
      } catch (err) {
        excelDeliveryStatus = 'entrega_pendiente';
        const safeErr = (err instanceof Error ? err.message : 'Error enviando Excel.').slice(0, 390);
        console.error(`[MP Orders Webhook] Falló entrega de Excel para orden ${externalReference}:`, err);
        await orderRef.set(
          {
            estado: 'pagado' as OrderStatus,
            deliveryStatus: 'entrega_pendiente' as ExcelDeliveryState,
            lastDeliveryError: safeErr,
            updatedAt: ServerFieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      }
    }

    return {
      status: 200,
      body: {
        ok: true,
        alreadyProcessed: txOutcome.alreadyProcessed,
        paid: txOutcome.transitionedToPaid,
        ...('revoked' in txOutcome && txOutcome.revoked ? { revoked: true } : {}),
        fulfillmentOutcome: txOutcome.fulfillmentOutcome,
        ...(excelDeliveryStatus ? { excelDeliveryStatus } : {}),
      },
    };
  } catch (err) {
    console.error('[MP Orders Webhook] Error en transacción Firestore:', err);
    return { status: 200, body: { ok: false, error: 'Error procesando estado.' } };
  }
}

/**
 * Procesa el webhook de Mercado Pago Orders API con validación oficial mediante
 * WebhookSignatureValidator del paquete "mercadopago".
 */
export async function handleMercadoPagoOrdersWebhook(req: Request): Promise<{
  status: number;
  body: Record<string, unknown>;
}> {
  const secret = getMpWebhookSecret();
  if (!secret) {
    console.warn('[MP Orders Webhook] MP_WEBHOOK_SECRET no configurado; rechazando 401.');
    return { status: 401, body: { error: 'Firma de webhook no configurada.' } };
  }

  const xSignature = req.headers['x-signature'];
  const xRequestId = req.headers['x-request-id'];
  const dataId = req.query['data.id'];

  try {
    WebhookSignatureValidator.validate({
      xSignature: typeof xSignature === 'string' || Array.isArray(xSignature) ? xSignature : undefined,
      xRequestId: typeof xRequestId === 'string' || Array.isArray(xRequestId) ? xRequestId : undefined,
      dataId:
        typeof dataId === 'string' || Array.isArray(dataId)
          ? (dataId as string | string[])
          : undefined,
      secret,
      toleranceSeconds: 300,
    });
  } catch (err) {
    if (err instanceof InvalidWebhookSignatureError) {
      console.warn('[MP Orders Webhook] Firma inválida:', err.reason, err.requestId || '');
    } else {
      console.warn('[MP Orders Webhook] Error validando firma:', err);
    }
    return { status: 401, body: { error: 'Firma inválida.' } };
  }

  const rawBodyOrderId =
    req.body &&
    typeof req.body === 'object' &&
    (req.body as { data?: { id?: unknown } }).data?.id !== undefined
      ? String((req.body as { data: { id: unknown } }).data.id).trim()
      : '';
  const queryOrderId =
    typeof dataId === 'string'
      ? dataId.trim()
      : Array.isArray(dataId) && typeof dataId[0] === 'string'
        ? dataId[0].trim()
        : '';
  const mpOrderId = queryOrderId || rawBodyOrderId;

  if (!isValidOrderId(mpOrderId)) {
    return { status: 200, body: { ok: true, ignored: true, reason: 'Sin order id válido.' } };
  }

  const mpAccessToken = getMpAccessToken();
  if (!mpAccessToken) {
    console.error('[MP Orders Webhook] Falta MP_ACCESS_TOKEN para consultar la orden.');
    return { status: 200, body: { ok: false, error: 'MP_ACCESS_TOKEN no configurado.' } };
  }

  // Consultar siempre el estado real en Mercado Pago GET /v1/orders/{id}
  let mpOrder: Record<string, unknown>;
  try {
    const mpRes = await fetch(
      `https://api.mercadopago.com/v1/orders/${encodeURIComponent(mpOrderId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${mpAccessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );
    if (!mpRes.ok) {
      console.warn('[MP Orders Webhook] Error consultando GET /v1/orders:', mpRes.status);
      return { status: 200, body: { ok: false, error: `MP HTTP ${mpRes.status}` } };
    }
    mpOrder = (await mpRes.json()) as Record<string, unknown>;
  } catch (err) {
    console.error('[MP Orders Webhook] Excepción consultando orden en MP:', err);
    return { status: 200, body: { ok: false, error: 'Error consultando Mercado Pago.' } };
  }

  return processConfirmedOrderFromMercadoPago({
    mpOrderId,
    mpOrder,
    baseUrl: getAppBaseUrl(req),
  });
}

/**
 * Reintenta el envío del Excel asociado a un pedido pagado en `orders/{orderId}`.
 * Solo opera sobre pedidos ya pagados y reutiliza `fulfillExcelOrderIdempotent`.
 */
export async function retryExcelDeliveryForOrder(params: {
  orderId: string;
  baseUrl: string;
  deps?: {
    db?: ServerFirestoreDb;
    fulfillExcel?: (input: {
      orderId: string;
      paymentReference?: string;
      baseUrl: string;
      forceResend?: boolean;
    }) => Promise<FulfillExcelResult>;
    now?: () => Date;
  };
}): Promise<
  | { ok: true; deliveryStatus: ExcelDeliveryState; alreadyDelivered?: boolean; message: string }
  | { ok: false; status: number; deliveryStatus?: ExcelDeliveryState; error: string }
> {
  if (!isValidOrderId(params.orderId)) {
    return { ok: false, status: 400, error: 'ID de pedido inválido.' };
  }

  const db = params.deps?.db ?? (await ensureServerPaymentFirestore()).db;
  const fulfillExcel = params.deps?.fulfillExcel ?? fulfillExcelOrderIdempotent;
  const getNow = params.deps?.now ?? (() => new Date());

  const orderRef = db.collection('orders').doc(params.orderId);
  const snap = await orderRef.get();
  if (!snap.exists) {
    return { ok: false, status: 404, error: 'Pedido no encontrado.' };
  }
  const order = snap.data() as StoredOrderDoc;
  if (order.estado !== 'pagado') {
    return {
      ok: false,
      status: 400,
      error: 'Solo se puede reintentar el envío de pedidos que ya están pagados.',
    };
  }
  if (!order.excelOrderId) {
    return {
      ok: false,
      status: 400,
      error: 'Este pedido no tiene una orden de Excel asociada.',
    };
  }
  if (order.deliveryStatus === 'entregada') {
    return {
      ok: true,
      deliveryStatus: 'entregada',
      alreadyDelivered: true,
      message: 'El Excel de este pedido ya fue entregado anteriormente.',
    };
  }

  const result = await fulfillExcel({
    orderId: order.excelOrderId,
    paymentReference: order.mpOrderId ? `MP-ORDER-${order.mpOrderId}` : undefined,
    baseUrl: params.baseUrl,
  });

  if (result.ok || result.alreadyDelivered) {
    await orderRef.set(
      {
        estado: 'pagado' as OrderStatus,
        deliveryStatus: 'entregada' as ExcelDeliveryState,
        excelLicenseId: result.licenseId || order.excelLicenseId || null,
        excelDeliveredAt: getNow().toISOString(),
        lastDeliveryError: ServerFieldValue.delete(),
        updatedAt: ServerFieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    return {
      ok: true,
      deliveryStatus: 'entregada',
      alreadyDelivered: result.alreadyDelivered,
      message: result.message || 'Excel enviado correctamente.',
    };
  }

  await orderRef.set(
    {
      estado: 'pagado' as OrderStatus,
      deliveryStatus: 'entrega_pendiente' as ExcelDeliveryState,
      lastDeliveryError: (result.message || 'No se pudo enviar el Excel.').slice(0, 390),
      updatedAt: ServerFieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  return {
    ok: false,
    status: 500,
    deliveryStatus: 'entrega_pendiente',
    error: result.message || 'No se pudo reenviar el Excel.',
  };
}

/**
 * Sincroniza el estado de entrega de `orders/{sourceOrderId}` cuando un admin reenvía desde `/api/admin/excel-orders/:orderId/resend`.
 */
export async function syncOrderDeliveryStatusByExcelOrderId(params: {
  db: ServerFirestoreDb;
  excelOrderId: string;
  ok: boolean;
  licenseId?: string;
  errorMessage?: string;
}): Promise<void> {
  const excelSnap = await params.db.collection('excelOrders').doc(params.excelOrderId).get();
  if (!excelSnap.exists) return;
  const sourceOrderId = (excelSnap.data() as { sourceOrderId?: unknown } | undefined)?.sourceOrderId;
  if (typeof sourceOrderId !== 'string' || !isValidOrderId(sourceOrderId)) return;

  const orderRef = params.db.collection('orders').doc(sourceOrderId);
  if (params.ok) {
    await orderRef.set(
      {
        deliveryStatus: 'entregada' as ExcelDeliveryState,
        excelLicenseId: params.licenseId ?? null,
        excelDeliveredAt: new Date().toISOString(),
        lastDeliveryError: ServerFieldValue.delete(),
        updatedAt: ServerFieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  } else {
    await orderRef.set(
      {
        estado: 'pagado' as OrderStatus,
        deliveryStatus: 'entrega_pendiente' as ExcelDeliveryState,
        lastDeliveryError: (params.errorMessage || 'Error reenviando Excel.').slice(0, 390),
        updatedAt: ServerFieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }
}

/**
 * Devuelve únicamente el estado del pedido y estado no personal de entrega Excel (sin PII).
 */
export async function getPublicOrderStatus(orderId: string): Promise<
  | {
      ok: true;
      estado: OrderStatus;
      hasExcel: boolean;
      deliveryStatus: ExcelDeliveryState;
    }
  | { ok: false; status: number; error: string }
> {
  if (!isValidOrderId(orderId)) {
    return { ok: false, status: 400, error: 'ID de pedido inválido.' };
  }

  let db: ServerFirestoreDb;
  try {
    db = (await ensureServerPaymentFirestore()).db;
  } catch {
    return { ok: false, status: 503, error: 'Servicio de pedidos no disponible.' };
  }

  try {
    const snap = await db.collection('orders').doc(orderId).get();
    if (!snap.exists) {
      return { ok: false, status: 404, error: 'Pedido no encontrado.' };
    }
    const data = snap.data() as {
      estado?: unknown;
      items?: Array<{ id?: CheckoutProductId }>;
      deliveryStatus?: unknown;
    };
    const rawEstado = typeof data.estado === 'string' ? data.estado.toLowerCase() : 'pendiente';
    const estado: OrderStatus =
      rawEstado === 'pagado' || rawEstado === 'rechazado' || rawEstado === 'error'
        ? rawEstado
        : 'pendiente';
    const hasExcel =
      Array.isArray(data.items) && data.items.some((item) => item?.id === 'excel_lite');
    const rawDelivery = typeof data.deliveryStatus === 'string' ? data.deliveryStatus : '';
    const deliveryStatus: ExcelDeliveryState =
      rawDelivery === 'entregada' ||
      rawDelivery === 'entrega_pendiente' ||
      rawDelivery === 'pendiente_pago'
        ? rawDelivery
        : hasExcel
          ? estado === 'pagado'
            ? 'entrega_pendiente'
            : 'pendiente_pago'
          : 'no_aplica';
    return { ok: true, estado, hasExcel, deliveryStatus };
  } catch (err) {
    if (isServerSessionError(err)) {
      return { ok: false, status: 503, error: 'Servicio de pedidos no disponible.' };
    }
    return { ok: false, status: 500, error: 'No pudimos consultar el estado del pedido.' };
  }
}
